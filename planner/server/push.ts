// 아이폰 알림 보내기. 알림을 켠 기기와 구글 열쇠를 암호화해서 저장 공간(Upstash Redis) 한 칸에 둔다.
import { createECDH, createHash } from "node:crypto";
import webpush from "web-push";
import { Problem, seal, unseal, type Env } from "./google.js";

export type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };
type Saved = { email: string; refresh: string; subs: Sub[] };
const KEY = "planner:notify";

/* ── 저장 공간 ── */

/** 연결할 때 이름 앞에 다른 글자(Prefix)를 붙였어도 주소와 열쇠의 짝을 찾는다 */
function storeEnv() {
  for (const [name, url] of Object.entries(process.env)) {
    if (!url?.startsWith("https://") || !/(KV_REST_API|UPSTASH_REDIS_REST)_URL$/.test(name)) continue;
    const token = process.env[name.replace(/URL$/, "TOKEN")];
    if (token) return { url, token };
  }
  return { url: undefined, token: undefined };
}
/** 저장 공간과 관련된 환경변수의 이름. 못 찾을 때 본인에게 보여 준다. 값은 내보내지 않는다 */
export const storeNames = () => Object.keys(process.env).filter((n) => /KV_|REDIS|UPSTASH/.test(n)).sort();
export const hasStore = () => { const s = storeEnv(); return !!(s.url && s.token); };

export async function redis<T>(...command: string[]): Promise<T> {
  const { url, token } = storeEnv();
  if (!url || !token) throw new Problem(503, "store");
  const res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(command) });
  if (!res.ok) { console.error("store", res.status); throw new Problem(502, "store"); }
  return ((await res.json()) as { result: T }).result;
}

export const load = async (e: Env) => unseal<Saved>((await redis<string | null>("GET", KEY)) ?? undefined, KEY, e.key);
/** 켠 기기가 하나도 없으면 구글 열쇠까지 통째로 지운다 */
export const store = (v: Saved, e: Env) => (v.subs.length ? redis("SET", KEY, seal(v, KEY, e.key)) : redis("DEL", KEY));

/* ── 보내기 ── */

/** 알림 서명에 쓰는 열쇠 한 쌍. SESSION_SECRET에서 만들어 내므로 따로 적어 둘 것이 없다 */
function vapid(e: Env) {
  const pair = createECDH("prime256v1");
  pair.setPrivateKey(createHash("sha256").update(e.key).update("vapid").digest());
  return { publicKey: pair.getPublicKey().toString("base64url"), privateKey: pair.getPrivateKey().toString("base64url").padStart(43, "A") };
}
export const publicKey = (e: Env) => vapid(e).publicKey;

/** 애플, 구글, 모질라, 윈도우의 알림 서버로만 보낸다 */
const HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export function subOf(v: unknown): Sub {
  const s = v as Sub | null;
  let url: URL | null = null;
  try { url = new URL(s!.endpoint); } catch { /* 아래에서 거른다 */ }
  if (url?.protocol !== "https:" || !HOSTS.test(url.hostname) || s!.endpoint.length > 2000 || typeof s!.keys?.p256dh !== "string" || typeof s!.keys.auth !== "string") throw new Problem(400, "bad");
  return { endpoint: s!.endpoint, keys: { p256dh: s!.keys.p256dh, auth: s!.keys.auth } };
}

/** 보낸 결과. gone이면 그 기기는 알림을 끈 것이다 */
export async function send(sub: Sub, message: { title: string; body: string }, site: string, e: Env): Promise<"ok" | "gone" | "failed"> {
  try {
    const r = webpush.generateRequestDetails(sub, JSON.stringify(message), { vapidDetails: { subject: site.replace(/^http:/, "https:"), ...vapid(e) }, TTL: 3 * 3600, urgency: "high" });
    const headers = Object.fromEntries(Object.entries(r.headers).filter(([k]) => k !== "Content-Length").map(([k, v]) => [k, String(v)])); // 길이는 fetch가 스스로 적는다
    const res = await fetch(r.endpoint, { method: "POST", headers, body: new Uint8Array(r.body) });
    if (res.ok) return "ok";
    console.error("push", res.status, (await res.text()).slice(0, 200));
    return res.status === 404 || res.status === 410 ? "gone" : "failed";
  } catch (err) {
    console.error("push", err instanceof Error ? err.message : "unknown");
    return "failed";
  }
}
