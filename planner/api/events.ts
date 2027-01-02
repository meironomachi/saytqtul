// 구글 캘린더. 볼 수 있는 캘린더를 전부 모은다
import { bodyOf, part, Problem, text, withGoogle, type Call } from "../server/google.js";

const API = "https://www.googleapis.com/calendar/v3";

type Cal = { id: string; summary?: string; summaryOverride?: string; accessRole: string; primary?: boolean };
type When = { date?: string; dateTime?: string };
type Item = { id: string; status?: string; eventType?: string; summary?: string; location?: string; description?: string; start?: When; end?: When; htmlLink?: string; recurringEventId?: string; attendees?: { self?: boolean; responseStatus?: string }[] };

async function pages<T>(call: Call, url: string, q: URLSearchParams): Promise<T[]> {
  const all: T[] = [];
  for (let i = 0; i < 10; i++) {
    const r = await call<{ items?: T[]; nextPageToken?: string }>(`${url}?${q}`);
    all.push(...(r.items ?? []));
    if (!r.nextPageToken) break;
    q.set("pageToken", r.nextPageToken);
  }
  return all;
}

export function GET(req: Request) {
  return withGoogle(req, async (call) => {
    const q = new URL(req.url, "http://x").searchParams;
    const from = Date.parse(q.get("from") ?? "");
    const to = Date.parse(q.get("to") ?? "");
    if (!(to > from) || to - from > 100 * 86400e3) throw new Problem(400, "bad");

    const cals = (await pages<Cal>(call, `${API}/users/me/calendarList`, new URLSearchParams({ maxResults: "250" }))).filter((c) => c.accessRole !== "freeBusyReader");
    const failed: string[] = [];
    const lists = await Promise.all(cals.map(async (c) => {
      try {
        const items = await pages<Item>(call, `${API}/calendars/${encodeURIComponent(c.id)}/events`, new URLSearchParams({
          singleEvents: "true", maxResults: "2500", timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(),
          fields: "nextPageToken,items(id,status,eventType,summary,location,description,start,end,htmlLink,recurringEventId,attendees(self,responseStatus))",
        }));
        return items
          .filter((x) => x.status !== "cancelled" && x.eventType !== "workingLocation" && x.start && x.end && !x.attendees?.some((a) => a.self && a.responseStatus === "declined"))
          .map((x) => ({ calendarId: c.id, id: x.id, title: x.summary ?? "", place: x.location ?? "", memo: x.description ?? "", start: x.start, end: x.end, link: x.htmlLink ?? "", repeats: !!x.recurringEventId, fixed: !!x.eventType && x.eventType !== "default" }));
      } catch (err) {
        // 하나가 안 되어도 나머지는 보여 준다. 전부 안 되면 아래에서 알린다
        failed.push(c.summaryOverride ?? c.summary ?? c.id);
        if (failed.length === cals.length) throw err;
        return [];
      }
    }));
    return {
      calendars: cals.map((c) => ({ id: c.id, name: c.primary ? "기본 캘린더" : (c.summaryOverride ?? c.summary ?? c.id), primary: !!c.primary, canEdit: c.accessRole === "owner" || c.accessRole === "writer" })),
      events: lists.flat(),
      failed,
    };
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
  return withGoogle(req, async (call) => {
    const b = await bodyOf(req);
    const f = fieldsOf(b);
    if (!f.summary || !f.start) throw new Problem(400, "bad");
    await call(`${API}/calendars/${part(b.calendarId)}/events`, { method: "POST", body: f });
  });
}

export function PATCH(req: Request) {
  return withGoogle(req, async (call) => {
    const b = await bodyOf(req);
    await call(`${API}/calendars/${part(b.calendarId)}/events/${part(b.id)}`, { method: "PATCH", body: fieldsOf(b) });
  });
}

export function DELETE(req: Request) {
  return withGoogle(req, async (call) => {
    const b = await bodyOf(req);
    await call(`${API}/calendars/${part(b.calendarId)}/events/${part(b.id)}`, { method: "DELETE" });
  });
}
