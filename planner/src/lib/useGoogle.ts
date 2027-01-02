// 진짜 데이터: 구글 캘린더와 구글 할 일 목록. 서버(api/)를 거친다.
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, why } from "./api";
import { changesOf, rowsOf, type RawEvent } from "./convert";
import { addDays, longDate, monthGrid, toDate } from "./dates";
import { keepOn, turnOff } from "./push";
import type { Calendar, Planner, PlanEvent, Say, Todo, TodoList } from "./types";

/** 달력에 한 번에 보이는 날들 */
const rangeOf = (day: string) => { const g = monthGrid(day); return { key: day.slice(0, 7), from: g[0], to: g[g.length - 1] }; };
const FRESH = 60_000;

export function useGoogle(day: string, today: string, say: Say): Planner {
  const [status, setStatus] = useState<Planner["status"]>("loading");
  const [missing, setMissing] = useState<string[]>([]);
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [events, setEvents] = useState<PlanEvent[]>([]);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [lists, setLists] = useState<TodoList[]>([]);
  const [months, setMonths] = useState<string[]>([]); // 받아 온 달
  const at = useRef(new Map<string, number>()); // 달마다 마지막으로 부른 때
  const todoTurn = useRef(0);
  const opened = useRef(false);

  const trouble = useCallback((e: unknown) => {
    if (e instanceof ApiError && (e.code === "login" || e.code === "password" || e.code === "setup")) { setMissing(e.missing); return setStatus(e.code); }
    if (!opened.current) setStatus("error");
    say(why(e));
  }, [say]);

  const loadEvents = useCallback(async (d: string, force = false) => {
    const { key, from, to } = rangeOf(d);
    const turn = Date.now();
    if (!force && turn - (at.current.get(key) ?? 0) < FRESH) return true;
    at.current.set(key, turn);
    try {
      const q = new URLSearchParams({ from: toDate(from).toISOString(), to: toDate(addDays(to, 1)).toISOString() });
      const r = await api<{ calendars: Calendar[]; events: RawEvent[]; failed: string[] }>(`events?${q}`);
      if (at.current.get(key) !== turn) return true; // 더 나중에 부른 것이 있다
      const rows = r.events.flatMap((x) => rowsOf(x, r.calendars, from, to));
      setCalendars(r.calendars);
      setEvents((all) => [...all.filter((e) => e.day < from || e.day > to), ...rows]);
      setMonths((m) => (m.includes(key) ? m : [...m, key]));
      if (!opened.current) void keepOn().catch(() => {});
      opened.current = true;
      setStatus("ready");
      if (r.failed.length) say(`${r.failed.join(", ")} 캘린더를 못 불러왔어요`);
      return !r.failed.length;
    } catch (e) {
      if (at.current.get(key) === turn) at.current.delete(key);
      trouble(e);
      return false;
    }
  }, [say, trouble]);

  const loadTodos = useCallback(async () => {
    const turn = ++todoTurn.current;
    try {
      const r = await api<{ todos: Todo[]; lists: TodoList[] }>("todos");
      setLists(r.lists);
      if (turn === todoTurn.current) setTodos(r.todos);
      return true;
    } catch (e) { trouble(e); return false; }
  }, [trouble]);

  /* 처음, 달을 넘길 때, 앱으로 돌아왔을 때 새로 받는다 */
  useEffect(() => { void loadEvents(today); }, [today, loadEvents]);
  useEffect(() => { void loadEvents(day); }, [day, loadEvents]);
  useEffect(() => { void loadTodos(); }, [loadTodos]);
  useEffect(() => {
    const back = () => { if (!document.hidden) { void loadEvents(day); void loadEvents(today); void loadTodos(); } };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [day, today, loadEvents, loadTodos]);

  /* 지우기는 5초 뒤에 구글로 보낸다. 그 사이에 되돌릴 수 있고, 앱을 닫으면 바로 보낸다 */
  const [hidden, setHidden] = useState<string[]>([]);
  const waitingDeletes = useRef(new Map<symbol, { timer: ReturnType<typeof setTimeout>; send: () => void }>());
  const later = useCallback((ids: string[], text: string, work: () => Promise<unknown>, after: () => Promise<unknown>) => {
    const key = Symbol();
    const show = () => setHidden((h) => h.filter((x) => !ids.includes(x)));
    const send = () => {
      clearTimeout(waitingDeletes.current.get(key)?.timer);
      waitingDeletes.current.delete(key);
      void work().catch(trouble).then(after).finally(show);
    };
    setHidden((h) => [...h, ...ids]);
    waitingDeletes.current.set(key, { timer: setTimeout(send, 5000), send });
    say(text, () => {
      const w = waitingDeletes.current.get(key);
      if (!w) return;
      clearTimeout(w.timer);
      waitingDeletes.current.delete(key);
      show();
    });
  }, [say, trouble]);
  useEffect(() => {
    const flush = () => [...waitingDeletes.current.values()].forEach((w) => w.send());
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  const retry = () => { setStatus("loading"); at.current.clear(); void loadEvents(today); void loadEvents(day); void loadTodos(); };

  return {
    status, demo: false, missing, calendars, lists,
    events: events.filter((e) => !hidden.includes(e.id)),
    todos: todos.filter((t) => !hidden.includes(t.id)),
    waiting: (d) => !months.includes(d.slice(0, 7)),
    save: async (e, before) => {
      try {
        const body = { calendarId: e.calendarId, ...changesOf(e, before) };
        if (e.id) await api("events", "PATCH", { ...body, id: e.eventId });
        else await api("events", "POST", body);
      } catch (err) { trouble(err); return false; }
      await Promise.all([...new Set([e.day, before.day].map((d) => d.slice(0, 7)))].map((m) => loadEvents(`${m}-01`, true)));
      return true;
    },
    remove: (e) => later([e.id], "지웠어요", () => api("events", "DELETE", { calendarId: e.calendarId, id: e.eventId }, true), () => loadEvents(e.day, true)),
    toggle: (id) => {
      const t = todos.find((x) => x.id === id);
      if (!t) return;
      todoTurn.current++; // 받아 오던 옛 목록이 덮어쓰지 않게
      const set = (v: Partial<Todo>) => { todoTurn.current++; setTodos((all) => all.map((x) => (x.id === id ? { ...x, ...v } : x))); };
      const put = (done: boolean) => set({ done });
      put(!t.done);
      api<{ next?: string }>("todos", "PATCH", { listId: t.listId, id, done: !t.done, title: t.title, list: t.list, repeat: t.repeat ?? null, today }).then(({ next }) => {
        if (!next) return;
        set({ done: false, due: next, skipped: null });
        say(`끝냈어요. 다음은 ${longDate(next)}`, () => {
          set({ due: t.due });
          api("todos", "PATCH", { listId: t.listId, id, due: t.due }).catch((e) => { set({ due: next }); trouble(e); });
        });
      }).catch((e) => { put(t.done); trouble(e); });
    },
    skip: (id) => {
      const t = todos.find((x) => x.id === id);
      if (!t) return;
      const put = (day: string | null) => {
        todoTurn.current++;
        setTodos((all) => all.map((x) => (x.id === id ? { ...x, skipped: day } : x)));
        return api("todos", "PATCH", { listId: t.listId, id, skip: day });
      };
      const was = t.skipped === today ? today : null;
      const go = (to: string | null, back: string | null) => put(to).catch((e) => { setTodos((all) => all.map((x) => (x.id === id ? { ...x, skipped: back } : x))); trouble(e); });
      if (was) { void go(null, today); return; }
      void go(today, null);
      say("오늘은 넘겼어요", () => void go(null, today));
    },
    addTodo: (title, due, list) => {
      const temp: Todo = { id: `new-${crypto.randomUUID()}`, listId: "", title, due, done: false, list: list?.name, color: list?.color };
      setTodos((all) => [...all, temp]);
      api("todos", "POST", { title, due, newList: list?.name ?? "" }).catch((e) => { setTodos((all) => all.filter((t) => t.id !== temp.id)); trouble(e); }).then(loadTodos);
    },
    saveTodo: async ({ id, listId, newList, ...t }, before) => {
      try {
        if (before) await api("todos", "PATCH", { ...t, listId: before.listId, id, to: listId, newList });
        else await api("todos", "POST", { ...t, listId, newList });
      } catch (e) { trouble(e); void loadTodos(); return false; }
      await loadTodos();
      return true;
    },
    moveReminders: async () => {
      let total = 0;
      const again: string[] = [];
      try {
        for (;;) {
          const r = await api<{ moved: number; left: number; noRepeat: string[] }>("todos", "POST", { move: true });
          total += r.moved;
          again.push(...r.noRepeat);
          if (!r.left || !r.moved) break;
          say(`옮기는 중이에요. ${r.left}개 남았어요`);
        }
        await loadTodos();
        say(again.length ? `${total}개를 옮겼어요. 반복은 다시 정해 주세요: ${again.join(", ")}` : `${total}개를 옮겼어요`);
      } catch (e) { await loadTodos(); trouble(e); }
    },
    clearTodos: (done) => later(done.map((t) => t.id), `${done.length}개 지웠어요`, () => Promise.all(done.map((t) => api("todos", "DELETE", { listId: t.listId, id: t.id }, true))), loadTodos),
    unlock: async (password) => {
      try { await api("unlock", "POST", { password }); } catch (e) { return why(e); }
      retry();
      return null;
    },
    retry,
    refresh: async () => {
      // 새 버전이 올라와 있으면 사이트를 통째로 다시 연다
      const mine = document.querySelector<HTMLScriptElement>("script[type=module][src]")?.getAttribute("src");
      const page = await fetch("/", { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""), () => "");
      if (mine && page && !page.includes(mine)) return location.reload();
      at.current.clear();
      const months = [...new Map([today, day].map((d) => [d.slice(0, 7), d])).values()];
      const ok = await Promise.all([...months.map((d) => loadEvents(d, true)), loadTodos()]);
      if (ok.every(Boolean)) say("새로 받았어요");
    },
    logout: () => { turnOff().catch(() => {}).then(() => api("logout", "POST")).then(() => location.reload(), trouble); },
  };
}
