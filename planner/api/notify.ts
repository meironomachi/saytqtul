// 정해진 시간에 Vercel이 부르고(vercel.json의 crons), 1분마다 바깥의 시계가 부른다.
// 누가 부르든 아침 한 번, 저녁 한 번, 시각을 정한 할 일마다 한 번만 보내고 아무것도 알려 주지 않으므로 따로 잠그지 않는다.
import { callWith, env, json, originOf, tokenRequest, type Env } from "../server/google.js";
import { dayOf, digest, slotOf, withCall } from "../server/digest.js";
import { timed } from "../server/timed.js";
import { hasStore, load, redis, send, store } from "../server/push.js";

export async function GET(req: Request) {
  const e = env();
  if (!e || !hasStore()) return json({ ok: true });
  const now = Date.now();
  let ok = true;
  for (const work of [daily, timed]) { // 한쪽이 안 돼도 다른 쪽은 보낸다
    try { await work(e, now, originOf(req)); } catch (err) {
      console.error("notify", work.name, err instanceof Error ? err.message : "unknown");
      ok = false;
    }
  }
  return json({ ok }, ok ? 200 : 500);
}

/** 아침 10시와 저녁 6시의 알림 */
async function daily(e: Env, now: number, site: string) {
  const slot = slotOf(now);
  if (!slot) return;

  const mark = `planner:sent:${dayOf(now)}:${slot}`;
  let marked = false;
  try {
    const saved = await load(e);
    if (!saved || !e.emails.includes(saved.email)) return;
    // 먼저 표시한 쪽만 보낸다. 두 번 불려도 알림은 한 번
    marked = (await redis<string | null>("SET", mark, "1", "NX", "EX", "86400")) === "OK";
    if (!marked) return;

    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: saved.refresh }, e);
    if (t.error !== "invalid_grant" && (!t.ok || !t.access_token)) throw new Error("token");
    const message = t.access_token
      ? await digest(callWith(t.access_token), slot, now)
      : withCall(slot, "구글 연결이 끊겨서 일정을 못 불러왔어요. 눌러서 다시 로그인해 주세요.");

    const results = await Promise.all(saved.subs.map((s) => send(s, message, site, e)));
    if (results.includes("gone")) await store({ ...saved, subs: saved.subs.filter((_, i) => results[i] !== "gone") }, e);
    if (results.includes("failed") && !results.includes("ok")) throw new Error("push");
  } catch (err) {
    if (marked) await redis("DEL", mark).catch(() => {}); // 다시 불리면 보낼 수 있게
    throw err;
  }
}
