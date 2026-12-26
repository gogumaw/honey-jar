// Saved data and backups are checked here before the app uses them, so a damaged or hostile file can't break it.
// Anything unexpected is dropped or replaced with a safe value. Good data comes through unchanged.
import { upgrade, dayNum, isoOf } from './core.js';
import { FIELDS } from './body.js';
const text = (v, max = 200) => typeof v === 'string' ? v.slice(0, max) : '';
const iso = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && isoOf(dayNum(v)) === v ? v : '';
const oneOf = (v, all, or) => all.includes(v) ? v : or;
const idOk = v => typeof v === 'string' && /^[\w-]{1,60}$/.test(v) && !/^__/.test(v);
const within = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi ? v : '';
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const objs = v => Array.isArray(v) ? v.filter(isObj) : [];
const list = (v, make) => {
  const seen = new Set();
  return (Array.isArray(v) ? v : []).slice(0, 5000).filter(x => isObj(x) && idOk(x.id) && !seen.has(x.id) && seen.add(x.id)).map(x => make(x)).filter(Boolean);
};
const byDay = (v, make) => Object.fromEntries(Object.entries(isObj(v) ? v : {}).filter(([k]) => iso(k)).map(([k, x]) => [k, make(x)]).filter(([, x]) => x));

export function clean(raw) {
  if (!isObj(raw) || typeof raw.name !== 'string') throw new Error('Not Honey Jar data');
  const d = upgrade({ ...raw, things: objs(raw.things), wishes: objs(raw.wishes), dates: objs(raw.dates).filter(x => iso(x.date)), body: isObj(raw.body) ? raw.body : {}, born: iso(raw.born) }), b = isObj(d.body) ? d.body : {};
  return { v: 1, name: text(d.name, 40) || 'Her', since: iso(d.since), born: iso(d.born), cycleOn: d.cycleOn === true, fertileOn: d.fertileOn === true, bodyOn: d.bodyOn === true,
    periods: list(d.periods, p => iso(p.s) && { id: p.id, s: p.s, e: iso(p.e) && p.e >= p.s ? p.e : null }),
    notes: byDay(d.notes, x => text(x, 2000)),
    logs: byDay(d.logs, x => { const l = Object.entries(isObj(x) ? x : {}).filter(([k, v]) => idOk(k) && [1, 2, 3].includes(v)); return l.length ? Object.fromEntries(l) : null }),
    customs: list(d.customs, x => ({ id: x.id, group: oneOf(x.group, ['Feelings', 'Cravings', 'Symptoms'], 'Feelings'), label: text(x.label, 40) || 'Unnamed' })),
    foods: list(d.foods, x => ({ id: x.id, name: text(x.name) || 'Unnamed', kind: oneOf(x.kind, ['Loves', 'Okay', 'Avoid', 'Allergy'], 'Avoid'), note: text(x.note, 2000), had: (Array.isArray(x.had) ? x.had : []).filter(iso) })),
    things: list(d.things, x => ({ id: x.id, kind: oneOf(x.kind, ['Loves', 'Dislikes', 'Sizes', 'Other'], 'Other'), text: text(x.text) || 'Unnamed', note: text(x.note, 2000) })),
    wishes: list(d.wishes, x => ({ id: x.id, type: oneOf(x.type, ['Gift', 'Place', 'To do'], 'Gift'), text: text(x.text) || 'Unnamed', detail: text(x.detail), price: text(x.price), step: oneOf(x.step, ['0', '1', '2'], '0'), on: idOk(x.on) ? x.on : '', said: iso(x.said), note: text(x.note, 2000) })),
    dates: list(d.dates, x => iso(x.date) && { id: x.id, name: text(x.name) || 'Unnamed', date: x.date, yearly: x.yearly === true }),
    body: { height: within(b.height, 100, 230), expecting: b.expecting === true },
    weighs: list(d.weighs, x => iso(x.date) && { id: x.id, date: x.date, ...Object.fromEntries(FIELDS.map(([k, , , lo, hi]) => [k, within(x[k], lo, hi)])), note: text(x.note, 2000) }) };
}
// New passcodes only: numbers alone can be guessed quickly from a stolen backup.
export const weakPass = p => p.length < 8 ? 'Use at least 8 characters.' : /^\d+$/.test(p) || new Set(p).size < 4 ? 'Too easy to guess. Try a few random words.' : '';
