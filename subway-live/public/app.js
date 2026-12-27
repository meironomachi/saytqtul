import { NOAPI, when, where, rows } from './format.js';
const $ = id => document.getElementById(id), stage = $('stage'), info = $('info');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const DEMO = new URLSearchParams(location.search).has('demo'), EVERY = 20e3;
const label = k => k.split('|')[0], full = k => label(k) + '역';
let svg, vb, all, DATA, pts = [], cur = null, trains = null, note = '', skew = 0, asked = 0, seq = 0;

// ---- 지도 ----
const draw = () => svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
function clamp() { vb.x = Math.min(Math.max(vb.x, all[0] - vb.w / 2), all[0] + all[2] - vb.w / 2); vb.y = Math.min(Math.max(vb.y, all[1] - vb.h / 2), all[1] + all[3] - vb.h / 2); }
function look(x, y, w) { const h = w * stage.clientHeight / stage.clientWidth; vb = { x: x - w / 2, y: y - h / 2, w, h }; clamp(); draw(); }
function zoom(f, px, py) {
  const most = Math.max(all[2], all[3] * stage.clientWidth / stage.clientHeight), w = Math.min(Math.max(vb.w * f, 160), most), k = w / vb.w;
  vb.x += vb.w * (1 - k) * px / stage.clientWidth; vb.y += vb.h * (1 - k) * py / stage.clientHeight; vb.w = w; vb.h *= k; clamp(); draw();
}
const ptr = new Map(); let moved = 0, pinch = null;
stage.addEventListener('pointerdown', e => { if (!ptr.size) moved = 0; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = null; stage.setPointerCapture(e.pointerId); $('q').blur(); });
stage.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p || !svg) return;
  const s = vb.w / stage.clientWidth, dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.hypot(dx, dy);
  if (ptr.size === 1) { if (moved > 6) { vb.x -= dx * s; vb.y -= dy * s; clamp(); draw(); } return; }
  moved = 99; const [a, b] = [...ptr.values()], n = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if (pinch && n.d) { zoom(pinch.d / n.d, n.x, n.y); const z = vb.w / stage.clientWidth; vb.x -= (n.x - pinch.x) * z; vb.y -= (n.y - pinch.y) * z; clamp(); draw(); }
  pinch = n;
});
stage.addEventListener('pointerup', e => {
  if (ptr.delete(e.pointerId) && moved <= 6 && svg) { // 손가락에서 가장 가까운 역
    const s = vb.w / stage.clientWidth, x = vb.x + e.clientX * s, y = vb.y + e.clientY * s;
    const n = pts.reduce((a, p) => { const d = Math.hypot(p.x - x, p.y - y); return d < a.d ? { d, p } : a; }, { d: Math.max(24 * s, 7) }).p;
    if (n) open(n.k);
  }
  pinch = null;
});
stage.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); pinch = null; });
stage.addEventListener('wheel', e => { e.preventDefault(); if (svg) zoom(Math.exp(e.deltaY * .0015), e.clientX, e.clientY); }, { passive: false });
addEventListener('resize', () => svg && look(vb.x + vb.w / 2, vb.y + vb.h / 2, vb.w));

// ---- 도착 정보 ----
const ERR = { nokey: '서버에 서울시 인증키가 아직 등록되지 않았습니다.', quota: '오늘 쓸 수 있는 조회 횟수를 모두 썼습니다.', upstream: '서울시 서버가 응답하지 않습니다. 잠시 뒤 다시 시도합니다.' };
function render() {
  if (!cur) return; const now = Date.now() + skew;
  $('rows').innerHTML = DATA.stations[cur].map(([l, op]) => {
    const g = trains && rows(trains, l, now);
    const body = NOAPI.includes(l) ? '<p>이 노선은 실시간 정보가 제공되지 않습니다.</p>'
      : !trains ? `<p>${esc(note || '불러오는 중')}</p>`
      : !g.length ? '<p>들어오는 열차 정보가 없습니다.</p>'
      : `<table>${g.map((d, i) => d.map((t, j) => `<tr${i && !j ? ' class="g"' : ''}><td>${esc(t.dest)}행${t.kind ? `<small>${esc(t.kind)}</small>` : ''}${t.last ? '<small class="last">막차</small>' : ''}</td><td>${esc(when(t, now))}</td><td>${esc(where(t))}</td></tr>`).join('')).join('')}</table>`;
    return `<div class="l ${op}" style="--c:${DATA.lines[l][1]}"><h2><i></i>${esc(DATA.lines[l][0])} ${esc(full(cur))}</h2>${body}</div>`;
  }).join('');
  $('when').className = DEMO ? 'demo' : '';
  $('when').textContent = DEMO ? '예시입니다. 실제 운행 정보가 아닙니다.' : trains && note ? note : trains ? new Date(asked).toLocaleTimeString('ko-KR') + ' 기준' : '';
}
// 화면 확인용 예시(?demo). 실제 운행과 관계없다
const ENDS = [['연천', '인천'], ['성수', '성수'], ['대화', '오금'], ['진접', '오이도'], ['방화', '마천'], ['응암', '신내'], ['장암', '석남'], ['별내', '모란'], ['개화', '중앙보훈병원'], ['문산', '용문'], ['춘천', '상봉'], ['왕십리', '인천'], ['신사', '광교'], ['서울', '인천공항2터미널'], ['일산', '원시'], ['판교', '여주'], ['운정중앙', '서울'], , , , , ['북한산우이', '신설동'], ['샛강', '관악산']];
function demo(k) { return DATA.stations[k].flatMap(([l]) => (ENDS[l] ?? []).flatMap((dest, d) => dest === k ? [] : [230 + d * 65 + l * 11, 560 + d * 40 + l * 17].map(s => ({ line: l, dir: String(d), dest, eta: Date.now() + s * 1e3, stops: Math.max(1, Math.floor(s / 75)), state: '', msg: '', kind: '', last: false })))); }
async function load() {
  if (!cur) return; const k = cur, my = ++seq; asked = Date.now();
  if (DEMO) { trains = demo(k); render(); return; }
  if (DATA.stations[k].every(([l]) => NOAPI.includes(l))) { trains = []; render(); return; }
  let r;
  try {
    const res = await fetch('/api/arrivals?station=' + encodeURIComponent(k)), d = await res.json();
    r = res.ok ? d : { fail: ERR[d.error] ?? ERR.upstream, stop: d.error === 'nokey' || d.error === 'quota' };
    if (res.ok) { const sent = Date.parse(res.headers.get('Date')); if (sent && Math.abs(sent - Date.now()) > 5e3) skew = sent - Date.now(); }
  } catch { r = { fail: '연결이 끊겼습니다. 잠시 뒤 다시 시도합니다.' }; }
  if (my !== seq || k !== cur) return;
  if (r.fail) { note = r.fail; if (r.stop) { trains = null; asked = Infinity; } } else { note = ''; trains = r.trains; }
  render();
}
function open(k, center) {
  const p = pts.find(p => p.k === k); if (!p) return;
  if (k !== cur) { cur = k; trains = null; note = ''; $('rows').scrollTop = 0; info.scrollTop = 0; }
  info.hidden = false; history.replaceState(null, '', location.pathname + location.search + '#' + encodeURIComponent(k)); document.title = `${full(k)} 실시간 전철`;
  svg.querySelector('#pick')?.remove(); const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  for (const [a, v] of Object.entries({ id: 'pick', cx: p.x, cy: p.y, r: p.r + 5 })) c.setAttribute(a, v); svg.querySelector('.st').append(c);
  render(); load();
  // 고른 역이 안내 칸에 가리지 않게
  const wide = innerWidth >= 760, bottom = wide ? innerHeight : info.getBoundingClientRect().top, left = wide ? 424 : 0, s = vb.w / stage.clientWidth, X = (p.x - vb.x) / s, Y = (p.y - vb.y) / s;
  if (center || Y > bottom - 40 || Y < 70 || X < left + 20 || X > innerWidth - 20) { const w = center ? Math.min(vb.w, Math.max(430, innerWidth * .8)) : vb.w, z = w / stage.clientWidth; look(p.x + (innerWidth / 2 - (left + innerWidth) / 2) * z, p.y + (innerHeight / 2 - (60 + bottom) / 2) * z, w); }
}
function shut() { cur = null; seq++; info.hidden = true; svg.querySelector('#pick')?.remove(); history.replaceState(null, '', location.pathname + location.search); document.title = '실시간 전철 노선도'; }
$('shut').onclick = shut; $('again').onclick = load;
setInterval(() => { if (!cur || document.hidden) return; if (!DEMO && Date.now() - asked >= EVERY) load(); else if (trains && !getSelection().toString()) render(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && cur && !DEMO && Date.now() - asked >= EVERY) load(); });

// ---- 찾기 ----
const q = $('q'), hits = $('hits'); let sel = 0, found = [];
function search() {
  const v = q.value.trim().replace(/(.)역$/, '$1'); sel = 0;
  found = v ? pts.map(p => p.k).filter(k => k.includes(v)).sort((a, b) => (label(a) !== v) - (label(b) !== v) || !a.startsWith(v) - !b.startsWith(v) || a.localeCompare(b, 'ko')).slice(0, 8) : [];
  hits.hidden = !v; q.setAttribute('aria-expanded', !!v); list();
}
function list() { hits.innerHTML = found.length ? found.map((k, i) => `<li role="option" aria-selected="${i === sel}"><button tabindex="-1" data-k="${esc(k)}">${esc(label(k))}<small>${DATA.stations[k].map(([l]) => esc(DATA.lines[l][0])).join(', ')}</small></button></li>`).join('') : '<li style="padding:10px 12px">찾는 역이 없습니다.</li>'; }
function go(k) { q.value = ''; search(); q.blur(); open(k, true); }
q.addEventListener('input', () => DATA && search());
q.addEventListener('keydown', e => { if (e.isComposing) return; if (e.key === 'Enter' && found[sel]) go(found[sel]); else if (e.key === 'Escape') { q.value = ''; search(); } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; list(); } });
hits.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.k); });
addEventListener('keydown', e => { if (e.key === 'Escape' && cur && document.activeElement !== q) shut(); });

try {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r; };
  const [m, d] = await Promise.all([get('map.svg').then(r => r.text()), get('stations.json').then(r => r.json())]);
  DATA = d; stage.innerHTML = m; svg = stage.querySelector('svg'); all = svg.getAttribute('viewBox').split(' ').map(Number);
  pts = [...svg.querySelectorAll('.st circle')].map(c => ({ k: c.dataset.k, x: +c.getAttribute('cx'), y: +c.getAttribute('cy'), r: +c.getAttribute('r') }));
  look(33, 180, Math.min(1500, Math.max(520, innerWidth * 1.05)));
  const k = decodeURIComponent(location.hash.slice(1)); if (k) open(k, true);
} catch { stage.innerHTML = '<p style="padding:90px 20px">노선도를 불러오지 못했습니다. 새로고침해 주세요.</p>'; }
