// iCal 글을 일정 목록으로 바꿈. 되풀이 일정은 [from, to) 안에 드는 날만 펼침. ICAL 은 부르는 쪽에서 넘겨줌 (서버와 시험이 같은 코드를 씀)
const KST = 9 * 3600000, DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");
const ymd = (ms) => { const d = new Date(ms + KST); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };

/** 하루 종일 일정과 시간대가 안 적힌 시각은 한국 시각으로 봄 */
const msOf = (t) => t.isDate || t.zone?.tzid === "floating"
  ? Date.UTC(t.year, t.month - 1, t.day, t.hour || 0, t.minute || 0, t.second || 0) - KST : t.toUnixTime() * 1000;

/** 되풀이하지 않는 지난·먼 일정은 읽기 전에 글에서 덜어 냄 (몇 년치가 쌓인 캘린더도 빨리 읽게) */
function trim(text, from, to) {
  const a = ymd(from - 2 * DAY).replaceAll("-", ""), b = ymd(to + 2 * DAY).replaceAll("-", "");
  return text.replace(/^BEGIN:VEVENT\r?\n[\s\S]*?^END:VEVENT\r?\n?/gm, (v) => {
    if (/^(RRULE|RDATE|RECURRENCE-ID|DURATION)[;:]/m.test(v)) return v;
    const s = /^DTSTART[^:\r\n]*:(\d{8})/m.exec(v)?.[1], e = /^DTEND[^:\r\n]*:(\d{8})/m.exec(v)?.[1] ?? s;
    return s && (e < a || s > b) ? "" : v;
  });
}

/** 횟수 제한 없는 매일·매주 일정은 시작일을 창 바로 앞까지 같은 박자로 당겨 놓음 */
function forward(v, startMs, len, from) {
  const rules = v.getAllProperties("rrule");
  if (rules.length !== 1 || v.hasProperty("rdate")) return;
  const rule = rules[0].getFirstValue(), step = { DAILY: 1, WEEKLY: 7 }[rule.freq];
  if (!step || rule.count) return;
  const unit = step * (rule.interval || 1), k = Math.floor((from - len - startMs) / (unit * DAY)) - 2;
  if (k <= 0) return;
  for (const key of ["dtstart", "dtend"]) {
    const p = v.getFirstProperty(key);
    if (p) { const t = p.getFirstValue().clone(); t.adjust(k * unit, 0, 0, 0); p.setValue(t); }
  }
}

export function expand(ICAL, text, from, to) {
  const root = new ICAL.Component(ICAL.parse(trim(text, from, to)));
  const name = String(root.getFirstPropertyValue("x-wr-calname") ?? "").trim().slice(0, 100);
  const out = [], masters = [], moved = new Map();
  const push = (item, s, e, allDay) => {
    if (s >= to || Math.max(e, s + 1) <= from) return;
    out.push({
      title: String(item.summary ?? "").trim().slice(0, 200) || "(제목 없음)", where: String(item.location ?? "").trim().slice(0, 200),
      allDay, start: allDay ? ymd(s) : new Date(s).toISOString(), end: allDay ? ymd(e) : new Date(e).toISOString(),
    });
  };
  for (const v of root.getAllSubcomponents("vevent")) {
    if (!v.hasProperty("dtstart")) continue;
    const rid = v.getFirstPropertyValue("recurrence-id"), uid = v.getFirstPropertyValue("uid");
    const off = String(v.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED";
    if (rid) { if (!moved.has(uid)) moved.set(uid, new Set()); moved.get(uid).add(msOf(rid)); } // 이 날만 따로 고친(지운) 일정
    if (!off) masters.push([v, uid, !!rid]);
  }
  for (const [v, uid, single] of masters) {
    try {
      let ev = new ICAL.Event(v); const allDay = ev.startDate.isDate;
      const s0 = msOf(ev.startDate), len = Math.max(0, msOf(ev.endDate) - s0);
      if (single || !(v.hasProperty("rrule") || v.hasProperty("rdate"))) { push(ev, s0, s0 + len, allDay); continue; }
      forward(v, s0, len, from); ev = new ICAL.Event(v);
      const it = ev.iterator(), skip = moved.get(uid);
      for (let n = 0, t; n < 30000 && (t = it.next()); n++) {
        const s = msOf(t);
        if (s >= to) break;
        if (s + Math.max(len, 1) > from && !skip?.has(s)) push(ev, s, s + len, allDay);
      }
    } catch { /* 읽을 수 없는 일정 하나 때문에 나머지를 버리지 않음 */ }
  }
  return { name, events: out };
}

/** 오늘(한국) 0시부터 days 일 */
export const range = (now, days) => { const from = Math.floor((now + KST) / DAY) * DAY - KST; return [from, from + days * DAY]; };
/** 구글 캘린더의 iCal 주소만 받음. 아니면 null */
export function feedUrl(raw) {
  try {
    const u = new URL(String(raw).trim().replace(/^webcal:/i, "https:"));
    return u.protocol === "https:" && u.hostname === "calendar.google.com" && !u.port && !u.username && /^\/calendar\/ical\/[^/]+\/(private-[\w-]+|public)\/(basic|full)\.ics$/.test(u.pathname) ? `https://calendar.google.com${u.pathname}` : null;
  } catch { return null; }
}
