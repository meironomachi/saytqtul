// 할 일의 시각과 반복. 구글은 둘 다 바깥 앱에 열어 주지 않아서, 할 일의 메모 마지막 줄에 사람도 읽을 수 있게 적는다.
// 예: "⏰ 09:00 · 매월 31일 · 10분 전 알림"
import { Problem } from "./google.js";

export const REPEATS = ["매일", "평일", "매주", "매월", "매년"] as const;
/** day는 매월 반복의 기준일. 31일이 짧은 달을 지나도 31일로 돌아오게 한다 */
export type Meta = { time: string | null; repeat: (typeof REPEATS)[number] | null; day: number | null; alert: number | null };

/** 이 할 일만의 알림. null이면 종 모양에서 정한 것을 따르고, 숫자는 몇 분 전인지, -1은 알리지 않음 */
const ALERTS: Record<string, number> = { "알림 없음": -1, "정각 알림": 0, "5분 전 알림": 5, "10분 전 알림": 10, "15분 전 알림": 15, "30분 전 알림": 30, "1시간 전 알림": 60, "2시간 전 알림": 120 };

const LINE = /^⏰(?: (\d\d:\d\d))?(?: ·)?(?: (매일|평일|매주|매월|매년)(?: (\d{1,2})일)?)?(?: · ((?:알림 없음|정각 알림|[\d]+(?:분|시간) 전 알림)))?$/;

export function readMeta(notes = ""): Meta & { rest: string } {
  const lines = notes.split("\n");
  const m = LINE.exec(lines[lines.length - 1].trim());
  if (!m || !(m[1] || m[2])) return { time: null, repeat: null, day: null, alert: null, rest: notes };
  return { time: m[1] ?? null, repeat: (m[2] as Meta["repeat"]) ?? null, day: m[3] ? Number(m[3]) : null, alert: ALERTS[m[4]] ?? null, rest: lines.slice(0, -1).join("\n") };
}

export function writeMeta(rest: string, m: Meta) {
  const line = [m.time, m.repeat && `${m.repeat}${m.repeat === "매월" && m.day ? ` ${m.day}일` : ""}`, m.time && Object.keys(ALERTS).find((k) => ALERTS[k] === m.alert)].filter(Boolean).join(" · ");
  return [rest, line && `⏰ ${line}`].filter(Boolean).join("\n");
}

export function dateOf(v: unknown): string | null {
  if (v === null) return null;
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v))) throw new Problem(400, "bad");
  return v;
}
/** 화면에서 온 시각과 반복. 둘 다 날짜가 있어야 쓴다 */
export function metaOf(b: Record<string, unknown>, due: string | null): Meta {
  const time = b.time ?? null;
  const repeat = b.repeat ?? null;
  if (time !== null && !(typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time))) throw new Problem(400, "bad");
  if (repeat !== null && !REPEATS.includes(repeat as never)) throw new Problem(400, "bad");
  const alert = b.alert ?? null;
  if (alert !== null && !Object.values(ALERTS).includes(alert as never)) throw new Problem(400, "bad");
  if (!due) return { time: null, repeat: null, day: null, alert: null };
  return { time: time as string | null, repeat: repeat as Meta["repeat"], day: repeat === "매월" ? Number(due.slice(8)) : null, alert: time ? (alert as number | null) : null };
}

/** 반복하는 일을 끝냈을 때의 다음 날짜. 적어도 한 번은 넘어가고, 늘 오늘보다 뒤다 */
export function nextDue(due: string, { repeat, day }: Meta, today: string): string {
  const [y, m, d] = due.split("-").map(Number);
  const key = (x: Date) => x.toISOString().slice(0, 10);
  const plus = (n: number) => new Date(Date.UTC(y, m - 1, d + n));
  const months = (n: number) => new Date(Date.UTC(y, m - 1 + n, Math.min(day ?? d, new Date(Date.UTC(y, m + n, 0)).getUTCDate())));
  for (let n = 1; n < 40000; n++) {
    const next = repeat === "매주" ? plus(7 * n) : repeat === "매월" ? months(n) : repeat === "매년" ? months(12 * n) : plus(n);
    if (repeat === "평일" && [0, 6].includes(next.getUTCDay())) continue;
    if (key(next) > today) return key(next);
  }
  throw new Problem(400, "bad");
}
