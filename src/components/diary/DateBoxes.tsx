import { useState } from "react";
import { ko } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function DiaryCalendar({ selected, month, written, onSelect }: { selected?: Date; month?: Date; written?: Date[]; onSelect: (d: Date) => void }) {
  return (
    <Calendar
      mode="single"
      locale={ko}
      weekStartsOn={1}
      selected={selected}
      {...(month ? { month, hideNavigation: true, showOutsideDays: false } : {})}
      {...(selected ? { defaultMonth: selected } : {})}
      onSelect={(d) => d && onSelect(d)}
      modifiers={{ written: written ?? [] }}
      modifiersClassNames={{ written: "[&_button]:underline [&_button]:decoration-primary [&_button]:decoration-2 [&_button]:underline-offset-4 [&_button]:font-bold" }}
      className="bg-transparent [--cell-size:2.6rem]"
    />
  );
}

/** □年 □月 □日 — 누르면 달력이 열린다. */
export function DateBoxes({ date, written, onSelect, small }: { date: Date; written?: Date[]; onSelect: (d: Date) => void; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = cn("flex items-center justify-center rounded-xl border border-line tabular-nums", small ? "h-9 min-w-11 px-2" : "h-11 min-w-12 px-3 text-lg");
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="flex cursor-pointer items-center gap-1.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" aria-label={`${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일, 날짜 고르기`}>
        <span className={box}>{date.getFullYear()}</span>年
        <span className={box}>{date.getMonth() + 1}</span>月
        <span className={box}>{date.getDate()}</span>日
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-1">
        <DiaryCalendar selected={date} written={written ?? []} onSelect={(d) => { setOpen(false); onSelect(d); }} />
      </PopoverContent>
    </Popover>
  );
}
