/** 동그라미에 표시하는 하나 고르기(天氣·氣分). 다시 누르면 지워진다. */
export function CirclePicker<T extends string>({ label, options, value, onChange, readOnly }: { label: string; options: readonly { id: T; name: string }[]; value: T | null; onChange: (v: T | null) => void; readOnly?: boolean }) {
  return (
    <div className="rounded-2xl bg-panel px-4 py-3">
      <h2 className="text-sm">{label}</h2>
      <div role="group" aria-label={label} className="mt-1.5 flex flex-wrap gap-x-3">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            disabled={readOnly}
            aria-pressed={value === o.id}
            onClick={() => onChange(value === o.id ? null : o.id)}
            className="flex min-h-8 cursor-pointer items-center gap-1 text-sm aria-pressed:font-bold disabled:cursor-default"
          >
            <span aria-hidden className="flex size-3.5 items-center justify-center rounded-full border border-tab-3 bg-card">
              {value === o.id && <span className="size-2 rounded-full bg-primary" />}
            </span>
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
}
