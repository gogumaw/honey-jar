// Pure logic and encryption. No page code here, so it can be tested on its own.
export const dayNum = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5 };
export const isoOf = n => new Date(n * 864e5).toISOString().slice(0, 10); // n is already a calendar day
export const localToday = (t = new Date()) =>
  `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
export const addDays = (iso, n) => isoOf(dayNum(iso) + n);
export const diff = (a, b) => dayNum(b) - dayNum(a);

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

export function cycleStats(periods, today) {
  const list = periods.filter(p => p.s <= today).sort((a, b) => a.s < b.s ? -1 : 1);
  const gaps = list.slice(1).map((p, i) => diff(list[i].s, p.s)).filter(g => g >= 15 && g <= 60).slice(-6);
  const lens = list.filter(p => p.e).map(p => diff(p.s, p.e) + 1).slice(-6);
  const cycle = gaps.length ? Math.round(mean(gaps)) : 28;
  const length = lens.length ? Math.round(mean(lens)) : 5;
  const last = list.at(-1), short = gaps.length ? Math.min(...gaps) : cycle, long = gaps.length ? Math.max(...gaps) : cycle;
  if (!last) return { cycle, length, known: gaps.length };
  const spread = gaps.length > 1 ? Math.max(2, Math.ceil((Math.max(...gaps) - Math.min(...gaps)) / 2)) : 4;
  const next = addDays(last.s, cycle);
  return { cycle, length, short, long, known: gaps.length, last, day: diff(last.s, today) + 1, next,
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

// Last day to colour in: the logged end, or up to today while a period is still open.
export const endOf = (p, length, today) => {
  if (p.e) return p.e;
  const guess = addDays(p.s, length - 1), e = guess < today ? guess : today;
  return e < p.s ? p.s : e;
};
export const periodOn = (periods, day, length, today) =>
  periods.find(p => p.s <= day && day <= endOf(p, length, today));

export function startOn(periods, day, id) {
  const soon = periods.find(p => p.s > day && diff(day, p.s) <= 10);
  if (soon) return periods.map(p => p === soon ? { ...p, s: day } : p); // it began earlier than logged
  return [...periods, { id, s: day, e: null }];
}
export const canEnd = (periods, day) => periods.filter(p => p.s <= day && diff(p.s, day) <= 14)
  .sort((a, b) => a.s < b.s ? 1 : -1)[0];

export function nextDate(item, today) {
  if (!item.yearly) return item.date;
  const [, m, d] = item.date.split('-').map(Number), y = +today.slice(0, 4);
  const at = Y => isoOf(Date.UTC(Y, m - 1, d) / 864e5);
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
const icsText = t => t.replace(/[\\;,]/g, c => '\\' + c).replace(/\r?\n/g, '\\n');
function fold(line) { // the format allows 75 bytes a line
  const out = []; let cur = '', size = 0;
  for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 73) { out.push(cur); cur = ' '; size = 1 } cur += c; size += n }
  return [...out, cur].join('\r\n');
}
export function calendar(data, today, now = new Date()) {
  const day = iso => iso.replaceAll('-', ''), stamp = now.toISOString().replace(/[-:]|\.\d+/g, '');
  const ev = (uid, date, title, yearly) => ['BEGIN:VEVENT', `UID:${uid}@little-things`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(addDays(date, 1))}`,
    `SUMMARY:${icsText(title)}`, 'TRANSP:TRANSPARENT', ...(yearly ? ['RRULE:FREQ=YEARLY' + (yearly === 'feb' ? ';BYMONTH=2;BYMONTHDAY=-1' : '')] : []),
    ...['-PT15H', 'PT9H'].flatMap(t => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(title)}`, `TRIGGER:${t}`, 'END:VALARM']), 'END:VEVENT']; // 9am the day before, and 9am on the day
  // After the two detailed years, one repeating event keeps the anniversary going for good.
  const later = () => { let y = 1; while (addMonths(data.since, y * 12) <= addMonths(today, 24)) y++; return addMonths(data.since, y * 12) };
  const events = [
    ...(data.since ? [ev('anniversary', later(), 'Our anniversary', data.since.endsWith('02-29') ? 'feb' : true)] : []),
    ...(data.since ? milestones(data.since, addMonths(today, 24)).filter(m => m.date >= today).map(m => ev('m-' + m.label.replaceAll(' ', '-'), m.date, `${m.label} together`)) : []),
    ...data.dates.map(x => ({ ...x, next: nextDate(x, today) })).filter(x => x.next >= today).map(x => ev('d-' + x.id, x.next, x.name, x.yearly))];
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
export async function seal(data, key, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(data)));
  return JSON.stringify({ app: 'little-things', v: 1, salt, iv: b64(iv), ct: b64(new Uint8Array(ct)) });
}
export function readBox(text) {
  const box = JSON.parse(text);
  if (box?.app !== 'little-things' || !box.salt || !box.iv || !box.ct) throw new Error('Not a Honey Jar backup');
  return box;
}
export async function open(text, key) { // throws when the passcode is wrong
  const box = readBox(text);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(box.iv) }, key, un64(box.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

export const blank = name => ({ v: 1, name, since: '', cycleOn: false, fertileOn: false, periods: [], notes: {}, foods: [], things: [], dates: [] });
export function demo(today) {
  const ago = n => addDays(today, -n), y = +today.slice(0, 4);
  return { v: 1, name: 'Mia', since: ago(167), cycleOn: true, fertileOn: true,
    periods: [[95, 91], [67, 62], [38, 34], [10, 6]].map(([s, e], i) => ({ id: 'p' + i, s: ago(s), e: ago(e) })),
    notes: { [ago(10)]: 'Cramps. Hot water bottle and ginger tea helped.' },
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
      { id: 't4', kind: 'Gift ideas', text: 'Film camera', note: 'Stopped at the shop window twice' },
      { id: 't5', kind: 'Sizes', text: 'Ring size 12', note: 'Shoes EU 37' }],
    dates: [
      { id: 'd1', name: "Mia's birthday", date: `${y - 25}${addDays(today, 23).slice(4)}`, yearly: true },
      { id: 'd3', name: 'Concert night', date: addDays(today, 9), yearly: false }] };
}
