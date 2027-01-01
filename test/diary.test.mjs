// 실행: node --test test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { addMood, HOURS, minutesByLabel, slotIndex, paintRange, monthlyReport, searchEntries, readDraft, draftKey, WEATHER, monthCells, ymd, isDay, safeColor,
  normalizePage, isPageEmpty, weatherOf, sleepHours, timeBlocks, setTimeNote, trimTimeNotes, strokeNotes, noteBox, splitHalves, outlinePath, noteInk, slotTime, normalizeHabits, toggleDay, searchMemos, shelfMonths, collage } from "../js/diary.js";

test("기분 태그는 최대 5개", () => {
  let m = [];
  for (const id of ["a", "b", "c", "d", "e", "f"]) m = addMood(m, id);
  assert.equal(m.length, 5);
});

test("타임테이블은 06~29시, 10분 단위", () => {
  assert.equal(HOURS[0], 6);
  assert.equal(HOURS.at(-1), 29);
  assert.equal(slotIndex(29, 5), 143);
  assert.deepEqual(minutesByLabel({ 0: "x", 1: "x", 7: "y" }), { x: 20, y: 10 });
});

const entries = [
  { id: "1", entry_date: "2026-10-22", title: "산책", content: "공원에서 행복한 하루", moods: [{ label_id: "happy", score: 80 }], timetable: { 0: "walk", 1: "walk" }, photos: [], weather: "sunny" },
  { id: "2", entry_date: "2026-10-23", title: "독서", content: "책을 읽었다", moods: [{ label_id: "happy", score: 40 }], timetable: { 5: "walk" }, photos: [], weather: null },
  { id: "3", entry_date: "2026-11-01", title: "다음 달", content: "공원", moods: [], timetable: {}, photos: [], weather: null },
];

test("월간 리포트는 고른 달만 계산", () => {
  const r = monthlyReport(entries, "2026-10", [{ id: "happy", kind: "mood", name: "행복", color: "blue" }, { id: "walk", kind: "activity", name: "산책", color: "green" }]);
  assert.equal(r.days.length, 2);
  assert.deepEqual(r.trend, []);
  assert.equal(r.totalMinutes, 30);
});

test("검색은 글자, 태그, 날짜를 함께 거르고 최신순", () => {
  assert.deepEqual(searchEntries(entries, "공원", "happy", "2026-10-22", "2026-10-22").map((e) => e.id), ["1"]);
  assert.deepEqual(searchEntries(entries, "", "walk").map((e) => e.id), ["2", "1"]);
  assert.deepEqual(searchEntries(entries, "").map((e) => e.id), ["3", "2", "1"]);
});

test("날씨 값", () => {
  assert.deepEqual(WEATHER.map((w) => w.id), ["sunny", "cloudy", "rainy", "snowy", "windy"]);
});

test("임시저장은 사용자·날짜별이고 더 새 저장본을 덮지 않음", () => {
  assert.notEqual(draftKey("a", "2026-10-23"), draftKey("b", "2026-10-23"));
  const raw = JSON.stringify({ updatedAt: Date.parse("2026-10-23T04:00:00Z"), fields: entries[0] });
  assert.equal(readDraft(raw, "2026-10-23T03:00:00Z")?.content, "공원에서 행복한 하루");
  assert.equal(readDraft(raw, "2026-10-23T05:00:00Z"), null);
});

test("드래그는 건너뛴 칸까지 칠하고 지움", () => {
  assert.deepEqual(paintRange({}, 5, 2, "walk"), { 2: "walk", 3: "walk", 4: "walk", 5: "walk" });
  assert.deepEqual(paintRange({ 1: "walk", 2: "walk", 3: "walk" }, 2, 3, null), { 1: "walk" });
});

test("달력 칸과 날짜 도우미", () => {
  const cells = monthCells(2026, 9); // 2026년 10월: 목요일 시작, 월요일부터
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.slice(0, 3).every((c) => c === null), true);
  assert.equal(ymd(cells[3]), "2026-10-01");
  assert.equal(isDay("2026-10-23"), true);
  assert.equal(isDay("2026-13-99"), false);
  assert.equal(safeColor("red;x"), "#0031B0");
});

test("첫 화면 시계: 한국 시간, 연도 표시, 서버 시각 보정", async () => {
  const { kstParts, yearMark, clockText, clockOffset } = await import("../js/diary.js");
  // 2026-12-31 15:00:05 UTC = 2027-01-01 00:00:05 KST
  const ms = Date.UTC(2026, 11, 31, 15, 0, 5);
  assert.deepEqual(kstParts(ms), { y: 2027, mo: 1, d: 1, h: 0, mi: 0, s: 5 });
  assert.equal(yearMark(2026), "’26");
  assert.equal(yearMark(2027), "’27");
  assert.equal(clockText(ms), "2027년 1월 1일 00:00:05");
  const r = clockOffset([
    { sent: 1000, received: 1400, server: 6000 },
    { sent: 2000, received: 2100, server: 7300 }, // 왕복이 가장 짧음 → 중간 2050 기준 +5250
    { sent: 3000, received: 2900, server: 1 }, // 잘못된 표본은 버림
  ]);
  assert.deepEqual(r, { offset: 5250, error: 50 });
  assert.equal(clockOffset([]), null);
});

test("서식 있는 본문: 예전 글은 그대로, 서식 글은 글자만 뽑아 검색", async () => {
  const { isRich, plainText, RICH_MARK, searchEntries } = await import("../js/diary.js");
  assert.equal(isRich("그냥 <b>글</b>"), false);
  assert.equal(plainText("그냥 <b>글</b>"), "그냥 <b>글</b>"); // 예전 글은 꺾쇠도 글자 그대로
  const rich = `${RICH_MARK}<div><b>굵은</b> 글 &amp; <mark>형광</mark></div><div>둘째 줄<br></div>`;
  assert.equal(isRich(rich), true);
  assert.equal(plainText(rich), "굵은 글 & 형광\n둘째 줄");
  const list = [{ id: "r", entry_date: "2026-10-24", title: "", content: rich, moods: [], timetable: {} }];
  assert.equal(searchEntries(list, "형광").length, 1);
  assert.equal(searchEntries(list, "mark").length, 0); // 태그 이름으로는 안 찾아짐
});

test("독서 기록을 그날 타임테이블 칸으로 (새벽 6시 기준, 멈춘 시간 제외)", async () => {
  const { readingSlots, mergeReading, slotIndex } = await import("../js/diary.js");
  // 한국 21:10~21:52, 21:30~21:40 멈춤
  const s = { started_at: "2026-10-23T12:10:00Z", ended_at: "2026-10-23T12:52:00Z", pauses: [{ from: "2026-10-23T12:30:00Z", to: "2026-10-23T12:40:00Z" }] };
  // 21:10, 21:20 칸 + 21:40 칸(10분) + 21:50 칸은 2분이라 안 칠함
  assert.deepEqual(readingSlots([s], "2026-10-23"), [slotIndex(21, 1), slotIndex(21, 2), slotIndex(21, 4)]);
  // 새벽 1시 독서는 전날 일기의 25시 칸
  const late = { started_at: "2026-10-23T16:00:00Z", ended_at: "2026-10-23T16:20:00Z", pauses: [] };
  assert.deepEqual(readingSlots([late], "2026-10-23"), [slotIndex(25, 0), slotIndex(25, 1)]);
  assert.deepEqual(readingSlots([late], "2026-10-24"), []);
  // 직접 칠한 칸은 덮지 않음
  assert.deepEqual(mergeReading({ 5: "study" }, [5, 6], "read"), { 5: "study", 6: "read" });
});

test("종이 양식: 비었거나 잘못된 값도 빈칸이 다 있는 양식이 됨", () => {
  assert.equal(isPageEmpty(normalizePage(undefined)), true);
  assert.deepEqual(normalizePage({ rating: "??", sleepStart: 99, gratitude: ["a"], todos: [{ text: "b", done: true }], memo: 3 }), {
    ratings: [], sleepStart: null, sleepEnd: null, gratitude: ["a", "", ""],
    todos: [{ text: "b", done: true }, { text: "", done: false }, { text: "", done: false }], memo: "", timeNotes: [],
  });
  const { page, ...old } = { ...entries[0], page: null };
  assert.deepEqual(readDraft(JSON.stringify({ updatedAt: 1, fields: old })).page, normalizePage(null));
});

test("수면 시간은 자정을 넘겨도 셈", () => {
  assert.equal(sleepHours({ sleepStart: 23.5, sleepEnd: 7 }), 7.5);
  assert.equal(sleepHours({ sleepStart: null, sleepEnd: 7 }), null);
  const r = monthlyReport([{ ...entries[0], page: { rating: "best", sleepStart: 0, sleepEnd: 7 } }], "2026-10", []);
  assert.equal(r.averageSleep, 7);
  assert.equal(r.ratings[0].count, 1);
  assert.deepEqual(r.trend, [{ day: 22, levels: [0] }]);
});

test("색칠 메모: 같은 색도 메모가 끝나는 곳에서 나뉘고, 지운 칸은 빠짐", () => {
  const table = paintRange({}, 0, 11, "home"), notes = setTimeNote([], { from: 0, to: 5 }, "빨래");
  assert.deepEqual(timeBlocks(table, notes), [{ from: 0, to: 5, labelId: "home", text: "빨래" }, { from: 6, to: 11, labelId: "home", text: "" }]);
  assert.deepEqual(trimTimeNotes(notes, table, paintRange(table, 0, 1, null)), [{ from: 2, to: 5, text: "빨래" }]);
  assert.deepEqual(trimTimeNotes(notes, table, paintRange(table, 2, 3, "walk")), [{ from: 0, to: 1, text: "빨래" }]);
  assert.deepEqual(trimTimeNotes(notes, table, paintRange(table, 0, 11, "home")), notes);
  assert.deepEqual(noteBox({ from: 5, to: 9 }), { row: 1, rows: 1, start: 0, length: 4 });
  assert.deepEqual(noteBox({ from: 107, to: 149 - 6 }), { row: 18, rows: 6, start: 0, length: 6 }); // 23:50~06:00 취침
  assert.deepEqual(noteBox({ from: 66, to: 95 }), { row: 12, rows: 4, start: 0, length: 6 }); // 두 표에 걸친 구간
  assert.equal(slotTime(109), "00:10");
});

test("같은 색도 따로 칠하면 나뉜 구간", () => {
  const one = paintRange({}, 0, 5, "home"), a = strokeNotes([], {}, one);
  const two = paintRange(one, 6, 11, "home"), b = strokeNotes(a, one, two);
  assert.deepEqual(timeBlocks(two, b).map((x) => [x.from, x.to]), [[0, 5], [6, 11]]);
  // 앞 구간까지 겹쳐 그어도 앞 구간과 그 메모는 그대로
  const c = strokeNotes(setTimeNote(a, { from: 0, to: 5 }, "빨래"), one, paintRange(one, 3, 9, "home"));
  assert.deepEqual(c, [{ from: 0, to: 5, text: "빨래" }, { from: 6, to: 9, text: "" }]);
  assert.deepEqual(strokeNotes(b, two, paintRange(two, 0, 5, null)), [{ from: 6, to: 11, text: "" }]);
  assert.equal(isPageEmpty(normalizePage({ timeNotes: b })), true);
});

test("습관표는 열 줄, 날짜는 눌러서 켜고 끔", () => {
  const rows = normalizeHabits([{ name: "물", days: [3] }]);
  assert.equal(rows.length, 10);
  assert.deepEqual(toggleDay(rows[0], 1).days, [1, 3]);
  assert.deepEqual(toggleDay(rows[0], 3).days, []);
});

test("검색은 양식의 다른 칸과 메모도 찾음", () => {
  assert.equal(searchEntries([{ ...entries[0], page: { gratitude: ["커피"] } }], "커피").length, 1);
  assert.equal(searchMemos([{ memo_date: "2026-10-01", content: "<!--rich--><b>책</b> 목록", notes: "" }], "책 목록").length, 1);
});

test("책장은 첫 기록부터 이번 달까지 빠짐없이", () => {
  assert.deepEqual(shelfMonths([], "2026-12"), ["2026-12"]);
  assert.deepEqual(shelfMonths(["2026-11"], "2027-01"), ["2026-11", "2026-12", "2027-01"]);
  assert.deepEqual(shelfMonths(["2027-02"], "2027-01"), ["2027-01", "2027-02"]);
});

test("사진 배치: 모든 사진이 순서대로 한 번씩, 가로 사진은 쌓고 세로 사진은 나란히", () => {
  const order = (c) => (c.kids ? c.kids.flatMap(order) : [c.i]);
  assert.equal(collage([], 1), null);
  assert.equal(collage([1.5, 1.5], 0.75).dir, "column");
  assert.equal(collage([0.7, 0.7], 1.4).dir, "row");
  for (const n of [1, 5, 9, 14]) for (const box of [0.5, 1]) {
    const c = collage(Array(n).fill(1.3), box);
    assert.deepEqual(order(c), Array.from({ length: n }, (_, i) => i));
    if (n > 1) assert.ok(Math.abs(Math.log(c.r / box)) < 0.5, `${n}장 ${c.r}`);
  }
});

test("구간 테두리: 두 표에 걸치면 나누고, 바깥 변만 그림", () => {
  assert.deepEqual(splitHalves({ from: 70, to: 80 }), [{ from: 70, to: 71 }, { from: 72, to: 80 }]);
  assert.deepEqual(splitHalves({ from: 72, to: 80 }), [{ from: 72, to: 80 }]);
  assert.equal(outlinePath({ from: 7, to: 7 }), "M1 1h1M1 2h1M1 1v1M2 1v1");
  assert.equal(outlinePath({ from: 0, to: 11 }).split("M").length - 1, 16); // 6×2 네모의 둘레
  assert.equal(noteInk("#0031b0").length, 7);
  assert.notEqual(noteInk("#ffd400"), "#ffd400"); // 노랑은 읽히게 진해짐
});

test("天氣와 氣分은 여러 개. 하나만 적힌 예전 일기도 읽음", () => {
  assert.deepEqual(weatherOf({ weather: "rainy", page: {} }), ["rainy"]);
  assert.deepEqual(weatherOf({ weather: "sunny", page: { weather: ["snowy", "sunny", "??"] } }), ["sunny", "snowy"]);
  assert.deepEqual(weatherOf({ weather: null, page: { weather: [] } }), []);
  assert.deepEqual(normalizePage({ rating: "good" }).ratings, ["good"]);
  assert.deepEqual(normalizePage({ ratings: ["bad", "best"] }).ratings, ["best", "bad"]);
  assert.deepEqual(readDraft(JSON.stringify({ updatedAt: 1, fields: { ...entries[0], weather: "sunny" } })).weather, ["sunny"]);
});
