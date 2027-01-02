// 시각을 정한 할 일과 일정을 정해 둔 만큼 미리 알린다. 누군가 1분마다 /api/notify를 불러 주어야 한다.
// 매번 구글을 읽으면 너무 잦으므로, 다음에 울릴 시각만 적어 두고 그때와 15분마다만 읽는다. 이 사이트에서 바꾸면 바로 다시 읽는다.
import { createHash, randomUUID } from "node:crypto";
import { readEvents } from "./calendar.js";
import { dayOf } from "./digest.js";
import { callWith, Problem, tokenRequest, withGoogle, type Env } from "./google.js";
import { hasStore, load, redis, send, store } from "./push.js";
import { readSkips, skipKey } from "./skips.js";
import { readTodos } from "./tasks.js";

const TIMES = "planner:times";
const CHANGED = "planner:changed";
const LEAD = "planner:lead";
const AGAIN = 15 * 60e3; // 이만큼 지나면 구글을 다시 읽는다
const LATE = 15 * 60e3; // 늦게 불려도 이만큼은 받아 준다
type Times = { seen: string | null; until: number; at: number[] };

/** 몇 분 전에 알릴지. 0은 정각, null은 알리지 않음 */
export type Lead = { todo: number | null; event: number | null };
const CHOICES = [null, 0, 5, 10, 15, 30, 60, 120];
export async function readLead(): Promise<Lead> {
  const saved = hasStore() ? await redis<string | null>("GET", LEAD) : null;
  return saved ? (JSON.parse(saved) as Lead) : { todo: 0, event: 10 };
}
export async function saveLead(v: unknown) {
  const { todo, event } = (v ?? {}) as Record<string, unknown>;
  if (!CHOICES.includes(todo as never) || !CHOICES.includes(event as never)) throw new Problem(400, "bad");
  await redis("SET", LEAD, JSON.stringify({ todo, event }));
  await touch();
}
const inWords = (min: number) => (min <= 0 ? "지금" : [min >= 60 ? `${Math.floor(min / 60)}시간` : "", min % 60 ? `${min % 60}분` : ""].filter(Boolean).join(" ") + " 뒤");
const clockOf = (ms: number) => new Date(ms + 9 * 3600e3).toISOString().slice(11, 16);

/** 할 일이나 알림 기기가 바뀌었다고 적는다. 안 적혀도 15분 안에는 따라잡는다 */
export const touch = async () => { if (hasStore()) await redis("SET", CHANGED, randomUUID()).catch(() => {}); };

/** 바꾼 뒤에는 시각 알림도 새로 맞춘다 */
export const change = (req: Request, work: Parameters<typeof withGoogle>[1]) => withGoogle(req, async (...a) => { try { return await work(...a); } finally { await touch(); } });

async function plan(): Promise<{ times: Times | null; changed: string | null }> {
  const [times, changed] = await redis<(string | null)[]>("MGET", TIMES, CHANGED);
  return { times: times ? (JSON.parse(times) as Times) : null, changed };
}
/** 1분마다 부르는 쪽이 살아 있는지 */
export const timedOn = async (now: number) => hasStore() && ((await plan().catch(() => null))?.times?.until ?? 0) > now;

export async function timed(e: Env, now: number, site: string) {
  const { times, changed } = await plan();
  if (times && times.seen === changed && now < times.until && !times.at.some((t) => t <= now)) return;

  const later: number[] = [];
  let failed = false;
  const saved = await load(e);
  if (saved && e.emails.includes(saved.email)) {
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: saved.refresh }, e);
    if (t.error !== "invalid_grant" && (!t.ok || !t.access_token)) throw new Error("token");
    if (t.access_token) {
      const call = callWith(t.access_token);
      const lead = await readLead();
      const [{ todos }, skips, { events }] = await Promise.all([
        readTodos(call), readSkips(),
        lead.event === null ? { events: [] } : readEvents(call, now - LATE, now + lead.event * 60e3 + 2 * AGAIN),
      ]);
      const all = [
        ...todos.filter((x) => (x.alert ?? lead.todo ?? -1) >= 0 && !x.done && x.due && x.time && skips.get(skipKey(x)) !== dayOf(now))
          .map((x) => ({ key: skipKey(x), at: Date.parse(`${x.due}T${x.time}:00+09:00`), before: (x.alert ?? lead.todo)!, title: x.title, more: ["list" in x ? x.list : "", x.repeat] })),
        // 같은 일정이 여러 캘린더에 있으면 번호가 같아서 한 번만 울린다
        ...events.filter((x) => x.start?.dateTime)
          .map((x) => ({ key: `event/${x.id}`, at: Date.parse(x.start!.dateTime!), before: lead.event!, title: x.title || "(제목 없음)", more: [x.place] })),
      ];
      const gone = new Set<string>();
      for (const x of all) {
        const ring = x.at - x.before * 60e3;
        if (ring > now) { if (ring <= now + 2 * AGAIN) later.push(ring); continue; }
        if (x.at <= now - LATE) continue;
        // 먼저 표시한 쪽만 보낸다. 시각을 바꾸면 새로 울리고, 몇 분 전인지만 바꾸면 다시 울리지 않는다
        const mark = `planner:timed:${createHash("sha256").update(`${x.key} ${x.at}`).digest("base64url")}`;
        if ((await redis<string | null>("SET", mark, "1", "NX", "EX", "86400")) !== "OK") continue;
        const body = [inWords(Math.ceil((x.at - now) / 60e3 - 0.5)), clockOf(x.at), ...x.more].filter(Boolean).join(" · ");
        const results = await Promise.all(saved.subs.map((s) => send(s, { title: x.title, body }, site, e)));
        saved.subs.forEach((s, i) => { if (results[i] === "gone") gone.add(s.endpoint); });
        if (results.includes("failed") && !results.includes("ok")) { failed = true; await redis("DEL", mark); }
      }
      if (gone.size) await store({ ...saved, subs: saved.subs.filter((s) => !gone.has(s.endpoint)) }, e);
    }
  }
  if (failed) throw new Error("push"); // 적어 두지 않으면 다음 1분에 다시 해 본다
  await redis("SET", TIMES, JSON.stringify({ seen: changed, until: now + AGAIN, at: later } satisfies Times), "EX", "86400");
}
