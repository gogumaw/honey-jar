import test from 'node:test';
import a from 'node:assert/strict';
import * as C from '../core.js';
import { clean } from '../clean.js';
const old = (body, dates, wishes = []) => { const { born, ...b } = C.blank('Mia'); return { ...b, body: { height: 160, expecting: false, ...body }, dates, wishes } };
const day = (id, name, date, yearly = true) => ({ id, name, date, yearly }), gift = on => ({ id: 'w', type: 'Gift', text: 'Ring', detail: '', price: '', step: '0', on, said: '', note: '' });
test('a birthday saved twice becomes one', () => {
  for (const f of [d => C.upgrade(d, 2026), clean]) {
    const n = f(old({ born: '2001-05-20' }, [day('d1', "Mia's birthday", '2026-05-20'), day('d2', "Mum's birthday", '1970-05-20')], [gift('d1')]));
    a.equal(n.born, '2001-05-20'); a.deepEqual(n.dates.map(x => x.id), ['d2']); a.equal(n.wishes[0].on, 'born'); a.equal(n.body.height, 160); a.ok(!('born' in n.body)); a.deepEqual(f(n), n);
  }
});
test('a birthday from only one place is kept', () => {
  a.equal(C.upgrade(old({ born: '2001-05-20' }, []), 2026).born, '2001-05-20');
  const one = C.upgrade(old({ born: '' }, [day('d1', 'Birthday', '2001-05-20')]), 2026); a.equal(one.born, '2001-05-20'); a.equal(one.dates.length, 0);
});
test('nothing is guessed or lost when it is unclear', () => {
  for (const [body, dates] of [[{ born: '' }, [day('d1', 'Her birthday', '2026-05-20')]], [{ born: '' }, [day('d1', "Mum's birthday", '1970-05-20')]], [{ born: '' }, [day('d1', 'Birthday dinner', '2001-05-20')]], [{ born: '' }, [day('d1', 'Birthday', '2001-05-20', false)]], [{ born: '' }, [day('d1', 'Birthday', '2001-05-20'), day('d2', 'Her bday', '2000-01-01')]]]) {
    const n = C.upgrade(old(body, dates), 2026); a.equal(n.born, ''); a.deepEqual(n.dates, dates);
  }
  const n = C.upgrade(old({ born: '2001-05-20' }, [day('d1', 'Her birthday', '2026-06-13')]), 2026); a.equal(n.dates.length, 1); // for example a lunar birthday
});
test('the one birthday reaches dates, gifts and the calendar', () => {
  const d = { ...C.blank('Mia'), born: '2001-05-20', wishes: [gift('born')] }, g = C.giftFor(d, '2026-05-01');
  a.equal(C.allDates(d)[0].name, "Mia's birthday"); a.equal(C.bornName('Her'), 'Her birthday'); a.equal(g.date, '2026-05-20'); a.equal(g.ideas, 1);
  const t = C.calendar(d, '2026-05-01').text; a.ok(t.includes("SUMMARY:Mia's birthday") && t.includes('DTSTART;VALUE=DATE:20260520') && t.includes('FREQ=YEARLY') && !t.includes('2001'));
});
