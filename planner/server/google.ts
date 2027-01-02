// 서버 공용: 암호화한 쿠키, 구글 로그인, 구글 API 부르기.
// 데이터베이스는 없다. 구글 열쇠(토큰)는 암호화해서 본인 브라우저의 쿠키에만 둔다.
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const SCOPES = [
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/tasks",
];
const SESSION = "__Host-session";
const LOGIN = "__Host-login";
const GATE = "__Host-gate";
const HALF_YEAR = 60 * 60 * 24 * 180;

export type Session = { email: string; refresh: string; access: string; until: number };
export type LoginTry = { state: string; verifier: string; until: number };
export type Env = { id: string; secret: string; key: Buffer; emails: string[]; password: string };

/** 환경변수가 하나라도 비었으면 null. 그러면 아무도 들어올 수 없다 */
export function env(): Env | null {
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, SESSION_SECRET: raw, ALLOWED_EMAIL, SITE_PASSWORD: password } = process.env;
  const emails = (ALLOWED_EMAIL ?? "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean);
  if (!id || !secret || !raw || raw.length < 32 || !emails.length || !password || password.length < 8) return null;
  return { id, secret, key: createHash("sha256").update(raw).digest(), emails, password };
}

/** 비었거나 너무 짧은 환경변수의 이름. 값은 절대 내보내지 않는다 */
export function missing() {
  const least: Record<string, number> = { GOOGLE_CLIENT_ID: 1, GOOGLE_CLIENT_SECRET: 1, SESSION_SECRET: 32, SITE_PASSWORD: 8, ALLOWED_EMAIL: 1 };
  return Object.keys(least).filter((k) => (process.env[k] ?? "").trim().length < least[k]);
}

/* ── 쿠키 ── */

export function seal(value: unknown, name: string, key: Buffer) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(name));
  const body = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

export function unseal<T>(text: string | undefined, name: string, key: Buffer): T | null {
  if (!text) return null;
  try {
    const b = Buffer.from(text, "base64url");
    const d = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(name));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8")) as T;
  } catch {
    return null; // 고친 쿠키이거나 SESSION_SECRET이 바뀌었다
  }
}

const cookieOf = (req: Request, name: string) =>
  req.headers.get("cookie")?.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
const setCookie = (name: string, value: string, age: number) => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

export const loginCookie = (v: LoginTry, e: Env) => setCookie(LOGIN, seal(v, LOGIN, e.key), 600);
export const readLogin = (req: Request, e: Env) => unseal<LoginTry>(cookieOf(req, LOGIN), LOGIN, e.key);
export const clearLogin = () => setCookie(LOGIN, "", 0);
export const sessionCookie = (s: Session, e: Env) => setCookie(SESSION, seal(s, SESSION, e.key), HALF_YEAR);
export const clearSession = () => setCookie(SESSION, "", 0);
export const readSession = (req: Request, e: Env) => unseal<Session>(cookieOf(req, SESSION), SESSION, e.key);

/* 비밀번호 잠금. 쿠키에는 비밀번호의 지문만 넣는다. 비밀번호를 바꾸면 열어 둔 기기가 모두 잠긴다 */
const printOf = (password: string, e: Env) => createHash("sha256").update(e.key).update(password).digest();
export const samePassword = (given: string, e: Env) => timingSafeEqual(printOf(given, e), printOf(e.password, e));
export const gateCookie = (e: Env) => setCookie(GATE, seal(printOf(e.password, e).toString("hex"), GATE, e.key), HALF_YEAR);
export const clearGate = () => setCookie(GATE, "", 0);
export const unlocked = (req: Request, e: Env) => unseal<string>(cookieOf(req, GATE), GATE, e.key) === printOf(e.password, e).toString("hex");

/* ── 주소와 답 ── */

/** 이 사이트의 주소. 구글에 등록한 주소와 똑같아야 로그인이 된다 */
export function originOf(req: Request) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  return `${/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https"}://${host}`;
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function go(to: string, cookies: string[] = []) {
  const headers = new Headers({ Location: to, "Cache-Control": "no-store" });
  cookies.forEach((c) => headers.append("Set-Cookie", c));
  return new Response(null, { status: 302, headers });
}

/* ── 구글 ── */

/** 사용자에게 그대로 돌려줄 수 있는 잘못 */
export class Problem extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

export async function tokenRequest(params: Record<string, string>, e: Env) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: e.id, client_secret: e.secret, ...params }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; id_token?: string; scope?: string; expires_in?: number; error?: string };
  return { ok: res.ok, ...body };
}

export type Call = <T>(url: string, init?: { method?: string; body?: unknown }) => Promise<T>;

/** 이 열쇠로 구글 API를 부르는 함수 */
export function callWith(access: string): Call {
  return async <T>(url: string, init: { method?: string; body?: unknown } = {}) => {
    const res = await fetch(url, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${access}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text();
      const reason = /"reason":\s*"(\w+)"/.exec(text)?.[1] ?? "";
      console.error("google", res.status, reason); // 일정 내용이 기록에 남지 않게 이유만 적는다
      if (/accessNotConfigured|SERVICE_DISABLED/.test(text)) throw new Problem(502, "api_off");
      throw new Problem(res.status === 404 || res.status === 410 ? 404 : 502, res.status === 404 || res.status === 410 ? "gone" : "google");
    }
    return (res.status === 204 ? null : await res.json()) as T;
  };
}

/** 로그인한 본인인지 확인하고, 구글 API를 부를 수 있게 해 준다 */
export async function withGoogle(req: Request, work: (call: Call, s: Session, e: Env) => Promise<unknown>): Promise<Response> {
  const e = env();
  if (!e) return json({ error: "setup", missing: missing() }, 503);
  // 다른 사이트가 몰래 보낸 요청은 받지 않는다
  if (req.method !== "GET" && req.headers.get("origin") !== originOf(req)) return json({ error: "origin" }, 403);

  if (!unlocked(req, e)) return json({ error: "password" }, 401);

  const out = (status: number, error: string) => {
    const r = json({ error }, status);
    r.headers.append("Set-Cookie", clearSession());
    return r;
  };
  let s = readSession(req, e);
  if (!s || !e.emails.includes(s.email)) return out(401, "login");

  let renewed = false;
  if (s.until < Date.now() + 60_000) {
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: s.refresh }, e);
    if (t.error === "invalid_grant") return out(401, "login"); // 구글 쪽에서 허락이 끝났다
    if (!t.ok || !t.access_token) return json({ error: "google" }, 502);
    s = { ...s, access: t.access_token, until: Date.now() + (t.expires_in ?? 3600) * 1000 };
    renewed = true;
  }

  const call = callWith(s.access);

  let r: Response;
  try {
    r = json((await work(call, s, e)) ?? { ok: true });
  } catch (err) {
    if (err instanceof Problem) r = json({ error: err.code }, err.status);
    else { console.error(err instanceof Error ? err.message : "unknown"); r = json({ error: "server" }, 500); }
  }
  if (renewed) r.headers.append("Set-Cookie", sessionCookie(s, e));
  return r;
}

/** 받은 글을 객체로. 아니면 400 */
export async function bodyOf(req: Request): Promise<Record<string, unknown>> {
  const b: unknown = await req.json().catch(() => null);
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new Problem(400, "bad");
  return b as Record<string, unknown>;
}
export function text(v: unknown, max = 1024): string {
  if (typeof v !== "string" || !v || v.length > max) throw new Problem(400, "bad");
  return v;
}
/** 구글 주소 한 칸에 넣을 글자 */
export const part = (v: unknown) => {
  const t = text(v);
  if (t === "." || t === "..") throw new Problem(400, "bad");
  return encodeURIComponent(t);
};
