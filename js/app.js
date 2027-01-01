import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=202701011655";
import {
  MAX_MOODS, HOURS, SLOTS_PER_HOUR, WEATHER, RATINGS, addMood, slotIndex, paintRange, minutesByLabel, durationText, shortDuration,
  draftKey, readDraft, searchEntries, searchMemos, monthlyReport, ymd, parseDay, addDays, isDay, monthCells, safeColor,
  clockText, clockOffset, plainText, readingSlots, mergeReading, workSlots, putWork,
  normalizePage, isPageEmpty, weatherOf, sleepHours, timeBlocks, setTimeNote, trimTimeNotes, strokeNotes, noteBox, textEms, slotTime, splitHalves, outlinePath, noteInk,
  normalizeHabits, toggleDay, isMonth, addMonths, shelfMonths, collage,
} from "./diary.js?v=202701011655";
import { richEditor, toHtml } from "./richtext.js?v=202701011655";

const BUCKET = "diary-photos";
const app = document.getElementById("app");
let sb = null;
const state = { user: null, profile: null, isAdmin: false, labels: [] };
// 화면을 떠날 때(다른 날짜, 다른 메뉴, 탭 닫기) 임시저장을 마무리하는 함수
let leaveHook = null;
window.addEventListener("pagehide", () => leaveHook?.());
// 다른 앱에 다녀오면 다른 기기에서 바뀐 내용을 다시 받음 (習慣, 메모, 책장)
let refreshHook = null;
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") leaveHook?.(); else refreshHook?.(); });
// 사진 붙여넣기는 화면 어디에 붙여도 받음
let pasteHook = null;
document.addEventListener("paste", (e) => pasteHook?.(e), true);
// 타임테이블 칠하기는 손가락/마우스를 떼면 끝남
let endPaint = null;
window.addEventListener("pointerup", () => endPaint?.());
window.addEventListener("pointercancel", () => endPaint?.());

/* ---------- 도우미 ---------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
/** "2027-01" → "2027年 1月" */
const monthName = (m) => `${Number(m.slice(0, 4))}年 ${Number(m.slice(5, 7))}月`;
const longDate = (d) => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`;
const stamp = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

function toast(msg, kind = "") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $("#toasts").append(el);
  setTimeout(() => el.remove(), 2800);
}

const ICON = {
  books: '<path d="M4 4v16M8 4v16M12 4v16M15 5l5 15"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  sunny: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  cloudy: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>',
  rainy: '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M16 14v6M8 14v6M12 16v6"/>',
  snowy: '<path d="M2 12h20M12 2v20M20 16l-4-4 4-4M4 8l4 4-4 4M16 4l-4 4-4-4M8 20l4-4 4 4"/>',
  windy: '<path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2"/>',
  eraser: '<path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L11 21"/><path d="M22 21H7M5 11l9 9"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

/* ---------- 주소(#/경로?값) ---------- */
function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, query = ""] = raw.split("?");
  return { path, params: new URLSearchParams(query) };
}
const go = (hash, replace = false) => {
  if (replace) history.replaceState(null, "", hash); else history.pushState(null, "", hash);
  route();
};

/* ---------- 데이터 ---------- */
async function loadMe() {
  const uid = state.user.id;
  const [p, r] = await Promise.all([
    sb.from("profiles").select("nickname, approved").eq("id", uid).maybeSingle(),
    sb.from("user_roles").select("role").eq("user_id", uid).eq("role", "admin"),
  ]);
  state.profile = p.data;
  state.isAdmin = (r.data ?? []).length > 0;
}

async function loadLabels() {
  const { data } = await sb.from("labels").select("id, kind, name, color").order("created_at");
  state.labels = (data ?? []).map((l) => ({ ...l, color: safeColor(l.color) }));
  return state.labels;
}

async function loadEntries() {
  const { data, error } = await sb.from("entries").select("id, entry_date, title, content, moods, timetable, photos, weather, page")
    .eq("user_id", state.user.id).order("entry_date", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((e) => ({ ...e, moods: e.moods ?? [], timetable: e.timetable ?? {}, photos: e.photos ?? [], weather: weatherOf(e), page: normalizePage(e.page) }));
}

async function loadMemos() {
  const { data, error } = await sb.from("diary_memos").select("id, memo_date, content, notes, created_at").eq("user_id", state.user.id).order("memo_date", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** 입력이 잠시 멈추면 순서대로 저장. 실패한 값은 버리지 않고 다시 보냄 */
function autosaver(save, onStatus) {
  let pending = null, timer = null, running = 0, chain = Promise.resolve();
  const flush = () => {
    clearTimeout(timer);
    if (!pending) return chain;
    const next = pending;
    pending = null; running++;
    chain = chain.then(async () => {
      try { await save(next.value); if (!pending) onStatus("저장됨"); }
      catch { pending ??= next; onStatus("저장 안 됨", flush); toast("저장하지 못했습니다.", "error"); }
      finally { running--; }
    });
    return chain;
  };
  return {
    flush,
    schedule(value) { pending = { value }; onStatus("저장 중…"); clearTimeout(timer); timer = setTimeout(flush, 700); },
    cancel() { clearTimeout(timer); pending = null; return chain; },
    busy: () => pending !== null || running > 0,
  };
}
/** 자동 저장 상태 글. 실패하면 다시 시도 단추를 붙임 */
const statusTo = (el) => (msg, retry) => {
  el.textContent = msg;
  if (retry) { const b = document.createElement("button"); b.type = "button"; b.className = "retry"; b.textContent = "다시 시도"; b.onclick = retry; el.append(" ", b); }
};

/* ---------- 공통 틀 ---------- */
const today = () => ymd(new Date());
const thisMonth = () => today().slice(0, 7);
/** 한 권(한 달) 안의 네 곳. 日記는 이번 달이면 오늘, 지난 달이면 1일을 폄 */
const sections = (month) => [
  { path: "/book", label: "目次", cls: "t1", href: `#/book?month=${month}` },
  { path: "/calendar", label: "日記", cls: "t2", href: `#/calendar?date=${month === thisMonth() ? today() : `${month}-01`}` },
  { path: "/habits", label: "習慣", cls: "t3", href: `#/habits?month=${month}` },
  { path: "/memos", label: "메모", cls: "t4", href: `#/memos?month=${month}` },
];
const FINDERS = [
  { path: "/search", label: "검색", icon: "search" },
  { path: "/timeline", label: "타임라인", icon: "list" },
  { path: "/reports", label: "월간 리포트", icon: "chart" },
];
const finders = (current) => `<nav class="finders" aria-label="기록 찾아보기">${FINDERS.map((t) => `<a href="#${t.path}" ${t.path === current ? 'aria-current="page"' : ""}>${icon(t.icon)}${t.label}</a>`).join("")}</nav>`;

/** 종이 한 장. month가 있으면 그 달 책의 색인 탭이 붙음 */
function shell(current, inner, { month = null } = {}) {
  return `<div class="wrap">
    <header class="top">
      <div class="left">
        ${current === "/" ? "" : `<a class="btn outline sm" href="#/">${icon("books")}책장</a>`}
        <time class="brand-clock" data-clock>${clockText(nowMs())}</time>
      </div>
      <meiro-sites></meiro-sites>
      <meiro-account></meiro-account>
    </header>
    <div class="book">
      <main class="paper" id="page">${inner}</main>
      ${month ? `<nav class="index" aria-label="색인">${sections(month).map((s) => `<a class="${s.cls}" href="${s.href}" aria-label="${s.label}" ${s.path === current ? 'aria-current="page"' : ""}>${[...s.label].map((c) => `<span aria-hidden="true">${c}</span>`).join("")}</a>`).join("")}</nav>` : ""}
    </div>
  </div>`;
}

const spread = (left, right) => `<div class="spread"><div class="leaf">${left}</div><div class="leaf">${right}</div></div>`;
const loadFailed = '<p class="empty">기록을 불러오지 못했습니다. 새로고침해 주십시오.</p>';

/** 한 달 달력. 누른 날은 data-day로 받음 */
function calendarGrid(month, written, selected = "") {
  const now = today();
  return `<div class="cal-grid">${["月", "火", "水", "木", "金", "土", "日"].map((d) => `<span class="dow">${d}</span>`).join("")}
    ${monthCells(Number(month.slice(0, 4)), Number(month.slice(5)) - 1).map((d) => {
      if (!d) return "<span></span>";
      const s = ymd(d);
      return `<button type="button" class="${written.has(s) ? "written" : ""} ${s === now ? "today" : ""}" data-day="${s}" aria-pressed="${s === selected}" aria-label="${longDate(d)}${written.has(s) ? ", 일기 있음" : ""}">${d.getDate()}</button>`;
    }).join("")}</div>`;
}

/** 열린 달력이 화면 밖으로 나가면 나간 만큼 안쪽으로 옮김 */
function placePops() {
  $$("details.datepick[open] .pop").forEach((pop) => {
    pop.style.transform = "";
    const r = pop.getBoundingClientRect(), gap = 8;
    const width = document.documentElement.clientWidth, height = window.visualViewport?.height ?? innerHeight;
    const x = Math.max(gap - r.left, Math.min(0, width - gap - r.right));
    const y = Math.max(gap - r.top, Math.min(0, height - gap - r.bottom));
    pop.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  });
}
window.addEventListener("resize", placePops);

/** □年 □月 □日. 누르면 달력이 열림 */
function dateBoxes(host, day, written, onPick) {
  const [y, m, d] = day.split("-").map(Number);
  host.innerHTML = `<details class="datepick"><summary aria-label="${longDate(parseDay(day))}, 날짜 고르기"><b>${y}</b>年<b>${m}</b>月<b>${d}</b>日</summary><div class="pop"></div></details>`;
  let month = day.slice(0, 7);
  const pop = $(".pop", host);
  const draw = () => {
    pop.innerHTML = `<div class="cal-head"><button class="btn ghost sm" type="button" data-m="-1" aria-label="이전 달">${icon("left")}</button><span>${monthName(month)}</span><button class="btn ghost sm" type="button" data-m="1" aria-label="다음 달">${icon("right")}</button></div>${calendarGrid(month, written, day)}`;
    placePops();
  };
  draw();
  $("details", host).addEventListener("toggle", (e) => { if (e.target.open) { month = day.slice(0, 7); draw(); } });
  pop.onclick = (e) => {
    const b = e.target.closest("button");
    if (b?.dataset.m) { month = addMonths(month, Number(b.dataset.m)); draw(); }
    else if (b?.dataset.day) { $("details", host).open = false; onPick(b.dataset.day); }
  };
}
document.addEventListener("click", (e) => $$("details.datepick[open]").forEach((d) => { if (!e.composedPath().includes(d)) d.open = false; }));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $$("details.datepick[open]").forEach((d) => { d.open = false; }); });

// 라이트/다크 전환. 선택은 meiro.kr 전체가 같이 씀. 라이트에선 달, 다크에선 해 아이콘
const themeButton = (extra = "") => `<button class="btn ghost sm theme-btn ${extra}" type="button" data-act="theme" aria-label="라이트/다크 모드 바꾸기" title="라이트/다크 모드 바꾸기"><span class="moon">${icon("moon")}</span><span class="sun">${icon("sun")}</span></button>`;
document.addEventListener("click", (e) => {
  if (!e.target.closest('[data-act="theme"]')) return;
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("meiro-theme", root.dataset.theme); } catch { /* 테마 기억은 선택 사항 */ }
});

const waiting = () => `<div class="notice"><h2>승인을 기다리고 있습니다</h2><p>관리자가 가입을 승인하면 일기를 쓸 수 있습니다.</p></div>`;

/* ---------- 첫 화면 ---------- */
// 화면 곳곳의 현재 시각을 1초마다 함께 갱신 (data-clock, data-clock-src)
const nowMs = () => Date.now() + (clock?.offset ?? 0);
function tickClocks() {
  const t = nowMs();
  $$("[data-clock]").forEach((el) => { el.textContent = clockText(t); });
  $$("[data-clock-src]").forEach((el) => {
    el.textContent = !clock ? "한국 표준시" : clock.error === null ? "기기 시계 기준" : `표준시 서버 기준 · 오차 ±${(clock.error / 1000).toFixed(2)}초`;
  });
}
function startClocks() {
  const loop = () => { tickClocks(); if (shelfMonth && shelfMonth !== thisMonth()) route(); setTimeout(loop, 1000 - (nowMs() % 1000) + 5); }; // 초가 바뀌는 순간에 맞춤
  loop();
  syncClock().then(tickClocks);
}

// 서버(표준시에 맞춰진 Supabase) 시각과 기기 시계의 차이. 한 번 맞추면 다시 쓰지 않음
let clock = null;
async function syncClock() {
  if (clock) return clock;
  const samples = [];
  for (let i = 0; i < 3; i++) {
    const sent = Date.now();
    const { data, error } = await sb.rpc("server_time");
    const received = Date.now();
    if (error) break;
    samples.push({ sent, received, server: Date.parse(data) });
  }
  clock = clockOffset(samples) ?? { offset: 0, error: null };
  return clock;
}

function renderCover() {
  document.title = "内緒鳴書";
  app.innerHTML = `<a class="home-link" href="/" title="meiro.kr 처음으로">← MEIRO</a>${themeButton("corner")}<main class="cover-page"><div class="cover"><div>
    <h1>内緒鳴書</h1><i class="rule"></i>
    <p class="clock"><time data-clock></time><span data-clock-src>한국 표준시</span></p>
    <a class="btn primary lg" href="#/auth">로그인</a>
  </div></div></main>`;
  tickClocks();
}

/* ---------- 책장 ---------- */
let shelfMonth = null; // 책장을 띄운 달. 달이 바뀌면 새 책을 꽂으려고 다시 그림
async function renderShelf(_params, current) {
  document.title = "책장 — 内緒鳴書";
  if (blocked("/")) return;
  const uid = state.user.id;
  const [entries, memos, habits, books] = await Promise.all([
    sb.from("entries").select("entry_date").eq("user_id", uid), sb.from("diary_memos").select("memo_date").eq("user_id", uid),
    sb.from("diary_habits").select("month").eq("user_id", uid), sb.from("diary_books").select("month").eq("user_id", uid),
  ]);
  if (!current()) return;
  shelfMonth = thisMonth();
  refreshHook = route;
  const written = (entries.data ?? []).map((r) => r.entry_date.slice(0, 7));
  const months = shelfMonths([...written, ...(memos.data ?? []).map((r) => r.memo_date.slice(0, 7)), ...(habits.data ?? []).map((r) => r.month), ...(books.data ?? []).map((r) => r.month)], shelfMonth);
  const years = [...new Set(months.map((m) => m.slice(0, 4)))].reverse();
  app.innerHTML = shell("/", `<div class="sheet">
    <div class="sheet-head"><h1>内緒鳴書</h1>${finders()}</div>
    ${entries.error ? '<p class="error-text">지난 기록을 불러오지 못했습니다. 새로고침해 주십시오.</p>' : ""}
    ${years.map((y) => `<section><h2 class="year">${y}年</h2><ul class="shelf">${months.filter((m) => m.startsWith(y)).map((m) => {
      const n = written.filter((w) => w === m).length, k = Number(m.slice(5));
      return `<li><a class="volume t${(k - 1) % 4 + 1}" href="#/book?month=${m}" aria-label="${y}년 ${k}월 일기장, 일기 ${n}편"><b>${monthName(m)}</b><span>${m === shelfMonth ? "이번 달" : `${n}편`}</span></a></li>`;
    }).join("")}</ul></section>`).join("")}
  </div>`);
}

/* ---------- 표지와 目次 ---------- */
async function renderBook(params, current) {
  const month = isMonth(params.get("month")) ? params.get("month") : thisMonth();
  document.title = `${monthName(month)} — 内緒鳴書`;
  if (blocked("/book")) return;
  const uid = state.user.id;
  const [entries, book] = await Promise.all([
    sb.from("entries").select("entry_date").eq("user_id", uid),
    sb.from("diary_books").select("since, summary").eq("user_id", uid).eq("month", month).maybeSingle(),
  ]);
  if (!current()) return;
  const parts = (book.data?.since ?? "").split(".");
  const PARTS = [["년", 4], ["월", 2], ["일", 2]];
  app.innerHTML = shell("/book", spread(
    `<div class="cover"><div><h1>内緒鳴書</h1><p class="cover-month">${monthName(month)}</p><i class="rule"></i>
      ${book.error ? '<p class="error-text">since 날짜를 불러오지 못했습니다. 새로고침해 주십시오.</p>' : `<div class="since" role="group" aria-label="일기를 적기 시작한 날짜">since ${PARTS.map(([l, n], i) => `<input inputmode="numeric" autocomplete="off" maxlength="${n}" aria-label="시작한 ${l}" value="${esc(parts[i] ?? "")}">`).join("<span>.</span>")}</div><p class="status" id="since-status" role="status"></p>`}
    </div></div>`,
    `<h2 class="hand">目次</h2>
    <ul class="contents">${sections(month).slice(1).map((s) => `<li><a class="${s.cls}" href="${s.href}">${s.label}${icon("arrow")}</a></li>`).join("")}</ul>
    <div class="month-cal" id="cal">${calendarGrid(month, new Set((entries.data ?? []).map((r) => r.entry_date)))}</div>
    ${book.data?.summary ? `<details class="summary"><summary>${Number(month.slice(5))}월 요약</summary><p>${esc(book.data.summary)}</p></details>` : ""}`), { month });
  $("#cal").onclick = (e) => { const d = e.target.closest("[data-day]"); if (d) go(`#/calendar?date=${d.dataset.day}`); };
  if (book.error) return;

  const inputs = $$(".since input");
  const saver = autosaver(async (since) => {
    const { error } = await sb.from("diary_books").upsert({ user_id: uid, month, since, updated_at: new Date().toISOString() });
    if (error) throw error;
  }, statusTo($("#since-status")));
  leaveHook = saver.flush;
  inputs.forEach((el, i) => el.oninput = () => {
    el.value = el.value.replace(/\D/g, "").slice(0, PARTS[i][1]);
    saver.schedule(inputs.map((x) => x.value).join("."));
    if (el.value.length === PARTS[i][1]) inputs[i + 1]?.focus();
  });
}

/* ---------- 習慣 ---------- */
async function renderHabits(params, current) {
  const month = isMonth(params.get("month")) ? params.get("month") : thisMonth();
  document.title = "習慣 — 内緒鳴書";
  if (blocked("/habits")) return;
  const uid = state.user.id;
  const load = (m) => sb.from("diary_habits").select("habits, review").eq("user_id", uid).eq("month", m).maybeSingle();
  const { data, error } = await load(month);
  if (!current()) return;
  const count = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const days = Array.from({ length: count }, (_, i) => i + 1), now = today();
  let sheet = { habits: normalizeHabits(data?.habits), review: data?.review ?? "" };
  app.innerHTML = shell("/habits", `<div class="sheet wide">
    <h1>習慣</h1>
    <div class="habit-head"><span class="boxes"><b>${Number(month.slice(0, 4))}</b>年<b>${Number(month.slice(5))}</b>月</span>
      <a class="btn ghost sm" href="#/habits?month=${addMonths(month, -1)}" aria-label="지난달">${icon("left")}</a>
      <a class="btn ghost sm" href="#/habits?month=${addMonths(month, 1)}" aria-label="다음 달">${icon("right")}</a>
      <span class="status" id="habit-status" role="status"></span>
      <button class="btn outline sm" type="button" id="copy" hidden>지난달 습관 가져오기</button></div>
    ${error ? loadFailed : `<div class="habit-scroll"><div class="habit-table" style="--days:${count}">
      <div class="habit-row nums"><span></span>${days.map((d) => `<span class="${d === 1 || d % 5 === 0 ? "five" : ""}">${d}</span>`).join("")}<span class="five">合計</span></div>
      ${sheet.habits.map((h, i) => `<div class="habit-row" data-i="${i}">
        <label class="habit-name"><span>${String(i + 1).padStart(2, "0")}</span><input value="${esc(h.name)}" aria-label="${i + 1}번째 습관 이름"></label>
        ${days.map((d) => `<button type="button" data-d="${d}" class="${now === `${month}-${String(d).padStart(2, "0")}` ? "today" : ""}" aria-pressed="${h.days.includes(d)}" aria-label="${i + 1}번째 습관 ${d}일"><i></i></button>`).join("")}
        <output>${h.days.length || ""}</output></div>`).join("")}
    </div></div>
    <label class="tag" for="review">이번 달 돌아보기</label>
    <textarea class="lined" id="review" rows="4">${esc(sheet.review)}</textarea>`}
  </div>`, { month });
  if (error) return;

  const saver = autosaver(async (v) => {
    const { error: e } = await sb.from("diary_habits").upsert({ user_id: uid, month, ...v, updated_at: new Date().toISOString() });
    if (e) throw e;
  }, statusTo($("#habit-status")));
  leaveHook = saver.flush;
  refreshHook = () => { if (!saver.busy()) route(); };
  const showCopy = () => { $("#copy").hidden = sheet.habits.some((h) => h.name); };
  const setHabit = (i, habit) => { sheet = { ...sheet, habits: sheet.habits.map((h, j) => (j === i ? habit : h)) }; saver.schedule(sheet); };
  showCopy();
  $$(".habit-row[data-i]").forEach((row) => {
    const i = Number(row.dataset.i);
    $("input", row).oninput = (e) => { setHabit(i, { ...sheet.habits[i], name: e.target.value }); showCopy(); };
    row.onclick = (e) => {
      const b = e.target.closest("[data-d]");
      if (!b) return;
      setHabit(i, toggleDay(sheet.habits[i], Number(b.dataset.d)));
      b.setAttribute("aria-pressed", String(sheet.habits[i].days.includes(Number(b.dataset.d))));
      $("output", row).textContent = sheet.habits[i].days.length || "";
    };
  });
  $("#review").oninput = (e) => { sheet = { ...sheet, review: e.target.value }; saver.schedule(sheet); };
  $("#copy").onclick = async () => {
    const last = await load(addMonths(month, -1));
    const names = normalizeHabits(last.data?.habits).map((h) => h.name);
    if (last.error || !names.some(Boolean)) { toast(last.error ? "지난달 습관을 불러오지 못했습니다." : "지난달에 적은 습관이 없습니다."); return; }
    sheet = { ...sheet, habits: sheet.habits.map((h, i) => ({ ...h, name: names[i] })) };
    $$(".habit-name input").forEach((el, i) => { el.value = names[i]; });
    showCopy(); saver.schedule(sheet);
  };
}

/* ---------- 메모 ---------- */
const memoList = (memos, open = "") => `<ul class="memo-list">${memos.map((m) => `<li><a href="#/memos?month=${m.memo_date.slice(0, 7)}&id=${m.id}" ${m.id === open ? 'aria-current="page"' : ""}><time>${m.memo_date.replaceAll("-", ".")}</time><span>${esc(`${plainText(m.content)}\n${m.notes}`.trim().split("\n")[0])}</span></a></li>`).join("")}</ul>`;

async function renderMemos(params, current) {
  document.title = "메모 — 内緒鳴書";
  if (blocked("/memos")) return;
  let memos, failed = false;
  try { memos = await loadMemos(); } catch { failed = true; }
  if (!current()) return;
  const saved = memos?.find((m) => m.id === params.get("id"));
  const month = isMonth(params.get("month")) ? params.get("month") : saved?.memo_date.slice(0, 7) ?? thisMonth();
  if (failed) { app.innerHTML = shell("/memos", loadFailed, { month }); return; }
  let exists = !!saved;
  let memo = saved ? { id: saved.id, memo_date: saved.memo_date, content: saved.content, notes: saved.notes }
    : { id: crypto.randomUUID(), memo_date: month === thisMonth() ? today() : `${month}-01`, content: "", notes: "" };
  const mine = memos.filter((m) => m.memo_date.startsWith(month));
  app.innerHTML = shell("/memos", `${spread(
    `<div class="leaf-head"><h1>메모</h1><div id="memo-date"></div></div><div id="memo-content"></div>`,
    `<div class="leaf-head end"><span class="status" id="memo-status" role="status"></span>
      <button class="btn ghost sm danger" type="button" id="memo-del" ${exists ? "" : "hidden"}>삭제</button>
      <a class="btn outline sm" href="#/memos?month=${month}" id="memo-new">새 메모</a></div>
    <textarea class="lined" id="memo-notes" aria-label="메모 줄">${esc(memo.notes)}</textarea>`)}
    ${mine.length ? `<section class="extras one"><div><h2 class="tag">${Number(month.slice(5))}월의 메모 ${mine.length}</h2>${memoList(mine, memo.id)}</div></section>` : ""}`, { month });
  const saver = autosaver(async (v) => {
    if (!exists && !plainText(v.content).trim() && !v.notes.trim()) return;
    const { error } = await sb.from("diary_memos").upsert({ ...v, user_id: state.user.id, updated_at: new Date().toISOString() });
    if (error) throw error;
    if (!exists) { exists = true; $("#memo-del")?.removeAttribute("hidden"); }
  }, statusTo($("#memo-status")));
  leaveHook = saver.flush;
  refreshHook = () => { if (exists && !saver.busy()) go(`#/memos?month=${month}&id=${memo.id}`, true); };
  const change = (patch) => { memo = { ...memo, ...patch }; saver.schedule(memo); };
  const drawDate = () => dateBoxes($("#memo-date"), memo.memo_date, new Set(), (d) => { change({ memo_date: d }); drawDate(); });
  drawDate();
  richEditor($("#memo-content"), memo.content, (content) => change({ content }), { label: "메모 모눈" });
  $("#memo-notes").oninput = (e) => change({ notes: e.target.value });
  // 같은 주소라도 새 종이를 폄
  $("#memo-new").onclick = (e) => { e.preventDefault(); go(`#/memos?month=${month}`); };
  $("#memo-del").onclick = async () => {
    if (!confirm("이 메모를 삭제하시겠습니까?")) return;
    await saver.cancel();
    const { error } = await sb.from("diary_memos").delete().eq("id", memo.id);
    if (error) { toast("삭제하지 못했습니다.", "error"); return; }
    toast("삭제했습니다");
    go(`#/memos?month=${month}`, true);
  };
}

/* ---------- 로그인 / 가입 ---------- */
function renderAuth() {
  document.title = "로그인 — 内緒鳴書";
  let mode = "in";
  const draw = () => {
    app.innerHTML = `<a class="home-link" href="/" title="meiro.kr 처음으로">← MEIRO</a>${themeButton("corner")}<main class="auth"><div class="paper">
      <h1><a href="#/">内緒鳴書</a></h1>
      <form id="auth-form">
        ${mode === "up" ? '<label class="field">닉네임<input class="input" id="nick" required autocomplete="nickname"></label>' : ""}
        <label class="field">이메일<input class="input" id="email" type="email" required autocomplete="email"></label>
        <label class="field">비밀번호<input class="input" id="pw" type="password" minlength="6" required autocomplete="${mode === "in" ? "current-password" : "new-password"}"></label>
        <button class="btn primary" type="submit">${mode === "in" ? "로그인" : "가입하기"}</button>
      </form>
      <button class="switch" type="button" id="switch">${mode === "in" ? "계정이 없습니까? 가입하기" : "이미 계정이 있습니까? 로그인"}</button>
      ${mode === "in" ? '<p class="find-links"><a href="#/find-id">아이디(이메일) 찾기</a><span aria-hidden="true">·</span><a href="#/forgot">비밀번호 찾기</a></p>' : ""}
    </div></main>`;
    $("#switch").onclick = () => { mode = mode === "in" ? "up" : "in"; draw(); };
    $("#auth-form").onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("#auth-form button");
      btn.disabled = true;
      const email = $("#email").value.trim(), password = $("#pw").value;
      if (mode === "in") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) toast("로그인에 실패했습니다. 이메일과 비밀번호를 확인해 주십시오.", "error");
      } else {
        const { data, error } = await sb.auth.signUp({
          email, password,
          options: { emailRedirectTo: location.origin + location.pathname, data: { nickname: $("#nick").value.trim() } },
        });
        if (error) toast(error.message, "error");
        else if (!data.session) $(".auth-result")?.remove(), $("#auth-form").insertAdjacentHTML("afterend", '<p class="auth-result">확인 메일을 보냈습니다. 메일의 링크를 누르면 가입이 완료됩니다. 메일이 안 보이면 <b>스팸함</b>도 확인해 주십시오.</p>');
      }
      btn.disabled = false;
    };
  };
  draw();
}

/* ---------- 아이디 찾기 / 비밀번호 찾기 / 새 비밀번호 ---------- */
// 비밀번호 찾기 메일은 같은 브라우저에서 열어야 함 (보안 코드가 이 브라우저에 저장됨)
const RESET_FLAG = "meiro-reset-requested";
const authCard = (title, sub, body) => `<a class="home-link" href="/" title="meiro.kr 처음으로">← MEIRO</a>${themeButton("corner")}<main class="auth"><div class="paper">
    <h1><a href="#/">内緒鳴書</a></h1><p class="muted small" style="text-align:center;margin:8px 0 0">${title}</p>
    ${sub ? `<p class="muted small auth-sub">${sub}</p>` : ""}${body}
    <p class="find-links"><a href="#/auth">로그인으로 돌아가기</a></p></div></main>`;

function renderFindId() {
  document.title = "아이디 찾기 — 内緒鳴書";
  app.innerHTML = authCard("아이디(이메일) 찾기", "",
    `<form id="find-form"><label class="field">닉네임<input class="input" id="nick" required autocomplete="nickname"></label>
      <button class="btn primary" type="submit">찾기</button></form><div id="found"></div>`);
  $("#find-form").onsubmit = async (e) => {
    e.preventDefault();
    const { data, error } = await sb.rpc("find_login_email", { _nickname: $("#nick").value.trim() });
    $("#found").innerHTML = error ? '<p class="auth-result">지금은 찾을 수 없습니다. 잠시 뒤 다시 해 주십시오.</p>'
      : data?.length ? `<p class="auth-result">이 이메일로 가입했습니다<br>${data.map((m) => `<b>${esc(m)}</b>`).join("<br>")}</p>`
      : '<p class="auth-result">그 닉네임으로 가입한 계정이 없습니다. 띄어쓰기까지 같은지 확인해 주십시오.</p>';
  };
}

function renderForgot() {
  document.title = "비밀번호 찾기 — 内緒鳴書";
  app.innerHTML = authCard("비밀번호 찾기", "메일의 링크는 <b>지금 이 브라우저</b>에서 열어 주십시오.",
    `<form id="forgot-form"><label class="field">이메일<input class="input" id="email" type="email" required autocomplete="email"></label>
      <button class="btn primary" type="submit">링크 보내기</button></form><div id="sent"></div>`);
  $("#forgot-form").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("#forgot-form button");
    btn.disabled = true;
    const { error } = await sb.auth.resetPasswordForEmail($("#email").value.trim(), { redirectTo: location.origin + location.pathname });
    btn.disabled = false;
    if (error) { toast(/rate|seconds/i.test(error.message) ? "잠시 뒤에 다시 보내 주십시오." : "보내지 못했습니다. 이메일을 확인해 주십시오.", "error"); return; }
    try { localStorage.setItem(RESET_FLAG, String(Date.now())); } catch { /* 없어도 메일 링크로 재설정 가능 */ }
    $("#sent").innerHTML = '<p class="auth-result">메일을 보냈습니다. 메일함(스팸함도)을 확인하고 링크를 눌러 주십시오. 가입하지 않은 이메일이면 메일이 오지 않습니다.</p>';
  };
}

function renderReset() {
  document.title = "새 비밀번호 — 内緒鳴書";
  app.innerHTML = authCard("새 비밀번호 정하기", "", `<form id="reset-form">
      <label class="field">새 비밀번호<input class="input" id="pw" type="password" minlength="6" required autocomplete="new-password"></label>
      <label class="field">한 번 더<input class="input" id="pw2" type="password" minlength="6" required autocomplete="new-password"></label>
      <button class="btn primary" type="submit">비밀번호 바꾸기</button></form>`);
  $("#reset-form").onsubmit = async (e) => {
    e.preventDefault();
    if ($("#pw").value !== $("#pw2").value) { toast("두 비밀번호가 다릅니다.", "error"); return; }
    const { error } = await sb.auth.updateUser({ password: $("#pw").value });
    if (error) { toast(/different|same/i.test(error.message) ? "지금 비밀번호와 다른 비밀번호를 정해 주십시오." : "바꾸지 못했습니다. 비밀번호 찾기를 다시 해 주십시오.", "error"); return; }
    try { localStorage.removeItem(RESET_FLAG); } catch { /* 없어도 됨 */ }
    toast("비밀번호를 바꿨습니다");
    go("#/", true);
  };
}

/* ---------- 日記 ---------- */
async function renderCalendar(params, current) {
  document.title = "日記 — 内緒鳴書";
  const day = isDay(params.get("date")) ? params.get("date") : today();
  if (blocked("/calendar")) return;
  app.innerHTML = shell("/calendar", '<div id="entry"></div>', { month: day.slice(0, 7) });
  const [{ data: rows }] = await Promise.all([sb.from("entries").select("entry_date").eq("user_id", state.user.id), loadLabels()]);
  if (!current()) return;
  await entryPanel($("#entry"), day, parseDay(day), new Set((rows ?? []).map((r) => r.entry_date)), current);
}

/* ---------- 하루 일기 ---------- */
async function entryPanel(root, day, date, written, current) {
  const uid = state.user.id;
  const { data: entry, error } = await sb.from("entries").select("*").eq("entry_date", day).eq("user_id", uid).maybeSingle();
  if (!current()) return;
  if (error) { root.innerHTML = loadFailed; return; }

  const fromEntry = () => ({
    title: entry?.title ?? "", content: entry?.content ?? "", moods: entry?.moods ?? [],
    timetable: entry?.timetable ?? {}, photos: entry?.photos ?? [], weather: weatherOf(entry), page: normalizePage(entry?.page),
  });
  // MEIROBOOK에서 잰 독서 시간을 비어 있는 타임테이블 칸에 '독서'로 칠해 둠
  const [reading, works] = await Promise.all([readingFor(day), workFor(day)]);
  if (!current()) return;
  const withReading = (x) => (reading ? { ...x, timetable: mergeReading(x.timetable, reading.slots, reading.id) } : x);
  let f = withReading(fromEntry());
  let restored = false;
  let draft = null;
  try { draft = readDraft(localStorage.getItem(draftKey(uid, day)), entry?.updated_at); } catch { /* 임시저장은 선택 사항 */ }
  if (draft) { f = withReading(draft); restored = true; }
  let editing = !!draft || !entry;

  // 임시저장: 입력이 멈추고 0.6초 뒤 이 기기에 저장
  const key = draftKey(uid, day);
  let timer = null, dirty = false;
  const flush = () => {
    if (!dirty) return;
    try { localStorage.setItem(key, JSON.stringify({ updatedAt: Date.now(), fields: f })); dirty = false; setStatus("이 기기에 임시저장됨"); }
    catch { setStatus("임시저장을 사용할 수 없습니다. 저장 버튼으로 저장해 주십시오."); }
  };
  const changed = () => { dirty = true; setStatus("임시저장 중…"); clearTimeout(timer); timer = setTimeout(flush, 600); };
  const clearDraft = () => { clearTimeout(timer); dirty = false; try { localStorage.removeItem(key); } catch { /* 없어도 됨 */ } };
  const setStatus = (t) => { const el = $("#draft-status", root); if (el) { el.textContent = t; el.hidden = false; } };
  leaveHook = flush;

  let uploading = 0;

  function draw() {
    const ro = editing ? "" : "readonly", off = editing ? "" : "disabled";
    const monday = addDays(date, -((date.getDay() + 6) % 7));
    const p = f.page;
    root.innerHTML = `${spread(`
      <div class="leaf-head"><h1>日記</h1><div class="daynav">
        <a class="btn ghost sm" href="#/calendar?date=${ymd(addDays(date, -1))}" aria-label="어제">${icon("left")}</a>
        <a class="btn ghost sm" href="#/calendar?date=${today()}">오늘</a>
        <a class="btn ghost sm" href="#/calendar?date=${ymd(addDays(date, 1))}" aria-label="내일">${icon("right")}</a></div></div>
      <div class="date-line"><div id="date"></div><div class="week">${["月", "火", "水", "木", "金", "土", "日"].map((w, i) => {
        const d = addDays(monday, i);
        return `<a href="#/calendar?date=${ymd(d)}" aria-label="${longDate(d)}" ${ymd(d) === day ? 'aria-current="date"' : ""}>${w}</a>`;
      }).join("")}</div></div>
      <div class="cards"><div class="card" id="weather"></div><div class="card" id="rating"></div>
        <div class="card"><h2>睡眠</h2><p class="sleep"><input type="number" inputmode="decimal" min="0" max="24" step="0.5" data-sleep="sleepStart" aria-label="잠든 시각" value="${p.sleepStart ?? ""}" ${ro}>時 ~ <input type="number" inputmode="decimal" min="0" max="24" step="0.5" data-sleep="sleepEnd" aria-label="일어난 시각" value="${p.sleepEnd ?? ""}" ${ro}>時 <span>(總 <b id="slept"></b>時間)</span></p></div></div>
      <div class="one-line"><label class="tag" for="title">오늘의 한 줄</label><input class="line" id="title" value="${esc(f.title)}" ${ro}></div>
      <h2 class="tag">日記</h2>
      <div id="content"></div>
      <div class="card thanks"><h2>感謝한 일 3가지</h2><ol>${p.gratitude.map((g, i) => `<li><span>${i + 1}.</span><input class="line" data-g="${i}" aria-label="감사한 일 ${i + 1}" value="${esc(g)}" ${ro}></li>`).join("")}</ol></div>`,
      `<div class="hand-row"><h2 class="hand">時間記録</h2><meiro-day date="${day}"></meiro-day></div><div id="works"></div><div id="tt"></div>
      <div class="duo"><div class="photo-box" id="photos"></div>
        <div class="card todo"><h2>오늘 꼭 할 일</h2><ul>${p.todos.map((t, i) => `<li><input type="checkbox" data-done="${i}" aria-label="할 일 ${i + 1} 완료" ${t.done ? "checked" : ""} ${off}><input class="line" data-todo="${i}" aria-label="할 일 ${i + 1}" value="${esc(t.text)}" ${ro}></li>`).join("")}</ul>
          <label for="day-memo">메모</label><textarea class="lined" id="day-memo" ${ro}>${esc(p.memo)}</textarea></div></div>`)}
      ${editing || f.moods.length || entry ? `<div class="extras"><div id="moods"></div>${entry ? '<div class="comments" id="comments"></div>' : ""}</div>` : ""}
      <div class="savebar"><p class="status" id="draft-status" role="status">${editing && restored ? "임시저장한 내용을 불러왔습니다" : ""}</p>${editing
        ? `${entry ? '<button class="btn ghost" type="button" id="cancel">취소</button>' : ""}<button class="btn primary" type="button" id="save">저장</button>`
        : '<button class="btn ghost danger" type="button" id="del">삭제</button><button class="btn outline" type="button" id="edit">수정</button>'}</div>`;

    dateBoxes($("#date", root), day, written, pickDay);
    drawSleep();
    // 종이에는 네 가지만 있음. 예전에 '바람'으로 적은 날에만 다섯 번째 칸을 보여 줌
    circles($("#weather", root), "天氣", WEATHER.filter((w) => w.id !== "windy" || f.weather.includes("windy")), () => f.weather, (v) => { f.weather = v; });
    circles($("#rating", root), "氣分", RATINGS, () => f.page.ratings, (v) => setPage({ ratings: v }));
    timetableBlock($("#tt", root), editing);
    drawWorks();
    photosBlock($("#photos", root), editing);
    if (entry) commentsBlock($("#comments", root));
    if (!editing) {
      $("#content", root).innerHTML = `<div class="grid-paper content" role="group" aria-label="일기 모눈">${toHtml(f.content)}</div>`;
      if (f.moods.length) moodView($("#moods", root));
      $("#edit", root).onclick = () => { editing = true; draw(); };
      $("#del", root).onclick = removeEntry;
      pasteHook = null;
      return;
    }
    moodEditor($("#moods", root));
    $("#title", root).oninput = (e) => { f.title = e.target.value; changed(); };
    richEditor($("#content", root), f.content, (v) => { f.content = v; changed(); }, { label: "일기 모눈" });
    $$("[data-sleep]", root).forEach((el) => el.oninput = () => {
      const n = el.valueAsNumber;
      setPage({ [el.dataset.sleep]: Number.isNaN(n) ? null : Math.min(24, Math.max(0, n)) }); drawSleep();
    });
    $$("[data-g]", root).forEach((el) => el.oninput = () => setPage({ gratitude: f.page.gratitude.map((x, i) => (i === Number(el.dataset.g) ? el.value : x)) }));
    const setTodo = (i, patch) => setPage({ todos: f.page.todos.map((x, j) => (j === Number(i) ? { ...x, ...patch } : x)) });
    $$("[data-todo]", root).forEach((el) => el.oninput = () => setTodo(el.dataset.todo, { text: el.value }));
    $$("[data-done]", root).forEach((el) => el.onchange = () => setTodo(el.dataset.done, { done: el.checked }));
    $("#day-memo", root).oninput = (e) => setPage({ memo: e.target.value });
    $("#cancel", root)?.addEventListener("click", () => { clearDraft(); restored = false; f = withReading(fromEntry()); editing = false; draw(); });
    $("#save", root).onclick = save;
  }

  function setPage(patch) { f.page = { ...f.page, ...patch }; changed(); }
  /* MEIROPAY 근무: 단추를 누르면 비어 있는 칸에 칠하고 일하는 곳 이름을 메모로 남김 */
  function drawWorks() {
    const el = $("#works", root);
    el.innerHTML = works.map((w, i) => {
      const done = w.slots.every((s) => f.timetable[s]);
      return `<p class="work"><span><b>${esc(w.name)}</b> ${w.time}</span>${done ? '<span class="muted small">적혀 있음</span>' : `<button class="btn outline sm" type="button" data-w="${i}">時間記録에 넣기</button>`}</p>`;
    }).join("");
    $$("[data-w]", el).forEach((b) => b.onclick = async () => {
      b.disabled = true;
      const label = await workLabel();
      if (!current()) return;
      if (!label) { b.disabled = false; toast("근무 태그를 만들지 못했습니다.", "error"); return; }
      const w = works[Number(b.dataset.w)], next = putWork(f.timetable, f.page.timeNotes, w.slots, label.id, w.name);
      f.timetable = next.timetable;
      editing = true;
      setPage({ timeNotes: next.timeNotes });
      draw();
      setStatus("근무를 넣었습니다. 저장을 눌러 주십시오.");
    });
  }
  function drawSleep() { $("#slept", root).textContent = sleepHours(f.page) ?? "__"; }

  /* 동그라미에 표시하기. 여러 개 고를 수 있고 다시 누르면 지워짐 */
  function circles(el, title, options, get, set) {
    el.innerHTML = `<h2>${title}</h2><div class="circles" role="group" aria-label="${title}" style="--ems:${options.reduce((n, o) => n + textEms(o.name) + 1.5, 0)}">${options.map((o) => `<button type="button" data-o="${o.id}" aria-pressed="${get().includes(o.id)}" ${editing ? "" : "disabled"}><i></i>${o.name}</button>`).join("")}</div>`;
    $$("[data-o]", el).forEach((b) => b.onclick = () => {
      const on = !get().includes(b.dataset.o);
      set(options.map((o) => o.id).filter((id) => (id === b.dataset.o ? on : get().includes(id)))); changed();
      b.setAttribute("aria-pressed", String(on));
    });
  }

  const isBlank = (x) => ![x.title, plainText(x.content)].some((s) => s.trim()) && !x.weather.length && !x.moods.length && !x.photos.length && !Object.keys(x.timetable).length && isPageEmpty(x.page);
  /** 저절로 칠해진 독서 시간을 뺀 값. 독서 기록은 날짜마다 다르므로 옮길 때 두고 감 */
  const ownFields = () => ({ ...f, timetable: Object.fromEntries(Object.entries(f.timetable).filter(([s, id]) => !(reading && id === reading.id && reading.slots.includes(Number(s))))) });

  /* 날짜 칸에서 다른 날을 고름: 적은 것이 있으면 이 일기를 그 날로 옮길지 물어봄 */
  function pickDay(to) {
    const open = () => go(`#/calendar?date=${to}`);
    if (to === day || (!entry && isBlank(ownFields()))) { open(); return; }
    const name = longDate(parseDay(to));
    let taken = written.has(to);
    try { taken ||= !!readDraft(localStorage.getItem(draftKey(uid, to))); } catch { /* 임시저장을 못 쓰는 기기 */ }
    if (taken) {
      if (editing) toast("그 날에 이미 적은 일기가 있어 옮기지 않고 엽니다.");
      open(); return;
    }
    const dlg = document.createElement("dialog");
    dlg.innerHTML = `<h2>${name}</h2><div class="move-acts"><button class="btn primary" type="button" value="move">이 일기를 그 날로 옮기기</button>
      <button class="btn outline" type="button" value="open">그 날 일기만 열기</button><button class="btn ghost" type="button" value="">취소</button></div>`;
    document.body.append(dlg);
    dlg.onclick = (e) => { if (e.target === dlg) dlg.close(""); else if (e.target.closest("button")) dlg.close(e.target.closest("button").value); };
    dlg.onclose = () => { dlg.remove(); if (dlg.returnValue === "move") moveTo(to, name); else if (dlg.returnValue === "open") open(); };
    dlg.showModal();
  }

  async function moveTo(to, name) {
    if (uploading) { toast("사진을 올리는 중입니다. 잠시 뒤에 옮겨 주십시오."); return; }
    let savedAt = 0;
    if (entry) {
      const { data, error: e } = await sb.from("entries").update({ entry_date: to, updated_at: new Date().toISOString() }).eq("id", entry.id).select().single();
      if (e) { toast(e.code === "23505" ? "그 날에 이미 일기가 있어 옮길 수 없습니다." : "옮기지 못했습니다.", "error"); return; }
      savedAt = Date.parse(data.updated_at);
    }
    // 아직 저장하지 않은 글은 임시저장째로 옮김. 새 날짜에 적힌 것을 확인한 뒤에 옛것을 지움
    if (!entry || editing) {
      try { localStorage.setItem(draftKey(uid, to), JSON.stringify({ updatedAt: Math.max(Date.now(), savedAt + 1), fields: ownFields() })); }
      catch { toast("이 기기에서는 저장한 뒤에 옮길 수 있습니다.", "error"); if (entry) go(`#/calendar?date=${to}`); return; }
    }
    clearDraft();
    toast(`${name}로 옮겼습니다`);
    if (current()) go(`#/calendar?date=${to}`, true);
  }

  async function save() {
    if (uploading) { toast("사진을 올리는 중입니다. 잠시 뒤에 저장해 주십시오."); return; }
    if (isBlank(f)) {
      toast("한 칸이라도 적어 주십시오.", "error"); return;
    }
    const btn = $("#save", root);
    btn.disabled = true; btn.textContent = "저장 중…";
    const fields = { title: f.title, content: f.content, moods: f.moods, timetable: f.timetable, photos: f.photos, weather: f.weather[0] ?? null, page: { ...f.page, weather: f.weather } };
    const res = entry
      ? await sb.from("entries").update({ ...fields, updated_at: new Date().toISOString() }).eq("id", entry.id).select().single()
      : await sb.from("entries").insert({ ...fields, entry_date: day, user_id: uid }).select().single();
    if (res.error) { btn.disabled = false; btn.textContent = "저장"; toast("저장하지 못했습니다.", "error"); return; }
    toast("저장했습니다");
    clearDraft();
    written.add(day);
    if (current()) entryPanel(root, day, date, written, current);
  }

  async function removeEntry() {
    if (!confirm("이 날의 일기를 삭제하시겠습니까? 댓글과 사진도 함께 지워집니다.")) return;
    const { error: e } = await sb.from("entries").delete().eq("id", entry.id);
    if (e) { toast("삭제하지 못했습니다.", "error"); return; }
    if (entry.photos?.length) await sb.storage.from(BUCKET).remove(entry.photos);
    toast("삭제했습니다");
    clearDraft();
    written.delete(day);
    if (current()) entryPanel(root, day, date, written, current);
  }

  /* 기분 */
  function moodEditor(el) {
    const moodLabels = state.labels.filter((l) => l.kind === "mood");
    const byId = new Map(state.labels.map((l) => [l.id, l]));
    el.innerHTML = `<div class="section-head"><h3>기분 태그 <span class="muted small" style="font-weight:400">(${f.moods.length}/${MAX_MOODS})</span></h3>
        <button class="btn ghost sm" type="button" id="mood-manage">기분 태그 관리</button></div>
      <div class="chips">${moodLabels.length ? moodLabels.map((l) => {
        const on = f.moods.some((m) => m.label_id === l.id);
        return `<button class="chip" type="button" data-l="${l.id}" aria-pressed="${on}" ${!on && f.moods.length >= MAX_MOODS ? "disabled" : ""}
          style="border-color:${l.color};${on ? `background:${l.color};color:#fff` : ""}">${esc(l.name)}</button>`;
      }).join("") : `<p class="empty-hint">'기분 태그 관리'에서 기분 태그를 만들어 보십시오.</p>`}</div>
      <ul class="moods">${f.moods.filter((m) => byId.has(m.label_id)).map((m) => {
        const l = byId.get(m.label_id);
        return `<li><span class="name" style="color:${l.color}">${esc(l.name)}</span>
          <input type="range" min="0" max="100" step="1" value="${m.score}" data-score="${l.id}" aria-label="${esc(l.name)} 점수" style="accent-color:${l.color}">
          <span class="score">${m.score}</span></li>`;
      }).join("")}</ul>`;
    $$("[data-l]", el).forEach((b) => b.onclick = () => {
      const id = b.dataset.l;
      f.moods = f.moods.some((m) => m.label_id === id) ? f.moods.filter((m) => m.label_id !== id) : addMood(f.moods, id);
      changed(); moodEditor(el);
    });
    $$("[data-score]", el).forEach((r) => r.oninput = () => {
      f.moods = f.moods.map((m) => (m.label_id === r.dataset.score ? { ...m, score: Number(r.value) } : m));
      r.nextElementSibling.textContent = r.value;
      changed();
    });
    $("#mood-manage", el).onclick = () => labelManager("mood", () => moodEditor(el));
  }

  function moodView(el) {
    const byId = new Map(state.labels.map((l) => [l.id, l]));
    el.innerHTML = `<div class="section-head"><h3>기분 태그</h3></div><ul class="moods">${f.moods.filter((m) => byId.has(m.label_id)).map((m) => {
      const l = byId.get(m.label_id);
      return `<li><span class="name" style="color:${l.color}">${esc(l.name)}</span><span class="bar"><span style="width:${m.score}%;background:${l.color}"></span></span><span class="score">${m.score}</span></li>`;
    }).join("")}</ul>`;
  }

  /* 寫眞 · 스티커: 붙여넣거나 골라 넣으면 장수와 비율에 맞춰 칸 안에 배치함 */
  async function uploadPhotos(files) {
    const images = [...files].filter((x) => x.type.startsWith("image/"));
    if (!images.length) { toast("붙여넣을 사진이 없습니다. 굿노트에서 사진을 복사해 주십시오."); return; }
    uploading++;
    $("#photos", root)?.classList.add("busy");
    for (const file of images) {
      const ext = file.type.split("/")[1].replace("jpeg", "jpg").replace(/\W.*/, "");
      const path = `${uid}/${crypto.randomUUID()}.${ext}`;
      const { error: e } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type });
      if (e) toast("사진을 올리지 못했습니다.", "error"); else { f.photos = [...f.photos, path]; changed(); }
    }
    uploading--;
    if (!uploading) $("#photos", root)?.classList.remove("busy");
    if (current() && editing) photosBlock($("#photos", root), true);
  }

  async function photosBlock(el, editable) {
    el.innerHTML = `${editable ? `<div class="photo-tools"><input type="file" accept="image/*" multiple hidden id="file">
        <button class="btn outline sm" type="button" id="paste-photo">붙여넣기</button><button class="btn outline sm" type="button" id="add-photo">사진 추가</button></div>
        <div class="paste-zone" contenteditable="true" inputmode="none" role="textbox" aria-label="사진 붙여넣는 칸" data-empty="${f.photos.length ? "여기에 더 붙여넣기" : "寫眞 · 스티커"}"></div>`
      : f.photos.length ? "" : '<p class="photo-empty">寫眞 · 스티커</p>'}<div class="photos"></div>`;
    if (editable) {
      $("#add-photo", el).onclick = () => $("#file", el).click();
      $("#file", el).onchange = (e) => uploadPhotos(e.target.files);
      $("#paste-photo", el).onclick = async () => {
        try {
          const files = [];
          for (const item of await navigator.clipboard.read()) {
            const type = item.types.find((x) => x.startsWith("image/"));
            if (type) files.push(await item.getType(type));
          }
          uploadPhotos(files);
        } catch { toast("아래 점선 칸을 길게 눌러 붙여넣기를 골라 주십시오."); $(".paste-zone", el)?.focus(); }
      };
      const zone = $(".paste-zone", el);
      pasteHook = (e) => {
        const files = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith("image/"));
        if (files.length) { e.preventDefault(); e.stopPropagation(); uploadPhotos(files); }
        else if (e.target === zone && e.clipboardData?.types.includes("text/plain") && !e.clipboardData.types.includes("text/html")) e.preventDefault();
      };
      // 사진만 받는 칸이라 글자는 막음. 브라우저가 사진을 그림으로 직접 끼워 넣으면 꺼내서 올림
      zone.addEventListener("beforeinput", (e) => { if (!e.inputType.startsWith("insertFromPaste")) e.preventDefault(); });
      zone.addEventListener("input", async () => {
        const srcs = $$("img", zone).map((x) => x.src).filter((s) => /^(blob|data):/.test(s));
        zone.textContent = "";
        if (!srcs.length) return;
        try { uploadPhotos(await Promise.all(srcs.map(async (s) => (await fetch(s)).blob()))); } catch { toast("사진을 붙여넣지 못했습니다.", "error"); }
      });
    }
    const paths = f.photos;
    if (!paths.length) return;
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
    const urls = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
    const shots = await Promise.all(paths.map(async (path) => {
      const img = new Image();
      img.alt = "붙인 사진"; img.src = urls.get(path) ?? "";
      try { await img.decode(); } catch { /* 못 읽은 사진은 네모 칸으로 남김 */ }
      return { path, img, ratio: img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1 };
    }));
    if (paths !== f.photos || !el.isConnected) return; // 그 사이 사진이 바뀌었으면 새로 그리는 쪽에 맡김
    const box = $(".photos", el);
    const ratios = shots.map((s) => Math.min(4, Math.max(0.25, s.ratio)));
    const cells = shots.map(({ path, img }) => {
      const cell = document.createElement("div");
      cell.className = "photo";
      const a = document.createElement("a");
      a.href = urls.get(path) ?? "#"; a.target = "_blank"; a.rel = "noreferrer"; a.append(img);
      cell.append(a);
      if (editable) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "btn sm danger"; b.textContent = "삭제";
        b.onclick = async () => {
          await sb.storage.from(BUCKET).remove([path]);
          f.photos = f.photos.filter((x) => x !== path);
          changed(); photosBlock(el, true);
        };
        cell.append(b);
      }
      return cell;
    });
    const build = (node) => {
      if (!node.kids) return cells[node.i];
      const part = document.createElement("div");
      part.className = "photo-split";
      part.style.flexDirection = node.dir;
      part.append(...node.kids.map((kid) => { const k = build(kid); k.style.flex = `${100 * (node.dir === "row" ? kid.r : 1 / kid.r)} 1 0`; return k; }));
      return part;
    };
    // 높이는 옆 칸에 맞춰 늘어나고, 적어도 사진 수에 맞는 만큼은 됨. 칸 모양이 바뀌면 다시 배치
    let shape = 0;
    const layout = () => {
      const w = box.clientWidth;
      if (!w) return;
      box.style.minHeight = `${Math.round(w * (ratios.length === 1 ? Math.min(1.3, 1 / ratios[0]) : Math.min(1.8, 0.6 + 0.15 * ratios.length)))}px`;
      const now = w / box.clientHeight;
      if (shape && Math.abs(now / shape - 1) < 0.03) return;
      shape = now;
      box.replaceChildren(build(collage(ratios, now)));
    };
    box.replaceChildren(build(collage(ratios, 1))); // 비어 있으면 숨겨져서 크기를 잴 수 없음
    layout();
    new ResizeObserver(layout).observe(box);
  }

  /* 時間記録 */
  function timetableBlock(el, editable) {
    const acts = state.labels.filter((l) => l.kind === "activity");
    const byId = new Map(state.labels.map((l) => [l.id, l]));
    if (editable && el.dataset.brush === undefined) el.dataset.brush = acts[0]?.id ?? "";
    const brush = () => el.dataset.brush || null;
    const half = (hours) => `<div class="tt"><div class="tt-row tt-min" aria-hidden="true"><span class="h"></span><div>${Array.from({ length: SLOTS_PER_HOUR }, (_, p) => `<span>${p * 10}</span>`).join("")}</div></div>
      ${hours.map((h) => `<div class="tt-row" data-h="${h}"><span class="h">${String(h % 24).padStart(2, "0")}</span><div class="tt-cells">${
        Array.from({ length: SLOTS_PER_HOUR }, (_, p) => {
          const s = slotIndex(h, p), l = byId.get(f.timetable[s]);
          return `<button type="button" data-slot="${s}" ${editable ? "" : 'aria-disabled="true" tabindex="-1"'} aria-label="${h % 24}시 ${p * 10}분${l ? ` ${esc(l.name)}` : ""}"></button>`;
        }).join("")}</div></div>`).join("")}</div>`;
    el.innerHTML = `${editable ? `<div class="chips">${acts.map((l) =>
        `<button class="btn outline sm" type="button" data-b="${l.id}" aria-pressed="${brush() === l.id}"><span class="swatch" style="background:${l.color}"></span>${esc(l.name)}</button>`).join("")}
        <button class="btn outline sm" type="button" data-b="" aria-pressed="${brush() === null}">${icon("eraser")}지우개</button>
        <button class="btn ghost sm" type="button" id="act-manage">한 일 태그 관리</button></div>` : ""}
      <div class="tt-pair ${editable ? "editable" : ""}">${half(HOURS.slice(0, 12))}${half(HOURS.slice(12))}</div>
      <ul class="time-notes"></ul><ul class="totals"></ul>`;
    const blocks = () => timeBlocks(f.timetable, f.page.timeNotes).filter((b) => byId.has(b.labelId));
    const drawTotals = () => {
      $(".totals", el).innerHTML = Object.entries(minutesByLabel(f.timetable)).map(([id, min]) => {
        const l = byId.get(id);
        return l ? `<li><span class="swatch" style="background:${l.color}"></span>${esc(l.name)} ${shortDuration(min)}</li>` : "";
      }).join("");
    };
    // 구간마다 테두리를 두르고 메모 글자를 얹음
    const drawBlocks = () => {
      $$(".tt-text, .tt-lines", el).forEach((x) => x.remove());
      const parts = blocks().flatMap(splitHalves), N = SLOTS_PER_HOUR, half = HOURS.length / 2;
      const cells = (row) => $(`[data-h="${HOURS[row]}"] .tt-cells`, el);
      for (const top of [0, half]) {
        const mine = parts.filter((b) => Math.floor(b.from / N / half) * half === top);
        cells(top).insertAdjacentHTML("beforeend", `<svg class="tt-lines" viewBox="0 0 ${N} ${half}" preserveAspectRatio="none" aria-hidden="true" style="height:${half * 100}%">${
          mine.map((b) => `<path d="${outlinePath(b)}" stroke="${byId.get(b.labelId).color}"/>`).join("")}</svg>`);
      }
      for (const b of parts) {
        if (!b.text.trim()) continue;
        const { row, rows, start, length } = noteBox(b), { color } = byId.get(b.labelId);
        const box = document.createElement("span"), word = document.createElement("span");
        box.className = "tt-text";
        word.textContent = b.text.trim();
        word.style.setProperty("--ems", textEms(word.textContent));
        box.append(word);
        box.style.cssText = `left:${start / N * 100}%;width:${length / N * 100}%;height:${rows * 100}%;--ink:${noteInk(color)};--ink-dark:${noteInk(color, true)}`;
        cells(row).append(box);
      }
    };
    const drawNotes = () => {
      if (!editable) return;
      $(".time-notes", el).innerHTML = blocks().map((b) => {
        const l = byId.get(b.labelId), time = `${slotTime(b.from)}–${slotTime(b.to + 1)}`;
        return `<li><span class="swatch" style="background:${l.color}"></span><time>${time}</time><input class="line" maxlength="20" data-from="${b.from}" data-to="${b.to}" value="${esc(b.text)}" placeholder="메모" aria-label="${time} ${esc(l.name)} 메모"></li>`;
      }).join("");
    };
    const paintCells = () => {
      $$("[data-slot]", el).forEach((c) => { const l = byId.get(f.timetable[c.dataset.slot]); c.style.background = l ? `color-mix(in srgb, ${l.color} 12.5%, transparent)` : ""; });
      drawTotals(); drawBlocks(); drawNotes();
    };
    paintCells();
    if (!editable) return;

    $$("[data-b]", el).forEach((b) => b.onclick = () => { el.dataset.brush = b.dataset.b; $$("[data-b]", el).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); });
    $("#act-manage", el).onclick = () => labelManager("activity", () => { el.dataset.brush = el.dataset.brush || (state.labels.find((l) => l.kind === "activity")?.id ?? ""); timetableBlock(el, true); });
    $(".time-notes", el).oninput = (e) => {
      const { from, to } = e.target.dataset;
      setPage({ timeNotes: setTimeNote(f.page.timeNotes, { from: Number(from), to: Number(to) }, e.target.value) });
      drawBlocks();
    };

    // 누른 채 끌면 지나간 칸을 모두 칠함. 이미 같은 색인 칸에서 시작하면 지움
    let painting, last = null, begun;
    const paint = (from, to, labelId) => {
      const next = paintRange(f.timetable, from, to, labelId);
      f.page = { ...f.page, timeNotes: trimTimeNotes(f.page.timeNotes, f.timetable, next) };
      f.timetable = next;
      paintCells(); changed();
    };
    const apply = (slot) => {
      f.timetable = paintRange(f.timetable, last ?? slot, slot, painting);
      f.page = { ...f.page, timeNotes: strokeNotes(begun.notes, begun.table, f.timetable) };
      last = slot;
      paintCells(); changed();
    };
    const grid = $(".tt-pair", el);
    grid.addEventListener("pointerdown", (e) => {
      const s = e.target.dataset?.slot;
      if (s === undefined || e.button !== 0) return;
      e.preventDefault();
      painting = f.timetable[s] === brush() ? null : brush();
      last = null;
      begun = { table: f.timetable, notes: f.page.timeNotes };
      apply(Number(s));
    });
    grid.addEventListener("pointermove", (e) => {
      if (painting === undefined) return;
      const s = document.elementFromPoint(e.clientX, e.clientY)?.dataset?.slot;
      if (s !== undefined && Number(s) !== last) apply(Number(s));
    });
    endPaint = () => { painting = undefined; last = null; };
    grid.addEventListener("keydown", (e) => {
      const s = e.target.dataset?.slot;
      if (s === undefined || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      paint(Number(s), Number(s), f.timetable[s] === brush() ? null : brush());
    });
  }

  /* 댓글 */
  async function commentsBlock(el) {
    const { data } = await sb.from("comments").select("*").eq("entry_id", entry.id).order("created_at");
    const list = data ?? [];
    const who = state.profile?.nickname || "나";
    el.innerHTML = `<h3>댓글 ${list.length}</h3>
      <ul>${list.map((c) => `<li><div class="meta"><span>${esc(who)} · ${stamp(c.created_at)}</span><button type="button" data-c="${c.id}">삭제</button></div><p>${esc(c.content)}</p></li>`).join("")}</ul>
      <form id="comment-form"><input class="input" id="comment" placeholder="댓글 달기" aria-label="댓글"><button class="btn primary" type="submit">등록</button></form>`;
    $$("[data-c]", el).forEach((b) => b.onclick = async () => { await sb.from("comments").delete().eq("id", b.dataset.c); commentsBlock(el); });
    $("#comment-form", el).onsubmit = async (e) => {
      e.preventDefault();
      const text = $("#comment", el).value;
      if (!text.trim()) return;
      const { error: err } = await sb.from("comments").insert({ entry_id: entry.id, content: text, user_id: uid });
      if (err) { toast("댓글을 달지 못했습니다.", "error"); return; }
      commentsBlock(el);
    };
  }

  draw();
}

/* ---------- MEIROBOOK 독서 기록 ---------- */
const READING_LABEL = { kind: "activity", name: "독서", color: "#0b7285" };
/** 그날 읽은 칸과 '독서' 태그. 기록이 없거나 MEIROBOOK을 아직 안 쓰면 null */
async function readingFor(day) {
  const start = Date.parse(`${day}T00:00:00Z`) - 9 * 3600 * 1000 + 6 * 3600 * 1000; // 그날 새벽 6시 (한국)
  const { data, error } = await sb.from("reading_sessions").select("started_at, ended_at, pauses")
    .gte("started_at", new Date(start - 86400000).toISOString()).lt("started_at", new Date(start + 86400000).toISOString());
  if (error || !data?.length) return null;
  const slots = readingSlots(data, day);
  if (!slots.length) return null;
  let label = state.labels.find((l) => l.kind === "activity" && l.name === READING_LABEL.name);
  if (!label) {
    await sb.from("labels").insert(READING_LABEL);
    label = (await loadLabels()).find((l) => l.kind === "activity" && l.name === READING_LABEL.name);
  }
  return label ? { id: label.id, slots } : null;
}

/* ---------- MEIROPAY 근무 ---------- */
/** 그날(새벽 6시~다음 날 6시)의 근무. 돈은 가져오지 않음 */
async function workFor(day) {
  const near = [-1, 0, 1].map((n) => ymd(addDays(parseDay(day), n)));
  const { data, error } = await sb.from("pay_shifts").select("place_id, work_date, start_time, end_time").in("work_date", near).order("work_date").order("start_time");
  if (error || !data?.length) return [];
  const { data: places } = await sb.from("pay_places").select("id, name");
  return data.map((s) => ({ name: places?.find((p) => p.id === s.place_id)?.name ?? "근무", time: `${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}`, slots: workSlots(s, day) })).filter((w) => w.slots.length);
}
/** 근무를 칠할 태그: 이미 쓰는 일 태그가 있으면 그것, 없으면 '근무'를 만듦 */
async function workLabel() {
  const find = () => ["근무", "노동", "알바", "아르바이트", "일"].map((n) => state.labels.find((l) => l.kind === "activity" && l.name === n)).find(Boolean);
  if (!find()) { await sb.from("labels").insert({ kind: "activity", name: "근무", color: "#0031b0" }); await loadLabels(); }
  return find();
}

/* ---------- 태그 관리 창 ---------- */
function labelManager(kind, onDone) {
  const dlg = document.createElement("dialog");
  dlg.innerHTML = `<h2>${kind === "mood" ? "기분 태그 관리" : "한 일 태그 관리"}</h2>
    <button class="btn ghost sm dialog-close" type="button" aria-label="닫기">닫기</button>
    <ul class="label-list"></ul>
    <form class="label-add"><input type="color" value="#bc9a76" aria-label="새 색상"><input class="input" placeholder="${kind === "mood" ? "예: 행복" : "예: 공부"}" aria-label="새 태그 이름"><button class="btn primary" type="submit">추가</button></form>`;
  document.body.append(dlg);
  const list = $(".label-list", dlg);
  const draw = () => {
    const mine = state.labels.filter((l) => l.kind === kind);
    list.innerHTML = mine.length ? mine.map((l) => `<li data-id="${l.id}">
        <input type="color" value="${l.color}" aria-label="${esc(l.name)} 색상">
        <input class="input" value="${esc(l.name)}" aria-label="태그 이름">
        <button class="btn ghost sm danger" type="button">삭제</button></li>`).join("")
      : '<li class="empty-hint">아직 태그가 없습니다.</li>';
    $$("li[data-id]", list).forEach((li) => {
      const id = li.dataset.id, l = state.labels.find((x) => x.id === id);
      const [color, name] = $$("input", li);
      color.onchange = () => update(id, { color: color.value });
      name.onblur = () => { const v = name.value.trim(); if (v && v !== l.name) update(id, { name: v }); };
      $("button", li).onclick = async () => { await sb.from("labels").delete().eq("id", id); await loadLabels(); draw(); };
    });
  };
  const update = async (id, patch) => { await sb.from("labels").update(patch).eq("id", id); await loadLabels(); draw(); };
  $(".label-add", dlg).onsubmit = async (e) => {
    e.preventDefault();
    const [color, name] = $$(".label-add input", dlg);
    if (!name.value.trim()) return;
    const { error } = await sb.from("labels").insert({ kind, name: name.value.trim(), color: color.value });
    if (error) { toast("추가하지 못했습니다.", "error"); return; }
    name.value = "";
    await loadLabels(); draw();
  };
  $(".dialog-close", dlg).onclick = () => dlg.close();
  dlg.addEventListener("close", () => { dlg.remove(); onDone(); });
  draw();
  dlg.showModal();
}

/* ---------- 목록 (검색, 타임라인 공용) ---------- */
function entryList(entries, { thumbs = false } = {}) {
  if (!entries.length) return '<p class="empty">일기가 없습니다.</p>';
  const byId = new Map(state.labels.map((l) => [l.id, l]));
  return `<ol class="list">${entries.map((e) => {
    const total = Object.values(minutesByLabel(e.timetable)).reduce((a, b) => a + b, 0);
    const first = thumbs ? e.photos[0] : null;
    return `<li class="${first ? "has-thumb" : ""}">
      ${first ? `<a class="thumb" href="#/calendar?date=${e.entry_date}" data-p="${esc(first)}" aria-label="${e.entry_date} 일기 열기"></a>` : ""}
      <div class="row"><time>${e.entry_date.replaceAll("-", ".")}</time>${WEATHER.filter((w) => e.weather.includes(w.id)).map((w) => `<span class="weather">${icon(w.id)}${w.name}</span>`).join("")}${RATINGS.filter((r) => e.page.ratings.includes(r.id)).map((r) => `<span>${r.name}</span>`).join("")}</div>
      <a class="t" href="#/calendar?date=${e.entry_date}">${esc(e.title || "한 줄 없음")}</a>
      <p class="excerpt">${esc(plainText(e.content))}</p>
      <div class="tags">${e.moods.map((m) => { const l = byId.get(m.label_id); return l ? `<span><i class="dot" style="background:${l.color}"></i>${esc(l.name)} ${m.score}</span>` : ""; }).join("")}
        ${total ? `<span class="muted">활동 ${durationText(total)}</span>` : ""}</div>
    </li>`;
  }).join("")}</ol>`;
}

/** 승인 전이면 안내만 보여 주고 true */
function blocked(path) {
  if (!state.profile || state.profile.approved) return false;
  app.innerHTML = shell(path, waiting());
  return true;
}

async function guardedPage(path, heading, current, build) {
  if (blocked(path)) return;
  app.innerHTML = shell(path, `<div class="sheet" id="sheet"><div class="sheet-head"><h1>${heading}</h1>${finders(path)}</div><p class="muted" id="loading">불러오는 중…</p></div>`);
  try {
    const [entries] = await Promise.all([loadEntries(), loadLabels()]);
    if (!current()) return;
    $("#loading").remove();
    build(entries, $("#sheet"));
  } catch { if (current()) $("#loading").outerHTML = loadFailed; }
}

/* ---------- 월간 리포트 ---------- */
function renderReports(_params, current) {
  document.title = "월간 리포트 — 内緒鳴書";
  return guardedPage("/reports", "월간 리포트", current, (entries, main) => {
    let month = ymd(new Date()).slice(0, 7);
    const draw = () => {
      const r = monthlyReport(entries, month, state.labels);
      $(".report", main).innerHTML = `
        <div class="stats"><div><span class="muted small">기록한 날</span><b>${r.days.length}<small>일</small></b></div>
          <div><span class="muted small">총 활동 시간</span><b style="font-size:24px">${durationText(r.totalMinutes)}</b></div>
          <div><span class="muted small">平均 睡眠</span><b>${r.averageSleep ?? "–"}<small>시간</small></b></div></div>
        <section class="report-section"><h2 style="font-size:20px">기분 리포트</h2>
          ${r.trend.length ? `<dl class="ratings">${r.ratings.map((x) => `<div><dt>${x.name}</dt><dd>${x.count}일</dd></div>`).join("")}</dl>${ratingChart(r, month)}`
            : '<p class="empty">이 달의 기분 기록이 없습니다.</p>'}</section>
        <section class="report-section"><h2 style="font-size:20px">활동 통계</h2>
          ${r.activity.length ? `<ul class="bars">${r.activity.map((a) => `<li><div class="lab"><span style="font-weight:600">${esc(a.name)}</span><span class="muted">${durationText(a.minutes)} · ${Math.round(a.minutes / r.totalMinutes * 100)}%</span></div>
            <div class="track"><span style="width:${a.minutes / r.totalMinutes * 100}%;background:${a.color}"></span></div></li>`).join("")}</ul>`
            : '<p class="empty">이 달의 활동 기록이 없습니다.</p>'}</section>`;
    };
    main.insertAdjacentHTML("beforeend", `<div class="page-head"><label class="field">리포트 월<input class="input" type="month" id="month" value="${month}"></label></div><div class="report"></div>`);
    $("#month").onchange = (e) => { if (e.target.value) { month = e.target.value; draw(); } };
    draw();
  });
}

/** 날짜별 氣分. 여러 개 고른 날은 점을 모두 찍고 세로로 이으며, 꺾은선은 그 가운데를 지남 */
function ratingChart(r, month) {
  const W = 640, H = 220, L = 44, R = 16, T = 16, B = 32;
  const last = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const x = (day) => Math.round((L + 12 + (day - 1) * (W - L - R - 24) / (last - 1)) * 10) / 10;
  const y = (level) => T + 8 + level * (H - T - B - 16) / (RATINGS.length - 1);
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="날짜별 기분 그래프">
    ${RATINGS.map((m, i) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(i)}" y2="${y(i)}"/><text x="${L - 10}" y="${y(i) + 4}" text-anchor="end">${m.name}</text>`).join("")}
    ${[1, 5, 10, 15, 20, 25, last].map((d) => `<text x="${x(d)}" y="${H - 6}" text-anchor="middle">${d}日</text>`).join("")}
    <polyline class="flow" points="${r.trend.map((d) => `${x(d.day)},${y(mean(d.levels))}`).join(" ")}"/>
    ${r.trend.map((d) => `<g><title>${d.day}日 ${d.levels.map((l) => RATINGS[l].name).join(" · ")}</title>
      <rect x="${x(d.day) - 9}" y="${T}" width="18" height="${H - T - B}" fill="transparent"/>
      <line class="flow" x1="${x(d.day)}" x2="${x(d.day)}" y1="${y(Math.min(...d.levels))}" y2="${y(Math.max(...d.levels))}"/>
      ${d.levels.map((l) => `<circle cx="${x(d.day)}" cy="${y(l)}" r="5"/>`).join("")}</g>`).join("")}
  </svg>`;
}

/* ---------- 검색 ---------- */
function renderSearch(_params, current) {
  document.title = "검색 — 内緒鳴書";
  return guardedPage("/search", "검색", current, (entries, main) => {
    main.insertAdjacentHTML("beforeend", `
      <input class="input" id="q" type="search" placeholder="한 줄, 모눈, 메모에서 찾기" aria-label="일기 검색">
      <div class="filters">
        <label class="field">시작일<input class="input" type="date" id="from"></label>
        <label class="field">종료일<input class="input" type="date" id="to"></label>
        <label class="field">태그<select class="input" id="label"><option value="">모든 태그</option>${state.labels.map((l) => `<option value="${l.id}">${l.kind === "mood" ? "기분" : "활동"} · ${esc(l.name)}</option>`).join("")}</select></label>
      </div>
      <div id="memo-results"></div><p class="muted small" id="count" style="margin-top:24px"></p><div id="results"></div>`);
    let memos = [];
    const draw = () => {
      const notes = $("#label").value ? [] : searchMemos(memos, $("#q").value, $("#from").value, $("#to").value);
      $("#memo-results").innerHTML = notes.length ? `<p class="muted small" style="margin-top:24px">메모 ${notes.length}개</p>${memoList(notes)}` : "";
      const found = searchEntries(entries, $("#q").value, $("#label").value, $("#from").value, $("#to").value);
      $("#count").textContent = `日記 ${found.length}개`;
      $("#results").innerHTML = entryList(found);
    };
    ["q", "from", "to", "label"].forEach((id) => $(`#${id}`).addEventListener("input", draw));
    draw();
    loadMemos().then((m) => { memos = m; if (current()) draw(); }, () => toast("메모를 불러오지 못했습니다.", "error"));
  });
}

/* ---------- 타임라인 ---------- */
function renderTimeline(_params, current) {
  document.title = "타임라인 — 内緒鳴書";
  return guardedPage("/timeline", "타임라인", current, (entries, main) => {
    const months = [...new Set(entries.map((e) => e.entry_date.slice(0, 7)))];
    main.insertAdjacentHTML("beforeend", months.length
      ? months.map((m) => `<section><h2 class="month-head">${m.replace("-", "년 ")}월</h2>${entryList(entries.filter((e) => e.entry_date.startsWith(m)), { thumbs: true })}</section>`).join("")
      : entryList([]));
    loadThumbs();
  });
}

/** 목록의 첫 사진 자리에 실제 사진을 채움 (한 번에 주소 발급) */
async function loadThumbs() {
  const boxes = $$(".thumb[data-p]");
  if (!boxes.length) return;
  const { data } = await sb.storage.from(BUCKET).createSignedUrls(boxes.map((b) => b.dataset.p), 3600);
  const urls = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  for (const b of boxes) {
    const url = urls.get(b.dataset.p);
    if (url) b.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy">`;
  }
}

/* ---------- 라우터 ---------- */
const PRIVATE = { "/book": renderBook, "/habits": renderHabits, "/memos": renderMemos, "/calendar": renderCalendar, "/reports": renderReports, "/search": renderSearch, "/timeline": renderTimeline };

let turn = 0;
async function route() {
  const mine = ++turn, current = () => mine === turn; // 불러오는 사이 다른 화면으로 넘어갔으면 그리지 않음
  const leaving = leaveHook?.();
  leaveHook = refreshHook = pasteHook = shelfMonth = null;
  await leaving; // 자동 저장이 끝난 뒤에 새로 불러옴
  if (!current()) return;
  const { path, params } = parseHash();
  if (path === "/find-id") return renderFindId();
  if (path === "/forgot") return renderForgot();
  if (path === "/reset") return state.user ? renderReset() : go("#/forgot", true);
  if (path === "/admin") return location.replace("/account/?from=saytqtul#/members"); // 회원 관리는 meiro.kr/account/로 옮김
  if (path === "/" || !(path in PRIVATE || path === "/auth")) return state.user ? openShelf(params, current) : renderCover();
  if (path === "/auth") {
    if (state.user) return go("#/", true);
    return renderAuth();
  }
  if (!state.user) return go("#/auth", true);
  if (!state.profile) await loadMe();
  if (!current()) return;
  return PRIVATE[path](params, current);
}

async function openShelf(params, current) {
  if (!state.profile) await loadMe();
  if (current()) return renderShelf(params, current);
}

async function start() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    if (!window.__DIARY_TEST_CLIENT__) {
      app.innerHTML = `<main class="auth"><div class="paper notice"><h2>연결 준비 중</h2><p>js/config.js에 Supabase 주소와 키를 넣으면 일기장이 열립니다.</p></div></main>`;
      return;
    }
  }
  sb = window.__DIARY_TEST_CLIENT__ ?? (await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm"))
    .createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true } });
  window.__meiroSb = sb; // 페이지 아래 FEEDBACK 칸도 같은 로그인을 씀
  dispatchEvent(new Event("meiro-sb"));

  // 비밀번호 찾기 메일의 링크로 돌아오면 새 비밀번호 화면으로
  let recovery = false;
  sb.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") recovery = true; });
  const { data } = await sb.auth.getSession();
  state.user = data.session?.user ?? null;
  if (new URLSearchParams(location.search).has("code")) {
    let asked = 0;
    try { asked = Number(localStorage.getItem(RESET_FLAG)) || 0; } catch { /* 없음 */ }
    const reset = state.user && (recovery || Date.now() - asked < 3600 * 1000);
    history.replaceState(null, "", location.pathname + (reset ? "#/reset" : state.user ? "#/" : "#/auth"));
    if (!state.user) setTimeout(() => toast("링크가 만료됐거나 다른 브라우저에서 열렸습니다. 링크를 요청한 브라우저에서 다시 해 주십시오.", "error"), 300);
  }

  sb.auth.onAuthStateChange((event, session) => {
    const before = state.user?.id;
    state.user = session?.user ?? null;
    if (state.user?.id === before) return;
    state.profile = null; state.isAdmin = false; state.labels = [];
    if (event === "SIGNED_IN" && parseHash().path === "/auth") go("#/", true);
    else if (!state.user && parseHash().path in PRIVATE) go("#/auth", true);
    else if (parseHash().path === "/") route();
  });
  window.addEventListener("hashchange", route);
  route();
  startClocks();
}

start();
