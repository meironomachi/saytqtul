// 미리보기용. 지어낸 예시 데이터이고, 새로고침하면 처음으로 돌아간다.
import { useState } from "react";
import { CALENDARS, demoEvents, demoTodos } from "./demo";
import type { Planner, Say } from "./types";

export function useDemo(_day: string, today: string, say: Say): Planner {
  const [events, setEvents] = useState(() => demoEvents(today));
  const [todos, setTodos] = useState(() => demoTodos(today));
  return {
    status: "ready", demo: true, missing: [], calendars: CALENDARS, events, todos, lists: [{ id: "", name: "할 일" }], waiting: () => false,
    save: async (e) => {
      const named = { ...e, calendar: CALENDARS.find((c) => c.id === e.calendarId)?.name ?? "" };
      setEvents((all) => (e.id ? all.map((x) => (x.id === e.id ? named : x)) : [...all, { ...named, id: crypto.randomUUID() }]));
      return true;
    },
    remove: (e) => {
      setEvents((all) => all.filter((x) => x.id !== e.id));
      say("지웠어요", () => setEvents((all) => [...all, e]));
    },
    toggle: (id) => setTodos((all) => all.map((t) => (t.id === id ? { ...t, done: !t.done } : t))),
    skip: (id) => setTodos((all) => all.map((t) => (t.id === id ? { ...t, skipped: t.skipped === today ? null : today } : t))),
    addTodo: (title, due, list) => setTodos((all) => [...all, { id: crypto.randomUUID(), listId: "", list: list?.name, title, due, done: false }]),
    saveTodo: async ({ newList: _, ...t }, before) => {
      setTodos((all) => (before ? all.map((x) => (x.id === before.id ? { ...x, ...t } : x)) : [...all, { ...t, id: crypto.randomUUID(), done: false }]));
      return true;
    },
    moveReminders: async () => {},
    clearTodos: (done) => {
      const ids = new Set(done.map((t) => t.id));
      setTodos((all) => all.filter((t) => !ids.has(t.id)));
      say(`${done.length}개 지웠어요`, () => setTodos((all) => [...all, ...done]));
    },
    unlock: async () => null, retry: () => {}, refresh: async () => {}, logout: () => {},
  };
}
