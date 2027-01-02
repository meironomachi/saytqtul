// 알림에 적을 글. 시각은 한국 시간으로 본다
import { readEvents } from "./calendar.js";
import type { Call } from "./google.js";
import { readTodos } from "./tasks.js";

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const korea = (ms: number) => new Date(ms + 9 * HOUR).toISOString(); // 앞 10자가 날짜, 11~16자가 시각
export const dayOf = (ms: number) => korea(ms).slice(0, 10);

export type Slot = "morning" | "evening";
/** 아침 10시대, 저녁 6시대만 보낸다. 늦게 불려도 한 시간은 더 받아 준다 */
export function slotOf(ms: number): Slot | null {
  const h = Number(korea(ms).slice(11, 13));
  return h === 10 || h === 11 ? "morning" : h === 18 || h === 19 ? "evening" : null;
}

const MOST = 6;
const listed = (lines: string[]) => (lines.length > MOST ? [...lines.slice(0, MOST), `그 밖에 ${lines.length - MOST}개`] : lines);

export async function digest(call: Call, slot: Slot, now: number) {
  const today = dayOf(now);
  const tomorrow = dayOf(now + DAY);
  const start = Date.parse(`${today}T00:00:00+09:00`);
  const [{ events, failed }, { todos }] = await Promise.all([readEvents(call, start, start + 2 * DAY), readTodos(call)]);

  const linesOf = (day: string, after = 0) => {
    const from = Date.parse(`${day}T00:00:00+09:00`);
    return events
      .flatMap((e) => {
        const title = e.title || "(제목 없음)";
        if (e.start?.date) return e.start.date <= day && day < (e.end?.date ?? "") && !after ? [{ at: 0, line: `하루 ${title}` }] : [];
        const a = Date.parse(e.start?.dateTime ?? "");
        const b = Date.parse(e.end?.dateTime ?? "");
        if (!(a < from + DAY && (b > from || a >= from)) || Math.max(a, b) < after) return [];
        return [{ at: a, line: `${a < from ? "어제부터" : korea(a).slice(11, 16)} ${title}` }];
      })
      .sort((x, y) => x.at - y.at)
      .map((x) => x.line);
  };
  const due = todos
    .filter((t) => !t.done && t.due && t.due <= tomorrow)
    .sort((a, b) => a.due!.localeCompare(b.due!))
    .map((t) => `${t.due! < today ? "지난 마감" : t.due === today ? "오늘 마감" : "내일 마감"} ${t.title}`);
  const note = failed.length ? [`${failed.join(", ")} 캘린더는 못 불러왔어요`] : [];

  if (slot === "morning") {
    const list = linesOf(today);
    return { title: list.length ? `오늘은 일정 ${list.length}개` : "오늘은 일정이 없어요", body: [...listed(list), ...listed(due), ...note].join("\n") || "편안한 하루 보내세요." };
  }
  const left = linesOf(today, now);
  const next = linesOf(tomorrow);
  return {
    title: next.length ? `내일은 일정 ${next.length}개` : "내일은 일정이 없어요",
    body: [...(left.length ? ["오늘 남은 일정", ...listed(left)] : []), ...(next.length ? [...(left.length ? ["내일"] : []), ...listed(next)] : []), ...listed(due), ...note].join("\n") || "편안한 저녁 보내세요.",
  };
}
