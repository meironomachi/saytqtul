// '오늘은 넘기기'. 마감 날짜는 그대로 두고, 넘긴 날짜만 저장 공간(Redis)에 적는다. 다음 날이면 저절로 다시 나온다.
import { Problem } from "./google.js";
import { hasStore, redis } from "./push.js";

const SKIPS = "planner:skips"; // 목록/번호 → 넘긴 날
export const skipKey = (t: { listId: string; id: string }) => `${t.listId}/${t.id}`;

/** 저장 공간이 안 되면 넘긴 것 없이 보여 준다 */
export async function readSkips(): Promise<Map<string, string>> {
  if (!hasStore()) return new Map();
  try {
    const flat = await redis<string[]>("HGETALL", SKIPS);
    const all = new Map(flat.flatMap((k, i) => (i % 2 ? [] : [[k, flat[i + 1]] as const])));
    const old = new Date(Date.now() - 2 * 86400e3).toISOString().slice(0, 10);
    const gone = [...all].filter(([, day]) => day < old).map(([k]) => k);
    if (gone.length) await redis("HDEL", SKIPS, ...gone);
    return all;
  } catch { return new Map(); }
}

export async function setSkip(key: string, day: unknown) {
  if (day !== null && !(typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day))) throw new Problem(400, "bad");
  await (day ? redis("HSET", SKIPS, key, day) : redis("HDEL", SKIPS, key));
}
