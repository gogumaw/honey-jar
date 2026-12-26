import test from 'node:test';
import a from 'node:assert/strict';
import * as C from '../core.js';
import { clean, weakPass } from '../clean.js';
const sort = d => JSON.parse(JSON.stringify(d));
test('good data comes through unchanged', () => {
  const d = C.demo('2026-12-26'), got = sort(clean(d));
  got.weighs = got.weighs.map(w => Object.fromEntries(Object.entries(w).filter(([k, v]) => !(['waist', 'hip', 'neck'].includes(k) && v === ''))));
  a.deepEqual(got, sort(d)); a.deepEqual(clean(clean(d)), clean(d)); a.deepEqual(clean(C.blank('Zoe')), C.blank('Zoe'));
});
test('old data is still upgraded', () => {
  const n = clean({ v: 1, name: 'A', things: [{ id: 't2', kind: 'Gift ideas', text: 'Camera', note: '' }] }); a.equal(n.wishes[0].text, 'Camera'); a.equal(n.things.length, 0);
});
test('damaged data is refused or made safe', () => {
  for (const x of [null, 5, 'x', [], {}, { name: 5 }]) a.throws(() => clean(x));
  const n = clean({ name: 'A', periods: [{ id: 'p', s: '2026-13-40' }, { id: 'q', s: '2026-01-05', e: '2026-01-01' }, { id: '"><b>', s: '2026-01-05' }, null], logs: { '2026-01-01': { cramps: 9, sad: 2, '"><b>': 1 }, bad: { sad: 1 } }, weighs: [{ id: 'w', date: '2026-01-01', weight: '<b>', physique: 99, fat: 30 }], wishes: 'x', dates: [1] });
  a.deepEqual(n.periods, [{ id: 'q', s: '2026-01-05', e: null }]); a.deepEqual(n.logs, { '2026-01-01': { sad: 2 } }); a.deepEqual([n.weighs[0].weight, n.weighs[0].physique, n.weighs[0].fat], ['', '', 30]);
});
test('calendar text can\'t add lines', () => {
  for (const nl of ['\r\n', '\r', '\n']) { const t = C.calendar({ since: '', dates: [{ id: 'x', name: `Hi${nl}END:VCALENDAR${nl}BEGIN:EVIL`, date: '2026-12-30', yearly: false }] }, '2026-12-26').text; a.equal(t.split(/\r\n|\r|\n/).filter(l => l === 'END:VCALENDAR').length, 1); a.ok(!/[\r\n]BEGIN:EVIL/.test(t)) }
});
test('weak passcodes', () => { for (const p of ['abc123', '12345678', 'aaaaaaaa']) a.ok(weakPass(p)); for (const p of ['mango lamp river', 'abc123xyz']) a.equal(weakPass(p), '') });
