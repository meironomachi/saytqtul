// 구글 캘린더의 일정 읽기, 넣기, 고치기, 지우기
import { API, readEvents } from "../server/calendar.js";
import { bodyOf, part, Problem, text, withGoogle } from "../server/google.js";
import { change } from "../server/timed.js";

export function GET(req: Request) {
  return withGoogle(req, async (call) => {
    const q = new URL(req.url, "http://x").searchParams;
    const from = Date.parse(q.get("from") ?? "");
    const to = Date.parse(q.get("to") ?? "");
    if (!(to > from) || to - from > 100 * 86400e3) throw new Problem(400, "bad");

    return readEvents(call, from, to);
  });
}

/* 시각은 하루 종일이면 {date}, 아니면 {dateTime, timeZone}. 종류를 바꿀 때를 위해 안 쓰는 쪽은 비운다 */
function when(v: unknown) {
  const w = (v ?? {}) as Record<string, unknown>;
  if (typeof w.date === "string" && /^\d{4}-\d\d-\d\d$/.test(w.date)) return { date: w.date, dateTime: null, timeZone: null };
  if (typeof w.dateTime === "string" && !Number.isNaN(Date.parse(w.dateTime))) return { dateTime: w.dateTime, timeZone: text(w.timeZone, 64), date: null };
  throw new Problem(400, "bad");
}

function fieldsOf(b: Record<string, unknown>) {
  const str = (v: unknown, max: number) => { if (typeof v !== "string" || v.length > max) throw new Problem(400, "bad"); return v; };
  const out: Record<string, unknown> = {};
  if ("title" in b) out.summary = text(b.title, 300);
  if ("place" in b) out.location = str(b.place, 1000);
  if ("memo" in b) out.description = str(b.memo, 8000);
  if ("start" in b || "end" in b) { out.start = when(b.start); out.end = when(b.end); }
  return out;
}

export function POST(req: Request) {
  return change(req, async (call) => {
    const b = await bodyOf(req);
    const f = fieldsOf(b);
    if (!f.summary || !f.start) throw new Problem(400, "bad");
    await call(`${API}/calendars/${part(b.calendarId)}/events`, { method: "POST", body: f });
  });
}

export function PATCH(req: Request) {
  return change(req, async (call) => {
    const b = await bodyOf(req);
    await call(`${API}/calendars/${part(b.calendarId)}/events/${part(b.id)}`, { method: "PATCH", body: fieldsOf(b) });
  });
}

export function DELETE(req: Request) {
  return change(req, async (call) => {
    const b = await bodyOf(req);
    await call(`${API}/calendars/${part(b.calendarId)}/events/${part(b.id)}`, { method: "DELETE" });
  });
}
