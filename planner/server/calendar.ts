// 구글 캘린더 읽기. 볼 수 있는 캘린더를 전부 모은다. 화면과 알림이 같이 쓴다
import type { Call } from "./google.js";

export const API = "https://www.googleapis.com/calendar/v3";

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

/** from부터 to까지(밀리초)에 걸친 일정. 거절한 일정은 뺀다 */
export async function readEvents(call: Call, from: number, to: number) {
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
}
