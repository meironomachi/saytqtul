"use client";
// 일정 한 줄, '지금' 선, 크게 보기, 넣기·고치기 시트
import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import type { Calendar, PlanEvent } from "@/lib/types";
import { longDate, minutes, span } from "@/lib/dates";
import { Icon } from "./Icon";
import { Field, Popup, PrimaryButton, QuietButton, Sheet, SmallButton } from "./ui";

/** 점 색은 두 묶음까지만: 이름에 "개인"이 든 캘린더는 금색, 나머지는 글자색. 어느 캘린더인지는 이름으로 보여 준다 */
const dotOf = (calendar: string) => (calendar.includes("개인") ? "var(--second)" : "var(--ink)");
export const lengthOf = (e: PlanEvent) => (e.start && e.end ? span(Math.max(0, minutes(e.end) - minutes(e.start))) : "");

/**
 * 일정 한 줄. 왼쪽에 시각과 점, 오른쪽에 제목과 장소.
 * 접힌 줄에는 제목과 장소까지만. 메모와 단추는 눌러서 펼쳤을 때만 보인다.
 */
export function EventRow({ e, past, order = 0, onEdit, onDelete }: { e: PlanEvent; past?: boolean; order?: number; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const [big, setBig] = useState<DOMRect | null>(null);
  const sub = [e.place, lengthOf(e)].filter(Boolean).join(" · ");
  const lines = e.memo.split("\n").filter(Boolean);
  return (
    <div className="rise flex gap-2 p-1" style={{ "--d": `${60 + Math.min(order, 8) * 40}ms` } as CSSProperties}>
      <div className="w-12 shrink-0 pt-4 text-right">
        <span className={`block leading-6 ${e.start ? "text-[16px] font-bold" : "text-[13px] font-medium tracking-normal"} ${past ? "text-[var(--sub)]" : ""}`}>{e.start ?? "하루"}</span>
        <i aria-hidden="true" className="ml-auto mt-1 block h-2 w-2 rounded-full" style={{ background: past ? "var(--rail)" : dotOf(e.calendar) }} />
      </div>
      <div className={`lrow min-w-0 flex-1 ${open ? "lrow-open" : ""}`}>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-3 px-3 py-4 text-left">
          <span className="min-w-0 flex-1">
            <span className={`t-row block ${past ? "text-[var(--sub)]" : ""}`}>{e.title}</span>
            {sub && <span className="mt-1 block truncate text-[14px] text-[var(--sub)]">{sub}</span>}
          </span>
          <Icon name={open ? "up" : "down"} size={16} className="shrink-0 text-[var(--sub)]" />
        </button>
        {open && (
          <div className="expand flex flex-col gap-3 px-3 pb-3">
            {lines.length > 0 && <Lines lines={lines} />}
            <div className="flex flex-wrap gap-2">
              <SmallButton icon="open" onClick={(x) => setBig(x.currentTarget.getBoundingClientRect())}>크게 보기</SmallButton>
              {!e.locked && <SmallButton icon="edit" onClick={onEdit}>고치기</SmallButton>}
              {!e.locked && <SmallButton icon="trash" onClick={onDelete}>지우기</SmallButton>}
            </div>
          </div>
        )}
      </div>
      <EventPopup e={e} from={big} open={big !== null} onClose={() => setBig(null)} onEdit={() => { setBig(null); onEdit(); }} />
    </div>
  );
}

function Lines({ lines }: { lines: string[] }) {
  return (
    <ul className="flex flex-col gap-2 text-[14px] leading-snug text-[var(--sub)]">
      {lines.map((l) => (
        <li key={l} className="flex gap-2"><i aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-current opacity-60" />{l}</li>
      ))}
    </ul>
  );
}

/** 지난 일정과 다가올 일정 사이에 긋는 선. 오늘 목록에만 */
export function NowLine({ time }: { time: string }) {
  return (
    <div className="now-line flex items-center gap-2 px-3 py-2">
      <i aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--ink)]" />
      <i aria-hidden="true" className="h-px flex-1 bg-[var(--ink)] opacity-40" />
      <span className="text-[12px] font-bold tracking-normal">지금 · {time}</span>
    </div>
  );
}

/** 팝업 안의 네모 칸: 작은 이름표 + 값 */
export function InfoCell({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`rounded-[var(--r-inner)] border border-[var(--face-edge)] bg-[var(--face)] p-4 ${wide ? "col-span-2" : ""}`}>
      <p className="meta">{label}</p>
      <div className="mt-2 text-[16px] font-bold leading-snug">{children}</div>
    </div>
  );
}

function EventPopup({ e, open, from, onClose, onEdit }: { e: PlanEvent; open: boolean; from: DOMRect | null; onClose: () => void; onEdit: () => void }) {
  return (
    <Popup open={open} onClose={onClose} title={e.title} from={from}>
      <p className="eyebrow flex items-center gap-2"><i aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: dotOf(e.calendar) }} />{e.calendar}</p>
      <h2 className="mt-3 text-[36px] font-black leading-[1.08] tracking-[-0.06em]">{e.title}</h2>
      <p className="mt-3 text-[14px] text-[var(--sub)]">{longDate(e.day)}</p>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <InfoCell label="시작"><span className="num-lg">{e.start ?? "하루 종일"}</span></InfoCell>
        {e.end && <InfoCell label="끝"><span className="num-lg">{e.end}</span></InfoCell>}
        {lengthOf(e) && <InfoCell label="걸리는 시간">{lengthOf(e)}</InfoCell>}
        {e.place && <InfoCell label="장소">{e.place}</InfoCell>}
        {e.memo && <InfoCell label="메모" wide><span className="whitespace-pre-line font-normal">{e.memo}</span></InfoCell>}
      </div>
      <div className="mt-6 flex flex-col gap-2">
        {!e.locked && <QuietButton icon="edit" onClick={onEdit}>고치기</QuietButton>}
        {e.link && <a href={e.link} target="_blank" rel="noreferrer" className="key press flex h-12 w-full items-center justify-center gap-2 text-[16px] font-medium"><Icon name="open" />구글 캘린더에서 열기</a>}
      </div>
    </Popup>
  );
}

/** 넣기와 고치기에 같이 쓰는 시트. e.id가 비어 있으면 새 일정 */
export function EventSheet({ e, calendars, busy, onClose, onSave, onDelete }: { e: PlanEvent; calendars: Calendar[]; busy: boolean; onClose: () => void; onSave: (e: PlanEvent) => void; onDelete: () => void }) {
  const [v, setV] = useState(e);
  const set = (k: keyof PlanEvent, value: string | null) => setV((c) => ({ ...c, [k]: value }));
  const wrong = !!(v.start && v.end && v.end <= v.start);
  function submit(ev: FormEvent) {
    ev.preventDefault();
    if (v.title.trim() && !wrong && !busy) onSave({ ...v, title: v.title.trim(), end: v.start ? v.end : null });
  }
  return (
    <Sheet open onClose={onClose} title={e.id ? "일정 고치기" : "일정 넣기"}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="제목"><input className="field" value={v.title} onChange={(x) => set("title", x.target.value)} placeholder="무엇을 하나요?" maxLength={80} required /></Field>
        <Field label="날짜"><input className="field" type="date" value={v.day} onChange={(x) => x.target.value && set("day", x.target.value)} required /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="시작"><input className="field" type="time" value={v.start ?? ""} onChange={(x) => set("start", x.target.value || null)} /></Field>
          <Field label="끝"><input className="field" type="time" value={v.end ?? ""} onChange={(x) => set("end", x.target.value || null)} /></Field>
        </div>
        {wrong && <p role="alert" className="text-[13px] tracking-normal text-[var(--bad-ink)]">끝나는 시각이 시작보다 빨라요.</p>}
        <Field label="장소"><input className="field" value={v.place} onChange={(x) => set("place", x.target.value)} maxLength={80} /></Field>
        {e.id ? <p className="meta">{e.calendar} 캘린더{e.repeats ? " · 반복 일정이라 이날 것만 바뀌어요" : ""}</p> : (
          <Field label="캘린더">
            <select className="field" value={v.calendarId} onChange={(x) => set("calendarId", x.target.value)}>
              {calendars.filter((c) => c.canEdit).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="메모"><textarea className="field" rows={2} value={v.memo} onChange={(x) => set("memo", x.target.value)} /></Field>
        <PrimaryButton type="submit" disabled={!v.title.trim() || wrong || busy}>{busy ? "저장하는 중" : "저장"}</PrimaryButton>
        {e.id && <QuietButton icon="trash" danger onClick={onDelete}>이 일정 지우기</QuietButton>}
      </form>
    </Sheet>
  );
}
