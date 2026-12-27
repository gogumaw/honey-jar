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
test('phases, hormone shapes and patterns', () => {
  const s = { cycle: 28, length: 5 };
  a.deepEqual([1, 5, 6, 12, 13, 14, 15, 16, 28, 35].map(n => C.phaseOf(n, s)[0]), ['p', 'p', 'f', 'f', 'o', 'o', 'o', 'l', 'l', 'l']);
  for (const id of ['estrogen', 'progesterone', 'lh', 'fsh']) for (const c of [20, 28, 45]) for (let n = 1; n <= c + 9; n += .5) { const v = C.hormone(id, n, { cycle: c, length: 5 }); a.ok(v >= 0 && v <= 1, `${id} ${c} ${n} ${v}`) }
  a.ok(C.hormone('lh', 13, s) > .9); a.ok(C.hormone('progesterone', 21, s) > .7);
  const p = P('2026-01-01', '2026-01-29', '2026-02-26'), logs = { '2026-01-02': { cramps: 2 }, '2026-01-30': { cramps: 1, sweet: 1 }, '2026-02-27': { sad: 1 }, '2026-01-28': { tired: 1 } };
  a.deepEqual(C.patterns(p, logs, p[2], 2), [{ id: 'cramps', times: 2 }, { id: 'sweet', times: 1 }]);
});
test('upgrade moves old gift ideas once and keeps the rest', () => {
  const old = { v: 1, name: 'A', foods: [], dates: [], things: [{ id: 't1', kind: 'Loves', text: 'Tea', note: '' }, { id: 't2', kind: 'Gift ideas', text: 'Camera', note: 'Shop' }] };
  const n = C.upgrade(old); a.deepEqual(n.things.map(x => x.id), ['t1']); a.equal(n.wishes.length, 1);
  a.deepEqual([n.wishes[0].text, n.wishes[0].note, n.wishes[0].step, n.wishes[0].type], ['Camera', 'Shop', '0', 'Gift']);
  a.deepEqual(C.upgrade(n), n); a.equal(old.things.length, 2);
});
test('gift reminder picks the right date and counts', () => {
  const w = (id, step, on = '', type = 'Gift') => ({ id, step, on, type }), base = { since: '', dates: [{ id: 'c', name: 'Concert', date: '2026-01-05', yearly: false }, { id: 'b', name: 'Birthday', date: '2000-01-20', yearly: true }], wishes: [w('1', '0'), w('2', '0', 'b'), w('3', '1', 'b'), w('4', '2', 'b'), w('5', '0', 'gone'), w('6', '0', '', 'Place')] };
  let g = C.giftFor(base, '2026-01-01'); a.deepEqual([g.id, g.ideas, g.bought], ['b', 3, 1]);
  g = C.giftFor({ ...base, wishes: [w('1', '0', 'c')] }, '2026-01-01'); a.deepEqual([g.id, g.ideas], ['c', 1]);
  a.equal(C.giftFor(base, '2026-05-01'), null);
  g = C.giftFor({ ...base, since: '2025-02-10', dates: [], wishes: [] }, '2026-01-20'); a.deepEqual([g.id, g.date, g.ideas], ['since', '2026-02-10', 0]);
  a.equal(C.giftFor({ ...base, since: '2026-01-20', dates: [], wishes: [] }, '2026-01-20'), null);
});
test('chance of pregnancy agrees with published figures', () => {
  const s = { cycle: 28, length: 5, known: 0, short: 28, long: 28 }, days = Array.from({ length: 28 }, (_, i) => i + 1), c = days.map(n => C.chance(n, s));
  const top = Math.max(...c), at = c.indexOf(top) + 1;
  a.ok(top > .085 && top < .135, `peak ${top}`); a.ok(at >= 12 && at <= 14, `day ${at}`); // Li 2015: 8.6% to 9.7% on day 13; ours errs a little high
  const w = n => C.inWindow(n, s); // Wilcox 2000: 2% on day 4, 17% on day 7, 54% at most, 10% or more on days 6 to 21
  a.ok(w(4) > .01 && w(4) < .06, `d4 ${w(4)}`); a.ok(w(7) > .13 && w(7) < .22, `d7 ${w(7)}`); a.ok(w(13) > .49 && w(13) < .59, `d13 ${w(13)}`); a.ok(w(21) > .1, `d21 ${w(21)}`);
  for (const cycle of [18, 24, 28, 35, 50]) for (const known of [0, 6]) for (let n = 1; n <= cycle; n++) { const v = C.chance(n, { cycle, length: 5, known, short: cycle - 1, long: cycle + 1 }); a.ok(v >= 0 && v < .33) }
});
test('changed period dates are checked', () => {
  const p = [{ id: 'a', s: '2026-01-01', e: '2026-01-05' }, { id: 'b', s: '2026-01-29', e: '2026-02-02' }], e = (s, x, id = 'b') => C.periodError(p, id, s, x, 5, '2026-02-10');
  a.equal(e('2026-01-28', '2026-02-03'), ''); a.equal(e('2026-01-29', ''), ''); a.equal(e('2026-01-06', '2026-01-08'), '');
  a.match(e('', ''), /started/); a.match(e('2026-02-11', ''), /future/); a.match(e('2026-02-01', '2026-02-11'), /future/); a.match(e('2026-02-01', '2026-01-31'), /before/);
  a.match(e('2026-01-05', '2026-01-08'), /overlap/); a.match(e('2025-12-20', '2026-02-01'), /overlap/); a.match(e('2025-12-30', ''), /overlap/);
});
test('unusual entries do not break the estimates', () => {
  const T = '2026-12-26', L = (...x) => x.map(([s, e], i) => ({ id: 'p' + i, s, e: e || null })), st = p => C.cycleStats(p, T);
  const long = L(['2026-10-20', '2026-10-24'], ['2026-11-17', '2026-12-24']); a.equal(st(long).length, 5); a.deepEqual(C.unusual(long).map(x => [x.kind, x.n]), [['long', 38]]);
  const missed = L(['2026-09-01', '2026-09-05'], ['2026-09-29', '2026-10-03'], ['2026-11-24', '2026-11-28'], ['2026-12-22', '2026-12-26']);
  a.equal(st(missed).cycle, 28); a.equal(st(missed).unsure, true); a.deepEqual(C.unusual(missed).map(x => [x.kind, x.n]), [['far', 56]]);
  const weekly = L(['2026-12-01', '2026-12-03'], ['2026-12-08', '2026-12-10'], ['2026-12-15', '2026-12-17']); a.equal(st(weekly).unsure, true); a.equal(C.unusual(weekly, 'p1').length, 2);
  const fine = L(['2026-10-27', '2026-10-31'], ['2026-11-24', '2026-11-30'], ['2026-12-22', '2026-12-26']); a.equal(st(fine).unsure, false); a.deepEqual(C.unusual(fine), []);
  a.equal(st(L(['2025-09-01', '2025-09-05'], ['2026-12-20', '2026-12-24'])).unsure, false);
  a.match(C.periodError([], 'x', '1926-12-01', '', 5, T), /year/);
});
test('calendar file has reminders, escapes text and holds no private data', () => {
  const x = { ...C.demo('2026-12-25'), dates: [{ id: 'z', name: 'Dinner; her, me ' + '♥'.repeat(40), date: '2020-12-30', yearly: true }] }, { text, count } = C.calendar(x, '2026-12-25');
  a.ok(count > 5); a.ok(text.includes('SUMMARY:6 months together')); a.ok(text.includes('DTSTART;VALUE=DATE:20261230')); a.ok(text.includes('RRULE:FREQ=YEARLY'));
  a.ok(text.includes('Dinner\\; her\\, me')); a.ok(!/cramp|laksa|period/i.test(text));
  a.ok(text.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); a.equal(text.match(/BEGIN:VALARM/g).length, count * 2 + x.special.length); // special days have a third
});
test('encryption round trip, wrong passcode fails, nothing readable', async () => {
  const s = C.newSalt(), t = await C.seal({ x: 'secret ♥' }, await C.makeKey('right-pass', s), s);
  a.ok(!t.includes('secret')); a.deepEqual(await C.open(t, await C.makeKey('right-pass', s)), { x: 'secret ♥' });
  await a.rejects(C.open(t, await C.makeKey('wrong-pass', s))); a.throws(() => C.readBox('{}'));
});
test('calendar chances match the daily ones and never guess', () => {
  const p = [0, 28, 56].map((n, i) => ({ id: 'p' + i, s: C.addDays('2026-01-01', n), e: C.addDays('2026-01-01', n + 4) })), t = '2026-03-05', s = C.cycleStats(p, t), on = n => C.chanceOn(C.addDays(s.last.s, n - 1), s, t);
  for (let n = 1; n <= 28; n++) a.equal(on(n), C.chance(n, s));
  assertPeak(on, 1); a.ok(Math.max(...Array.from({ length: 28 }, (_, i) => on(29 + i))) < C.chance(14, s)); // further ahead is less certain, so flatter
  a.equal(on(0), null); a.equal(on(57), null); a.equal(C.chanceOn('2026-01-01', { cycle: 28 }, t), null); a.equal(C.chanceOn(t, { ...s, unsure: true }, t), null);
  const late = C.cycleStats(p, '2026-04-01'); a.equal(C.chanceOn('2026-04-01', late, '2026-04-01'), null);
  a.deepEqual([5, 4, 3, 2, 1, 0].map(k => Math.round(C.onDay(k) * 100)), [10, 15, 19, 24, 28, 33]);
  function assertPeak(f) { const v = Array.from({ length: 28 }, (_, i) => f(i + 1)), at = v.indexOf(Math.max(...v)); for (let i = 1; i < 28; i++) a.ok(i <= at ? v[i] > v[i - 1] : v[i] < v[i - 1]) }
});
test('birthdays are recognised', () => {
  for (const name of ["Mia's birthday", 'Mum birthday', 'BDAY', "Dad's b-day", '妈妈生日']) a.ok(C.isBirthday({ name }), name);
  for (const name of ['Concert', 'Anniversary', 'Bobday trip']) a.ok(!C.isBirthday({ name }), name);
});
