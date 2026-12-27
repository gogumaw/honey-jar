// Pure logic and encryption. No page code here, so it can be tested on its own.
export const dayNum = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5 };
export const isoOf = n => new Date(n * 864e5).toISOString().slice(0, 10); // n is already a calendar day
export const localToday = (t = new Date()) =>
  `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
export const addDays = (iso, n) => isoOf(dayNum(iso) + n);
export const diff = (a, b) => dayNum(b) - dayNum(a);

// The middle value, so one odd or missed entry does not move the estimate much.
const middle = a => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2 };
const oldestFirst = periods => [...periods].sort((a, b) => a.s < b.s ? -1 : 1);

export function cycleStats(periods, today) {
  const list = periods.filter(p => p.s <= today).sort((a, b) => a.s < b.s ? -1 : 1);
  const gaps = list.slice(1).map((p, i) => diff(list[i].s, p.s)).filter(g => g >= 15 && g <= 60).slice(-6);
  const lens = list.filter(p => p.e).map(p => diff(p.s, p.e) + 1).filter(n => n <= 14).slice(-6);
  const cycle = gaps.length ? Math.round(middle(gaps)) : 28;
  const length = lens.length ? Math.round(middle(lens)) : 5;
  const last = list.at(-1), short = gaps.length ? Math.min(...gaps) : cycle, long = gaps.length ? Math.max(...gaps) : cycle;
  if (!last) return { cycle, length, known: gaps.length };
  const spread = gaps.length > 1 ? Math.max(2, Math.ceil((Math.max(...gaps) - Math.min(...gaps)) / 2)) : 4;
  const next = addDays(last.s, cycle);
  // Too irregular for a percentage: it would look low on every day. Over 90 days apart is taken as a break in logging.
  const unsure = list.slice(1).map((p, i) => diff(list[i].s, p.s)).slice(-6).some(g => g < 21 || g > 35 && g <= 90) || long - short > 9;
  return { cycle, length, short, long, unsure, known: gaps.length, last, day: diff(last.s, today) + 1, next,
    from: addDays(next, -spread), to: addDays(next, spread) };
}

// Days with a higher chance of pregnancy, by the calendar method: shortest cycle minus 18
// to longest cycle minus 11. With under 3 known cycles the range is widened by 4 days each way.
// Rough by nature: pregnancy is possible on any day, so never present other days as safe.
export function fertile(s, today) {
  if (!s.last) return [];
  const pad = s.known < 3 ? 4 : 0, a = Math.max(1, s.short - pad - 18), b = s.long + pad - 11;
  return [s.last.s, ...(today <= s.next ? [s.next] : [])].map(x => ({ from: addDays(x, a - 1), to: addDays(x, b - 1) }));
}

// Chance of pregnancy from unprotected sex once on cycle day n, from 0 to 1.
// Wilcox 1995 (NEJM 333:1517): about 10% five days before ovulation, rising to 33% on the day. The days between are a straight line.
// Dates can't show the real ovulation day, so this averages over the days it could be. The spread is from Bull 2019
// (npj Digit Med 2:83): the time from ovulation to a period varies by about 2.4 days, on top of how much her cycles vary.
export const PEAK = .33;
function ovulationOdds(s) {
  const vary = s.known < 3 ? 3.2 : Math.max(2, (s.long - s.short) / 2), sd = Math.hypot(2.4, vary, s.ahead ? vary : 0), mid = s.cycle - 13, w = [];
  for (let o = 6; o <= s.cycle + 25; o++) w[o] = Math.exp(-(((o - mid) / (sd * (o > mid ? 1.19 : .81))) ** 2) / 2); // late is more common than early; shape fitted to Wilcox 2000 (BMJ 321:1259)
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map(x => x / sum);
}
const over = (n, s, value) => { const w = ovulationOdds(s); let t = 0; for (let k = 0; k <= 5; k++) t += (w[n + k] || 0) * value(k); return t };
export const inWindow = (n, s) => over(n, s, () => 1);
export const onDay = k => PEAK - (PEAK - .1) * k / 5; // k days before ovulation
export const chance = (n, s) => over(n, s, onDay);
// The chance on a calendar date, or null when dates can't tell. The next cycle's start is itself an estimate, so its days are spread wider.
export function chanceOn(iso, s, today) {
  if (!s.last || s.unsure) return null;
  const n = diff(s.last.s, iso) + 1;
  return n < 1 ? null : n <= s.cycle ? chance(n, s) : today <= s.next && n <= s.cycle * 2 ? chance(n - s.cycle, { ...s, ahead: true }) : null;
}

// Phases are estimated from her usual cycle: ovulation is taken as 14 days before the next period.
const ovulation = s => Math.max(s.length + 3, s.cycle - 14);
export function phaseOf(n, s) {
  const o = ovulation(s);
  return n <= s.length ? 'period' : Math.abs(n - o) <= 1 ? 'ovulation' : n < o ? 'follicular' : 'luteal';
}
// Textbook hormone shapes, 0 to 1. Points are [position, level]: 0 to 1 is day 1 to ovulation, 1 to 2 is ovulation to the end.
const SHAPES = {
  estrogen: [[0, .14], [.45, .28], [.86, .95], [1.06, .42], [1.5, .62], [2, .14]],
  progesterone: [[0, .06], [.95, .08], [1.5, .82], [1.7, .74], [2, .08]],
  lh: [[0, .1], [.76, .14], [.93, 1], [1.12, .14], [2, .08]],
  fsh: [[0, .3], [.3, .34], [.76, .2], [.93, .48], [1.15, .16], [1.8, .1], [2, .24]]
};
export function hormone(id, n, s) {
  const o = ovulation(s), x = Math.min(2, Math.max(0, n <= o ? (n - 1) / (o - 1) : 1 + (n - o) / Math.max(1, s.cycle - o)));
  const p = SHAPES[id], i = Math.max(1, p.findIndex(q => q[0] >= x)), [a, b] = [p[i - 1], p[i]], t = (x - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * (1 - Math.cos(Math.PI * t)) / 2;
}
// What was logged around this day in earlier cycles, most frequent first.
export function patterns(periods, logs, last, n) {
  const list = periods.filter(p => p.s <= last.s).sort((a, b) => a.s < b.s ? -1 : 1), seen = Object.create(null);
  list.slice(0, -1).forEach((p, i) => {
    const ids = new Set();
    for (const k of [n - 2, n - 1, n]) { const day = addDays(p.s, k); if (k >= 0 && day < list[i + 1].s) Object.keys(logs[day] || {}).forEach(x => ids.add(x)) }
    ids.forEach(x => seen[x] = (seen[x] || 0) + 1);
  });
  return Object.entries(seen).sort((a, b) => b[1] - a[1]).map(([id, times]) => ({ id, times }));
}

// Last day to colour in: the logged end, or up to today while a period is still open.
export const endOf = (p, length, today) => {
  if (p.e) return p.e;
  const guess = addDays(p.s, length - 1), e = guess < today ? guess : today;
  return e < p.s ? p.s : e;
};
export const periodOn = (periods, day, length, today) =>
  periods.find(p => p.s <= day && day <= endOf(p, length, today));

// What is outside the usual range (NHS: 2 to 7 days long, starting 21 to 35 days apart), for one period or the latest few.
export function unusual(periods, id) {
  const list = oldestFirst(periods), out = [];
  list.forEach((p, i) => {
    if (id ? p.id !== id : i < list.length - 3) return;
    const n = p.e ? diff(p.s, p.e) + 1 : 0, gaps = [list[i - 1] && diff(list[i - 1].s, p.s), id && list[i + 1] && diff(p.s, list[i + 1].s)].filter(Boolean);
    if (n > 7) out.push({ kind: 'long', n, s: p.s });
    for (const g of gaps) if (g < 21) out.push({ kind: 'close', n: g, s: p.s }); else if (!id && g > 35 && g <= 90) out.push({ kind: 'far', n: g, s: p.s });
  });
  return out;
}

// Why these dates can't be saved for a period, or '' if they are fine. An empty end means it is not logged yet.
export function periodError(periods, id, s, e, length, today) {
  if (!s) return 'Add the day it started.';
  if (diff(s, today) > 3660) return 'Check the year.';
  if (s > today || e > today) return 'Dates can\'t be in the future.';
  if (e && e < s) return 'The end can\'t be before the start.';
  const to = endOf({ s, e }, length, today), hit = periods.find(p => p.id !== id && p.s <= to && s <= endOf(p, length, today));
  return hit ? 'These dates overlap another period.' : '';
}

export function startOn(periods, day, id) {
  const soon = periods.find(p => p.s > day && diff(day, p.s) <= 10);
  if (soon) return periods.map(p => p === soon ? { ...p, s: day } : p); // it began earlier than logged
  return [...periods, { id, s: day, e: null }];
}
export const canEnd = (periods, day) => periods.filter(p => p.s <= day && diff(p.s, day) <= 14)
  .sort((a, b) => a.s < b.s ? 1 : -1)[0];

export function nextDate(item, today) {
  if (!item.yearly) return item.date;
  const md = item.date.slice(4), y = +today.slice(0, 4), at = Y => md === '-02-29' ? isoOf(Date.UTC(Y, 1, 29) / 864e5) : Y + md; // 29 Feb becomes 1 Mar in other years
  return at(y) >= today ? at(y) : at(y + 1);
}

/* ---- days together ---- */
export function addMonths(iso, n) { // 31 Jan plus one month is the last day of Feb
  const [y, m, d] = iso.split('-').map(Number), last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return isoOf(Date.UTC(y, m - 1 + n, Math.min(d, last)) / 864e5);
}
const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export function together(since, today) {
  let m = 0; while (addMonths(since, m + 1) <= today) m++;
  const y = Math.floor(m / 12), days = diff(addMonths(since, m), today);
  return { days: diff(since, today), text: [y && s(y, 'year'), m % 12 && s(m % 12, 'month'), days && s(days, 'day')].filter(Boolean).join(', ') };
}
// Every month in the first year, then every half year, plus round numbers of days.
export function milestones(since, until) {
  const out = [];
  for (let m = 1; addMonths(since, m) <= until; m += m < 12 ? 1 : 6)
    out.push({ date: addMonths(since, m), label: m < 12 ? s(m, 'month') : m % 12 ? `${Math.floor(m / 12)} and a half years` : s(m / 12, 'year') });
  for (let n = 100; addDays(since, n) <= until; n += n < 300 ? 100 : n === 300 ? 200 : 500) out.push({ date: addDays(since, n), label: s(n, 'day') });
  return out.sort((a, b) => a.date < b.date ? -1 : 1);
}

/* ---- calendar file: milestones and dates only, never cycle or food data ---- */
const icsText = t => t.replace(/[\\;,]/g, c => '\\' + c).replace(/\r\n|\r|\n/g, '\\n');
function fold(line) { // the format allows 75 bytes a line
  const out = []; let cur = '', size = 0;
  for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 73) { out.push(cur); cur = ' '; size = 1 } cur += c; size += n }
  return [...out, cur].join('\r\n');
}
export function calendar(data, today, now = new Date()) {
  const day = iso => iso.replaceAll('-', ''), stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const ev = (uid, date, title, yearly, more = []) => ['BEGIN:VEVENT', `UID:${uid}@little-things`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(addDays(date, 1))}`,
    `SUMMARY:${icsText(title)}`, 'TRANSP:TRANSPARENT', ...(yearly ? ['RRULE:FREQ=YEARLY' + (yearly === 'feb' ? ';BYMONTH=2;BYMONTHDAY=-1' : '')] : []),
    ...[...more, '-PT15H', 'PT9H'].flatMap(t => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(title)}`, `TRIGGER:${t}`, 'END:VALARM']), 'END:VEVENT']; // 9am the day before, and 9am on the day
  // After the two detailed years, one repeating event keeps the anniversary going for good.
  const later = () => { let y = 1; while (addMonths(data.since, y * 12) <= addMonths(today, 24)) y++; return addMonths(data.since, y * 12) };
  const events = [
    ...(data.since ? [ev('anniversary', later(), 'Our anniversary', data.since.endsWith('02-29') ? 'feb' : true)] : []),
    ...(data.since ? milestones(data.since, addMonths(today, 24)).filter(m => m.date >= today).map(m => ev('m-' + m.label.replaceAll(' ', '-'), m.date, `${m.label} together`)) : []),
    ...allDates(data).map(x => ({ ...x, next: nextDate(x, today) })).filter(x => x.next >= today).map(x => ev('d-' + x.id, x.next, x.name, x.yearly, x.special ? [x.gifts ? '-P6DT15H' : '-PT5M'] : []))]; // a week before to plan a gift, or five minutes before New Year
  return { count: events.length, text: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Honey Jar//EN', ...events.flat(), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n' };
}

/* ---- encryption: AES-GCM with a key made from the passcode ---- */
const b64 = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s) };
const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const newSalt = () => b64(crypto.getRandomValues(new Uint8Array(16)));
export async function makeKey(pass, salt) {
  const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(salt), iterations: 600000 },
    raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function lockUp(bytes, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))) };
}
const unlockBytes = (box, key) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(box.iv) }, key, un64(box.ct));

// Two kinds of head: version 1 is only a salt, and the passcode key locks the data itself.
// Version 2 locks the data with a random key, and keeps that key twice: once under the passcode, once under the recovery code.
export async function seal(data, key, head) {
  return JSON.stringify({ app: 'little-things', ...(typeof head === 'string' ? { v: 1, salt: head } : head), ...await lockUp(new TextEncoder().encode(JSON.stringify(data)), key) });
}
export function readBox(text) {
  const box = JSON.parse(text), part = x => !!x && [x.salt, x.iv, x.ct].every(y => typeof y === 'string' && y);
  if (box?.app !== 'little-things' || !box.iv || !box.ct || !(box.v === 2 ? part(box.pw) && part(box.rec) : box.salt)) throw new Error('Not a Honey Jar backup');
  return box;
}
export async function open(text, key) { // throws when the key is wrong
  return JSON.parse(new TextDecoder().decode(await unlockBytes(readBox(text), key)));
}
async function wrap(raw, secret) { const salt = newSalt(); return { salt, ...await lockUp(raw, await makeKey(secret, salt)) } }
export async function protect(pass, code) { // a fresh data key every time, so an old passcode or code can't open newer data
  const raw = crypto.getRandomValues(new Uint8Array(32)), [pw, rec] = await Promise.all([wrap(raw, pass), wrap(raw, code)]);
  return { key: await aes(raw), head: { v: 2, pw, rec } };
}
export async function unlock(text, secret, byCode = false) { // throws when the passcode or code is wrong
  const box = readBox(text);
  if (box.v !== 2) { if (byCode) throw new Error('No recovery code'); const key = await makeKey(secret, box.salt); return { data: await open(text, key), key, head: box.salt } }
  const w = byCode ? box.rec : box.pw, key = await aes(await unlockBytes(w, await makeKey(secret, w.salt)));
  return { data: await open(text, key), key, head: { v: 2, pw: box.pw, rec: box.rec } };
}

// Recovery code: 23 random characters (115 bits) and one that catches typing mistakes. No I, L, O or U, which are easy to mix up.
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const check = s => ABC[[...s].reduce((t, c, i) => (t + (ABC.indexOf(c) + 1) * (2 * i + 1)) % 32, 0)];
export function newCode() {
  const s = Array.from(crypto.getRandomValues(new Uint8Array(23)), x => ABC[x % 32]).join('');
  return (s + check(s)).match(/.{4}/g).join('-');
}
export function readCode(text) { // the tidy form that was shown, or '' if it was mistyped
  const s = text.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return s.length === 24 && [...s].every(c => ABC.includes(c)) && check(s.slice(0, 23)) === s[23] ? s.match(/.{4}/g).join('-') : '';
}

// Days worth planning for. Each can be switched off, and `special` lists the ones that are on.
export const SPECIAL = [
  { id: 'sp-newyear', name: "New Year's Day", day: '01-01', emoji: '🎆', like: /new ?year/i },
  { id: 'sp-valentine', name: "Valentine's Day", day: '02-14', emoji: '🌹', gifts: true, like: /valentine/i },
  { id: 'sp-520', name: '520 Day', day: '05-20', emoji: '💗', gifts: true, like: /520/ },
  { id: 'sp-christmas', name: 'Christmas', day: '12-25', emoji: '🎄', gifts: true, like: /christmas|xmas/i }];
const specials = d => SPECIAL.filter(x => d.special?.includes(x.id) && !d.dates.some(e => e.yearly && e.date.slice(5) === x.day && x.like.test(e.name))) // not twice, if it was already typed in as a date
  .map(x => ({ id: x.id, name: x.name, date: '2000-' + x.day, yearly: true, special: true, emoji: x.emoji, gifts: !!x.gifts }));
export const blank = name => ({ v: 1, name, since: '', born: '', cycleOn: false, fertileOn: false, periods: [], notes: {}, logs: {}, customs: [], foods: [], things: [], wishes: [], dates: [], people: [], links: [], care: [], orders: [], answers: [], moments: [], special: SPECIAL.map(x => x.id), bodyOn: false, body: { height: '', expecting: false }, weighs: [] });
// Fill in anything an older version did not save, and move old gift ideas into the wishlist.
// Her birthday is saved once, as `born`. Dates, reminders, the wishlist and body results all read it from there.
export const bornName = name => !name || name === 'Her' ? 'Her birthday' : `${name}'s birthday`;
export const isBirthday = x => /birth ?day|\bb-?day\b|生日/i.test(x.name);
export const allDates = d => [...(d.born ? [{ id: 'born', name: bornName(d.name), date: d.born, yearly: true }] : []),
  ...(d.people || []).filter(p => p.born).map(p => ({ id: 'p-' + p.id, person: p.id, name: `${p.name}'s birthday`, date: p.born, yearly: true })), ...d.dates, ...specials(d)];
// Big days in her life: ask how it went for a week afterwards, unless that is already written down or dismissed.
export const followUps = (dates, today) => dates.filter(x => x.hers && !x.how && !x.asked && diff(x.date, today) >= -1 && diff(x.date, today) <= 7).sort((a, b) => a.date < b.date ? -1 : 1);
export function recall(moments, today) { // a moment from exactly 1, 3 or 6 months ago, or any number of years
  const day = today.slice(8), last = addDays(today, 1).slice(8) === '01', might = m => m.date.slice(8) === day || last && m.date.slice(8) > day; // most can be ruled out by the day alone
  for (const m of moments.filter(might).sort((a, b) => a.date < b.date ? -1 : 1)) for (const n of [1, 3, 6, ...Array.from({ length: 80 }, (_, i) => 12 * (i + 1))])
    if (addMonths(m.date, n) === today) return { ...m, ago: n < 12 ? `${n} month${n === 1 ? '' : 's'} ago` : `${n / 12} year${n === 12 ? '' : 's'} ago` };
  return null;
}
export function questionFor(all, answers, today, skip = 0) { // one a day, never one she has answered
  const done = new Set(answers.map(x => x.q)), left = all.filter(x => !done.has(x.q));
  return left.length ? left[(dayNum(today) * 7 + skip) % left.length] : null;
}
export function crowd(n) { // made-up people, only for trying the map with many at once in the demo
  const first = 'Ava Ben Chloe Dan Ella Finn Grace Hana Ivan Jade Kai Lily Max Nina Owen Paige Quinn Rosa Sean Tara Umar Vera Will Xin Yuki Zane'.split(' '), groups = ['University', 'Climbing gym', 'Family', 'Friends', 'Work', 'Neighbours', 'School'];
  const people = Array.from({ length: n }, (_, i) => ({ id: 'z' + i, name: `${first[i % 26]}${i < 26 ? '' : ' ' + String.fromCharCode(65 + (i / 26 | 0))}`, group: groups[(i * 5 + (i / 3 | 0)) % 7], rel: '', via: '', born: '', note: '' }));
  const of = groups.map(g => people.filter(p => p.group === g)), links = [];
  for (const l of of) for (let i = 0; i + 1 < l.length; i += 5) links.push({ id: 'zl' + links.length, a: l[i].id, b: l[i + 1].id, kind: i % 10 ? 'Friends' : 'Couple', note: '' });
  for (let i = 3; i + 40 < n; i += 17) links.push({ id: 'zl' + links.length, a: people[i].id, b: people[i + 40].id, kind: 'Friends', note: '' });
  return { people, links };
}
export function sameBirthday(d, person) { // a date typed before the person was added becomes the person's birthday
  const t = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), names = [person.name, person.rel].filter(Boolean).map(t);
  const same = new Set(!person.born ? [] : d.dates.filter(x => x.yearly && x.date.slice(5) === person.born.slice(5) && names.some(n => ['', 's'].some(e => ['birthday', 'bday'].some(b => t(x.name) === n + e + b)))).map(x => x.id));
  return same.size ? { ...d, dates: d.dates.filter(x => !same.has(x.id)), wishes: d.wishes.map(w => same.has(w.on) ? { ...w, on: 'p-' + person.id } : w) } : d;
}
export function isHerBirthday(x, name) { // "Birthday", "Her birthday" or "Mia's birthday", but not "Mum's birthday"
  const t = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), n = t(name);
  return !!x.yearly && ['', 'her', 'my girlfriends', 'my gfs', 'my wifes', 'my partners', n, n + 's'].some(w => ['birthday', 'bday', 'birthdate', 'dateofbirth'].some(b => t(x.name) === t(w) + b));
}
export function upgrade(d, year = new Date().getFullYear()) {
  const { born: old = '', ...body } = d.body || {}, out = { ...blank(d.name), ...d, body: { ...blank('').body, ...body } }, gifts = out.things.filter(x => x.kind === 'Gift ideas');
  if (gifts.length) Object.assign(out, { things: out.things.filter(x => x.kind !== 'Gift ideas'),
    wishes: [...out.wishes, ...gifts.map(x => ({ id: x.id, type: 'Gift', text: x.text, detail: '', price: '', step: '0', on: '', said: '', note: x.note || '' }))] });
  const hers = out.dates.filter(x => isHerBirthday(x, d.name)), years = hers.filter(x => year - x.date.slice(0, 4) >= 13); // a recent year is only the date it was added
  out.born = d.born || old || (years.length === 1 ? years[0].date : '');
  const same = new Set(out.born ? hers.filter(x => x.date.slice(5) === out.born.slice(5)).map(x => x.id) : []);
  if (same.size) Object.assign(out, { dates: out.dates.filter(x => !same.has(x.id)), wishes: out.wishes.map(w => same.has(w.on) ? { ...w, on: 'born' } : w) });
  return out;
}
const dayGifts = (d, today) => { // every date in the next 60 days with its gifts
  const gifts = d.wishes.filter(w => w.type === 'Gift' && w.step !== '2'), known = new Set(['since', ...allDates(d).map(x => x.id)]);
  const list = allDates(d).map(x => ({ person: x.person, id: x.id, name: x.name, date: nextDate(x, today), special: x.special, emoji: x.emoji, gifts: x.gifts }));
  if (d.since) { const date = nextDate({ date: d.since, yearly: true }, today); if (date > d.since) list.push({ id: 'since', name: 'Your anniversary', date }) }
  return list.filter(x => x.date >= today && diff(today, x.date) <= 60).sort((a, b) => a.date < b.date ? -1 : 1).map(x => {
    const usual = x.special ? x.gifts : !x.person && (x.id === 'since' || /birthday|anniversary|valentine|christmas/i.test(x.name));
    const mine = gifts.filter(w => w.on === x.id || usual && w.step === '0' && !known.has(w.on));
    return { ...x, usual, ideas: mine.filter(w => w.step === '0').length, bought: mine.filter(w => w.step === '1').length };
  });
};
export const giftFor = (d, today) => dayGifts(d, today).find(x => !x.special && (x.usual || x.ideas || x.bought)) || null;
export function countdowns(d, today) { // the next special day from 30 days before, and the one after it when today is one
  const near = dayGifts(d, today).filter(x => x.special && diff(today, x.date) <= 30); return near.slice(0, near[0]?.date === today ? 2 : 1);
}
export function clockTo(iso, now = Date.now()) { // time left until that day begins here
  const [y, m, d] = iso.split('-').map(Number), s = Math.max(0, Math.ceil((new Date(y, m - 1, d) - now) / 1000)); return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
}
export function demo(today) {
  const ago = n => addDays(today, -n), y = +today.slice(0, 4);
  return { v: 1, name: 'Mia', since: ago(167), born: `${y - 25}${addDays(today, 23).slice(4)}`, cycleOn: true, fertileOn: true,
    periods: [[95, 91], [67, 62], [38, 34], [10, 6]].map(([s, e], i) => ({ id: 'p' + i, s: ago(s), e: ago(e) })),
    notes: { [ago(10)]: 'Cramps. Hot water bottle and ginger tea helped.' },
    logs: { [ago(67)]: { cramps: 2, sweet: 1, tired: 2 }, [ago(57)]: { energised: 2, happy: 2 }, [ago(38)]: { cramps: 3, chocolate: 1, headache: 1 },
      [ago(28)]: { happy: 2, salty: 1 }, [ago(16)]: { irritable: 1, chocolate: 1, sore: 2 }, [ago(10)]: { cramps: 3, tired: 2, chocolate: 1 }, [ago(9)]: { cramps: 2, sad: 1 }, [today]: { calm: 1 } },
    customs: [], special: SPECIAL.map(x => x.id), bodyOn: true, body: { height: 162, expecting: false },
    weighs: [[84, 57.4, 29.8, 38, 47.6], [63, 57, 29.5, 38, 47.9], [42, 56.7, 29, 38.2, 48.3], [21, 56.9, 29.1, 38.2, 48.2], [2, 56.3, 28.6, 38.2, 48.6]].map(([n, weight, fat, muscle, water], i) => ({ id: 'b' + i, date: ago(n), weight, fat, muscle, water, visceral: 3, bone: 2.1, bmr: 1240, metAge: 24, physique: 5, note: '' })),
    foods: [
      { id: 'f1', name: 'Laksa', kind: 'Loves', note: 'Extra tofu, less spicy', had: [ago(3)] },
      { id: 'f2', name: 'Mango sticky rice', kind: 'Loves', note: '', had: [ago(12)] },
      { id: 'f3', name: 'Plain congee', kind: 'Okay', note: 'Good when she feels unwell', had: [] },
      { id: 'f4', name: 'Coriander', kind: 'Avoid', note: 'Tastes like soap to her', had: [] },
      { id: 'f5', name: 'Peanuts', kind: 'Allergy', note: 'Always check sauces', had: [] }],
    things: [
      { id: 't1', kind: 'Loves', text: 'Rainy evenings and old films', note: '' },
      { id: 't2', kind: 'Loves', text: 'Sunflowers', note: 'More than roses' },
      { id: 't3', kind: 'Dislikes', text: 'Loud restaurants', note: '' },
      { id: 't5', kind: 'Sizes', text: 'Ring size 12', note: 'Shoes EU 37' }],
    wishes: [
      { id: 'w1', type: 'Gift', text: 'Film camera', detail: 'Black, 35mm', price: 'RM 350', step: '0', on: 'born', said: ago(20), note: 'Stopped at the shop window twice' },
      { id: 'w2', type: 'Gift', text: 'Silver bracelet', detail: 'Thin chain', price: 'RM 120', step: '1', on: 'born', said: ago(41), note: '' },
      { id: 'w3', type: 'Place', text: 'Cameron Highlands', detail: '', price: '', step: '0', on: '', said: ago(8), note: 'Wants to pick strawberries' },
      { id: 'w4', type: 'To do', text: 'Pottery class', detail: '', price: '', step: '1', on: '', said: ago(30), note: '' },
      { id: 'w5', type: 'Place', text: 'Night market', detail: '', price: '', step: '2', on: '', said: ago(60), note: '' }],
    dates: [
      { id: 'd3', name: 'Concert night', date: addDays(today, 9), yearly: false },
      { id: 'd4', name: 'Job interview', date: ago(1), yearly: false, hers: true, note: 'Second round, she was nervous', how: '', asked: false }],
    people: [['m1', 'Lin', 'Family', 'Mum', '', 71, 'Loves orchids. Always asks if you have eaten'], ['m2', 'David', 'Family', 'Dad', '', null, 'Talks about old cars'], ['m3', 'Ken', 'Family', 'Little brother', '', null, 'Studying design'], ['m4', 'Popo', 'Family', 'Grandma', 'm1', null, 'Makes the best dumplings'], ['m5', 'Aunt May', 'Family', 'Aunt', 'm4', null, ''],
      ['m6', 'Aisha', 'Friends', 'Best friend since school', '', 130, 'Knows everything first'], ['m7', 'Priya', 'Friends', 'Climbing friend', 'm6', null, ''], ['m8', 'Jo', 'Friends', 'University housemate', '', null, 'Lives in Penang now'], ['m9', 'Mochi', 'Pets', 'Cat', '', null, 'Hates the vacuum'], ['m10', 'Dana', 'Work', 'Manager', '', null, 'Supportive'], ['m11', 'Wei', 'Work', 'Sits next to her', 'm10', null, 'Shares snacks'], ['m12', 'Sam', 'Friends', 'Aisha\'s partner', 'm6', null, 'Great cook']]
      .map(([id, name, group, rel, via, days, note]) => ({ id, name, group, rel, via, born: days ? `${y - 40}${addDays(today, days).slice(4)}` : '', note })),
    links: [['m1', 'm2', 'Couple', 'Married 28 years'], ['m6', 'm12', 'Couple', ''], ['m4', 'm5', 'Family', 'Mother and daughter'], ['m8', 'm11', 'Friends', 'Same climbing gym']].map(([a, b, kind, note], i) => ({ id: 'l' + i, a, b, kind, note })),
    care: [['Sad', 'Helps', 'Sit with her first, advice later'], ['Sad', 'Avoid', 'Telling her to cheer up'], ['On her period', 'Helps', 'Hot water bottle and ginger tea'], ['Stressed', 'Helps', 'A walk without phones'], ['Tired', 'Helps', 'Order dinner so she can rest'], ['Any time', 'Helps', 'A good morning message']].map(([when, kind, text], i) => ({ id: 'c' + i, when, kind, text })),
    orders: [['Drink', 'Bubble tea', 'Brown sugar milk, less ice, 25% sugar', 'No pudding'], ['Drink', 'Coffee', 'Iced oat latte', ''], ['Food', 'Noodle shop', 'Dry noodles, extra chilli, no peanuts', '']].map(([kind, place, text, note], i) => ({ id: 'o' + i, kind, place, text, note })),
    answers: [{ id: 'a1', q: 'What was your favourite childhood meal?', text: 'Popo\'s dumplings on Sundays', date: ago(5) }],
    moments: [{ id: 'n1', date: addMonths(today, -1), text: 'She laughed so hard at the penguin video that she cried' }, { id: 'n2', date: ago(12), text: 'Got caught in the rain and shared one umbrella' }] };
}
