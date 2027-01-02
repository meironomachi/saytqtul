// 구글 로그인 화면으로 보낸다
import { createHash, randomBytes } from "node:crypto";
import { env, go, loginCookie, originOf, SCOPES, unlocked } from "../server/google.js";

export function GET(req: Request) {
  const e = env();
  if (!e) return go("/?error=setup");
  if (!unlocked(req, e)) return go("/");
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const q = new URLSearchParams({
    client_id: e.id,
    redirect_uri: `${originOf(req)}/api/callback`,
    response_type: "code",
    scope: ["openid", "email", ...SCOPES].join(" "),
    access_type: "offline", // 다음에 열 때 다시 로그인하지 않게
    prompt: "consent",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  if (e.emails.length === 1) q.set("login_hint", e.emails[0]);
  return go(`https://accounts.google.com/o/oauth2/v2/auth?${q}`, [loginCookie({ state, verifier, until: Date.now() + 600_000 }, e)]);
}
