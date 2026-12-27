// 서울시 실시간 지하철 도착정보를 대신 불러 주는 서버. 인증키는 비밀 설정(SEOUL_SUBWAY_KEY)에만 둔다.
import DATA from './public/stations.json' with { type: 'json' };

const API = 'http://swopenapi.seoul.go.kr/api/subway';
const CACHE_SEC = 20;
// API의 노선 번호 -> stations.json 의 노선 순번
export const LINE = { 1001: 0, 1002: 1, 1003: 2, 1004: 3, 1005: 4, 1006: 5, 1007: 6, 1008: 7, 1009: 8, 1063: 9, 1067: 10, 1075: 11, 1077: 12, 1065: 13, 1093: 14, 1081: 15, 1032: 16, 1092: 21, 1094: 22 };
// API가 노선도와 다른 이름으로 부르는 역. 앞에서부터 모두 물어보고 합친다.
export const ALIAS = {
  '양평|5': ['양평'], 신촌: ['신촌', '신촌(경의중앙선)'], 이수: ['총신대입구(이수)', '이수'], 자양: ['자양(뚝섬한강공원)', '자양'],
  천호: ['천호(풍납토성)'], 몽촌토성: ['몽촌토성(평화의문)'], 남한산성입구: ['남한산성입구(성남법원, 검찰청)'], 쌍용: ['쌍용(나사렛대)'],
  신정: ['신정(은행정)'], 오목교: ['오목교(목동운동장앞)'], 군자: ['군자(능동)'], 아차산: ['아차산(어린이대공원후문)'], 광나루: ['광나루(장신대)'],
  굽은다리: ['굽은다리(강동구민회관앞)'], 새절: ['새절(신사)'], 증산: ['증산(명지대앞)'], 월드컵경기장: ['월드컵경기장(성산)'], 대흥: ['대흥(서강대앞)'],
  안암: ['안암(고대병원앞)'], 월곡: ['월곡(동덕여대)'], 상월곡: ['상월곡(한국과학기술연구원)'], 화랑대: ['화랑대(서울여대입구)'], 응암: ['응암순환(상선)', '응암'],
  공릉: ['공릉(서울산업대입구)', '공릉(서울과학기술대)'], 어린이대공원: ['어린이대공원(세종대)'], 숭실대입구: ['숭실대입구(살피재)'], 상도: ['상도(중앙대앞)'],
};

// 'YYYY-MM-DD HH:MM:SS'(한국 시각) -> ms
export const kst = s => { const t = Date.parse(String(s).replace(' ', 'T').slice(0, 19) + '+09:00'); return Number.isNaN(t) ? null : t; };
const STATE = { 0: '진입', 1: '도착', 2: '출발', 3: '전역 출발', 4: '전역 진입', 5: '전역 도착' };

// API 한 줄 -> 화면에 쓸 값. 노선도에 없는 노선이거나 10분 넘게 묵은 정보는 버린다.
export function toTrain(r, now) {
  const line = LINE[r.subwayId], at = kst(r.recptnDt);
  if (line === undefined || (at !== null && now - at > 600e3)) return null;
  const [head = '', way = ''] = String(r.trainLineNm ?? '').split(' - ');
  const code = Number(r.arvlCd), msg = String(r.arvlMsg2 ?? '');
  const ord = /^\d{5}/.test(r.ordkey ?? '') ? Number(r.ordkey.slice(2, 5)) : null, n = msg.match(/\[(\d+)\]번째/);
  const stops = code <= 2 ? 0 : code <= 5 ? 1 : n ? Number(n[1]) : ord;
  const sec = Number(r.barvlDt);
  const kind = r.btrainSttus && r.btrainSttus !== '일반' ? r.btrainSttus : '';
  return {
    line, dir: r.updnLine ?? '', dest: (r.bstatnNm || head.replace(/행.*$/, '')).replace(/\(.*\)/, '').trim(), way: way.replace(/\s*\(.*\)/, '').trim(),
    // 받은 뒤 흐른 시간을 빼지 않고 도착 예정 시각으로 넘긴다. 초를 주지 않는 노선은 null
    eta: sec > 0 && at !== null ? at + sec * 1000 : null,
    stops, state: STATE[code] ?? '', msg, kind, last: r.lstcarAt === '1',
  };
}

export async function arrivals(key, apiKey, now = Date.now(), get = fetch) {
  const names = ALIAS[key] ?? [key], lines = DATA.stations[key].map(l => l[0]);
  const rows = (await Promise.all(names.map(async n => {
    const r = await get(`${API}/${encodeURIComponent(apiKey)}/json/realtimeStationArrival/0/40/${encodeURIComponent(n)}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json(), code = d.errorMessage?.code ?? d.code;
    if (code === 'INFO-200') return []; // 해당하는 데이터가 없음
    if (code && code !== 'INFO-000') throw new Error(code);
    return d.realtimeArrivalList ?? [];
  }))).flat();
  return rows.map(r => toTrain(r, now)).filter(t => t && lines.includes(t.line));
}

const json = (body, status, cache) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache ? `public, max-age=${cache}` : 'no-store' } });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname !== '/api/arrivals') return env.ASSETS.fetch(req);
    if (req.method !== 'GET') return json({ error: 'method' }, 405);
    const key = url.searchParams.get('station') ?? '';
    if (!Object.hasOwn(DATA.stations, key)) return json({ error: 'station' }, 404);
    if (!env.SEOUL_SUBWAY_KEY) return json({ error: 'nokey' }, 503);
    // 여러 사람이 같은 역을 봐도 하루 호출 한도를 아끼도록 잠깐 저장해 둔다
    const ck = new Request(`${url.origin}/api/arrivals?station=${encodeURIComponent(key)}`), hit = await caches.default.match(ck);
    if (hit) { const r = new Response(hit.body, hit); r.headers.set('Cache-Control', 'no-store'); return r; }
    try {
      const body = { now: Date.now(), trains: await arrivals(key, env.SEOUL_SUBWAY_KEY) };
      ctx.waitUntil(caches.default.put(ck, json(body, 200, CACHE_SEC)));
      return json(body, 200);
    } catch (e) {
      console.error('arrivals', key, e.name, /^(HTTP \d+|[A-Z]+-\d+)$/.test(e.message) ? e.message : '');
      return json({ error: e.message === 'ERROR-337' ? 'quota' : 'upstream' }, 502);
    }
  },
};
