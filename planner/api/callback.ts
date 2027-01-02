// 구글에서 돌아오는 곳. 정해 둔 이메일이 아니면 들이지 않는다
import { clearLogin, env, go, originOf, readLogin, SCOPES, sessionCookie, tokenRequest, unlocked } from "../server/google.js";

export async function GET(req: Request) {
  const e = env();
  if (!e) return go("/?error=setup");
  if (!unlocked(req, e)) return go("/");
  const fail = (why: string) => go(`/?error=${why}`, [clearLogin()]);

  const q = new URL(req.url, originOf(req)).searchParams;
  const login = readLogin(req, e);
  const code = q.get("code");
  if (q.get("error")) return fail("denied");
  if (!code || !login || login.until < Date.now() || q.get("state") !== login.state) return fail("expired");

  const t = await tokenRequest({ grant_type: "authorization_code", code, code_verifier: login.verifier, redirect_uri: `${originOf(req)}/api/callback` }, e);
  if (!t.ok || !t.access_token || !t.refresh_token || !t.id_token) return fail("google");

  // 구글에서 직접 받은 것이라 서명은 따로 확인하지 않아도 된다
  const who = JSON.parse(Buffer.from(t.id_token.split(".")[1], "base64url").toString("utf8")) as { aud?: string; email?: string; email_verified?: boolean };
  const email = who.email?.toLowerCase() ?? "";
  if (who.aud !== e.id || !who.email_verified || !e.emails.includes(email)) return fail("email");

  const given = (t.scope ?? "").split(" ");
  if (SCOPES.some((s) => !given.includes(s))) return fail("scope");

  return go("/", [clearLogin(), sessionCookie({ email, refresh: t.refresh_token, access: t.access_token, until: Date.now() + (t.expires_in ?? 3600) * 1000 }, e)]);
}
