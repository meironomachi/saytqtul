// 화면에 쓰는 글귀. 예) 대화행 / 3분 50초 / 3전역
export const NOAPI = [17, 18, 19, 20, 23]; // 서울시 API가 다루지 않는 노선: 인천 1·2호선, 의정부, 용인, 김포
export function when(t, now) {
  if (t.eta === null) return t.state || (t.stops ? '운행 중' : t.msg);
  const s = Math.round((t.eta - now) / 1000);
  if (s <= 0) return t.stops === 0 && t.state ? t.state : '곧 도착';
  const m = Math.floor(s / 60);
  return (m ? `${m}분 ` : '') + `${s % 60}초`;
}
export const where = t => t.stops === null || t.stops === undefined ? '' : t.stops === 0 ? '이번 역' : `${t.stops}전역`;
// 노선 하나의 열차를 방향별로, 빨리 오는 순서로. 떠난 열차는 뺀다
export function rows(trains, line, now) {
  const by = new Map(), rank = t => t.eta ?? now + (t.stops ?? 99) * 120e3;
  for (const t of trains) {
    if (t.line !== line || t.state === '출발' || (t.eta !== null && now - t.eta > 90e3)) continue;
    if (!by.has(t.dir)) by.set(t.dir, []);
    by.get(t.dir).push(t);
  }
  return [...by.keys()].sort().map(d => by.get(d).sort((a, b) => rank(a) - rank(b)).slice(0, 3));
}
