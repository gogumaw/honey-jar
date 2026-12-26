import test from 'node:test';
import a from 'node:assert/strict';
import * as B from '../body.js';
const p = { height: 162, born: '2000-06-15', expecting: false }, m = (date, weight, x = {}) => ({ id: date, date, weight, ...x });
test('BMI, healthy weight, age and metabolic rate', () => {
  a.equal(B.bmi(56.3, 162).toFixed(1), '21.5'); a.deepEqual(B.healthyKg(162), [48.6, 60]);
  for (const cm of [145, 162, 180]) { const [lo, hi] = B.healthyKg(cm); a.ok(B.bmi(lo, cm) >= 18.5 && B.bmi(hi, cm) < 23) }
  a.equal(B.age('2000-06-15', '2026-06-14'), 25); a.equal(B.age('2000-06-15', '2026-06-15'), 26);
  a.equal(B.restKcal(60, 165, 30), 1320); // 600 + 1031.25 - 150 - 161 = 1320.25
});
test('tape formula agrees with its published inch form', () => {
  for (const [h, w, hip, n] of [[162, 72, 96, 32], [150, 90, 110, 35], [175, 65, 90, 30]]) {
    const i = x => x / 2.54, inch = 163.205 * Math.log10(i(w + hip - n)) - 97.684 * Math.log10(i(h)) - 78.387;
    a.ok(Math.abs(B.tapeFat(h, w, hip, n) - inch) < 1, `${B.tapeFat(h, w, hip, n)} ${inch}`);
  }
});
test('no ranges for minors, pregnancy or missing details', () => {
  a.equal(B.canRate(p, '2026-01-01'), true); a.equal(B.canRate({ ...p, born: '2010-01-01' }, '2026-01-01'), false);
  a.equal(B.canRate({ ...p, expecting: true }, '2026-01-01'), false); a.equal(B.canRate({ ...p, height: '' }, '2026-01-01'), false);
});
const at = (list, now) => B.ideas(list, p, now);
test('tips fit each result', () => {
  const one = (w, x, now) => at([m('2026-01-01', w, x)], now), has = (got, ...k) => k.forEach(x => a.ok(got.includes(x), `${x} missing from ${got}`));
  a.deepEqual(one(45), ['under']); a.deepEqual(one(55), ['keep', 'move', 'strength']); has(one(64), 'food'); has(one(75), 'support', 'food');
  a.deepEqual(one(55, { fat: 18 }), ['lowFat']); has(one(55, { fat: 36 }), 'tone'); has(one(55, { visceral: 14 }), 'visceral'); has(one(55, { water: 40 }), 'water');
  has(at([m('2025-10-01', 60), m('2026-01-01', 56)]), 'loss'); has(at([m('2025-12-01', 55, { muscle: 40 }), m('2026-01-01', 55, { muscle: 38 })]), 'muscle');
  has(at([m('2025-11-01', 55), m('2025-12-01', 55.4), m('2026-01-01', 55.2)]), 'well');
  a.deepEqual(one(55, {}, { period: true }), ['keep', 'gentle']); a.deepEqual(one(55, {}, { period: true, unwell: true }), ['rest', 'keep']);
  has(at([m('2025-12-20', 55), m('2026-01-01', 55.8)], { soon: true }), 'rise');
  a.equal(B.fastLoss([m('2025-01-01', 70), m('2026-01-01', 56)]), 0);
});
test('no combination contradicts itself', () => {
  const sets = new Set(), used = new Set(); let n = 0;
  for (const w of [45, 50, 55, 59, 62, 70, 73, 85]) for (const fat of ['', 15, 25, 36]) for (const visceral of ['', 5, 14]) for (const water of ['', 40, 50]) for (const muscle of ['', 30]) for (const old of [null, 1, 1.01, 1.07, .985]) for (const drop of [1, 1.1])
    for (const period of [false, true]) for (const soon of [false, true]) for (const unwell of [false, true]) {
      const now = m('2026-01-01', w, { fat, visceral, water, muscle }), list = old ? [m('2025-11-01', w * old, { muscle: muscle && muscle * drop }), m('2025-12-01', w * old, {}), now] : [now];
      const got = at(list, { period, soon, unwell }), any = (...k) => k.some(x => got.includes(x)), say = `${w} ${fat} ${got}`; n++;
      a.ok(got.length >= 1 && got.length <= 5 && new Set(got).size === got.length, say); got.forEach(k => { a.ok(B.TIPS[k], k); used.add(k) }); sets.add([...got].sort().join());
      const last = got.findLastIndex(k => B.DOCTOR.includes(k)); a.ok(got.slice(0, last + 1).every(k => B.DOCTOR.includes(k)), 'doctor first: ' + say); a.ok(got.length <= 4 || got.every(k => B.DOCTOR.includes(k)), say);
      if (B.bmi(w, 162) < 18.5) a.ok(any('under') && !any('food', 'tone', 'move', 'strength', 'gentle', 'keep', 'well'), say);
      if (any('lowFat')) a.ok(!any('food', 'move', 'strength', 'keep', 'well'), say);
      if (any('loss')) a.ok(!any('food', 'keep', 'well', 'tone'), say);
      if (unwell) a.ok(!any('move', 'gentle', 'strength'), say);
      a.ok(!(any('keep', 'well') && any('food', 'tone', 'support')), say);
    }
  a.deepEqual([...used].sort(), Object.keys(B.TIPS).sort()); console.log(`# ${n} results checked, ${used.size} tips, ${sets.size} different sets`);
});
test('partly filled entries keep the last known values', () => {
  const l = [m('2026-01-01', 55, { fat: 36, muscle: 38 }), m('2026-01-20', 55.5), m('2026-01-25', '', { water: 50, fat: '' })], x = B.latest(l);
  a.deepEqual([x.weight, x.fat, x.water, x.muscle], [55.5, 36, 50, 38]); a.deepEqual([x.on.weight, x.on.fat], ['2026-01-20', '2026-01-01']);
  a.ok(at(l).includes('tone')); // a recent body fat still counts
  a.ok(!at([...l, m('2026-06-01', 55)]).includes('tone')); // an old one doesn't
  a.deepEqual(at([m('2026-01-01', '', { fat: 30 })]), []); a.equal(B.fastLoss([m('2026-01-01', '', { fat: 30 })]), 0);
  a.equal(B.bigJump(l, m('2026-01-26', '')), null); a.equal(B.bigJump(l, m('2026-01-26', 70)).weight, 55.5);
});
test('likely typos are noticed', () => {
  a.ok(B.bigJump([m('2026-01-01', 56)], m('2026-01-10', 65))); a.equal(B.bigJump([m('2026-01-01', 56)], m('2026-01-10', 58)), null); a.equal(B.bigJump([], m('2026-01-10', 58)), null);
});
