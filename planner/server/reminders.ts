// 애플 미리 알림 사본. Claude가 미리 알림을 읽을 때마다 Supabase 표(planner_reminders)를 갈아 끼운다.
// 사본이 바뀔 때마다 번호(id)도 새로 생기므로, 체크는 내용으로 만든 지문에 묶어 저장 공간(Redis)에 적는다.
// 여기서 체크해도 아이폰의 미리 알림은 바뀌지 않는다.
// 표는 RLS를 켜고 정책을 두지 않아서, 서버의 비밀 키로만 읽힌다. 환경변수가 없으면 그냥 건너뛴다.
import { createHash } from "node:crypto";
import { Problem } from "./google.js";
import { hasStore, redis } from "./push.js";

export const LIST = "reminders";
/** 아이폰 미리 알림의 목록 색. 저장소가 공개라서 목록 이름 대신 이름의 지문(sha256 앞 12자)으로 적는다 */
const COLORS: Record<string, string> = {
  "b5d87b0a7b5d": "#d9506c",
  "d4b47a5cf760": "#ea4f3d",
  "b88882649917": "#f5ce45",
  "50368d38634b": "#5cc465",
  "f04498813034": "#3478f5",
  "188372a653f5": "#b57ad6",
  "2c81182794f8": "#998666",
};
const colorOf = (list: string) => COLORS[createHash("sha256").update(list.trim().normalize("NFC")).digest("hex").slice(0, 12)] ?? null;
const DONE = "planner:reminders"; // 지문 → "done"(끝냄) 또는 "hidden"(지움)

type Row = { id: string; list: string; title: string; due: string | null; due_time: string | null };
export type Reminder = { id: string; listId: string; title: string; due: string | null; done: boolean; from: "reminders"; list: string; color: string | null; time: string | null };

/** 같은 내용이 둘이면 몇 번째인지까지 넣어 따로 센다. 반복 항목은 날짜가 바뀌면 새 것이 된다 */
function named(rows: Row[]) {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const what = JSON.stringify([r.list, r.title, r.due, r.due_time]);
    const n = seen.get(what) ?? 0;
    seen.set(what, n + 1);
    return { ...r, key: createHash("sha256").update(`${what}#${n}`).digest("base64url") };
  });
}

/** 적어 둔 체크. 저장 공간이 안 되면 체크 없이 보여 준다 */
async function marks(): Promise<Map<string, string>> {
  if (!hasStore()) return new Map();
  try {
    const flat = await redis<string[]>("HGETALL", DONE);
    return new Map(flat.flatMap((k, i) => (i % 2 ? [] : [[k, flat[i + 1]] as const])));
  } catch { return new Map(); }
}

export async function markReminder(id: string, mark: "done" | "hidden" | null) {
  if (!/^[\w-]{43}$/.test(id)) throw new Problem(400, "bad");
  await (mark ? redis("HSET", DONE, id, mark) : redis("HDEL", DONE, id));
}

export async function readReminders(): Promise<Reminder[]> {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) return [];
  try {
    const [res, mark] = await Promise.all([fetch(`${url}/rest/v1/planner_reminders?select=id,list,title,due,due_time&order=sort.asc`, { headers: { apikey: key, Authorization: `Bearer ${key}` } }), marks()]);
    if (!res.ok) { console.error("reminders", res.status); return []; }
    const rows = (await res.json()) as Row[];
    const all = named(rows);
    // 사본에서 사라진 것의 체크는 지운다. 사본이 비어 있으면 갈아 끼우는 중일 수 있어서 그대로 둔다
    const gone = all.length ? [...mark.keys()].filter((k) => !all.some((r) => r.key === k)) : [];
    if (gone.length) await redis("HDEL", DONE, ...gone).catch(() => {});
    return all.filter((r) => mark.get(r.key) !== "hidden").map((r) => ({ id: r.key, listId: LIST, title: r.title, due: r.due, done: mark.get(r.key) === "done", from: "reminders", list: r.list, color: colorOf(r.list), time: r.due_time?.slice(0, 5) ?? null }));
  } catch {
    console.error("reminders", "fetch");
    return [];
  }
}
