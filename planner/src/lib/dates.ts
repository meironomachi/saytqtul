// 날짜 도우미. 날짜는 "2030-05-04" 같은 글자로 다루고, 폰의 시간대를 따른다.
export const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
/** 한 주의 첫 요일: 0 일요일, 1 월요일 */
export const WEEK_START: number = 0;

const pad = (n: number) => String(n).padStart(2, "0");
export const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function toDate(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(key: string, n: number) {
  const d = toDate(key);
  return keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}
/** 달을 옮긴다. 31일에서 짧은 달로 가면 그 달 마지막 날 */
export function addMonths(key: string, n: number) {
  const d = toDate(key);
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return keyOf(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)));
}
export const dayNo = (key: string) => Number(key.slice(8));
export const weekday = (key: string) => WEEK[toDate(key).getDay()];
export const shortDate = (key: string) => `${Number(key.slice(5, 7))}/${dayNo(key)}`;
export const longDate = (key: string) => `${Number(key.slice(5, 7))}월 ${dayNo(key)}일 ${weekday(key)}요일`;
export const monthName = (key: string) => `${key.slice(0, 4)}년 ${Number(key.slice(5, 7))}월`;
export const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400e3);

/** 그날이 들어 있는 한 주 */
export function weekOf(key: string) {
  const back = (toDate(key).getDay() - WEEK_START + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(key, i - back));
}
/** 그달 달력에 보일 날 전부 (앞뒤 달의 며칠 포함) */
export function monthGrid(key: string) {
  const first = `${key.slice(0, 8)}01`;
  const start = weekOf(first)[0];
  const d = toDate(key);
  const lastDay = keyOf(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const rows = Math.ceil((daysBetween(start, lastDay) + 1) / 7);
  return Array.from({ length: rows * 7 }, (_, i) => addDays(start, i));
}

export const clock = (ms: number) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
export function span(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h}시간` : "", m || !h ? `${m}분` : ""].filter(Boolean).join(" ");
}
