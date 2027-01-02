// 로그아웃하면 비밀번호 잠금도 다시 걸린다
import { clearGate, clearSession, json, originOf } from "../server/google.js";

export function POST(req: Request) {
  if (req.headers.get("origin") !== originOf(req)) return json({ error: "origin" }, 403);
  const r = json({ ok: true });
  r.headers.append("Set-Cookie", clearSession());
  r.headers.append("Set-Cookie", clearGate());
  return r;
}
