"use client";
// 날짜 고르기 두 가지: 한 주 줄, 한 달 달력. 고른 칸은 주황 알약이 미끄러져 간다.
import type { CSSProperties } from "react";
import { addDays, addMonths, dayNo, longDate, monthGrid, monthName, weekOf, weekday } from "@/lib/dates";
import { Icon, type IconName } from "./Icon";

type Props = { day: string; today: string; onDay: (d: string) => void; countOf: (d: string) => number };

/** 일정 수는 숫자 대신 점으로: 하나면 한 점, 넷부터 두 점 */
function Dots({ n }: { n: number }) {
  return (
    <span aria-hidden="true" className="flex h-1 gap-1">
      {n > 0 && <i className="h-1 w-1 rounded-full bg-current opacity-70" />}
      {n > 3 && <i className="h-1 w-1 rounded-full bg-current opacity-70" />}
    </span>
  );
}

const arrow = (icon: IconName, label: string, onClick: () => void) => (
  <button type="button" onClick={onClick} aria-label={label} className="press flex h-11 w-11 items-center justify-center rounded-lg text-[var(--sub)]">
    <Icon name={icon} size={18} />
  </button>
);

function Head({ title, back, next, backLabel, nextLabel, toToday }: { title: string; back: () => void; next: () => void; backLabel: string; nextLabel: string; toToday?: () => void }) {
  return (
    <div className="flex h-11 items-center pl-3">
      <span className="text-[16px] font-bold tracking-[-0.03em]">{title}</span>
      {toToday && <button type="button" onClick={toToday} className="press ml-1 h-11 px-3 text-[13px] font-medium tracking-normal text-[var(--sub)]">오늘로</button>}
      <span className="ml-auto flex">{arrow("left", backLabel, back)}{arrow("right", nextLabel, next)}</span>
    </div>
  );
}

const tone = (sel: boolean, isToday: boolean) => ({ color: sel ? "#fff" : isToday ? "var(--ink)" : "var(--sub)", fontWeight: sel || isToday ? 800 : 500 });

export function WeekStrip({ day, today, onDay, countOf }: Props) {
  const week = weekOf(day);
  return (
    <div>
      <Head title={monthName(day)} back={() => onDay(addDays(day, -7))} next={() => onDay(addDays(day, 7))} backLabel="지난주" nextLabel="다음 주" toToday={day === today ? undefined : () => onDay(today)} />
      <div role="tablist" aria-label="날짜" className="day-grid mt-1" style={{ "--cell": "64px", "--x": week.indexOf(day), "--y": 0 } as CSSProperties}>
        <span aria-hidden="true" className="day-pill" />
        {week.map((d) => (
          <button key={d} type="button" role="tab" aria-selected={d === day} aria-label={`${longDate(d)}, 일정 ${countOf(d)}개${d === today ? ", 오늘" : ""}`} onClick={() => onDay(d)} className="press relative flex h-16 flex-col items-center justify-center gap-1 rounded-xl" style={tone(d === day, d === today)}>
            <span className="text-[11px] tracking-normal">{weekday(d)}</span>
            <span className="text-[20px] leading-none">{dayNo(d)}</span>
            <Dots n={countOf(d)} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function MonthGrid({ day, today, onDay, countOf }: Props) {
  const grid = monthGrid(day);
  const i = grid.indexOf(day);
  return (
    <div>
      <Head title={monthName(day)} back={() => onDay(addMonths(day, -1))} next={() => onDay(addMonths(day, 1))} backLabel="지난달" nextLabel="다음 달" toToday={day === today ? undefined : () => onDay(today)} />
      <div aria-hidden="true" className="day-grid">
        {grid.slice(0, 7).map((d) => <span key={d} className="flex h-8 items-center justify-center text-[11px] tracking-normal text-[var(--sub)]">{weekday(d)}</span>)}
      </div>
      <div className="day-grid" style={{ "--cell": "48px", "--x": i % 7, "--y": Math.floor(i / 7) } as CSSProperties}>
        <span aria-hidden="true" className="day-pill" />
        {grid.map((d) => (
          <button key={d} type="button" aria-pressed={d === day} aria-label={`${longDate(d)}, 일정 ${countOf(d)}개${d === today ? ", 오늘" : ""}`} onClick={() => onDay(d)} className={`press relative flex h-12 flex-col items-center justify-center gap-1 rounded-xl ${d.slice(0, 7) === day.slice(0, 7) ? "" : "opacity-40"}`} style={tone(d === day, d === today)}>
            <span className="text-[16px] leading-none">{dayNo(d)}</span>
            <Dots n={countOf(d)} />
          </button>
        ))}
      </div>
    </div>
  );
}
