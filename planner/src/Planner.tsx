// 화면 세 개: 오늘, 달력, 할 일.
// 지금은 지어낸 예시 데이터이고, 새로고침하면 처음으로 돌아간다.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type TouchEvent } from "react";
import { MonthGrid, WeekStrip } from "@/components/Dates";
import { EventRow, EventSheet, NowLine } from "@/components/Events";
import { Icon } from "@/components/Icon";
import TabShell, { type TabDef } from "@/components/TabShell";
import TodoView, { TodoRow } from "@/components/Todos";
import { Bar, GlowRing, IconButton, Pill, Toast } from "@/components/ui";
import { addDays, clock, dayNo, keyOf, longDate, minutes, shortDate, span, weekday } from "@/lib/dates";
import { CALENDARS, demoEvents, demoTodos, type PlanEvent, type Todo } from "@/lib/demo";

const TABS: TabDef[] = [
  { id: "today", label: "오늘", icon: "clock", ownSwipe: true }, // 옆으로 밀면 날짜가 넘어간다
  { id: "month", label: "달력", icon: "calendar" },
  { id: "todo", label: "할 일", icon: "check" },
];

/* 지금 시각(분 단위). 5초마다 확인해서 분이 바뀌면 다시 그린다 */
const tick = (cb: () => void) => { const t = setInterval(cb, 5000); document.addEventListener("visibilitychange", cb); return () => { clearInterval(t); document.removeEventListener("visibilitychange", cb); }; };
const useNow = () => useSyncExternalStore(tick, () => Math.floor(Date.now() / 60000) * 60000);

const byTime = (a: PlanEvent, b: PlanEvent) => (a.start ?? "").localeCompare(b.start ?? "");
const blank = (day: string): PlanEvent => ({ id: "", day, start: null, end: null, title: "", place: "", memo: "", calendar: CALENDARS[0].name });

export default function App() {
  return <Planner now={useNow()} />;
}

function Planner({ now }: { now: number }) {
  const today = keyOf(new Date(now));
  const time = clock(now);
  const [tab, setTab] = useState("today");
  const [day, setDay] = useState(today);
  const [events, setEvents] = useState(() => demoEvents(today));
  const [todos, setTodos] = useState<Todo[]>(() => demoTodos(today));
  const [edit, setEdit] = useState<PlanEvent | null>(null);
  const [note, setNote] = useState<{ text: string; undo?: () => void } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = useCallback((text: string, undo?: () => void) => {
    clearTimeout(timer.current);
    setNote({ text, undo });
    timer.current = setTimeout(() => setNote(null), undo ? 5000 : 2400);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const byDay = useMemo(() => {
    const m = new Map<string, PlanEvent[]>();
    for (const e of [...events].sort(byTime)) m.set(e.day, [...(m.get(e.day) ?? []), e]);
    return m;
  }, [events]);
  const of = (d: string) => byDay.get(d) ?? [];
  const countOf = (d: string) => of(d).length;

  function save(e: PlanEvent) {
    setEvents((all) => (e.id ? all.map((x) => (x.id === e.id ? e : x)) : [...all, { ...e, id: crypto.randomUUID() }]));
    setEdit(null);
    setDay(e.day);
    say(e.id ? "고쳤어요" : "넣었어요");
  }
  function remove(e: PlanEvent) {
    setEvents((all) => all.filter((x) => x.id !== e.id));
    setEdit(null);
    say("지웠어요", () => { setEvents((all) => [...all, e]); setNote(null); });
  }

  const toggle = (id: string) => setTodos((all) => all.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  const addTodo = (title: string, due: string | null) => setTodos((all) => [...all, { id: crypto.randomUUID(), title, due, done: false }]);
  function clearTodos(done: Todo[]) {
    const ids = new Set(done.map((t) => t.id));
    setTodos((all) => all.filter((t) => !ids.has(t.id)));
    say(`${done.length}개 지웠어요`, () => { setTodos((all) => [...all, ...done]); setNote(null); });
  }

  const list = (d: string) => <DayList key={d} day={d} today={today} time={time} events={of(d)} onEdit={setEdit} onAdd={() => setEdit(blank(d))} />;

  return (
    <main>
      <TabShell tabs={TABS} tab={tab} onTab={setTab}>
        {(id) => {
          if (id === "today") return <TodayView day={day} today={today} time={time} events={of(day)} todayEvents={of(today)} todos={todos} onToggle={toggle} countOf={countOf} onDay={setDay} list={list} />;
          if (id === "month")
            return (
              <>
                <ScreenHead title={`${Number(day.slice(5, 7))}월`} eyebrow={`${day.slice(0, 4)}년`} />
                <section className="tray mx-4 p-2">
                  <MonthGrid day={day} today={today} onDay={setDay} countOf={countOf} />
                  <p className="eyebrow mt-3 flex h-11 items-center justify-between border-t border-[var(--line)] px-3"><span className="font-bold text-[var(--ink)]">{longDate(day)}</span>{countOf(day) ? `일정 ${countOf(day)}개` : ""}</p>
                  {list(day)}
                </section>
              </>
            );
          return (
            <>
              <ScreenHead title="할 일" eyebrow={longDate(today)} />
              <TodoView todos={todos} today={today} onToggle={toggle} onAdd={addTodo} onClear={clearTodos} />
            </>
          );
        }}
      </TabShell>
      {edit && <EventSheet key={edit.id || "new"} e={edit} onClose={() => setEdit(null)} onSave={save} onDelete={() => remove(edit)} />}
      {note && <Toast text={note.text} action={note.undo ? "되돌리기" : undefined} onAction={note.undo} />}
    </main>
  );
}

/** 밝은 화면과 어두운 화면 바꾸기. 고른 쪽은 폰에 기억한다 */
function ThemeButton() {
  const dark = useSyncExternalStore(
    (cb) => { window.addEventListener("themechange", cb); return () => window.removeEventListener("themechange", cb); },
    () => document.documentElement.classList.contains("dark"),
    () => true,
  );
  function flip() {
    document.documentElement.classList.toggle("dark", !dark);
    try { localStorage.setItem("theme", dark ? "light" : "dark"); } catch {}
    window.dispatchEvent(new Event("themechange"));
  }
  return <IconButton icon={dark ? "sun" : "moon"} label={dark ? "밝은 화면으로" : "어두운 화면으로"} onClick={flip} />;
}

/** 화면 머리: 위에 작은 줄, 아래에 아주 큰 제목 */
function ScreenHead({ title, eyebrow, children }: { title: ReactNode; eyebrow: string; children?: ReactNode }) {
  return (
    <header className="px-4 pb-8 pt-[calc(16px+env(safe-area-inset-top))]">
      <div className="flex items-center justify-between"><Pill>예시 데이터</Pill><ThemeButton /></div>
      <p className="eyebrow mt-16">{eyebrow}</p>
      <h1 className="t-hero mt-3">{title}</h1>
      {children}
    </header>
  );
}

function TodayView({ day, today, time, events, todayEvents, todos, onToggle, countOf, onDay, list }: { day: string; today: string; time: string; events: PlanEvent[]; todayEvents: PlanEvent[]; todos: Todo[]; onToggle: (id: string) => void; countOf: (d: string) => number; onDay: (d: string) => void; list: (d: string) => ReactNode }) {
  const touch = useRef<{ x: number; y: number } | null>(null);
  const isToday = day === today;
  const start = (e: TouchEvent) => { touch.current = (e.target as HTMLElement).closest("[role=dialog], input, textarea") ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const end = (e: TouchEvent) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    const dx = e.changedTouches[0].clientX - t.x;
    const dy = e.changedTouches[0].clientY - t.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) onDay(addDays(day, dx < 0 ? 1 : -1));
  };
  const first = isToday ? "오늘은" : day === addDays(today, 1) ? "내일은" : `${dayNo(day)}일은`;
  return (
    <div onTouchStart={start} onTouchEnd={end}>
      <ScreenHead eyebrow={longDate(day)} title={<><span className="block">{first}</span><span className="block">{events.length ? `일정 ${events.length}개` : "비어 있어요"}</span></>} />
      <div className="flex flex-col gap-4">
        {isToday && <NowCard events={todayEvents} time={time} />}
        <section className="tray mx-4 p-2">
          <WeekStrip day={day} today={today} onDay={onDay} countOf={countOf} />
          <div className="mt-2">{list(day)}</div>
        </section>
        {isToday && <DueSoon todos={todos} today={today} onToggle={onToggle} />}
      </div>
    </div>
  );
}

/** 가까운 마감: 지난 것과 일주일 안의 것, 급한 것부터 */
function DueSoon({ todos, today, onToggle }: { todos: Todo[]; today: string; onToggle: (id: string) => void }) {
  const near = todos.filter((t) => t.due && t.due <= addDays(today, 7)).sort((a, b) => a.due!.localeCompare(b.due!));
  return (
    <section className="mx-4 mt-4 flex flex-col gap-2">
      <h2 className="t-title mb-2">가까운 마감</h2>
      {near.map((t) => <TodoRow key={t.id} t={t} today={today} onToggle={() => onToggle(t.id)} />)}
      {near.length === 0 && <p className="text-[14px] text-[var(--sub)]">일주일 안에 마감이 없어요.</p>}
    </section>
  );
}

/** 하루 목록. 날짜를 넘긴 방향에서 미끄러져 들어온다 */
function DayList({ day, today, time, events, onEdit, onAdd }: { day: string; today: string; time: string; events: PlanEvent[]; onEdit: (e: PlanEvent) => void; onAdd: () => void }) {
  const isPast = (e: PlanEvent) => e.day < today || (e.day === today && !!e.start && (e.end ?? e.start) <= time);
  const nowAt = day === today && events.length ? events.findIndex((e) => e.start && e.start > time) : -2; // -1이면 맨 끝
  return (
    <>
      <div className="rows">
        {events.map((e, i) => (
          <Fragment key={e.id}>
            {nowAt === i && <NowLine time={time} />}
            <EventRow e={e} order={i} past={isPast(e)} onEdit={() => onEdit(e)} />
          </Fragment>
        ))}
        {nowAt === -1 && <NowLine time={time} />}
        {events.length === 0 && (
          <div className="flex h-40 flex-col items-center justify-center gap-1 text-center">
            <p className="text-[16px] font-bold">{shortDate(day)} {weekday(day)}요일엔 일정이 없어요</p>
            <p className="text-[14px] text-[var(--sub)]">아래에서 넣거나 다른 날을 보세요.</p>
          </div>
        )}
      </div>
      <button type="button" onClick={onAdd} className="press mt-1 flex h-12 w-full items-center gap-3 rounded-[var(--r-inner)] px-4 text-[14px] font-medium text-[var(--sub)]">
        <Icon name="plus" size={18} /> {shortDate(day)} 일정 넣기
      </button>
    </>
  );
}

/** 지금 하는 일과 다음 일정. 이 화면에서 가장 중요한 카드라서 테두리 빛을 쓴다 */
function NowCard({ events, time }: { events: PlanEvent[]; time: string }) {
  const timed = events.filter((e) => e.start);
  const cur = timed.find((e) => e.start! <= time && e.end && e.end > time);
  const next = timed.find((e) => e.start! > time);
  const gone = timed.filter((e) => (e.end ?? e.start!) <= time).length;
  if (!timed.length) return null;
  return (
    <section className="card glow rise mx-4 flex flex-col gap-4 p-4">
      <GlowRing />
      {next ? (
        <div>
          <p className="eyebrow">다음 일정까지</p>
          <p className="num-xl mt-2">{span(minutes(next.start!) - minutes(time))}</p>
          <p className="t-row mt-3">{next.start} {next.title}</p>
        </div>
      ) : (
        <div><p className="eyebrow">오늘</p><p className="t-title mt-2">{cur ? "마지막 일정이에요" : "일정을 다 마쳤어요"}</p></div>
      )}
      {cur && <p className="text-[14px] text-[var(--sub)]"><b className="font-bold text-[var(--ink)]">지금</b> · {cur.title}, {cur.end}까지</p>}
      <div>
        <Bar label="오늘 지난 일정" value={gone / timed.length} />
        <p className="meta mt-2 flex justify-between"><span>{timed.length}개 중 {gone}개 지남</span></p>
      </div>
    </section>
  );
}
