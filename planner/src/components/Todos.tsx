"use client";
// 체크 목록: 대표 숫자 카드, 나눠 보기, 밀거나 눌러서 끝내는 줄
import { useState, type FormEvent } from "react";
import type { Todo, TodoDraft, TodoList } from "@/lib/types";
import { daysBetween } from "@/lib/dates";
import { ALERTS } from "@/lib/push";
import { Icon } from "./Icon";
import { Bar, Field, GlowRing, Pill, PrimaryButton, QuietButton, Segments, Sheet, SmallButton, SwipeRow } from "./ui";

function DueTag({ due, today }: { due: string; today: string }) {
  const n = daysBetween(today, due);
  if (n < 0) return <Pill tone="bad">{-n}일 지남</Pill>;
  if (n === 0) return <Pill tone="warn">오늘까지</Pill>;
  return <Pill tone={n <= 3 ? "warn" : "ok"}>D-{n}</Pill>;
}

export const isSkipped = (t: Todo, today: string) => !t.done && t.skipped === today;

/** 왼쪽 칸은 바로 체크, 글을 누르면 '완료하기'와 '오늘은 넘기기'가 펼쳐진다. 끝낸 것과 넘긴 것은 글자만 흐리게 */
export function TodoRow({ t, today, onToggle, onSkip, onEdit, onDelete }: { t: Todo; today: string; onToggle: () => void; onSkip: () => void; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const skipped = isSkipped(t, today);
  const sub = [t.list, t.time, t.repeat, t.alert == null ? "" : t.alert < 0 ? "알림 없음" : `${ALERTS.find(([v]) => v === t.alert)?.[1]} 알림`.replace("에 ", " ")].filter(Boolean).join(" · ");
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
              {sub && <span className="meta mt-1 block">{sub}</span>}
            </span>
            {skipped ? <Pill>오늘은 넘김</Pill> : t.due && !t.done && <DueTag due={t.due} today={today} />}
          </button>
        </div>
        {open && (
          <div className="lrow-open expand flex flex-wrap gap-2 !bg-transparent px-4 pb-4">
            <SmallButton icon={t.done ? "undo" : "tick"} onClick={act(onToggle)}>{t.done ? "되돌리기" : "완료하기"}</SmallButton>
            {!t.done && <SmallButton icon={skipped ? "undo" : "next"} onClick={act(onSkip)}>{skipped ? "오늘 하기" : "오늘은 넘기기"}</SmallButton>}
            {t.from !== "reminders" && <SmallButton icon="edit" onClick={act(onEdit)}>고치기</SmallButton>}
            <SmallButton icon="trash" onClick={act(onDelete)}>지우기</SmallButton>
          </div>
        )}
      </div>
    </SwipeRow>
  );
}

type Group = "due" | "any";
/** 급한 순서. 같은 날이면 시각이 있는 것 먼저 */
export const whenOf = (t: Todo) => `${t.due ?? ""} ${t.time ?? "99"}`;
const groupOf = (t: Todo): Group => (t.due ? "due" : "any");

type Props = { todos: Todo[]; lists: TodoList[]; today: string; onToggle: (id: string) => void; onSkip: (id: string) => void; onAdd: (title: string, due: string | null, list: TodoList | null) => void; onClear: (done: Todo[]) => void; onEdit: (t: Todo) => void; onDetail: (title: string, due: string | null, list: TodoList | null) => void; onMove: () => Promise<void> };

/** 오늘은 넘긴 것도 제자리에 흐리게 남긴다. 마감이 있는 것은 급한 순서로, 없는 것은 적은 순서로 */
export default function TodoView({ todos: all, lists, today, onToggle, onSkip, onAdd, onClear, onEdit, onDetail, onMove }: Props) {
  /* 섹션: 구글 목록 + 아직 안 옮긴 미리 알림의 목록. 첫 번째가 기본 목록이라 그 안의 할 일에는 이름이 없다 */
  const sections = [...lists];
  for (const t of all) if (t.list && !sections.some((s) => s.name === t.list)) sections.push({ id: "", name: t.list, color: t.color });
  const [picked, setPicked] = useState<string | null>(null);
  const section = sections.find((s) => s.name === picked) ?? null; // 없어진 섹션이면 전체로
  const todos = section ? all.filter((t) => (t.list ?? lists[0]?.name) === section.name) : all;
  const target = section && section !== sections[0] ? section : null;
  const [group, setGroup] = useState<Group>("due");
  const [onlyLeft, setOnlyLeft] = useState(false);
  const [name, setName] = useState("");
  const [due, setDue] = useState(today);
  const [moving, setMoving] = useState(false);
  const fromPhone = all.filter((t) => t.from === "reminders" && !t.done).length;
  const mine = todos.filter((t) => groupOf(t) === group).sort((a, b) => whenOf(a).localeCompare(whenOf(b)));
  const finished = mine.filter((t) => t.done);
  const count = (g: Group) => { const a = todos.filter((t) => groupOf(t) === g); return `${a.filter((t) => t.done).length}/${a.length}`; };
  const shown = mine.filter((t) => !onlyLeft || !t.done);

  function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd(name.trim(), group === "due" ? due : null, target);
    setName(""); // 커서는 그대로 두어 이어서 적을 수 있다
  }

  return (
    <div className="flex flex-col gap-4 px-4">
      {sections.length > 1 && (
        <div role="group" aria-label="섹션" className="flex flex-wrap gap-2">
          {[null, ...sections].map((s) => {
            const on = section === s;
            return (
              <button key={s?.name ?? ""} type="button" aria-pressed={on} onClick={() => setPicked(s?.name ?? null)} className={`press flex h-11 max-w-full items-center gap-2 rounded-lg px-4 text-[14px] font-medium tracking-normal ${on ? "bg-[var(--ink)] text-[var(--bg)]" : "bg-[var(--face)] text-[var(--ink)]"}`}>
                {s?.color && <i aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.color }} />}
                <span className="truncate">{s?.name ?? "전체"}</span>
              </button>
            );
          })}
        </div>
      )}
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

      <form onSubmit={add} className="card flex flex-col gap-2 p-2">
        <div className="flex items-center gap-1">
          <input className="field min-w-0 flex-1 !rounded-[var(--r-inner)]" value={name} onChange={(e) => setName(e.target.value)} placeholder={target ? `${target.name}에 적기` : group === "due" ? "마감 있는 일 적기" : "할 일 적기"} aria-label="새 할 일" maxLength={80} enterKeyHint="done" />
          <button type="submit" disabled={!name.trim()} aria-label="넣기" className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--r-inner)] bg-[var(--accent)] text-white disabled:opacity-40"><Icon name="plus" /></button>
        </div>
        {group === "due" && (
          <label className="flex items-center gap-3 pl-4">
            <span className="eyebrow shrink-0">마감 날짜</span>
            <input className="field min-w-0 flex-1 !rounded-[var(--r-inner)]" type="date" value={due} onChange={(e) => e.target.value && setDue(e.target.value)} />
          </label>
        )}
        <button type="button" onClick={() => { onDetail(name.trim(), group === "due" ? due : null, target); setName(""); }} className="press flex h-11 items-center gap-2 px-4 text-[13px] font-medium tracking-normal text-[var(--sub)]"><Icon name="edit" size={16} />섹션, 시각, 반복까지 적기</button>
      </form>

      <div className="flex flex-col gap-2">
        {shown.map((t) => <TodoRow key={t.id} t={t} today={today} onToggle={() => onToggle(t.id)} onSkip={() => onSkip(t.id)} onEdit={() => onEdit(t)} onDelete={() => onClear([t])} />)}
        {shown.length === 0 && <p className="py-8 text-center text-[14px] text-[var(--sub)]">{mine.length ? "남은 게 없어요." : "아직 적은 게 없어요. 위 칸에 적고 더하기를 누르세요."}</p>}
      </div>
      {fromPhone > 0 && (
        <div className="card flex flex-col gap-3 p-4">
          <p className="t-row">미리 알림에서 온 것 {fromPhone}개</p>
          <p className="meta">옮기면 구글 할 일에 저장되어 여기서 고칠 수 있어요. 아이폰 미리 알림 앱에 있는 것은 그대로 남아요.</p>
          <PrimaryButton disabled={moving} onClick={async () => { setMoving(true); await onMove(); setMoving(false); }}>{moving ? "옮기는 중" : "모두 이 앱으로 옮기기"}</PrimaryButton>
        </div>
      )}
      {finished.length > 0 && !onlyLeft && <QuietButton icon="trash" onClick={() => onClear(finished)}>끝낸 것 {finished.length}개 지우기</QuietButton>}
    </div>
  );
}

const REPEATS = ["매일", "평일", "매주", "매월", "매년"];
const NEW = "+"; // 목록 번호에는 나오지 않는 글자

/** 넣기와 고치기에 같이 쓰는 창. t.id가 비어 있으면 새 할 일 */
export function TodoSheet({ t, lists, today, busy, onClose, onSave }: { t: Todo; lists: TodoList[]; today: string; busy: boolean; onClose: () => void; onSave: (v: TodoDraft) => void }) {
  // 아직 구글에 없는 섹션(안 옮긴 미리 알림의 목록)에서 열었으면 그 이름으로 새로 만든다
  const unmade = !t.listId && !!t.list;
  const [v, setV] = useState<TodoDraft>({ id: t.id, listId: unmade ? NEW : t.listId || (lists[0]?.id ?? ""), newList: unmade ? t.list! : "", title: t.title, due: t.due, time: t.time ?? null, repeat: t.repeat ?? null, alert: t.alert ?? null });
  const set = (x: Partial<TodoDraft>) => setV((c) => ({ ...c, ...x }));
  const fresh = v.listId === NEW;
  const ready = !!v.title.trim() && (!fresh || !!v.newList.trim()) && !busy;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    onSave({ ...v, title: v.title.trim(), listId: fresh ? t.listId : v.listId, newList: fresh ? v.newList.trim() : "", ...(v.due ? {} : { time: null, repeat: null, alert: null }) });
  }
  return (
    <Sheet open onClose={onClose} title={t.id ? "할 일 고치기" : "할 일 넣기"}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="제목"><input className="field" value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder="무엇을 할까요?" maxLength={200} required /></Field>
        <Field label="섹션">
          <select className="field" value={v.listId} onChange={(e) => set({ listId: e.target.value })}>
            {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            <option value={NEW}>새 섹션 만들기</option>
          </select>
        </Field>
        {fresh && <Field label="새 섹션 이름"><input className="field" value={v.newList} onChange={(e) => set({ newList: e.target.value })} maxLength={40} /></Field>}
        <Field label="마감 날짜"><input className="field" type="date" value={v.due ?? ""} onChange={(e) => set({ due: e.target.value || null })} /></Field>
        {v.due ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Field label="시각"><input className="field" type="time" value={v.time ?? ""} onChange={(e) => set({ time: e.target.value || null })} /></Field>
              <Field label="반복">
                <select className="field" value={v.repeat ?? ""} onChange={(e) => set({ repeat: e.target.value || null })}>
                  <option value="">안 함</option>
                  {REPEATS.map((r) => <option key={r}>{r}</option>)}
                </select>
              </Field>
            </div>
            {v.time && (
              <Field label="알림">
                <select className="field" value={v.alert ?? ""} onChange={(e) => set({ alert: e.target.value === "" ? null : Number(e.target.value) })}>
                  <option value="">기본값대로</option>
                  {ALERTS.map(([n, name]) => <option key={n} value={n}>{name}</option>)}
                </select>
              </Field>
            )}
            <QuietButton onClick={() => set({ due: null })}>날짜 없애기</QuietButton>
          </>
        ) : <QuietButton onClick={() => set({ due: today })}>오늘 날짜 넣기</QuietButton>}
        <PrimaryButton type="submit" disabled={!ready}>{busy ? "저장하는 중" : "저장"}</PrimaryButton>
      </form>
    </Sheet>
  );
}
