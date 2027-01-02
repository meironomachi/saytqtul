// 정해진 시간에 Vercel이 부른다(vercel.json의 crons).
// 누가 부르든 아침 한 번, 저녁 한 번만 보내고 아무것도 알려 주지 않으므로 따로 잠그지 않는다.
import { callWith, env, json, originOf, tokenRequest } from "../server/google.js";
import { dayOf, digest, slotOf } from "../server/digest.js";
import { hasStore, load, redis, send, store } from "../server/push.js";

export async function GET(req: Request) {
  const done = () => json({ ok: true });
  const e = env();
  const now = Date.now();
  const slot = slotOf(now);
  if (!e || !slot || !hasStore()) return done();

  const mark = `planner:sent:${dayOf(now)}:${slot}`;
  let marked = false;
  try {
    const saved = await load(e);
    if (!saved || !e.emails.includes(saved.email)) return done();
    // 먼저 표시한 쪽만 보낸다. 두 번 불려도 알림은 한 번
    marked = (await redis<string | null>("SET", mark, "1", "NX", "EX", "86400")) === "OK";
    if (!marked) return done();

    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: saved.refresh }, e);
    if (t.error !== "invalid_grant" && (!t.ok || !t.access_token)) throw new Error("token");
    const message = t.access_token
      ? await digest(callWith(t.access_token), slot, now)
      : { title: "다시 로그인해 주세요", body: "구글 연결이 끊겨서 일정을 못 불러왔어요. 눌러서 로그인해 주세요." };

    const results = await Promise.all(saved.subs.map((s) => send(s, message, originOf(req), e)));
    if (results.includes("gone")) await store({ ...saved, subs: saved.subs.filter((_, i) => results[i] !== "gone") }, e);
    if (results.includes("failed") && !results.includes("ok")) throw new Error("push");
  } catch (err) {
    console.error("notify", err instanceof Error ? err.message : "unknown");
    if (marked) await redis("DEL", mark).catch(() => {}); // 다시 불리면 보낼 수 있게
    return json({ ok: false }, 500);
  }
  return done();
}
