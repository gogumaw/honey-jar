import test from 'node:test'; import a from 'node:assert/strict'; import * as C from '../core.js';
const P = (...s) => s.map((x, i) => ({ id: i, s: x, e: null }));
test('averages cycles and estimates the next one', () => {
  const s = C.cycleStats(P('2026-09-01', '2026-09-29', '2026-10-29'), '2026-11-07');
  a.equal(s.cycle, 29); a.equal(s.day, 10); a.equal(s.next, '2026-11-27');
});
test('fertile window: regular, irregular and too little data', () => {
  const w = (p, t) => { const f = C.fertile(C.cycleStats(p, t), t)[0]; return [f.from, f.to] };
  a.deepEqual(w(P('2026-01-01', '2026-01-29', '2026-02-26', '2026-03-26'), '2026-03-27'), ['2026-04-04', '2026-04-11']); // days 10 to 17
  a.deepEqual(w(P('2026-01-01', '2026-01-27', '2026-02-26', '2026-03-26'), '2026-03-27'), ['2026-04-02', '2026-04-13']); // 26 to 30 days: 8 to 19
  a.deepEqual(w(P('2026-03-26'), '2026-03-27'), ['2026-03-31', '2026-04-15']); // widened: 6 to 21
  a.deepEqual(C.fertile(C.cycleStats([], '2026-03-27'), '2026-03-27'), []);
});
test('ignores gaps from missed logs and has a default', () => {
  a.equal(C.cycleStats(P('2026-01-01', '2026-06-01'), '2026-06-02').cycle, 28); a.equal(C.cycleStats([], '2026-06-02').last, undefined);
});
test('open period colours no further than today', () => {
  const p = P('2026-05-10'); a.ok(C.periodOn(p, '2026-05-11', 5, '2026-05-11')); a.ok(!C.periodOn(p, '2026-05-12', 5, '2026-05-11')); a.ok(!C.periodOn(p, '2026-05-15', 5, '2026-05-30'));
});
test('an earlier start moves the logged one; ends attach to the right period', () => {
  const p = C.startOn(P('2026-05-10'), '2026-05-08', 'x'); a.equal(p.length, 1); a.equal(p[0].s, '2026-05-08');
  a.equal(C.canEnd(p, '2026-05-12').s, '2026-05-08'); a.equal(C.canEnd(p, '2026-05-30'), undefined);
});
test('yearly dates roll over', () => {
  a.equal(C.nextDate({ date: '2001-01-05', yearly: true }, '2026-12-25'), '2027-01-05'); a.equal(C.nextDate({ date: '2001-12-25', yearly: true }, '2026-12-25'), '2026-12-25');
});
test('days together and milestones', () => {
  a.equal(C.addMonths('2026-01-31', 1), '2026-02-28'); a.equal(C.addMonths('2026-11-15', 2), '2027-01-15');
  a.deepEqual(C.together('2025-11-10', '2026-12-25'), { days: 410, text: '1 year, 1 month, 15 days' });
  const m = C.milestones('2026-01-01', '2028-01-01').map(x => x.label);
  for (const l of ['1 month', '11 months', '100 days', '300 days', '500 days', '1 year', '1 and a half years', '2 years']) a.ok(m.includes(l), l);
  a.ok(!m.includes('13 months'));
});
test('milestones run to 100 years and the anniversary repeats', () => {
  const m = C.milestones('2026-01-31', C.addMonths('2026-01-31', 1200)); a.equal(m.at(-1).label, '100 years'); a.equal(m.at(-1).date, '2126-01-31'); a.ok(m.some(x => x.label === '36500 days'));
  const t = C.calendar({ since: '2024-02-29', dates: [] }, '2026-12-25').text;
  a.ok(t.includes('UID:anniversary@little-things')); a.ok(t.includes('DTSTART;VALUE=DATE:20290228')); a.ok(t.includes('BYMONTHDAY=-1'));
});
test('calendar file has reminders, escapes text and holds no private data', () => {
  const x = { ...C.demo('2026-12-25'), dates: [{ id: 'z', name: 'Dinner; her, me ' + '♥'.repeat(40), date: '2020-12-30', yearly: true }] }, { text, count } = C.calendar(x, '2026-12-25');
  a.ok(count > 5); a.ok(text.includes('SUMMARY:6 months together')); a.ok(text.includes('DTSTART;VALUE=DATE:20261230')); a.ok(text.includes('RRULE:FREQ=YEARLY'));
  a.ok(text.includes('Dinner\\; her\\, me')); a.ok(!/cramp|laksa|period/i.test(text));
  a.ok(text.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); a.equal(text.match(/BEGIN:VALARM/g).length, count * 2);
});
test('encryption round trip, wrong passcode fails, nothing readable', async () => {
  const s = C.newSalt(), t = await C.seal({ x: 'secret ♥' }, await C.makeKey('right-pass', s), s);
  a.ok(!t.includes('secret')); a.deepEqual(await C.open(t, await C.makeKey('right-pass', s)), { x: 'secret ♥' });
  await a.rejects(C.open(t, await C.makeKey('wrong-pass', s))); a.throws(() => C.readBox('{}'));
});
