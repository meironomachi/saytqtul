import { describe, it, expect } from "vitest";
import { addMood, HOURS, minutesByLabel, slotIndex, paintRange, monthlyReport, searchEntries, readDraft, draftKey, WEATHER, normalizePage, isPageEmpty, sleepHours, normalizeHabits, toggleDay, searchMemos, shelfMonths, timeBlocks, setTimeNote, trimTimeNotes, noteCell, slotTime, type DiaryRecord } from "@/lib/diary";

describe("diary rules", () => {
  it("allows at most 5 mood tags", () => {
    let m = [] as ReturnType<typeof addMood>;
    for (const id of ["a", "b", "c", "d", "e", "f"]) m = addMood(m, id);
    expect(m.length).toBe(5);
  });
  it("timetable runs 06 to 29 in 10-minute slots", () => {
    expect(HOURS[0]).toBe(6);
    expect(HOURS[HOURS.length - 1]).toBe(29);
    expect(slotIndex(29, 5)).toBe(143);
  });
  it("counts 10 minutes per slot", () => {
    expect(minutesByLabel({ 0: "x", 1: "x", 7: "y" })).toEqual({ x: 20, y: 10 });
  });
});

const entries: DiaryRecord[] = [
  { id: "1", entry_date: "2026-10-22", title: "산책", content: "공원에서 행복한 하루", moods: [{ label_id: "happy", score: 80 }], timetable: { 0: "walk", 1: "walk" }, photos: [], weather: "sunny", page: normalizePage(null) },
  { id: "2", entry_date: "2026-10-23", title: "독서", content: "책을 읽었다", moods: [{ label_id: "happy", score: 40 }], timetable: { 5: "walk" }, photos: [], weather: null, page: normalizePage(null) },
  { id: "3", entry_date: "2026-11-01", title: "다음 달", content: "공원", moods: [], timetable: {}, photos: [], weather: null, page: normalizePage(null) },
];

describe("diary additions", () => {
  it("monthly moods average scores only within the chosen month", () => {
    const r = monthlyReport(entries, "2026-10", [{ id: "happy", kind: "mood", name: "행복", color: "blue" }]);
    expect(r.days.length).toBe(2);
    expect(r.moods[0]).toMatchObject({ count: 2, average: 60 });
    expect(r.trend[0]).toEqual({ day: "22", happy: 80 });
  });
  it("activity statistics total ten-minute slots separately from moods", () => {
    const r = monthlyReport(entries, "2026-10", [{ id: "walk", kind: "activity", name: "산책", color: "green" }]);
    expect(r.totalMinutes).toBe(30);
    expect(r.activity[0]?.minutes).toBe(30);
    expect(r.moods).toEqual([]);
  });
  it("search combines text, tag and inclusive date filters", () => {
    expect(searchEntries(entries, "공원", "happy", "2026-10-22", "2026-10-22").map((e) => e.id)).toEqual(["1"]);
    expect(searchEntries(entries, "", "walk").map((e) => e.id)).toEqual(["2", "1"]);
  });
  it("timeline sorts newest dates first", () => {
    expect(searchEntries(entries, "").map((e) => e.id)).toEqual(["3", "2", "1"]);
  });
  it("weather offers distinct selectable values", () => {
    expect(WEATHER.map((w) => w.id)).toEqual(["sunny", "cloudy", "rainy", "snowy", "windy"]);
  });
  it("drafts are isolated by user and date and do not supersede newer saved entries", () => {
    expect(draftKey("a", "2026-10-23")).not.toBe(draftKey("b", "2026-10-23"));
    expect(draftKey("a", "2026-10-23")).not.toBe(draftKey("a", "2026-10-24"));
    const raw = JSON.stringify({ updatedAt: Date.parse("2026-10-23T04:00:00Z"), fields: entries[0] });
    expect(readDraft(raw, "2026-10-23T03:00:00Z")?.content).toBe("공원에서 행복한 하루");
    expect(readDraft(raw, "2026-10-23T05:00:00Z")).toBeNull();
  });
  it("drag paints all skipped slots forward or backward and erases them", () => {
    expect(paintRange({}, 2, 5, "walk")).toEqual({ 2: "walk", 3: "walk", 4: "walk", 5: "walk" });
    expect(paintRange({}, 5, 2, "walk")).toEqual({ 2: "walk", 3: "walk", 4: "walk", 5: "walk" });
    expect(paintRange({ 1: "walk", 2: "walk", 3: "walk" }, 2, 3, null)).toEqual({ 1: "walk" });
  });
});

describe("paper format", () => {
  it("fills missing or malformed page data with an empty form", () => {
    expect(isPageEmpty(normalizePage(undefined))).toBe(true);
    const p = normalizePage({ rating: "??", sleepStart: 99, gratitude: ["a"], todos: [{ text: "b", done: true }], memo: 3 });
    expect(p).toEqual({ rating: null, sleepStart: null, sleepEnd: null, gratitude: ["a", "", ""], todos: [{ text: "b", done: true }, { text: "", done: false }, { text: "", done: false }], memo: "", timeNotes: [] });
  });
  it("counts sleep across midnight", () => {
    expect(sleepHours({ sleepStart: 23.5, sleepEnd: 7 })).toBe(7.5);
    expect(sleepHours({ sleepStart: 1, sleepEnd: 8 })).toBe(7);
    expect(sleepHours({ sleepStart: null, sleepEnd: 8 })).toBeNull();
  });
  it("restores drafts written before the paper format", () => {
    const { page: _page, ...old } = entries[0]!;
    expect(readDraft(JSON.stringify({ updatedAt: 1, fields: old }))?.page).toEqual(normalizePage(null));
  });
  it("search also finds gratitude, todo and memo text", () => {
    const e = { ...entries[1]!, page: normalizePage({ gratitude: ["따뜻한 커피"] }) };
    expect(searchEntries([e], "커피").length).toBe(1);
    expect(searchMemos([{ id: "m", memo_date: "2026-10-01", content: "책 목록", notes: "" }], "목록", "2026-10-02")).toEqual([]);
  });
  it("habit sheet always has ten rows and toggles days", () => {
    const rows = normalizeHabits([{ name: "물", days: [3] }]);
    expect(rows.length).toBe(10);
    expect(toggleDay(rows[0]!, 1).days).toEqual([1, 3]);
    expect(toggleDay(rows[0]!, 3).days).toEqual([]);
  });
  it("report averages sleep and counts ratings", () => {
    const e = { ...entries[0]!, page: normalizePage({ rating: "best", sleepStart: 0, sleepEnd: 7 }) };
    const r = monthlyReport([e, entries[1]!], "2026-10", []);
    expect(r.averageSleep).toBe(7);
    expect(r.ratings[0]).toMatchObject({ id: "best", count: 1 });
  });
});

describe("notes on painted time", () => {
  const table = paintRange({}, 0, 11, "home");
  const notes = setTimeNote([], { from: 0, to: 5 }, "빨래");
  it("splits a same-colour run where a note ends", () => {
    expect(timeBlocks(table, notes)).toEqual([
      { from: 0, to: 5, labelId: "home", text: "빨래" },
      { from: 6, to: 11, labelId: "home", text: "" },
    ]);
    expect(timeBlocks(table, []).length).toBe(1);
  });
  it("keeps the note on what remains after erasing or repainting", () => {
    expect(trimTimeNotes(notes, table, paintRange(table, 0, 1, null))).toEqual([{ from: 2, to: 5, text: "빨래" }]);
    expect(trimTimeNotes(notes, table, paintRange(table, 2, 3, "walk"))).toEqual([{ from: 0, to: 1, text: "빨래" }]);
    expect(trimTimeNotes(notes, table, paintRange(table, 0, 5, null))).toEqual([]);
    expect(trimTimeNotes(notes, table, paintRange(table, 0, 11, "home"))).toEqual(notes);
  });
  it("writes the note on the widest row of the block", () => {
    expect(noteCell({ from: 5, to: 9 })).toEqual({ row: 1, start: 0, length: 4 });
    expect(slotTime(0)).toBe("06:00");
    expect(slotTime(109)).toBe("00:10");
  });
});

describe("bookshelf", () => {
  it("adds a book for every month up to the current one", () => {
    expect(shelfMonths([], "2026-12")).toEqual(["2026-12"]);
    expect(shelfMonths(["2026-12"], "2027-01")).toEqual(["2026-12", "2027-01"]);
    expect(shelfMonths(["2026-10", "2026-12"], "2027-01")).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]);
  });
  it("keeps a later month only when it has records", () => {
    expect(shelfMonths(["2027-02"], "2027-01")).toEqual(["2027-01", "2027-02"]);
  });
});
