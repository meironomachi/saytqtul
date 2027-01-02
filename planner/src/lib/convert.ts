// 구글 캘린더의 시각과 화면의 날짜·시각을 서로 바꾼다. 폰의 시간대를 따른다.
import { addDays, clock, keyOf, minutes, toDate } from "./dates";
import type { Calendar, PlanEvent } from "./types";

type When = { date?: string; dateTime?: string };
export type RawEvent = { calendarId: string; id: string; title: string; place: string; memo: string; start: When; end: When; link: string; repeats: boolean; fixed: boolean };

/** 메모에 든 꾸밈 표시(HTML)를 걷어 내고 글만 남긴다 */
function plain(memo: string) {
  if (!/<\/?[a-z][^>]*>/i.test(memo)) return memo;
  const html = memo.replace(/<br\s*\/?>|<\/(p|div|li|ul|ol)>/gi, "\n");
  return (new DOMParser().parseFromString(html, "text/html").body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

/** from부터 to까지(둘 다 포함)의 날에 걸린 줄만 만든다 */
export function rowsOf(raw: RawEvent, calendars: Calendar[], from: string, to: string): PlanEvent[] {
  const cal = calendars.find((c) => c.id === raw.calendarId);
  const base = {
    calendarId: raw.calendarId, eventId: raw.id, title: raw.title || "(제목 없음)", place: raw.place, memo: plain(raw.memo),
    calendar: cal?.name ?? "", repeats: raw.repeats, link: raw.link,
  };
  const rows: { day: string; start: string | null; end: string | null }[] = [];
  const clip = (first: string, last: string, at: (d: string) => { start: string | null; end: string | null }) => {
    for (let d = first < from ? from : first; d <= last && d <= to; d = addDays(d, 1)) rows.push({ day: d, ...at(d) });
  };
  let many: boolean;
  if (raw.start.date && raw.end.date) {
    const last = addDays(raw.end.date, -1); // 구글의 끝 날짜는 포함되지 않는 다음 날이다
    many = last > raw.start.date;
    clip(raw.start.date, last < raw.start.date ? raw.start.date : last, () => ({ start: null, end: null }));
  } else {
    const a = Date.parse(raw.start.dateTime ?? "");
    const b = Date.parse(raw.end.dateTime ?? "");
    if (Number.isNaN(a) || Number.isNaN(b)) return [];
    const first = keyOf(new Date(a));
    const last = keyOf(new Date(Math.max(a, b - 1))); // 자정에 끝나면 전날까지로 본다
    many = last > first || (b > a && clock(b) === "00:00");
    clip(first, last, (d) => {
      const start = d === first ? clock(a) : "00:00";
      const end = d === last ? (clock(b) === "00:00" && b > a ? "24:00" : clock(b)) : "24:00";
      if (start === "00:00" && end === "24:00") return { start: null, end: null };
      return { start, end: b === a ? null : end };
    });
  }
  const locked = !cal?.canEdit || raw.fixed || many;
  return rows.map((r) => ({ ...base, ...r, locked, id: `${raw.calendarId}/${raw.id}/${r.day}` }));
}

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const at = (day: string, hm: string) => { const d = toDate(day); d.setMinutes(minutes(hm)); return { dateTime: d.toISOString(), timeZone: zone() }; };

function times(e: PlanEvent) {
  if (!e.start) return { start: { date: e.day }, end: { date: addDays(e.day, 1) } };
  const start = at(e.day, e.start);
  // 끝을 비우면 한 시간으로
  const end = e.end ? at(e.day, e.end) : { ...start, dateTime: new Date(Date.parse(start.dateTime) + 3600e3).toISOString() };
  return { start, end };
}

/** 새 일정이면 전부, 고치는 것이면 바뀐 것만 */
export function changesOf(e: PlanEvent, before: PlanEvent) {
  const fresh = !e.id;
  return {
    ...(fresh || e.title !== before.title ? { title: e.title } : {}),
    ...(fresh || e.place !== before.place ? { place: e.place } : {}),
    ...(fresh || e.memo !== before.memo ? { memo: e.memo } : {}),
    ...(fresh || e.day !== before.day || e.start !== before.start || e.end !== before.end ? times(e) : {}),
  };
}
