"use client";
// 체크 목록: 대표 숫자 카드, 나눠 보기, 밀거나 눌러서 끝내는 줄
import { useState, type FormEvent } from "react";
import type { Todo } from "@/lib/demo";
import { daysBetween } from "@/lib/dates";
import { Icon } from "./Icon";
import { Bar, GlowRing, Pill, Segments, SwipeRow } from "./ui";

function DueTag({ due, today }: { due: string; today: string }) {
  const n = daysBetween(today, due);
  if (n < 0) return <Pill tone="bad">{-n}일 지남</Pill>;
  if (n === 0) return <Pill tone="warn">오늘까지</Pill>;
  return <Pill tone={n <= 3 ? "warn" : "ok"}>D-{n}</Pill>;
}

export function TodoRow({ t, today, onToggle }: { t: Todo; today: string; onToggle: () => void }) {
  return (
    <SwipeRow onSwipe={(dir) => { if ((dir === 1) !== t.done) onToggle(); }}>
      <button type="button" role="checkbox" aria-checked={t.done} onClick={onToggle} className="card flex min-h-16 w-full items-center gap-3 p-3 text-left">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${t.done ? "bg-[var(--accent)] text-white" : "inset border-2 border-[var(--face-edge)]"}`}>
          {t.done && <Icon name="tick" className="check-pop" />}
        </span>
        <span className={`min-w-0 flex-1 text-[16px] font-medium ${t.done ? "text-[var(--sub)] line-through" : ""}`}>{t.title}</span>
        {t.due && !t.done && <DueTag due={t.due} today={today} />}
      </button>
    </SwipeRow>
  );
}

export default function TodoView({ todos, today, onToggle, onAdd }: { todos: Todo[]; today: string; onToggle: (id: string) => void; onAdd: (title: string, list: Todo["list"]) => void }) {
  const [list, setList] = useState<Todo["list"]>("todo");
  const [onlyLeft, setOnlyLeft] = useState(false);
  const [name, setName] = useState("");
  const mine = todos.filter((t) => t.list === list);
  const done = mine.filter((t) => t.done).length;
  const count = (l: Todo["list"]) => { const a = todos.filter((t) => t.list === l); return `${a.filter((t) => t.done).length}/${a.length}`; };
  const shown = mine.filter((t) => !onlyLeft || !t.done);

  function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd(name.trim(), list);
    setName(""); // 커서는 그대로 두어 이어서 적을 수 있다
  }

  return (
    <div className="flex flex-col gap-4 px-4">
      <Segments label="목록 나누기" value={list} onChange={setList} options={[{ id: "todo", label: "할 일", count: count("todo") }, { id: "bring", label: "챙길 것", count: count("bring") }]} />

      <div className="card glow flex flex-col gap-3 p-4">
        <GlowRing />
        <div className="flex items-end justify-between">
          <p><span className="eyebrow block">{done === mine.length && done > 0 ? "다 했어요" : "끝낸 것"}</span><span className="num-xl mt-2 block">{done}<span className="text-[24px] text-[var(--sub)]"> / {mine.length}</span></span></p>
          <button type="button" aria-pressed={onlyLeft} onClick={() => setOnlyLeft(!onlyLeft)} className={`press h-11 rounded-lg px-4 text-[13px] font-medium tracking-normal ${onlyLeft ? "bg-[var(--ink)] text-[var(--bg)]" : "bg-[var(--face)] text-[var(--ink)]"}`}>남은 것만</button>
        </div>
        <Bar label="끝낸 비율" value={mine.length ? done / mine.length : 0} />
        <p className="meta">오른쪽으로 밀면 끝냄, 왼쪽으로 밀면 되돌려요.</p>
      </div>

      <form onSubmit={add} className="card flex items-center gap-1 p-1">
        <input className="field min-w-0 flex-1 !rounded-[var(--r-inner)]" value={name} onChange={(e) => setName(e.target.value)} placeholder={list === "todo" ? "할 일 적기" : "챙길 것 적기"} aria-label="새 항목" maxLength={80} enterKeyHint="done" />
        <button type="submit" disabled={!name.trim()} aria-label="넣기" className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--r-inner)] bg-[var(--accent)] text-white disabled:opacity-40"><Icon name="plus" /></button>
      </form>

      <div className="flex flex-col gap-2">
        {shown.map((t) => <TodoRow key={t.id} t={t} today={today} onToggle={() => onToggle(t.id)} />)}
        {shown.length === 0 && <p className="py-8 text-center text-[14px] text-[var(--sub)]">{mine.length ? "남은 게 없어요." : "아직 적은 게 없어요. 위 칸에 적고 더하기를 누르세요."}</p>}
      </div>
    </div>
  );
}
