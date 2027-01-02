// 애플 미리 알림 사본. Claude가 미리 알림을 읽을 때마다 Supabase 표(planner_reminders)를 갈아 끼운다.
// 사본이 바뀔 때마다 번호(id)도 새로 생기므로, 체크는 내용으로 만든 지문에 묶어 저장 공간(Redis)에 적는다.
// 여기서 체크해도 아이폰의 미리 알림은 바뀌지 않는다.
// 표는 RLS를 켜고 정책을 두지 않아서, 서버의 비밀 키로만 읽힌다. 환경변수가 없으면 그냥 건너뛴다.
import { createHash } from "node:crypto";
import { colorOf } from "./colors.js";
import { Problem, type Call } from "./google.js";
import type { Meta } from "./meta.js";
import { hasStore, redis } from "./push.js";
import { addTask, findList, readLists } from "./tasks.js";

export const LIST = "reminders";
const DONE = "planner:reminders"; // 지문 → "done"(끝냄), "hidden"(지움), "moved"(구글 할 일로 옮김)

type Row = { id: string; list: string; title: string; due: string | null; due_time: string | null; repeat: string | null };
export type Reminder = { id: string; listId: string; title: string; due: string | null; done: boolean; from: "reminders"; list: string; color: string | null; time: string | null; repeat: string | null };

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

async function marks(): Promise<Map<string, string>> {
  const flat = await redis<string[]>("HGETALL", DONE);
  return new Map(flat.flatMap((k, i) => (i % 2 ? [] : [[k, flat[i + 1]] as const])));
}

/** 미리 알림에 적힌 반복. 똑같이 옮길 수 없는 것(여러 요일, 2주마다 등)은 null */
function repeatOf(r: Row): Pick<Meta, "repeat" | "day"> | null {
  const t = r.repeat?.trim().toLowerCase() ?? "";
  if (!t) return { repeat: null, day: null };
  if (!r.due) return null;
  if (t === "daily") return { repeat: "매일", day: null };
  if (/^weekdays?$/.test(t)) return { repeat: "평일", day: null };
  if (/^weekly(, [a-z]+)?$/.test(t)) return { repeat: "매주", day: null };
  const m = /^monthly(?:, day (\d{1,2}))?$/.exec(t);
  if (m) return { repeat: "매월", day: Number(m[1] ?? r.due.slice(8)) };
  return /^(yearly|annually)$/.test(t) ? { repeat: "매년", day: null } : null;
}

export async function markReminder(id: string, mark: "done" | "hidden" | "moved" | null) {
  if (!/^[\w-]{43}$/.test(id)) throw new Problem(400, "bad");
  await (mark ? redis("HSET", DONE, id, mark) : redis("HDEL", DONE, id));
}

async function rowsNow() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) return [];
  const res = await fetch(`${url}/rest/v1/planner_reminders?select=id,list,title,due,due_time,repeat&order=sort.asc`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!res.ok) { console.error("reminders", res.status); throw new Problem(502, "google"); }
  return named((await res.json()) as Row[]);
}

const gone = (mark?: string) => mark === "hidden" || mark === "moved";

export async function readReminders(): Promise<Reminder[]> {
  try {
    // 저장 공간이 안 되면 체크 없이 보여 준다
    const [all, mark] = await Promise.all([rowsNow(), hasStore() ? marks().catch(() => new Map<string, string>()) : new Map<string, string>()]);
    // 사본에서 사라진 것의 체크는 지운다. 사본이 비어 있으면 갈아 끼우는 중일 수 있어서 그대로 둔다
    const old = all.length ? [...mark].filter(([k, v]) => v !== "moved" && !all.some((r) => r.key === k)).map(([k]) => k) : [];
    if (old.length) await redis("HDEL", DONE, ...old).catch(() => {});
    return all.filter((r) => !gone(mark.get(r.key))).map((r) => ({ id: r.key, listId: LIST, title: r.title, due: r.due, done: mark.get(r.key) === "done", from: "reminders", list: r.list, color: colorOf(r.list), time: r.due_time?.slice(0, 5) ?? null, repeat: repeatOf(r)?.repeat ?? null }));
  } catch {
    console.error("reminders", "fetch");
    return [];
  }
}

const AT_ONCE = 8;
/**
 * 안 끝낸 미리 알림을 구글 할 일로 조금씩 옮긴다. 화면이 left가 0이 될 때까지 다시 부른다.
 * 하나 넣을 때마다 바로 표시해서, 중간에 끊겨도 다시 부르면 이어진다. 아이폰의 원본은 그대로다.
 */
export async function moveReminders(call: Call) {
  const [all, mark, lists] = await Promise.all([rowsNow(), marks(), readLists(call)]);
  const todo = all.filter((r) => !mark.has(r.key)).reverse(); // 구글은 새 것을 맨 위에 넣으므로 뒤에서부터
  const now = todo.slice(0, AT_ONCE);
  const noRepeat: string[] = [];
  for (const r of now) {
    const rep = repeatOf(r);
    if (!rep) noRepeat.push(r.title);
    const listId = await findList(call, lists, r.list);
    await addTask(call, listId, r.title, r.due, { time: (r.due && r.due_time?.slice(0, 5)) || null, repeat: rep?.repeat ?? null, day: rep?.day ?? null, alert: null }, rep ? "" : `반복: ${r.repeat}`);
    await markReminder(r.key, "moved");
  }
  return { moved: now.length, left: todo.length - now.length, noRepeat };
}
