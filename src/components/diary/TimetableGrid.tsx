import { useEffect, useRef, useState } from "react";
import { LabelManager } from "@/components/diary/LabelManager";
import { Button } from "@/components/ui/button";
import { lineInput } from "@/components/diary/Book";
import { cn } from "@/lib/utils";
import { Eraser } from "lucide-react";
import { HOURS, inkOn, minutesByLabel, noteCell, paintRange, setTimeNote, slotIndex, SLOTS_PER_HOUR, slotTime, timeBlocks, trimTimeNotes, type Label, type TimeNote, type Timetable } from "@/lib/diary";

export function TimetableGrid({ labels, value, notes, onChange, readOnly }: { labels: Label[]; value: Timetable; notes: TimeNote[]; onChange?: (t: Timetable, notes: TimeNote[]) => void; readOnly?: boolean }) {
  const acts = labels.filter((l) => l.kind === "activity");
  const byId = new Map(labels.map((l) => [l.id, l]));
  const [brush, setBrush] = useState<string | null>(null);
  const painting = useRef<string | null | undefined>(undefined);
  const lastSlot = useRef<number | null>(null);
  const current = useRef(value);
  current.current = value;
  const currentNotes = useRef(notes);
  currentNotes.current = notes;

  useEffect(() => {
    if (brush === null && acts[0]) setBrush(acts[0].id);
  }, [acts.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const up = () => { painting.current = undefined; lastSlot.current = null; };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, []);

  function paint(from: number, to: number, labelId: string | null) {
    const next = paintRange(current.current, from, to, labelId);
    currentNotes.current = trimTimeNotes(currentNotes.current, current.current, next);
    current.current = next;
    onChange?.(next, currentNotes.current);
  }

  function apply(slot: number) {
    if (painting.current === undefined) return;
    paint(lastSlot.current ?? slot, slot, painting.current);
    lastSlot.current = slot;
  }

  const totals = minutesByLabel(value);
  const blocks = timeBlocks(value, notes).filter((b) => byId.has(b.labelId));
  const written = blocks.filter((b) => b.text.trim()).map((b) => ({ ...b, ...noteCell(b) }));

  return (
    <div className="space-y-3">
      {!readOnly && <div className="flex justify-end"><LabelManager kind="activity" buttonLabel="한 일 태그 관리" title="한 일 태그 관리" /></div>}
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          {acts.length === 0 && <p className="text-sm text-muted-foreground">'한 일 태그 관리'에서 태그를 만들어 보세요.</p>}
          {acts.map((l) => (
            <Button
              key={l.id}
              type="button"
              onClick={() => setBrush(l.id)}
              variant="outline"
              size="sm"
              aria-pressed={brush === l.id}
              className={brush === l.id ? "ring-1 ring-primary" : ""}
              style={brush === l.id ? { borderColor: l.color, boxShadow: `0 0 0 1px ${l.color}` } : undefined}
            >
              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: l.color }} />
              {l.name}
            </Button>
          ))}
          <Button type="button" variant="outline" size="sm" aria-pressed={brush === null} onClick={() => setBrush(null)} className={brush === null ? "ring-1 ring-foreground" : ""}><Eraser className="size-4" />지우개</Button>
        </div>
      )}
      <div className="grid select-none gap-x-6 gap-y-5 sm:grid-cols-2" onPointerMove={(e) => {
          if (readOnly || painting.current === undefined) return;
          const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
          const slot = el?.dataset['slot'];
          if (slot !== undefined && lastSlot.current !== Number(slot)) apply(Number(slot));
        }}>
        {[HOURS.slice(0, 12), HOURS.slice(12)].map((half) => (
          <div key={half[0]}>
            <div aria-hidden className="ml-8 grid grid-cols-6 pb-1 text-center text-[11px] tabular-nums text-muted-foreground">
              {Array.from({ length: SLOTS_PER_HOUR }, (_, p) => <span key={p}>{p * 10}</span>)}
            </div>
            {half.map((h, row) => (
              <div key={h} className="flex items-center">
                <span className="w-8 shrink-0 pr-2 text-right text-xs tabular-nums text-muted-foreground">{String(h % 24).padStart(2, "0")}</span>
                <div className={cn("relative grid flex-1 grid-cols-6 border-l border-line/70 bg-card", row === 0 && "border-t border-t-line", !readOnly && "touch-none")}>
                  {Array.from({ length: SLOTS_PER_HOUR }, (_, p) => {
                    const s = slotIndex(h, p);
                    const l = value[s] ? byId.get(value[s]) : undefined;
                    const name = `${h % 24}시 ${p * 10}분${l ? ` ${l.name}` : ""}`;
                    const cell = cn("h-7 min-w-0 border-b border-r border-line/70", row % 3 === 2 && "border-b-line");
                    const color = l ? { backgroundColor: l.color } : undefined;
                    if (readOnly) return <span key={p} title={l ? name : undefined} className={cell} style={color} />;
                    return (
                      <button
                        key={p}
                        data-slot={s}
                        type="button"
                        aria-label={name}
                        className={cn(cell, "cursor-pointer hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring")}
                        style={color}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                          painting.current = value[s] === brush ? null : brush;
                          lastSlot.current = s;
                          apply(s);
                        }}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter" && e.key !== " ") return;
                          e.preventDefault();
                          paint(s, s, value[s] === brush ? null : brush);
                        }}
                      />
                    );
                  })}
                  {written.filter((b) => HOURS[b.row] === h).map((b) => (
                    <span
                      key={b.from}
                      className="pointer-events-none absolute inset-y-0 truncate px-1 text-xs leading-7"
                      style={{ left: `${b.start / SLOTS_PER_HOUR * 100}%`, width: `${b.length / SLOTS_PER_HOUR * 100}%`, color: inkOn(byId.get(b.labelId)?.color ?? "#ffffff") }}
                    >
                      {b.text}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      {!readOnly && blocks.length > 0 && (
        <section>
          <h3 className="text-sm font-bold">색칠한 시간에 메모</h3>
          <ul className="mt-1 grid gap-x-6 sm:grid-cols-2">
            {blocks.map((b) => {
              const time = `${slotTime(b.from)}–${slotTime(b.to + 1)}`;
              return (
                <li key={b.from} className="flex items-center gap-2 text-sm">
                  <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: byId.get(b.labelId)?.color }} />
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{time}</span>
                  <input
                    aria-label={`${time} ${byId.get(b.labelId)?.name} 메모`}
                    placeholder={byId.get(b.labelId)?.name}
                    maxLength={20}
                    value={b.text}
                    onChange={(e) => onChange?.(value, setTimeNote(notes, b, e.target.value))}
                    className={cn(lineInput, "text-sm")}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {Object.keys(totals).length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {Object.entries(totals).map(([id, min]) => {
            const l = byId.get(id);
            if (!l) return null;
            return (
              <li key={id} className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: l.color }} />
                {l.name} {Math.floor(min / 60) ? `${Math.floor(min / 60)}시간 ` : ""}{min % 60 ? `${min % 60}분` : ""}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
