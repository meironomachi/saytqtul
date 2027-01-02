// 비밀번호 확인. 맞으면 이 기기를 반년 동안 기억한다
import { env, gateCookie, json, missing, originOf, samePassword } from "../server/google.js";

export async function POST(req: Request) {
  const e = env();
  if (!e) return json({ error: "setup", missing: missing() }, 503);
  if (req.headers.get("origin") !== originOf(req)) return json({ error: "origin" }, 403);
  const b = (await req.json().catch(() => null)) as { password?: unknown } | null;
  const given = typeof b?.password === "string" ? b.password.slice(0, 200) : "";
  if (!samePassword(given, e)) {
    await new Promise((r) => setTimeout(r, 1000)); // 마구 넣어 보기 어렵게 천천히 답한다
    return json({ error: "wrong" }, 401);
  }
  const r = json({ ok: true });
  r.headers.append("Set-Cookie", gateCookie(e));
  return r;
}
