export const MAX_MOODS = 5;
export const START_HOUR = 6;
export const END_HOUR = 29; // 마지막 줄 (다음날 05시)
export const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
export const SLOTS_PER_HOUR = 6; // 10분 단위

export type Mood = { label_id: string; score: number };
export type Timetable = Record<string, string>; // slot index -> label id
export type Label = { id: string; kind: string; name: string; color: string };

export function addMood(moods: Mood[], labelId: string): Mood[] {
  if (moods.length >= MAX_MOODS || moods.some((m) => m.label_id === labelId)) return moods;
  return [...moods, { label_id: labelId, score: 50 }];
}

export function slotIndex(hour: number, part: number) {
  return (hour - START_HOUR) * SLOTS_PER_HOUR + part;
}

export function paintSlot(t: Timetable, slot: number, labelId: string | null): Timetable {
  const next = { ...t };
  if (labelId) next[slot] = labelId;
  else delete next[slot];
  return next;
}

export type TimeBlock = { from: number; to: number; labelId: string; text: string };

/** 같은 색이 이어진 구간들. 메모가 달린 구간은 옆 칸과 색이 같아도 따로 나뉜다. */
export function timeBlocks(t: Timetable, notes: TimeNote[]): TimeBlock[] {
  const noteAt = (slot: number) => notes.find((n) => n.from <= slot && slot <= n.to);
  const blocks: (TimeBlock & { note: TimeNote | undefined })[] = [];
  for (let slot = 0; slot < HOURS.length * SLOTS_PER_HOUR; slot++) {
    const labelId = t[slot];
    if (!labelId) continue;
    const note = noteAt(slot);
    const last = blocks.at(-1);
    if (last && last.to === slot - 1 && last.labelId === labelId && last.note === note) last.to = slot;
    else blocks.push({ from: slot, to: slot, labelId, text: note?.text ?? "", note });
  }
  return blocks.map(({ note: _note, ...b }) => b);
}

export function setTimeNote(notes: TimeNote[], block: Pick<TimeBlock, "from" | "to">, value: string): TimeNote[] {
  return [...notes.filter((n) => n.to < block.from || n.from > block.to), { from: block.from, to: block.to, text: value }].sort((a, b) => a.from - b.from);
}

/** 다시 칠하거나 지운 칸은 메모 구간에서 빠진다. 가운데가 잘리면 앞쪽에 메모가 남는다. */
export function trimTimeNotes(notes: TimeNote[], before: Timetable, after: Timetable): TimeNote[] {
  return notes.flatMap((n) => {
    const kept = (slot: number) => !!after[slot] && after[slot] === before[slot];
    let from = n.from;
    while (from <= n.to && !kept(from)) from++;
    if (from > n.to) return [];
    let to = from;
    while (to < n.to && kept(to + 1)) to++;
    return [from === n.from && to === n.to ? n : { ...n, from, to }];
  });
}

/** 메모를 적을 자리: 구간이 걸친 줄 가운데 가장 넓은 줄(같으면 앞줄) */
export function noteCell(block: Pick<TimeBlock, "from" | "to">) {
  let best = { row: 0, start: 0, length: 0 };
  for (let row = Math.floor(block.from / SLOTS_PER_HOUR); row <= Math.floor(block.to / SLOTS_PER_HOUR); row++) {
    const start = Math.max(block.from, row * SLOTS_PER_HOUR);
    const length = Math.min(block.to, row * SLOTS_PER_HOUR + SLOTS_PER_HOUR - 1) - start + 1;
    if (length > best.length) best = { row, start: start % SLOTS_PER_HOUR, length };
  }
  return best;
}

/** 칸 번호가 시작되는 시각. 06시부터 시작하고 자정을 넘기면 00시로 돌아간다. */
export function slotTime(slot: number) {
  return `${String((START_HOUR + Math.floor(slot / SLOTS_PER_HOUR)) % 24).padStart(2, "0")}:${slot % SLOTS_PER_HOUR}0`;
}

/** 칠한 색 위에서 잘 읽히는 글자색 */
export function inkOn(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((c) => (c / 255) ** 2.2) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#3a2a1e" : "#fffdf8";
}

/** 라벨별 사용 시간(분) */
export function minutesByLabel(t: Timetable): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of Object.values(t)) out[id] = (out[id] ?? 0) + 10;
  return out;
}

/** 종이 일기장의 氣分 네 칸 */
export const RATINGS = [
  { id: "best", name: "最高" },
  { id: "good", name: "좋음" },
  { id: "normal", name: "普通" },
  { id: "bad", name: "별로" },
] as const;
export type Rating = typeof RATINGS[number]["id"];

/** 종이 일기장에서 한 줄·모눈·時間記録 외의 칸들. entries.page 에 그대로 저장된다. */
export type DayPage = {
  rating: Rating | null;
  sleepStart: number | null;
  sleepEnd: number | null;
  gratitude: string[];
  todos: { text: string; done: boolean }[];
  memo: string;
  timeNotes: TimeNote[];
};

/** 時間記録에서 색칠한 구간(from~to 칸, 양 끝 포함) 위에 적는 짧은 메모 */
export type TimeNote = { from: number; to: number; text: string };

const text = (v: unknown) => (typeof v === "string" ? v : "");
const hour = (v: unknown) => (typeof v === "number" && v >= 0 && v <= 24 ? v : null);

/** 저장된 값이 없거나 옛 형식이어도 항상 세 줄씩 채워진 양식을 돌려준다. */
export function normalizePage(raw: unknown): DayPage {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const gratitude = Array.isArray(p['gratitude']) ? p['gratitude'] : [];
  const todos = Array.isArray(p['todos']) ? p['todos'] : [];
  return {
    rating: RATINGS.find((r) => r.id === p['rating'])?.id ?? null,
    sleepStart: hour(p['sleepStart']),
    sleepEnd: hour(p['sleepEnd']),
    gratitude: [0, 1, 2].map((i) => text(gratitude[i])),
    todos: [0, 1, 2].map((i) => ({ text: text(todos[i]?.text), done: todos[i]?.done === true })),
    memo: text(p['memo']),
    timeNotes: (Array.isArray(p['timeNotes']) ? p['timeNotes'] : []).filter((n) => Number.isInteger(n?.from) && Number.isInteger(n?.to) && n.from <= n.to && typeof n.text === "string"),
  };
}

export function pageTexts(p: DayPage) {
  return [...p.gratitude, ...p.todos.map((t) => t.text), p.memo, ...p.timeNotes.map((n) => n.text)].filter((s) => s.trim());
}

export function isPageEmpty(p: DayPage) {
  return p.rating === null && p.sleepStart === null && p.sleepEnd === null && !pageTexts(p).length && !p.todos.some((t) => t.done);
}

/** 잠든 시각에서 일어난 시각까지. 자정을 넘기면 다음 날로 계산한다. */
export function sleepHours(p: Pick<DayPage, "sleepStart" | "sleepEnd">) {
  if (p.sleepStart === null || p.sleepEnd === null) return null;
  return (p.sleepEnd - p.sleepStart + 24) % 24;
}

export const HABIT_ROWS = 10;
export type Habit = { name: string; days: number[] };
export type HabitMonth = { habits: Habit[]; review: string };

export function normalizeHabits(raw: unknown): Habit[] {
  const list = Array.isArray(raw) ? raw : [];
  return Array.from({ length: HABIT_ROWS }, (_, i) => ({
    name: text(list[i]?.name),
    days: Array.isArray(list[i]?.days) ? list[i].days.filter((d: unknown) => typeof d === "number") : [],
  }));
}

export function toggleDay(habit: Habit, day: number): Habit {
  return { ...habit, days: habit.days.includes(day) ? habit.days.filter((d) => d !== day) : [...habit.days, day].sort((a, b) => a - b) };
}

export type Memo = { id: string; memo_date: string; content: string; notes: string };

export const WEATHER = [
  { id: "sunny", name: "맑음" },
  { id: "cloudy", name: "흐림" },
  { id: "rainy", name: "비" },
  { id: "snowy", name: "눈" },
  { id: "windy", name: "바람" },
] as const;
export type Weather = typeof WEATHER[number]["id"];
export type EntryDraft = { title: string; content: string; moods: Mood[]; timetable: Timetable; photos: string[]; weather: Weather | null; page: DayPage };
export type DiaryRecord = EntryDraft & { id: string; entry_date: string };

export function draftKey(userId: string, day: string) {
  return `diary-draft:${userId}:${day}`;
}

export function readDraft(raw: string | null, savedAt?: string): EntryDraft | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (typeof data.updatedAt !== "number" || (savedAt && data.updatedAt <= Date.parse(savedAt))) return null;
    const d = data.fields;
    if (!d || typeof d.title !== "string" || typeof d.content !== "string" || !Array.isArray(d.moods) || !Array.isArray(d.photos) || !d.timetable || typeof d.timetable !== "object") return null;
    return { ...d, weather: WEATHER.some((w) => w.id === d.weather) ? d.weather : null, page: normalizePage(d.page) };
  } catch { return null; }
}

export function searchEntries(entries: DiaryRecord[], query: string, labelId = "", from = "", to = "") {
  const needle = query.trim().toLocaleLowerCase();
  return entries.filter((e) =>
    (!needle || [e.title, e.content, ...pageTexts(e.page)].join("\n").toLocaleLowerCase().includes(needle)) &&
    (!from || e.entry_date >= from) && (!to || e.entry_date <= to) &&
    (!labelId || e.moods.some((m) => m.label_id === labelId) || Object.values(e.timetable).includes(labelId)),
  ).sort((a, b) => b.entry_date.localeCompare(a.entry_date));
}

export function searchMemos(memos: Memo[], query: string, from = "", to = "") {
  const needle = query.trim().toLocaleLowerCase();
  return memos.filter((m) => (!needle || `${m.content}\n${m.notes}`.toLocaleLowerCase().includes(needle)) && (!from || m.memo_date >= from) && (!to || m.memo_date <= to));
}

export function monthlyReport(entries: DiaryRecord[], month: string, labels: Label[]) {
  const days = entries.filter((e) => e.entry_date.startsWith(`${month}-`)).sort((a, b) => a.entry_date.localeCompare(b.entry_date));
  const moodLabels = labels.filter((l) => l.kind === "mood");
  const activityLabels = labels.filter((l) => l.kind === "activity");
  const moods = moodLabels.map((l) => {
    const values = days.flatMap((e) => e.moods.filter((m) => m.label_id === l.id).map((m) => m.score));
    return { ...l, count: values.length, average: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0 };
  }).filter((m) => m.count > 0).sort((a, b) => b.count - a.count);
  const activity = activityLabels.map((l) => ({ ...l, minutes: days.reduce((sum, e) => sum + (minutesByLabel(e.timetable)[l.id] ?? 0), 0) })).filter((l) => l.minutes > 0).sort((a, b) => b.minutes - a.minutes);
  const totalMinutes = activity.reduce((sum, l) => sum + l.minutes, 0);
  const trend = days.map((e) => {
    const point: Record<string, string | number> = { day: e.entry_date.slice(8) };
    for (const mood of e.moods) point[mood.label_id] = mood.score;
    return point;
  });
  const ratings = RATINGS.map((r) => ({ ...r, count: days.filter((e) => e.page.rating === r.id).length }));
  const sleeps = days.map((e) => sleepHours(e.page)).filter((h) => h !== null);
  const averageSleep = sleeps.length ? Math.round(sleeps.reduce((a, b) => a + b, 0) / sleeps.length * 10) / 10 : null;
  return { days, moods, activity, totalMinutes, trend, ratings, averageSleep };
}

export function paintRange(t: Timetable, from: number, to: number, labelId: string | null): Timetable {
  const next = { ...t };
  for (let slot = Math.max(0, Math.min(from, to)); slot <= Math.min(HOURS.length * SLOTS_PER_HOUR - 1, Math.max(from, to)); slot++) {
    if (labelId) next[slot] = labelId;
    else delete next[slot];
  }
  return next;
}

export function durationText(minutes: number) {
  return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
}

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** 책장에 꽂을 달: 가장 이른 기록부터 이번 달까지 빠짐없이. 이번 달 이후는 기록이 있는 달까지만. */
export function shelfMonths(recorded: string[], thisMonth: string): string[] {
  const all = [...recorded, thisMonth].sort();
  const last = all.at(-1) ?? thisMonth;
  const months: string[] = [];
  for (let m = all[0] ?? thisMonth; m <= last; ) {
    months.push(m);
    const [y, n] = m.split("-").map(Number) as [number, number];
    m = n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, "0")}`;
  }
  return months;
}
