import test from 'node:test';
import a from 'node:assert/strict';
import * as C from '../core.js';
import { clean, noLoops } from '../clean.js';
import { layout } from '../map.js';
import { QUESTIONS } from '../questions.js';
const p = (id, via = '', group = 'Family', x = {}) => ({ id, name: id, rel: '', group, via, born: '', note: '', ...x });
test('the map places everyone once, apart, and never gets stuck', () => {
  const big = Array.from({ length: 60 }, (_, i) => p('n' + i, i > 14 ? 'n' + (i % 15) : '', ['Family', 'Friends', 'Pets'][i % 3]));
  for (const list of [[], [p('a')], C.demo('2026-12-26').people, big, [p('a', 'b'), p('b', 'a'), p('c', 'c'), p('d', 'gone')]]) {
    const n = layout(list); a.equal(n.length, list.length + 1); a.equal(new Set(n.map(x => x.id)).size, n.length);
    for (const x of n) a.ok([x.x, x.y, x.z].every(Number.isFinite));
    for (const x of n) for (const y of n) if (x !== y) a.ok(Math.hypot(x.x - y.x, x.y - y.y, x.z - y.z) > 20, `${x.id} ${y.id}`);
  }
});
test('circles between people are cut', () => {
  const l = noLoops([p('a', 'b'), p('b', 'c'), p('c', 'a'), p('d', 'gone'), p('e', 'a')]), by = new Map(l.map(x => [x.id, x]));
  for (const x of l) { let n = 0; for (let at = x.via; at; at = by.get(at).via) a.ok(++n < 6 && by.has(at)) } a.equal(by.get('e').via, 'a'); a.equal(by.get('d').via, '');
});
test('people have birthdays, without claiming her gift ideas', () => {
  const g = { id: 'w', type: 'Gift', text: 'x', step: '0', on: '' }, d = { ...C.blank('Mia'), people: [p('m', '', 'Family', { name: 'Lin', rel: 'Mum', born: '1970-01-10' })], wishes: [g] };
  a.equal(C.allDates(d)[0].name, "Lin's birthday"); a.equal(C.giftFor(d, '2026-01-01'), null); a.equal(C.giftFor({ ...d, wishes: [{ ...g, on: 'p-m' }] }, '2026-01-01').ideas, 1);
  const was = { ...d, dates: [{ id: 'd1', name: "Mum's birthday", date: '1971-01-10', yearly: true }, { id: 'd2', name: "Dad's birthday", date: '1971-01-10', yearly: true }], wishes: [{ ...g, on: 'd1' }] }, n = C.sameBirthday(was, was.people[0]);
  a.deepEqual(n.dates.map(x => x.id), ['d2']); a.equal(n.wishes[0].on, 'p-m');
});
test('big days, memories and questions come up at the right time', () => {
  const e = (date, x = {}) => ({ id: date, date, hers: true, how: '', asked: false, ...x }), ids = l => C.followUps(l, '2026-05-10').map(x => x.id);
  a.deepEqual(ids([e('2026-05-12'), e('2026-05-11'), e('2026-05-10'), e('2026-05-03'), e('2026-05-02'), e('2026-05-09', { how: 'ok' }), e('2026-05-08', { asked: true }), e('2026-05-07', { hers: false })]), ['2026-05-03', '2026-05-10', '2026-05-11']);
  const m = [{ date: '2025-02-10', text: 'x' }]; a.equal(C.recall(m, '2026-02-10').ago, '1 year ago'); a.equal(C.recall(m, '2025-03-10').ago, '1 month ago'); a.equal(C.recall(m, '2025-04-10'), null); a.equal(C.recall(m, '2027-02-10').ago, '2 years ago');
  const seen = new Set(); let ans = []; for (let i = 0; i < QUESTIONS.length; i++) { const x = C.questionFor(QUESTIONS, ans, C.addDays('2026-01-01', i), i % 3); seen.add(x.q); ans.push({ q: x.q }) } a.equal(seen.size, QUESTIONS.length); a.equal(C.questionFor(QUESTIONS, ans, '2026-01-01'), null);
});
test('older data gains the new lists', () => { const { people, care, orders, answers, moments, ...old } = C.blank('A'); for (const f of [C.upgrade, clean]) { const n = f(old); a.deepEqual([n.people, n.care, n.orders, n.answers, n.moments], [[], [], [], [], []]) } });
