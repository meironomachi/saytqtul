// 일기 규칙: 기분 태그, 타임테이블, 임시저장, 검색, 월간 리포트
export const MAX_MOODS = 5;
export const START_HOUR = 6;
export const END_HOUR = 29; // 마지막 줄 (다음날 05시)
export const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
export const SLOTS_PER_HOUR = 6; // 10분 단위

export const WEATHER = [
  { id: "sunny", name: "맑음" },
  { id: "cloudy", name: "흐림" },
  { id: "rainy", name: "비" },
  { id: "snowy", name: "눈" },
  { id: "windy", name: "바람" },
];

export function addMood(moods, labelId) {
  if (moods.length >= MAX_MOODS || moods.some((m) => m.label_id === labelId)) return moods;
  return [...moods, { label_id: labelId, score: 50 }];
}

export function slotIndex(hour, part) {
  return (hour - START_HOUR) * SLOTS_PER_HOUR + part;
}

export function paintRange(t, from, to, labelId) {
  const next = { ...t };
  const last = HOURS.length * SLOTS_PER_HOUR - 1;
  for (let slot = Math.max(0, Math.min(from, to)); slot <= Math.min(last, Math.max(from, to)); slot++) {
    if (labelId) next[slot] = labelId;
    else delete next[slot];
  }
  return next;
}

/** 라벨별 사용 시간(분) */
export function minutesByLabel(t) {
  const out = {};
  for (const id of Object.values(t)) out[id] = (out[id] ?? 0) + 10;
  return out;
}

export function durationText(minutes) {
  return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
}

export function shortDuration(minutes) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h ? `${h}시간` : "", m ? `${m}분` : ""].filter(Boolean).join(" ");
}

export function draftKey(userId, day) {
  return `diary-draft:${userId}:${day}`;
}

/** 여러 개 고른 값을 보기 순서대로. 예전처럼 하나만 적힌 값도 받음 */
const pickFrom = (options, v) => options.map((o) => o.id).filter((id) => (Array.isArray(v) ? v.includes(id) : v === id));
/** 天氣는 여러 개를 page.weather에 저장. 예전 일기는 weather 열에 하나만 있음 */
export const weatherOf = (entry) => pickFrom(WEATHER, Array.isArray(entry?.page?.weather) ? entry.page.weather : entry?.weather);

export function readDraft(raw, savedAt) {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (typeof data.updatedAt !== "number" || (savedAt && data.updatedAt <= Date.parse(savedAt))) return null;
    const d = data.fields;
    if (!d || typeof d.title !== "string" || typeof d.content !== "string" || !Array.isArray(d.moods) || !Array.isArray(d.photos) || !d.timetable || typeof d.timetable !== "object") return null;
    return { ...d, weather: pickFrom(WEATHER, d.weather), page: normalizePage(d.page) };
  } catch { return null; }
}

export function searchEntries(entries, query, labelId = "", from = "", to = "") {
  const needle = query.trim().toLocaleLowerCase();
  return entries.filter((e) =>
    (!needle || [e.title, plainText(e.content), ...pageTexts(normalizePage(e.page))].join("\n").toLocaleLowerCase().includes(needle)) &&
    (!from || e.entry_date >= from) && (!to || e.entry_date <= to) &&
    (!labelId || e.moods.some((m) => m.label_id === labelId) || Object.values(e.timetable).includes(labelId)),
  ).sort((a, b) => b.entry_date.localeCompare(a.entry_date));
}

export function monthlyReport(entries, month, labels) {
  const days = entries.filter((e) => e.entry_date.startsWith(`${month}-`)).sort((a, b) => a.entry_date.localeCompare(b.entry_date));
  const activity = labels.filter((l) => l.kind === "activity")
    .map((l) => ({ ...l, minutes: days.reduce((sum, e) => sum + (minutesByLabel(e.timetable)[l.id] ?? 0), 0) }))
    .filter((l) => l.minutes > 0).sort((a, b) => b.minutes - a.minutes);
  const totalMinutes = activity.reduce((sum, l) => sum + l.minutes, 0);
  const pages = days.map((e) => normalizePage(e.page));
  const ratings = RATINGS.map((r) => ({ ...r, count: pages.filter((p) => p.ratings.includes(r.id)).length }));
  const sleeps = pages.map(sleepHours).filter((h) => h !== null);
  const averageSleep = sleeps.length ? Math.round(sleeps.reduce((a, b) => a + b, 0) / sleeps.length * 10) / 10 : null;
  // 기분을 고른 날만. levels 는 RATINGS 의 순서(0 = 最高), 하루에 여럿일 수 있음
  const trend = days.map((e, i) => ({ day: Number(e.entry_date.slice(8)), levels: pages[i].ratings.map((id) => RATINGS.findIndex((r) => r.id === id)) }))
    .filter((d) => d.levels.length);
  return { days, activity, totalMinutes, trend, ratings, averageSleep };
}

// 날짜는 항상 브라우저 현지 시간의 YYYY-MM-DD로 다룹니다
export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseDay = (s) => new Date(`${s}T00:00:00`);
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const isDay = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseDay(s).getTime());

/** 달력 한 달 칸(월요일부터): 앞뒤 빈칸은 null */
export function monthCells(year, month) {
  const first = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const cells = Array.from({ length: first }, () => null);
  for (let d = 1; d <= count; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7) cells.push(null);
  return cells;
}

export const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#0031B0");

/* ---------- 첫 화면 시계 ---------- */
/** 한국 시간(UTC+9, 서머타임 없음)의 연월일시분초 */
export function kstParts(ms) {
  const d = new Date(ms + 9 * 3600 * 1000);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() };
}

/** 2026 → ’26 */
export const yearMark = (y) => `’${String(y).slice(-2)}`;

export function clockText(ms) {
  const t = kstParts(ms), p = (n) => String(n).padStart(2, "0");
  return `${t.y}년 ${t.mo}월 ${t.d}일 ${p(t.h)}:${p(t.mi)}:${p(t.s)}`;
}

/** 서버 시각 표본들 중 왕복이 가장 짧은 것으로 기기 시계와의 차이(ms)를 구함 */
export function clockOffset(samples) {
  const ok = samples.filter((x) => Number.isFinite(x.server) && x.received >= x.sent);
  if (!ok.length) return null;
  const best = ok.reduce((a, b) => (b.received - b.sent < a.received - a.sent ? b : a));
  return { offset: best.server - (best.sent + best.received) / 2, error: (best.received - best.sent) / 2 };
}

/* ---------- 서식 있는 본문 ---------- */
// 서식 있는 본문은 이 표시로 시작하는 HTML로 저장. 표시가 없으면 예전 방식의 그냥 글
export const RICH_MARK = "<!--rich-->";
export const isRich = (content) => typeof content === "string" && content.startsWith(RICH_MARK);

const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };
/** 검색, 미리보기, 빈 글 확인용 글자만 뽑기 */
export function plainText(content) {
  if (!isRich(content)) return content ?? "";
  return content.slice(RICH_MARK.length)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(div|p|li|blockquote)>/gi, "\n")
    .replace(/<span data-note="([^"]*)"><\/span>/g, "[$1]")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m])
    .replace(/\n+$/, "");
}

/* ---------- MEIROBOOK 독서 기록 → 타임테이블 ---------- */
/** 독서 기록 중 그날(새벽 6시~다음 날 6시) 타임테이블 칸. 한 칸(10분)에서 5분 이상 읽었으면 칠함 */
export function readingSlots(sessions, day, now = Date.now()) {
  const dayStart = Date.parse(`${day}T00:00:00Z`) - 9 * 3600 * 1000 + START_HOUR * 3600 * 1000;
  const slotMs = 60 * 60 * 1000 / SLOTS_PER_HOUR, count = HOURS.length * SLOTS_PER_HOUR;
  const covered = new Map();
  for (const s of sessions) {
    const end = s.ended_at ? Date.parse(s.ended_at) : now;
    // 멈춘 구간을 뺀 실제로 읽은 구간
    const pauses = (s.pauses ?? []).map((p) => [Date.parse(p.from), p.to ? Date.parse(p.to) : end]).sort((a, b) => a[0] - b[0]);
    let cur = Date.parse(s.started_at);
    const parts = [];
    for (const [a, b] of pauses) { if (a > cur) parts.push([cur, Math.min(a, end)]); cur = Math.max(cur, b); }
    if (cur < end) parts.push([cur, end]);
    for (const [a, b] of parts) {
      for (let i = Math.max(0, Math.floor((a - dayStart) / slotMs)); i < Math.min(count, Math.ceil((b - dayStart) / slotMs)); i++) {
        const lo = Math.max(a, dayStart + i * slotMs), hi = Math.min(b, dayStart + (i + 1) * slotMs);
        if (hi > lo) covered.set(i, (covered.get(i) ?? 0) + (hi - lo));
      }
    }
  }
  return [...covered].filter(([, ms]) => ms >= slotMs / 2).map(([i]) => i).sort((a, b) => a - b);
}

/** 비어 있는 칸에만 독서를 칠함 (직접 칠한 칸은 그대로) */
export function mergeReading(timetable, slots, labelId) {
  const next = { ...timetable };
  for (const s of slots) if (!next[s]) next[s] = labelId;
  return next;
}

/* ---------- 종이 일기장 양식 ---------- */
export const RATINGS = [
  { id: "best", name: "最高" },
  { id: "good", name: "좋음" },
  { id: "normal", name: "普通" },
  { id: "bad", name: "별로" },
];
const text = (v) => (typeof v === "string" ? v : "");
const hour = (v) => (typeof v === "number" && v >= 0 && v <= 24 ? v : null);

/** 저장된 값이 없거나 예전 일기여도 항상 빈칸이 다 있는 양식을 돌려줌 */
export function normalizePage(raw) {
  const p = raw && typeof raw === "object" ? raw : {};
  const list = (v) => (Array.isArray(v) ? v : []);
  return {
    ratings: pickFrom(RATINGS, p.ratings ?? p.rating),
    sleepStart: hour(p.sleepStart),
    sleepEnd: hour(p.sleepEnd),
    gratitude: [0, 1, 2].map((i) => text(list(p.gratitude)[i])),
    todos: [0, 1, 2].map((i) => ({ text: text(list(p.todos)[i]?.text), done: list(p.todos)[i]?.done === true })),
    memo: text(p.memo),
    // 색칠한 구간(from~to 칸, 양 끝 포함) 위에 적는 짧은 메모
    timeNotes: list(p.timeNotes).filter((n) => Number.isInteger(n?.from) && Number.isInteger(n?.to) && n.from <= n.to && typeof n.text === "string"),
  };
}

export const pageTexts = (p) => [...p.gratitude, ...p.todos.map((t) => t.text), p.memo, ...p.timeNotes.map((n) => n.text)].filter((s) => s.trim());
export const isPageEmpty = (p) => !p.ratings.length && p.sleepStart === null && p.sleepEnd === null && !pageTexts(p).length && !p.todos.some((t) => t.done);

/** 잠든 시각에서 일어난 시각까지. 자정을 넘기면 다음 날로 계산 */
export const sleepHours = (p) => (p.sleepStart === null || p.sleepEnd === null ? null : (p.sleepEnd - p.sleepStart + 24) % 24);

/* ---------- 색칠한 시간의 메모 ---------- */
/** 같은 색이 이어진 구간들. notes에 적힌 구간(빈 메모 포함)은 옆 칸과 색이 같아도 따로 나뉨 */
export function timeBlocks(t, notes) {
  const blocks = [];
  let last = null, lastNote;
  for (let slot = 0; slot < HOURS.length * SLOTS_PER_HOUR; slot++) {
    const labelId = t[slot];
    if (!labelId) continue;
    const note = notes.find((n) => n.from <= slot && slot <= n.to);
    if (last && last.to === slot - 1 && last.labelId === labelId && lastNote === note) last.to = slot;
    else { last = { from: slot, to: slot, labelId, text: note?.text ?? "" }; lastNote = note; blocks.push(last); }
  }
  return blocks;
}

export const setTimeNote = (notes, { from, to }, value) =>
  [...notes.filter((n) => n.to < from || n.from > to), { from, to, text: value }].sort((a, b) => a.from - b.from);

/** 다시 칠하거나 지운 칸은 메모 구간에서 빠짐. 가운데가 잘리면 앞쪽에 메모가 남음 */
export function trimTimeNotes(notes, before, after) {
  const kept = (slot) => !!after[slot] && after[slot] === before[slot];
  return notes.flatMap((n) => {
    let from = n.from;
    while (from <= n.to && !kept(from)) from++;
    if (from > n.to) return [];
    let to = from;
    while (to < n.to && kept(to + 1)) to++;
    return [from === n.from && to === n.to ? n : { ...n, from, to }];
  });
}

/** 한 번에 칠한 칸을 한 구간으로 남김(빈 메모). 그래서 같은 색을 이어 칠해도 앞 구간과 합쳐지지 않음 */
export function strokeNotes(notes, before, after) {
  const out = trimTimeNotes(notes, before, after);
  let run = null;
  for (let slot = 0; slot < HOURS.length * SLOTS_PER_HOUR; slot++) {
    if (!after[slot] || after[slot] === before[slot]) { run = null; continue; }
    if (run) run.to = slot; else out.push(run = { from: slot, to: slot, text: "" });
  }
  return out.sort((a, b) => a.from - b.from);
}

/** 근무 한 번이 차지하는 그날 칸. 끝 시각이 이르면 다음 날까지 일한 것. 시각을 안 적은 일당은 빈 배열 */
export function workSlots(shift, day) {
  const start = Date.parse(`${shift.work_date}T${shift.start_time.slice(0, 5)}:00+09:00`);
  let end = Date.parse(`${shift.work_date}T${shift.end_time.slice(0, 5)}:00+09:00`);
  if (start === end) return [];
  if (end < start) end += 86400000;
  return readingSlots([{ started_at: new Date(start).toISOString(), ended_at: new Date(end).toISOString() }], day);
}
/** 비어 있는 칸에만 근무를 칠하고, 새로 칠한 구간마다 일하는 곳 이름을 메모로 적음 */
export function putWork(timetable, notes, slots, labelId, name) {
  const next = mergeReading(timetable, slots, labelId);
  const fresh = (n) => !timetable[n.from] && next[n.from] && !n.text;
  return { timetable: next, timeNotes: strokeNotes(notes, timetable, next).map((n) => (fresh(n) ? { ...n, text: name.slice(0, 20) } : n)) };
}

/** 메모를 적을 자리: 구간 안에서 가장 넓은 네모(같으면 가로로 긴 쪽). 왼쪽 표와 오른쪽 표에 걸치지는 않음 */
export function noteBox({ from, to }) {
  const N = SLOTS_PER_HOUR, half = HOURS.length / 2;
  const first = Math.floor(from / N), last = Math.floor(to / N);
  let best = { row: 0, rows: 0, start: 0, length: 0 };
  for (let row = first; row <= last; row++) {
    let start = 0, end = N;
    for (let r = row; r <= last && Math.floor(r / half) === Math.floor(row / half); r++) {
      start = Math.max(start, from - r * N);
      end = Math.min(end, to - r * N + 1);
      const rows = r - row + 1, length = end - start;
      if (length <= 0) break;
      const area = rows * length, top = best.rows * best.length;
      if (area > top || (area === top && length > best.length)) best = { row, rows, start, length };
    }
  }
  return best;
}
/** 글자 폭 어림(글자 크기의 몇 배인지). 한글·한자는 1, 나머지는 0.6 */
export const textEms = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.6), 0);

export const slotTime = (slot) => `${String((START_HOUR + Math.floor(slot / SLOTS_PER_HOUR)) % 24).padStart(2, "0")}:${slot % SLOTS_PER_HOUR}0`;

/** 표는 왼쪽(06~17시)과 오른쪽(18~05시)으로 나뉘므로, 걸친 구간은 둘로 나눠 그림 */
export function splitHalves(block) {
  const mid = HOURS.length / 2 * SLOTS_PER_HOUR;
  return block.from < mid && block.to >= mid ? [{ ...block, to: mid - 1 }, { ...block, from: mid }] : [block];
}

/** 구간 둘레의 선분들(SVG path). 한 칸이 가로세로 1, 표 하나는 6×12 */
export function outlinePath({ from, to }) {
  const N = SLOTS_PER_HOUR, half = HOURS.length / 2;
  const has = (s) => s >= from && s <= to;
  let d = "";
  for (let s = from; s <= to; s++) {
    const c = s % N, r = Math.floor(s / N) % half;
    if (r === 0 || !has(s - N)) d += `M${c} ${r}h1`;
    if (r === half - 1 || !has(s + N)) d += `M${c} ${r + 1}h1`;
    if (c === 0 || !has(s - 1)) d += `M${c} ${r}v1`;
    if (c === N - 1 || !has(s + 1)) d += `M${c + 1} ${r}v1`;
  }
  return d;
}

/** 12.5%로 칠한 색 위의 글자색: 같은 색을 쓰되, 흐린 색이면 읽힐 만큼만 진하게(다크모드는 밝게) */
export function noteInk(hex, dark = false) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (c) => { const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const color = rgb(hex), paper = rgb(dark ? "#26201b" : "#fffdf8"), end = dark ? 255 : 0;
  const fill = lum(color.map((v, i) => v * 0.125 + paper[i] * 0.875));
  for (let k = 0; ; k += 0.05) {
    const ink = color.map((v) => Math.round(v + (end - v) * Math.min(k, 1)));
    const [a, b] = [lum(ink), fill].sort((x, y) => y - x);
    if ((a + 0.05) / (b + 0.05) >= 4.5 || k >= 1) return `#${ink.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }
}

/* ---------- 習慣 ---------- */
export const HABIT_ROWS = 10;
export function normalizeHabits(raw) {
  const list = Array.isArray(raw) ? raw : [];
  return Array.from({ length: HABIT_ROWS }, (_, i) => ({
    name: text(list[i]?.name),
    days: Array.isArray(list[i]?.days) ? list[i].days.filter((d) => Number.isInteger(d)) : [],
  }));
}
export const toggleDay = (habit, day) => ({ ...habit, days: habit.days.includes(day) ? habit.days.filter((d) => d !== day) : [...habit.days, day].sort((a, b) => a - b) });

/* ---------- 메모 검색 ---------- */
export function searchMemos(memos, query, from = "", to = "") {
  const needle = query.trim().toLocaleLowerCase();
  return memos.filter((m) => (!needle || `${plainText(m.content)}\n${m.notes}`.toLocaleLowerCase().includes(needle)) && (!from || m.memo_date >= from) && (!to || m.memo_date <= to));
}

/* ---------- 책장 ---------- */
export const isMonth = (s) => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export function addMonths(month, n) {
  const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + n, 1);
  return ymd(d).slice(0, 7);
}
/** 책장에 꽂을 달: 가장 이른 기록부터 이번 달까지 빠짐없이. 이번 달 이후는 기록이 있는 달까지만 */
export function shelfMonths(recorded, thisMonth) {
  const all = [...recorded, thisMonth].sort();
  const months = [];
  for (let m = all[0]; m <= all.at(-1); m = addMonths(m, 1)) months.push(m);
  return months;
}

/* ---------- 사진 배치 ---------- */
/** 사진들을 box(가로/세로) 비율의 칸에 꽉 채우는 배치. 순서를 지키며 칸을 가로나 세로로 계속 나눔.
 *  전체 비율이 칸과 가장 비슷하고(덜 잘리고) 너무 작은 사진이 없는 것을 고름.
 *  결과는 { i, r } 또는 { dir: "row" | "column", kids: [둘], r } */
export function collage(ratios, box) {
  const n = ratios.length;
  if (!n) return null;
  const best = ratios.map(() => []);
  ratios.forEach((r, i) => { best[i][i] = [{ i, r, min: 1 }]; });
  for (let size = 2; size <= n; size++) {
    for (let a = 0, z = size - 1; z < n; a++, z++) {
      const found = new Map(); // 비율이 거의 같은 배치는 가장 작은 사진이 더 큰 것 하나만 남김
      const add = (dir, x, y, r, share) => {
        const key = Math.round(Math.log(r) * 12), min = Math.min(x.min * share, y.min * (1 - share));
        if (!(found.get(key)?.min >= min)) found.set(key, { dir, kids: [x, y], r, min });
      };
      for (let m = a; m < z; m++) for (const x of best[a][m]) for (const y of best[m + 1][z]) {
        add("row", x, y, x.r + y.r, x.r / (x.r + y.r));
        add("column", x, y, 1 / (1 / x.r + 1 / y.r), y.r / (x.r + y.r));
      }
      best[a][z] = [...found.values()];
    }
  }
  const cost = (c) => Math.abs(Math.log(c.r / box)) + Math.max(0, 0.5 - c.min * n);
  return best[0][n - 1].reduce((a, b) => (cost(b) < cost(a) ? b : a));
}
