import test from 'node:test';
import assert from 'node:assert/strict';
import DATA from './public/stations.json' with { type: 'json' };
import { arrivals, toTrain, ALIAS, LINE } from './worker.js';
import { when, where, rows, NOAPI } from './public/format.js';

const now = Date.parse('2026-12-28T08:00:10+09:00');
const row = { subwayId: '1003', updnLine: '상행', trainLineNm: '대화행 - 을지로3가방면', bstatnNm: '대화', barvlDt: '240', arvlMsg2: '[3]번째 전역 (옥수)', arvlCd: '99', ordkey: '01003대화0', recptnDt: '2026-12-28 08:00:00', btrainSttus: '일반', lstcarAt: '0' };

test('대화행 3분 50초 3전역', () => {
  const t = toTrain(row, now); // 받은 지 10초 지났으므로 240초 -> 3분 50초
  assert.deepEqual([t.dest + '행', when(t, now), where(t)], ['대화행', '3분 50초', '3전역']);
});
test('초를 주지 않는 노선은 상태로 보인다', () => {
  const t = toTrain({ ...row, barvlDt: '0', arvlCd: '3', arvlMsg2: '전역 출발' }, now);
  assert.deepEqual([when(t, now), where(t)], ['전역 출발', '1전역']);
});
test('묵은 정보와 모르는 노선은 버린다', () => {
  assert.equal(toTrain({ ...row, recptnDt: '2026-12-28 07:40:00' }, now), null);
  assert.equal(toTrain({ ...row, subwayId: '9999' }, now), null);
});
test('방향별로 묶고 빠른 순으로', () => {
  const t = [toTrain({ ...row, barvlDt: '600' }, now), toTrain(row, now), toTrain({ ...row, updnLine: '하행', bstatnNm: '오금' }, now)];
  assert.deepEqual(rows(t, 2, now).map(g => g.map(x => x.dest)), [['대화', '대화'], ['오금']]);
  assert.ok(rows(t, 2, now)[0][0].eta < rows(t, 2, now)[0][1].eta);
});
test('같은 이름의 양평역은 노선으로 가른다', async () => {
  const get = async () => Response.json({ errorMessage: { code: 'INFO-000' }, realtimeArrivalList: [{ ...row, subwayId: '1005' }, { ...row, subwayId: '1063' }] });
  assert.deepEqual((await arrivals('양평|5', 'k', now, get)).map(t => t.line), [4]);
  assert.deepEqual((await arrivals('양평', 'k', now, get)).map(t => t.line), [9]);
});
test('데이터 없음은 빈 목록, 그 밖의 오류는 던진다', async () => {
  assert.deepEqual(await arrivals('충무로', 'k', now, async () => Response.json({ code: 'INFO-200' })), []);
  await assert.rejects(arrivals('충무로', 'k', now, async () => Response.json({ code: 'ERROR-337' })), /ERROR-337/);
});
test('별칭과 노선 표가 노선도와 맞는다', () => {
  for (const k of Object.keys(ALIAS)) assert.ok(DATA.stations[k], k);
  const all = new Set([...Object.values(LINE), ...NOAPI]);
  DATA.lines.forEach((l, i) => assert.ok(all.has(i), l[0]));
});
