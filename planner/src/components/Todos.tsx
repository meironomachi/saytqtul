"use client";
// 체크 목록: 대표 숫자 카드, 나눠 보기, 밀거나 눌러서 끝내는 줄
import { useState, type FormEvent } from "react";
import type { Todo } from "@/lib/types";
import { daysBetween } from "@/lib/dates";
import { Icon } from "./Icon";
import { Bar, GlowRing, Pill, QuietButton, Segments, SmallButton, SwipeRow } from "./ui";

function DueTag({ due, today }: { due: string; today: string }) {
  const n = daysBetween(today, due);
  if (n < 0) return <Pill tone="bad">{-n}일 지남</Pill>;
  if (n === 0) return <Pill tone="warn">오늘까지</Pill>;
  return <Pill tone={n <= 3 ? "warn" : "ok"}>D-{n}</Pill>;
}

export const isSkipped = (t: Todo, today: string) => !t.done && t.skipped === today;

/** 왼쪽 칸은 바로 체크, 글을 누르면 '완료하기'와 '오늘은 넘기기'가 펼쳐진다. 끝낸 것과 넘긴 것은 글자만 흐리게 */
export function TodoRow({ t, today, onToggle, onSkip, onDelete }: { t: Todo; today: string; onToggle: () => void; onSkip: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const skipped = isSkipped(t, today);
  const act = (work: () => void) => () => { setOpen(false); work(); };
  return (
    <SwipeRow onSwipe={(dir) => { if ((dir === 1) !== t.done) onToggle(); }}>
      <div className="card">
        <div className="flex min-h-16 items-center gap-1 p-2">
          <button type="button" role="checkbox" aria-checked={t.done} aria-label={t.title} onClick={act(onToggle)} className="press flex h-12 w-12 shrink-0 items-center justify-center">
            <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${t.done ? "bg-[var(--accent)] text-white" : "inset border-2 border-[var(--face-edge)]"}`}>
              {t.done && <Icon name="tick" className="check-pop" />}
              {skipped && <Icon name="next" className="check-pop text-[var(--sub)]" />}
            </span>
          </button>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-2 text-left">
            <span className="min-w-0 flex-1">
              <span className={`flex items-baseline gap-2 text-[16px] font-medium ${t.done || skipped ? "text-[var(--sub)]" : ""}`}>
                {t.color && <i aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.color }} />}
                <span className="min-w-0">{t.title}</span>
              </span>
              {t.list && <span className="meta mt-1 block">{t.list}{t.time ? ` · ${t.time}` : ""}</span>}
            </span>
            {skipped ? <Pill>오늘은 넘김</Pill> : t.due && !t.done && <DueTag due={t.due} today={today} />}
          </button>
        </div>
        {open && (
          <div className="lrow-open expand flex flex-wrap gap-2 !bg-transparent px-4 pb-4">
            <SmallButton icon={t.done ? "undo" : "tick"} onClick={act(onToggle)}>{t.done ? "되돌리기" : "완료하기"}</SmallButton>
            {!t.done && <SmallButton icon={skipped ? "undo" : "next"} onClick={act(onSkip)}>{skipped ? "오늘 하기" : "오늘은 넘기기"}</SmallButton>}
            <SmallButton icon="trash" onClick={act(onDelete)}>지우기</SmallButton>
          </div>
        )}
      </div>
    </SwipeRow>
  );
}

type Group = "due" | "any";
const groupOf = (t: Todo): Group => (t.due ? "due" : "any");

type Props = { todos: Todo[]; today: string; onToggle: (id: string) => void; onSkip: (id: string) => void; onAdd: (title: string, due: string | null) => void; onClear: (done: Todo[]) => void };

/** 오늘은 넘긴 것도 제자리에 흐리게 남긴다. 마감이 있는 것은 급한 순서로, 없는 것은 적은 순서로 */
export default function TodoView({ todos, today, onToggle, onSkip, onAdd, onClear }: Props) {
  const [group, setGroup] = useState<Group>("due");
  const [onlyLeft, setOnlyLeft] = useState(false);
  const [name, setName] = useState("");
  const [due, setDue] = useState(today);
  const mine = todos.filter((t) => groupOf(t) === group).sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
  const finished = mine.filter((t) => t.done);
  const count = (g: Group) => { const a = todos.filter((t) => groupOf(t) === g); return `${a.filter((t) => t.done).length}/${a.length}`; };
  const shown = mine.filter((t) => !onlyLeft || !t.done);

  function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd(name.trim(), group === "due" ? due : null);
    setName(""); // 커서는 그대로 두어 이어서 적을 수 있다
  }

  return (
    <div className="flex flex-col gap-4 px-4">
      <Segments label="목록 나누기" value={group} onChange={setGroup} options={[{ id: "due", label: "마감", count: count("due") }, { id: "any", label: "언제든", count: count("any") }]} />

      <div className="card glow flex flex-col gap-3 p-4">
        <GlowRing />
        <div className="flex items-end justify-between">
          <p><span className="eyebrow block">{finished.length === mine.length && mine.length > 0 ? "다 했어요" : "끝낸 것"}</span><span className="num-xl mt-2 block">{finished.length}<span className="text-[24px] text-[var(--sub)]"> / {mine.length}</span></span></p>
          <button type="button" aria-pressed={onlyLeft} onClick={() => setOnlyLeft(!onlyLeft)} className={`press h-11 rounded-lg px-4 text-[13px] font-medium tracking-normal ${onlyLeft ? "bg-[var(--ink)] text-[var(--bg)]" : "bg-[var(--face)] text-[var(--ink)]"}`}>남은 것만</button>
        </div>
        <Bar label="끝낸 비율" value={mine.length ? finished.length / mine.length : 0} />
        <p className="meta">글을 누르면 완료하거나 오늘은 넘길 수 있어요.</p>
      </div>

      <form onSubmit={add} className="card flex flex-col gap-1 p-1">
        <div className="flex items-center gap-1">
          <input className="field min-w-0 flex-1 !rounded-[var(--r-inner)]" value={name} onChange={(e) => setName(e.target.value)} placeholder={group === "due" ? "마감 있는 일 적기" : "할 일 적기"} aria-label="새 할 일" maxLength={80} enterKeyHint="done" />
          <button type="submit" disabled={!name.trim()} aria-label="넣기" className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--r-inner)] bg-[var(--accent)] text-white disabled:opacity-40"><Icon name="plus" /></button>
        </div>
        {group === "due" && (
          <label className="flex items-center gap-3 pl-4">
            <span className="eyebrow shrink-0">마감 날짜</span>
            <input className="field min-w-0 flex-1 !rounded-[var(--r-inner)]" type="date" value={due} onChange={(e) => e.target.value && setDue(e.target.value)} />
          </label>
        )}
      </form>

      <div className="flex flex-col gap-2">
        {shown.map((t) => <TodoRow key={t.id} t={t} today={today} onToggle={() => onToggle(t.id)} onSkip={() => onSkip(t.id)} onDelete={() => onClear([t])} />)}
        {shown.length === 0 && <p className="py-8 text-center text-[14px] text-[var(--sub)]">{mine.length ? "남은 게 없어요." : "아직 적은 게 없어요. 위 칸에 적고 더하기를 누르세요."}</p>}
      </div>
      {shown.some((t) => t.from === "reminders") && <p className="meta px-1">미리 알림에서 온 것은 여기서만 체크되고 지워져요. 아이폰 미리 알림 앱은 바뀌지 않아요.</p>}
      {finished.length > 0 && !onlyLeft && <QuietButton icon="trash" onClick={() => onClear(finished)}>끝낸 것 {finished.length}개 지우기</QuietButton>}
    </div>
  );
}
