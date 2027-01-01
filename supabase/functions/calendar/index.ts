// meiro.kr 첫 화면 시계 아래의 구글 캘린더 일정
// 비공개 iCal 주소는 calendar_feeds 에 본인 것만 저장하고(RLS), 화면에는 주소를 돌려주지 않음. calendar.google.com 의 iCal 주소만 받음.
import ICAL from "npm:ical.js@2.2.1";
import { expand, feedUrl, range } from "./ics.js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const ALLOWED = ["https://meiro.kr", "https://www.meiro.kr"];
const MAX = 15 * 1024 * 1024, DAYS = 1, FEEDS = 20;

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED.includes(origin) ? origin : ALLOWED[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

/** 주소에서 iCal 을 받아 일정으로. 오류 글에는 주소를 넣지 않음 */
async function read(url: string) {
  let res: Response;
  try { res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15000) }); } catch { throw new Error("구글에서 일정을 받지 못했습니다. 잠시 뒤 다시 해 주십시오."); }
  if (!res.ok) { await res.body?.cancel(); throw new Error(res.status === 404 ? "이 주소의 캘린더를 찾지 못했습니다. '비공개 주소(iCal 형식)'인지 확인해 주십시오." : `구글에서 일정을 받지 못했습니다 (${res.status}).`); }
  const chunks: Uint8Array[] = []; let size = 0;
  for await (const c of res.body!) { size += c.length; if (size > MAX) throw new Error("캘린더가 너무 커서 읽지 못했습니다."); chunks.push(c); }
  const text = await new Blob(chunks).text();
  if (!text.startsWith("BEGIN:VCALENDAR")) throw new Error("캘린더 주소가 아닙니다.");
  const [from, to] = range(Date.now(), DAYS);
  try { return expand(ICAL, text, from, to); } catch { throw new Error("캘린더 내용을 읽지 못했습니다."); }
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "POST로 요청해 주십시오." }, 405);

  // 로그인한 사용자이고 승인됐는지 확인
  const own = { Authorization: req.headers.get("Authorization") ?? "", apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" };
  const user = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: own });
  if (!user.ok) return json({ error: "로그인이 필요합니다." }, 401);
  const { id: uid } = await user.json();
  const approved = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_approved`, { method: "POST", headers: own, body: JSON.stringify({ _user_id: uid }) });
  if (!approved.ok || (await approved.json()) !== true) return json({ error: "승인된 사용자만 쓸 수 있습니다." }, 403);

  const table = `${SUPABASE_URL}/rest/v1/calendar_feeds`; // 본인 로그인으로 부르므로 본인 줄만 보임
  const list = async () => {
    const r = await fetch(`${table}?select=id,url,name&order=created_at`, { headers: own });
    if (!r.ok) throw new Error("저장된 캘린더를 불러오지 못했습니다.");
    return await r.json() as { id: string; url: string; name: string }[];
  };
  const body = await req.json().catch(() => ({}));
  const notes: string[] = []; let added = 0;
  // 한 번의 요청에서 같은 주소는 한 번만 받음
  const cache = new Map<string, Promise<{ name: string; events: unknown[]; error: string }>>();
  const load = (url: string) => {
    if (!cache.has(url)) cache.set(url, read(url).then((x) => ({ ...x, error: "" }), (e) => ({ name: "", events: [], error: (e as Error).message })));
    return cache.get(url)!;
  };
  try {
    if (body.action === "save") {
      // 주소 여러 개를 한꺼번에. 되는 것은 저장하고, 안 되는 것은 몇 번째인지와 까닭을 알려 줌
      const raw: string[] = (Array.isArray(body.urls) ? body.urls : [body.url]).map((x: unknown) => String(x ?? "").trim()).filter(Boolean).slice(0, 50);
      const have = new Set((await list()).map((f) => f.url));
      const fresh: { url: string; n: number }[] = [];
      raw.forEach((x, i) => {
        const url = feedUrl(x);
        if (!url) notes.push(`${i + 1}번째: 구글 캘린더의 iCal 주소가 아닙니다.`);
        else if (have.has(url)) notes.push(`${i + 1}번째: 이미 연결한 캘린더입니다.`);
        else if (have.size >= FEEDS) notes.push(`${i + 1}번째: 캘린더는 ${FEEDS}개까지 연결할 수 있습니다.`);
        else { have.add(url); fresh.push({ url, n: i + 1 }); }
      });
      const got = await Promise.all(fresh.map((f) => load(f.url)));
      const rows = fresh.flatMap((f, i) => {
        if (got[i].error) { notes.push(`${f.n}번째: ${got[i].error}`); return []; }
        return [{ url: f.url, name: got[i].name || "구글 캘린더" }];
      });
      if (rows.length) {
        const r = await fetch(table, { method: "POST", headers: own, body: JSON.stringify(rows) });
        await r.body?.cancel();
        if (!r.ok) return json({ error: "저장하지 못했습니다." });
      }
      added = rows.length;
    } else if (body.action === "remove") {
      if (!/^[0-9a-f-]{36}$/.test(String(body.id))) return json({ error: "잘못된 요청입니다." });
      const r = await fetch(`${table}?id=eq.${body.id}`, { method: "DELETE", headers: own });
      await r.body?.cancel();
      if (!r.ok) return json({ error: "연결을 끊지 못했습니다." });
    }
    const feeds = await list();
    const got = await Promise.all(feeds.map((f) => load(f.url)));
    return json({ feeds: feeds.map((f, i) => ({ id: f.id, name: f.name, error: got[i].error })), events: got.flatMap((g) => g.events), added, notes });
  } catch (e) {
    return json({ error: (e as Error).message });
  }
});
