import test from 'node:test';
import a from 'node:assert/strict';
import * as C from '../core.js';
import { clean, noLoops, goodLinks, fewGroups } from '../clean.js';
import { layout, groupsOf, FOLD } from '../map.js';
import { QUESTIONS } from '../questions.js';
const p = (id, via = '', group = 'Family', x = {}) => ({ id, name: id, rel: '', group, via, born: '', note: '', ...x });
test('the map places everyone once, apart, and never gets stuck', () => {
  const big = Array.from({ length: 60 }, (_, i) => p('n' + i, i > 14 ? 'n' + (i % 15) : '', ['Family', 'Friends', 'Pets'][i % 3]));
  for (const list of [[], [p('a')], C.demo('2026-12-26').people, big, [p('a', 'b'), p('b', 'a'), p('c', 'c'), p('d', 'gone')]]) {
    const n = layout(list).filter(x => x.type !== 'group'); a.equal(n.length, list.length + 1); a.equal(new Set(n.map(x => x.id)).size, n.length);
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
test('older data gains the new lists', () => { const { people, links, care, orders, answers, moments, ...old } = C.blank('A'); for (const f of [C.upgrade, clean]) { const n = f(old); a.deepEqual([n.people, n.links, n.care, n.orders, n.answers, n.moments], [[], [], [], [], [], []]) } });
test('groups fold, keep their order and sit apart', () => {
  const c = C.crowd(150), g = groupsOf(c.people); a.deepEqual(g.slice(0, 3).map(x => x.name), ['Family', 'Friends', 'Work']); a.equal(g.reduce((t, x) => t + x.count, 0), 150); a.equal(new Set(g.map(x => x.colour)).size, g.length);
  const n = layout(c.people, c.links, ['Family']), at = id => n.find(x => x.id === id); a.ok(c.people.length > FOLD);
  for (const p of c.people) a.equal(at(p.id).open, p.group === 'Family'); const hubs = n.filter(x => x.type === 'group'), gap = (x, y) => Math.hypot(x.x - y.x, x.y - y.y, x.z - y.z);
  for (const x of hubs) for (const y of hubs) if (x !== y) a.ok(gap(x, y) > 60, `${x.id} ${y.id}`);
});
test('couples sit close together', () => {
  const l = [p('a'), p('b'), p('c'), p('d'), p('e'), p('f'), p('g'), p('h')], n = layout(l, [{ id: 'l', a: 'a', b: 'h', kind: 'Couple' }]), at = id => n.find(x => x.id === id), gap = (x, y) => Math.hypot(at(x).x - at(y).x, at(x).y - at(y).y, at(x).z - at(y).z);
  a.ok(gap('a', 'h') < 90, String(gap('a', 'h')));
});
test('broken connections are dropped', () => {
  const l = (id, x, y) => ({ id, a: x, b: y, kind: 'Couple', note: '' }), ppl = [p('a'), p('b'), p('c')];
  a.deepEqual(goodLinks([l('1', 'a', 'b'), l('2', 'b', 'a'), l('3', 'a', 'a'), l('4', 'a', 'gone'), l('5', 'c', 'b')], ppl).map(x => x.id), ['1', '5']);
  const n = clean({ ...C.blank('A'), people: ppl.map(x => ({ ...x, group: 'Uni friends' })), links: [l('1', 'a', 'b'), { id: '2', a: '<b>', b: 5 }, null, { id: '3', a: 'b', b: 'c', kind: 'x' }] }); a.deepEqual(n.links.map(x => x.kind), ['Couple', 'Other']); a.equal(n.people[0].group, 'Uni friends');
  for (const bad of ['x', 5, null, {}]) a.deepEqual(clean({ ...C.blank('A'), links: bad }).links, []);
});
test('a group can have any name, and there is a limit to how many', () => {
  const names = ['constructor', 'toString', '__proto__', 'valueOf'], g = groupsOf(names.map((n, i) => ({ ...p('a' + i), group: n }))); a.deepEqual(g.map(x => x.name), names); for (const x of g) a.ok(Number.isInteger(x.colour) && x.colour < 10);
  const many = fewGroups(Array.from({ length: 5000 }, (_, i) => ({ ...p('a' + i), group: 'G' + i }))); a.equal(new Set(many.map(x => x.group)).size, 301); a.equal(many.length, 5000);
});
test('special days: countdowns, gifts and switching off', () => {
  const d = { ...C.blank('Mia'), wishes: [{ id: 'g', type: 'Gift', text: 'Scarf', step: '0', on: 'sp-christmas' }] }, ids = t => C.countdowns(d, t).map(x => x.id);
  a.deepEqual(ids('2026-12-27'), ['sp-newyear']); a.deepEqual(ids('2026-12-25'), ['sp-christmas', 'sp-newyear']); a.deepEqual(ids('2026-11-24'), []); a.deepEqual(ids('2026-11-25'), ['sp-christmas']); a.deepEqual(ids('2027-01-15'), ['sp-valentine']); a.deepEqual(ids('2027-05-01'), ['sp-520']);
  const x = C.countdowns(d, '2026-12-01')[0]; a.deepEqual([x.date, x.ideas], ['2026-12-25', 1]); a.equal(C.countdowns(d, '2026-12-27')[0].date, '2027-01-01'); a.equal(C.giftFor(d, '2026-12-01'), null);
  a.deepEqual(C.countdowns({ ...d, special: [] }, '2026-12-27'), []);
  const own = { ...d, dates: [{ id: 'c', name: 'Christmas with mum', date: '2020-12-25', yearly: true }] }; a.equal(C.allDates(own).filter(x => /christmas/i.test(x.name)).length, 1);
});
test('special days: older data gets them, choices are kept, bad values are dropped', () => {
  const { special, ...old } = C.blank('A'); a.deepEqual(clean(old).special, special); a.deepEqual(clean({ ...old, special: [] }).special, []); a.deepEqual(clean({ ...old, special: ['sp-520', '<b>', 5, 'sp-520'] }).special, ['sp-520']); a.deepEqual(clean({ ...old, special: 'x' }).special, special);
});
test('special days: clock and calendar reminders', () => {
  a.deepEqual(C.clockTo('2027-01-01', new Date(2026, 11, 30, 22, 58, 57)), [1, 1, 1, 3]); a.deepEqual(C.clockTo('2027-01-01', new Date(2026, 11, 31, 23, 59, 59, 500)), [0, 0, 0, 1]); a.deepEqual(C.clockTo('2027-01-01', new Date(2027, 0, 1, 5)), [0, 0, 0, 0]);
  const { text, count } = C.calendar(C.blank('A'), '2026-12-27'); a.equal(count, 4); a.equal(text.split('TRIGGER:-P6DT15H').length, 4); a.equal(text.split('TRIGGER:-PT5M').length, 2); a.ok(text.includes('DTSTART;VALUE=DATE:20270101') && text.includes('DTSTART;VALUE=DATE:20270520'));
});
