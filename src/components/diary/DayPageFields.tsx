import { Chip, lineInput } from "@/components/diary/Book";
import { sleepHours, type DayPage } from "@/lib/diary";
import { cn } from "@/lib/utils";

type Props = { page: DayPage; onChange: (p: DayPage) => void; readOnly: boolean };

export function SleepBox({ page, onChange, readOnly }: Props) {
  const total = sleepHours(page);
  const field = (key: "sleepStart" | "sleepEnd", label: string) => (
    <input
      type="number" inputMode="decimal" min={0} max={24} step={0.5}
      aria-label={label}
      readOnly={readOnly}
      value={page[key] ?? ""}
      onChange={(e) => {
        const n = e.target.valueAsNumber;
        onChange({ ...page, [key]: Number.isNaN(n) ? null : Math.min(24, Math.max(0, n)) });
      }}
      className="w-10 border-b border-line bg-transparent text-center tabular-nums outline-none [appearance:textfield] focus:border-primary [&::-webkit-inner-spin-button]:appearance-none"
    />
  );
  return (
    <div className="rounded-2xl bg-panel px-4 py-3">
      <h2 className="text-sm">睡眠</h2>
      <p className="mt-1.5 flex min-h-8 flex-wrap items-center gap-1 text-sm">
        {field("sleepStart", "잠든 시각")}時 ~ {field("sleepEnd", "일어난 시각")}時
        <span>(總 <span className="inline-block min-w-5 text-center font-bold tabular-nums">{total ?? "__"}</span>時間)</span>
      </p>
    </div>
  );
}

export function GratitudeBox({ page, onChange, readOnly }: Props) {
  return (
    <div className="rounded-2xl bg-panel p-5">
      <h2 className="font-bold">感謝한 일 3가지</h2>
      <ol className="mt-2 space-y-2">
        {page.gratitude.map((g, i) => (
          <li key={i} className="flex items-end gap-2">
            <span className="w-5 text-sm tabular-nums">{i + 1}.</span>
            <input aria-label={`감사한 일 ${i + 1}`} readOnly={readOnly} value={g} onChange={(e) => onChange({ ...page, gratitude: page.gratitude.map((x, j) => (j === i ? e.target.value : x)) })} className={lineInput} />
          </li>
        ))}
      </ol>
    </div>
  );
}

export function TodoMemoBox({ page, onChange, readOnly }: Props) {
  const setTodo = (i: number, patch: Partial<DayPage["todos"][number]>) => onChange({ ...page, todos: page.todos.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  return (
    <div className="flex flex-col rounded-2xl bg-panel p-5">
      <h2 className="font-bold">오늘 꼭 할 일</h2>
      <ul className="mt-2 space-y-1">
        {page.todos.map((t, i) => (
          <li key={i} className="flex items-center gap-2">
            <input type="checkbox" aria-label={`할 일 ${i + 1} 완료`} disabled={readOnly} checked={t.done} onChange={(e) => setTodo(i, { done: e.target.checked })} className="size-4 shrink-0 accent-primary" />
            <input aria-label={`할 일 ${i + 1}`} readOnly={readOnly} value={t.text} onChange={(e) => setTodo(i, { text: e.target.value })} className={cn(lineInput, t.done && "text-muted-foreground line-through")} />
          </li>
        ))}
      </ul>
      <label htmlFor="day-memo" className="mt-6 font-bold">메모</label>
      <textarea id="day-memo" readOnly={readOnly} value={page.memo} onChange={(e) => onChange({ ...page, memo: e.target.value })} className="lined mt-1 min-h-64 w-full flex-1 resize-none bg-transparent px-1 outline-none [field-sizing:content]" />
    </div>
  );
}

export function OneLine({ value, onChange, readOnly }: { value: string; onChange: (v: string) => void; readOnly: boolean }) {
  return (
    <div className="flex items-end gap-4">
      <Chip htmlFor="one-line">오늘의 한 줄</Chip>
      <input id="one-line" readOnly={readOnly} value={value} onChange={(e) => onChange(e.target.value)} className={lineInput} />
    </div>
  );
}
