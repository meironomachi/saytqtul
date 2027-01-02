// 화면 세 개: 오늘, 달력, 할 일.
// 데이터는 구글에서 온다(lib/useGoogle). 미리보기(--mode preview)만 지어낸 예시를 쓴다(lib/useDemo).
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode, type TouchEvent } from "react";
import { AlarmSheet } from "@/components/Alarm";
import { MonthGrid, WeekStrip } from "@/components/Dates";
import { EventRow, EventSheet, NowLine } from "@/components/Events";
import { Icon } from "@/components/Icon";
import TabShell, { type TabDef } from "@/components/TabShell";
import TodoView, { TodoRow, TodoSheet, whenOf } from "@/components/Todos";
import { Bar, Field, GlowRing, IconButton, Pill, PrimaryButton, QuietButton, Toast } from "@/components/ui";
import { addDays, clock, dayNo, keyOf, longDate, minutes, shortDate, span, weekday } from "@/lib/dates";
import type { Note, PlanEvent, Todo, TodoDraft } from "@/lib/types";
import { useDemo } from "@/lib/useDemo";
import { useGoogle } from "@/lib/useGoogle";

const usePlanner = import.meta.env.MODE === "preview" ? useDemo : useGoogle;

const TABS: TabDef[] = [
  { id: "today", label: "오늘", icon: "clock", ownSwipe: true }, // 옆으로 밀면 날짜가 넘어간다
  { id: "month", label: "달력", icon: "calendar" },
  { id: "todo", label: "할 일", icon: "check" },
];

/* 지금 시각(분 단위). 5초마다 확인해서 분이 바뀌면 다시 그린다 */
const tick = (cb: () => void) => { const t = setInterval(cb, 5000); document.addEventListener("visibilitychange", cb); return () => { clearInterval(t); document.removeEventListener("visibilitychange", cb); }; };
const useNow = () => useSyncExternalStore(tick, () => Math.floor(Date.now() / 60000) * 60000);

const byTime = (a: PlanEvent, b: PlanEvent) => (a.start ?? "").localeCompare(b.start ?? "");

export default function App() {
  return <Planner now={useNow()} />;
}

function Planner({ now }: { now: number }) {
  const today = keyOf(new Date(now));
  const time = clock(now);
  const [tab, setTab] = useState("today");
  const [day, setDay] = useState(today);
  const [edit, setEdit] = useState<PlanEvent | null>(null);
  const [todo, setTodo] = useState<Todo | null>(null); // 창에서 적는 할 일
  const [note, setNote] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);
  const [alarm, setAlarm] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = useCallback((text: string, undo?: () => void) => {
    clearTimeout(timer.current);
    setNote({ text, undo: undo && (() => { undo(); setNote(null); }) });
    timer.current = setTimeout(() => setNote(null), undo ? 5000 : 2400);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const data = usePlanner(day, today, say);
  const { events, todos } = data;

  const byDay = useMemo(() => {
    const m = new Map<string, PlanEvent[]>();
    for (const e of [...events].sort(byTime)) m.set(e.day, [...(m.get(e.day) ?? []), e]);
    return m;
  }, [events]);
  const of = (d: string) => byDay.get(d) ?? [];
  const countOf = (d: string) => of(d).length;

  async function save(e: PlanEvent) {
    if (!edit) return;
    setBusy(true);
    const ok = await data.save(e, edit);
    setBusy(false);
    if (!ok) return; // 적은 것은 창에 그대로 남는다
    setEdit(null);
    setDay(e.day);
    say(e.id ? "고쳤어요" : "넣었어요");
  }
  async function saveTodo(v: TodoDraft) {
    if (!todo) return;
    setBusy(true);
    const ok = await data.saveTodo(v, todo.id ? todo : null);
    setBusy(false);
    if (!ok) return;
    setTodo(null);
    say(todo.id ? "고쳤어요" : "넣었어요");
  }
  const blank = (d: string): PlanEvent => {
    const c = data.calendars.find((x) => x.primary && x.canEdit) ?? data.calendars.find((x) => x.canEdit);
    return { id: "", calendarId: c?.id ?? "", eventId: "", calendar: c?.name ?? "", day: d, start: null, end: null, title: "", place: "", memo: "" };
  };

  if (data.status === "password") return <Lock unlock={data.unlock} />;
  if (data.status === "login" || data.status === "setup") return <Login setup={data.status === "setup"} missing={data.missing} />;
  if (data.status === "loading") return <Skeleton />;
  if (data.status === "error") return <Message title={["일정을", "못 받았어요"]} text="인터넷 연결을 확인하고 다시 눌러 주세요."><PrimaryButton onClick={data.retry}>다시 받기</PrimaryButton></Message>;

  const head = {
    demo: data.demo, spinning,
    onAlarm: () => setAlarm(true),
    onRefresh: async () => { if (spinning) return; setSpinning(true); await data.refresh(); setSpinning(false); },
  };
  const list = (d: string) => <DayList key={d} day={d} today={today} time={time} events={of(d)} waiting={data.waiting(d)} onEdit={setEdit} onDelete={data.remove} onAdd={() => setEdit(blank(d))} />;

  return (
    <main>
      <TabShell tabs={TABS} tab={tab} onTab={setTab}>
        {(id) => {
          if (id === "today") return <TodayView day={day} today={today} time={time} events={of(day)} todayEvents={of(today)} todos={todos} head={head} waiting={data.waiting(day)} onToggle={data.toggle} onSkip={data.skip} onClear={data.clearTodos} onEditTodo={setTodo} countOf={countOf} onDay={setDay} list={list} />;
          if (id === "month")
            return (
              <>
                <ScreenHead {...head} title={`${Number(day.slice(5, 7))}월`} eyebrow={`${day.slice(0, 4)}년`} />
                <section className="tray mx-4 p-2">
                  <MonthGrid day={day} today={today} onDay={setDay} countOf={countOf} />
                  <p className="eyebrow mt-3 flex h-11 items-center justify-between border-t border-[var(--line)] px-3"><span className="font-bold text-[var(--ink)]">{longDate(day)}</span>{countOf(day) ? <span>일정 <b className="text-[var(--count)]">{countOf(day)}개</b></span> : ""}</p>
                  {list(day)}
                </section>
              </>
            );
          return (
            <>
              <ScreenHead {...head} title="할 일" eyebrow={longDate(today)} />
              <TodoView todos={todos} lists={data.lists} today={today} onToggle={data.toggle} onSkip={data.skip} onAdd={data.addTodo} onClear={data.clearTodos} onEdit={setTodo} onDetail={(title, due, list) => setTodo({ id: "", listId: list?.id ?? "", list: list?.name, title, due, done: false })} onMove={data.moveReminders} />
              {!data.demo && <div className="mx-4 mt-8"><QuietButton onClick={data.logout}>로그아웃</QuietButton></div>}
            </>
          );
        }}
      </TabShell>
      {alarm && <AlarmSheet onClose={() => setAlarm(false)} say={say} />}
      {todo && <TodoSheet key={todo.id || "new"} t={todo} lists={data.lists} today={today} busy={busy} onClose={() => setTodo(null)} onSave={saveTodo} />}
      {edit && <EventSheet key={edit.id || "new"} e={edit} calendars={data.calendars} busy={busy} onClose={() => setEdit(null)} onSave={save} onDelete={() => { data.remove(edit); setEdit(null); }} />}
      {note && <Toast text={note.text} action={note.undo ? "되돌리기" : undefined} onAction={note.undo} />}
    </main>
  );
}

function Skeleton() {
  return (
    <main aria-label="불러오는 중" className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-40">
      {[80, 128, 128, 128].map((h, i) => <div key={i} className="card animate-pulse opacity-60" style={{ height: h }} />)}
    </main>
  );
}

/** 목록 대신 한 가지만 말하는 화면: 로그인, 못 받았을 때 */
function Message({ title, text, children }: { title: string[]; text: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-[calc(32px+env(safe-area-inset-bottom))] pt-40">
      <div aria-hidden="true" className="backdrop"><i /><i /></div>
      <h1 className="t-hero">{title.map((l) => <span key={l} className="block">{l}</span>)}</h1>
      <p className="mt-6 text-[16px] text-[var(--sub)]">{text}</p>
      <div className="mt-8">{children}</div>
    </main>
  );
}

const LOGIN_ERROR: Record<string, string> = {
  email: "이 구글 계정으로는 들어올 수 없어요. 허락된 계정으로 로그인해 주세요.",
  scope: "캘린더와 할 일을 모두 허락해야 쓸 수 있어요. 다시 로그인하고 칸을 전부 체크해 주세요.",
  denied: "구글에서 허락이 되지 않았어요. 다시 해 보거나 학교 계정이 막혀 있는지 확인해 주세요.",
  expired: "로그인 시간이 지났어요. 다시 눌러 주세요.",
  setup: "사이트 설정이 아직 덜 됐어요. Vercel의 환경변수를 확인해 주세요.",
  google: "구글과 연결이 잘 안 됐어요. 잠시 뒤에 다시 눌러 주세요.",
};

/** 비밀번호를 먼저 묻는다. 맞아야 구글 로그인으로 넘어간다 */
function Lock({ unlock }: { unlock: (password: string) => Promise<string | null> }) {
  const [password, setPassword] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setWrong(null);
    const problem = await unlock(password);
    if (problem === null) return; // 다음 화면으로 넘어간다
    setBusy(false);
    setWrong(problem);
    setPassword("");
  }
  return (
    <Message title={["잠겨", "있어요"]} text="비밀번호를 넣어 주세요. 이 기기에서는 한 번만 물어봐요.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="비밀번호"><input className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {wrong && <p role="alert" className="text-[13px] tracking-normal text-[var(--bad-ink)]">{wrong}</p>}
        <PrimaryButton type="submit" disabled={!password || busy}>{busy ? "확인하는 중" : "열기"}</PrimaryButton>
      </form>
    </Message>
  );
}

function Login({ setup, missing }: { setup: boolean; missing: string[] }) {
  const code = setup ? "setup" : new URLSearchParams(location.search).get("error");
  return (
    <Message title={["내 일정을", "한곳에"]} text={(code && LOGIN_ERROR[code]) || "구글 캘린더와 할 일을 모아서 보여 줘요."}>
      {missing.length > 0 && (
        <div className="card p-4">
          <p className="eyebrow">비었거나 너무 짧은 것</p>
          <ul className="mt-2 flex flex-col gap-2 text-[16px] font-bold">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
          <p className="meta mt-4">SESSION_SECRET은 32자, SITE_PASSWORD는 8자 이상이어야 해요. 값을 넣은 뒤에는 다시 배포해야 적용돼요.</p>
        </div>
      )}
      {!setup && <PrimaryButton onClick={() => { location.href = "/api/login"; }}>구글로 로그인</PrimaryButton>}
    </Message>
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

type Head = { demo: boolean; spinning: boolean; onAlarm: () => void; onRefresh: () => void };

/** 화면 머리: 위에 작은 줄, 아래에 아주 큰 제목 */
function ScreenHead({ title, eyebrow, demo, spinning, onAlarm, onRefresh, children }: Head & { title: ReactNode; eyebrow: string; children?: ReactNode }) {
  return (
    <header className="px-4 pb-8 pt-[calc(16px+env(safe-area-inset-top))]">
      <div className="flex items-center justify-between">{demo ? <Pill>예시 데이터</Pill> : <span />}<span className="flex gap-2">{!demo && <><span className={spinning ? "spin" : ""}><IconButton icon="refresh" label="새로고침" onClick={onRefresh} /></span><IconButton icon="bell" label="알림" onClick={onAlarm} /></>}<ThemeButton /></span></div>
      <p className="eyebrow mt-16">{eyebrow}</p>
      <h1 className="t-hero mt-3">{title}</h1>
      {children}
    </header>
  );
}

function TodayView({ day, today, time, events, todayEvents, todos, head, waiting, onToggle, onSkip, onClear, onEditTodo, countOf, onDay, list }: { day: string; today: string; time: string; events: PlanEvent[]; todayEvents: PlanEvent[]; todos: Todo[]; head: Head; waiting: boolean; onToggle: (id: string) => void; onSkip: (id: string) => void; onClear: (list: Todo[]) => void; onEditTodo: (t: Todo) => void; countOf: (d: string) => number; onDay: (d: string) => void; list: (d: string) => ReactNode }) {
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
      <ScreenHead {...head} eyebrow={longDate(day)} title={<><span className="block">{first}</span><span className="block">{events.length ? <>일정 <span className="text-[var(--count)]">{events.length}개</span></> : waiting ? "불러오는 중" : "비어 있어요"}</span></>} />
      <div className="flex flex-col gap-4">
        {isToday && <NowCard events={todayEvents} time={time} />}
        <section className="tray mx-4 p-2">
          <WeekStrip day={day} today={today} onDay={onDay} countOf={countOf} />
          <div className="mt-2">{list(day)}</div>
        </section>
        {isToday && <DueSoon todos={todos} today={today} onToggle={onToggle} onSkip={onSkip} onClear={onClear} onEdit={onEditTodo} />}
      </div>
    </div>
  );
}

/** 가까운 마감: 지난 것과 일주일 안의 것, 급한 것부터. 오늘은 넘긴 것도 흐리게 남긴다 */
function DueSoon({ todos, today, onToggle, onSkip, onClear, onEdit }: { todos: Todo[]; today: string; onToggle: (id: string) => void; onSkip: (id: string) => void; onClear: (list: Todo[]) => void; onEdit: (t: Todo) => void }) {
  const sorted = [...todos].sort((a, b) => whenOf(a).localeCompare(whenOf(b)));
  // 오늘 할 일에는 지난 것 중 안 끝낸 것도 넣는다
  const now = sorted.filter((t) => t.due && (t.due === today || (t.due < today && !t.done)));
  const near = sorted.filter((t) => t.due && t.due > today && t.due <= addDays(today, 7));
  const row = (t: Todo) => <TodoRow key={t.id} t={t} today={today} onToggle={() => onToggle(t.id)} onSkip={() => onSkip(t.id)} onEdit={() => onEdit(t)} onDelete={() => onClear([t])} />;
  return (
    <section className="mx-4 mt-4 flex flex-col gap-2">
      <h2 className="t-title mb-2">오늘의 할 일</h2>
      {now.map(row)}
      {now.length === 0 && <p className="text-[14px] text-[var(--sub)]">오늘까지 할 일이 없어요.</p>}
      <h2 className="t-title mb-2 mt-6">가까운 마감</h2>
      {near.map(row)}
      {near.length === 0 && <p className="text-[14px] text-[var(--sub)]">일주일 안에 다른 마감이 없어요.</p>}
    </section>
  );
}

/** 하루 목록. 날짜를 넘긴 방향에서 미끄러져 들어온다 */
function DayList({ day, today, time, events, waiting, onEdit, onDelete, onAdd }: { day: string; today: string; time: string; events: PlanEvent[]; waiting: boolean; onEdit: (e: PlanEvent) => void; onDelete: (e: PlanEvent) => void; onAdd: () => void }) {
  const isPast = (e: PlanEvent) => e.day < today || (e.day === today && !!e.start && (e.end ?? e.start) <= time);
  const nowAt = day === today && events.length ? events.findIndex((e) => e.start && e.start > time) : -2; // -1이면 맨 끝
  return (
    <>
      <div className="rows">
        {events.map((e, i) => (
          <Fragment key={e.id}>
            {nowAt === i && <NowLine time={time} />}
            <EventRow e={e} order={i} past={isPast(e)} onEdit={() => onEdit(e)} onDelete={() => onDelete(e)} />
          </Fragment>
        ))}
        {nowAt === -1 && <NowLine time={time} />}
        {events.length === 0 && waiting && <div aria-label="불러오는 중" className="card mx-1 h-40 animate-pulse opacity-60" />}
        {events.length === 0 && !waiting && (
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
