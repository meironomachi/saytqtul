// 알림 켜기, 끄기, 시험 삼아 보내기
import { bodyOf, originOf, Problem, text, withGoogle } from "../server/google.js";
import { readLead, saveLead, timedOn, touch } from "../server/timed.js";
import { hasStore, load, publicKey, send, store, storeNames, subOf } from "../server/push.js";

export function GET(req: Request) {
  return withGoogle(req, async (_call, _s, e) => ({ ready: hasStore(), names: hasStore() ? [] : storeNames(), publicKey: publicKey(e), timed: await timedOn(Date.now()), lead: await readLead().catch(() => null) }));
}

/** 이 기기를 적어 둔다. 앱을 열 때마다 불러서 구글 열쇠도 새것으로 바꾼다 */
export function POST(req: Request) {
  return withGoogle(req, async (_call, s, e) => {
    const b = await bodyOf(req);
    const sub = subOf(b.subscription);
    const others = ((await load(e))?.subs ?? []).filter((x) => x.endpoint !== sub.endpoint);
    await store({ email: s.email, refresh: s.refresh, subs: [...others, sub].slice(-5) }, e);
    await touch();
    if (b.test === true && (await send(sub, { title: "알림이 켜졌어요", body: "아침 10시와 저녁 6시에 일정을 알려 드릴게요." }, originOf(req), e)) !== "ok") throw new Problem(502, "push");
  });
}

/** 몇 분 전에 알릴지 */
export function PATCH(req: Request) {
  return withGoogle(req, async () => saveLead((await bodyOf(req)).lead));
}

export function DELETE(req: Request) {
  return withGoogle(req, async (_call, _s, e) => {
    const endpoint = text((await bodyOf(req)).endpoint, 2000);
    const saved = await load(e);
    if (saved) await store({ ...saved, subs: saved.subs.filter((x) => x.endpoint !== endpoint) }, e);
  });
}
