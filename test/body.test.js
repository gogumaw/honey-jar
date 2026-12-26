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
test('ideas are safe for each result', () => {
  const t = (...l) => B.ideas(l, p).map(x => x.join(' ')).join('\n');
  const low = t(m('2026-01-01', 45)); a.match(low, /don't aim to lose/); a.doesNotMatch(low, /150 minutes|Small food/);
  a.match(t(m('2026-01-01', 55)), /no need to change her weight/); a.match(t(m('2026-01-01', 64)), /Skip crash diets/); a.match(t(m('2026-01-01', 75)), /dietitian/);
  a.match(t(m('2026-01-01', 55, { visceral: 14 })), /visceral/); a.match(t(m('2025-10-01', 60), m('2026-01-01', 56)), /down about 7%/);
  a.equal(B.fastLoss([m('2025-01-01', 70), m('2026-01-01', 56)]), 0);
});
test('likely typos are noticed', () => {
  a.ok(B.bigJump([m('2026-01-01', 56)], m('2026-01-10', 65))); a.equal(B.bigJump([m('2026-01-01', 56)], m('2026-01-10', 58)), null); a.equal(B.bigJump([], m('2026-01-10', 58)), null);
});
