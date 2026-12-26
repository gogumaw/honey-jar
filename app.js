import * as C from './core.js';
const STORE = 'little-things', $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, '0')).join('');
const fmt = (iso, o = { day: 'numeric', month: 'short' }) => new Date(C.dayNum(iso) * 864e5).toLocaleDateString(undefined, { ...o, timeZone: 'UTC' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const FOOD = ['Loves', 'Okay', 'Avoid', 'Allergy'], THING = ['Loves', 'Dislikes', 'Gift ideas', 'Sizes', 'Other'];

let d = null, key = null, salt = null, isDemo = false, tab = 'today', month = null, q = '', kind = 'All', hiddenAt = 0, queue = Promise.resolve();
const today = () => C.localToday();
const stored = () => { try { return localStorage.getItem(STORE) } catch { return null } };

/* ---- saving ---- */
function save() {
  render();
  if (isDemo) return;
  const copy = structuredClone(d), k = key, s = salt;
  queue = queue.then(async () => localStorage.setItem(STORE, await C.seal(copy, k, s)))
    .catch(() => toast('Could not save. Your phone may be out of space.'));
  return queue;
}
let undoTimer;
function toast(msg, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Undo</button>' : ''}`; t.hidden = false;
  if (undo) t.querySelector('button').onclick = () => { t.hidden = true; undo() };
  clearTimeout(undoTimer); undoTimer = setTimeout(() => t.hidden = true, 6000);
}
function change(msg, fn) { // every edit goes through here, so every edit can be undone
  const before = structuredClone(d); fn(); save();
  toast(msg, () => { if (d) { d = before; save() } });
}

/* ---- lock and first run ---- */
function lock() {
  d = key = salt = null; isDemo = false; q = ''; kind = 'All'; tab = 'today';
  $('#sheet').close(); $('#toast').hidden = true; $('nav').hidden = true; $('#gear').hidden = true;
  $('#title').textContent = 'Honey Jar'; $('#sub').textContent = '';
  if (document.documentElement.dataset.demo) return startDemo();
  stored() ? unlockView() : setupView();
}
function enter(tabName = 'today') { tab = tabName; month = today().slice(0, 7); $('nav').hidden = false; $('#gear').hidden = false; render(); scrollTo(0, 0) }
const passField = (id, label, ac) => `<label for="${id}">${label}</label><input id="${id}" type="password" autocomplete="${ac}" required minlength="6">`;
function busy(form, on) { const b = form.querySelector('.main'); b.disabled = on }
function setupView() {
  app.innerHTML = `<section class="gate"><h2>Remember the little things</h2>
  <p>Favourite foods, dates and what makes her happy, kept on this phone only.</p>
  <form id="setup"><label for="who">Her name or nickname</label><input id="who" required maxlength="40" autocomplete="off">
  ${passField('p1', 'Choose a passcode (6 or more characters)', 'new-password')}${passField('p2', 'Type it again', 'new-password')}
  <p class="err" role="alert"></p><button class="main">Create</button></form>
  <p class="small">The passcode encrypts everything. It can't be reset, so if you forget it the data is gone.</p>
  <div class="acts"><button id="demo" type="button">Try it with made-up data</button><button id="restore" type="button">Restore a backup</button></div></section>`;
  $('#setup').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if ($('#p1').value !== $('#p2').value) return f.querySelector('.err').textContent = 'The passcodes don\'t match.';
    busy(f, true); const name = $('#who').value.trim() || 'Her';
    try { salt = C.newSalt(); key = await C.makeKey($('#p1').value, salt); d = C.blank(name); navigator.storage?.persist?.().catch(() => {}); enter(); await save() }
    catch { f.querySelector('.err').textContent = 'This browser can\'t encrypt here. Open the app over https.'; busy(f, false) }
  };
  $('#demo').onclick = startDemo; $('#restore').onclick = pickBackup;
}
function startDemo() { isDemo = true; d = C.demo(today()); enter() }
function unlockView() {
  app.innerHTML = `<section class="gate"><h2>Welcome back</h2><form id="unlock">${passField('p1', 'Passcode', 'current-password')}
  <p class="err" role="alert"></p><button class="main">Unlock</button></form></section>`;
  $('#unlock').onsubmit = async e => {
    e.preventDefault(); const f = e.target; busy(f, true);
    try { const t = stored(), s = C.readBox(t).salt, k = await C.makeKey($('#p1').value, s); d = await C.open(t, k); key = k; salt = s; enter() }
    catch { f.querySelector('.err').textContent = 'That passcode didn\'t work.'; busy(f, false); $('#p1').select() }
  };
}

/* ---- bottom sheet form ---- */
function sheet(title, fields, val, onSave, onDelete, extra = '') {
  const s = $('#sheet');
  s.innerHTML = `<form><h2>${esc(title)}</h2>${extra}${fields.map(([k, label, type, opt]) => {
    const v = val[k] ?? '';
    if (type === 'select') return `<label for="s-${k}">${label}</label><select id="s-${k}">${opt.map(o => `<option${o === v ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
    if (type === 'check') return `<label class="check"><input id="s-${k}" type="checkbox"${v ? ' checked' : ''}> ${label}</label>`;
    if (type === 'area') return `<label for="s-${k}">${label}</label><textarea id="s-${k}" rows="3" maxlength="500">${esc(v)}</textarea>`;
    return `<label for="s-${k}">${label}</label><input id="s-${k}" type="${type}" value="${esc(v)}" maxlength="80" autocomplete="off"${opt ? ' required' : ''}>`;
  }).join('')}<div class="acts">${fields.length ? '<button class="main">Save</button>' : ''}<button type="button" data-x>Close</button>${onDelete ? '<button type="button" class="bad" data-del>Delete</button>' : ''}</div></form>`;
  s.querySelector('[data-x]').onclick = () => s.close();
  if (onDelete) s.querySelector('[data-del]').onclick = () => { s.close(); onDelete() };
  s.querySelector('form').onsubmit = e => {
    e.preventDefault(); const out = {};
    for (const [k, , type] of fields) { const x = s.querySelector('#s-' + k); out[k] = type === 'check' ? x.checked : x.value.trim() }
    s.close(); onSave(out);
  };
  s.showModal(); return s;
}
function editItem(list, id, title, fields, defaults) {
  const it = d[list].find(x => x.id === id);
  sheet(it ? `Edit ${title}` : `Add ${title}`, fields, it || defaults,
    v => change(it ? 'Saved' : 'Added', () => { it ? Object.assign(d[list].find(x => x.id === id), v) : d[list].unshift({ ...defaults, ...v, id: uid() }) }),
    it && (() => change('Deleted', () => { d[list] = d[list].filter(x => x.id !== id) })));
}
const edit = {
  since: () => setSince(),
  food: id => editItem('foods', id, 'food', [['name', 'Food or drink', 'text', 1], ['kind', 'How does she feel about it?', 'select', FOOD], ['note', 'Note', 'area']], { name: '', kind: 'Loves', note: '', had: [] }),
  thing: id => editItem('things', id, 'detail', [['text', 'What is it?', 'text', 1], ['kind', 'Type', 'select', THING], ['note', 'Note', 'area']], { text: '', kind: 'Loves', note: '' }),
  date: id => editItem('dates', id, 'date', [['name', 'What is it?', 'text', 1], ['date', 'Date', 'date', 1], ['yearly', 'Repeats every year', 'check']], { name: '', date: today(), yearly: true })
};

/* ---- views ---- */
const upcoming = () => d.dates.map(x => ({ ...x, next: C.nextDate(x, today()) })).sort((a, b) => a.next < b.next ? -1 : 1);
const when = iso => { const n = C.diff(today(), iso); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 0 ? `In ${n} days` : `${plural(-n, 'day')} ago` };
const row = (type, id, title, tag, note, side = '') => `<li><button class="row" data-edit="${type}" data-id="${esc(id)}"><b>${esc(title)}</b>${tag ? `<i class="tag t-${esc(tag.split(' ')[0].toLowerCase())}">${esc(tag)}</i>` : ''}${note ? `<span>${esc(note)}</span>` : ''}</button>${side}</li>`;
const empty = t => `<p class="empty">${t}</p>`;

function fert(s) { // the same window, drawn on the ring
  if (!d.fertileOn) return '';
  const w = C.fertile(s, today())[0], a = C.diff(s.last.s, w.from), n = Math.min(C.diff(w.from, w.to) + 1, s.cycle - a);
  return `<circle class="r2" cx="120" cy="120" r="96" pathLength="${s.cycle}" stroke-dasharray="${n} ${s.cycle}" stroke-dashoffset="${-a}" transform="rotate(-90 120 120)"/>`;
}
function fertText(s) {
  if (!d.fertileOn || !s.last) return '';
  const t = today(), w = C.fertile(s, t).find(x => x.to >= t);
  return !w ? '' : w.from <= t ? `Higher chance of pregnancy now, until about ${fmt(w.to)}.` : `Higher chance of pregnancy around ${fmt(w.from)} to ${fmt(w.to)}.`;
}
function ring(s) {
  const day = Math.min(s.day, s.cycle), a = (day - .5) / s.cycle * 2 * Math.PI, x = 120 + 96 * Math.sin(a), y = 120 - 96 * Math.cos(a);
  return `<svg class="ring" viewBox="0 0 240 240" role="img" aria-label="Day ${s.day} of a cycle of about ${s.cycle} days">
  <circle class="r0" cx="120" cy="120" r="96"/><circle class="r1" cx="120" cy="120" r="96" pathLength="${s.cycle}" stroke-dasharray="${s.length} ${s.cycle}" transform="rotate(-90 120 120)"/>${fert(s)}
  <circle class="dot" cx="${x}" cy="${y}" r="15"/><text class="big" x="120" y="128">Day ${s.day}</text><text class="lil" x="120" y="154">of about ${s.cycle}</text></svg>`;
}
function guess(s) {
  if (!s.last) return 'Log the first period to see estimates.';
  const t = today();
  if (t > s.to) return `Later than estimated (around ${fmt(s.next)}). Cycles often vary.${d.fertileOn ? ' If pregnancy is possible, take a test.' : ''}`;
  if (t >= s.from) return 'Next period could start any day now.';
  return `Next period around ${fmt(s.from)} to ${fmt(s.to)}.`;
}
const HEART = 'M120 216C70 176 18 134 18 82 18 48 44 24 74 24c20 0 37 11 46 29 9-18 26-29 46-29 30 0 56 24 56 58 0 52-52 94-102 134z';
const ahead = () => d.since ? C.milestones(d.since, C.addMonths(today(), 24)).filter(m => m.date >= today()) : [];
function heart() { // fills up from one milestone to the next
  const t = today(), g = C.together(d.since, t), all = C.milestones(d.since, C.addMonths(t, 24)), now = all.filter(m => m.date === t);
  const next = all.find(m => m.date > t), prev = all.filter(m => m.date <= t).at(-1)?.date || d.since;
  const part = now.length ? 1 : C.diff(prev, t) / C.diff(prev, next.date), top = 216 - 192 * part;
  return `<svg class="ring heart" viewBox="0 0 240 226" role="img" aria-label="${plural(g.days, 'day')} together"><defs><clipPath id="hc"><path d="${HEART}"/></clipPath></defs>
  <path class="h0" d="${HEART}"/><rect class="h1" clip-path="url(#hc)" x="0" y="${top}" width="240" height="${226 - top}"/><path class="h2" d="${HEART}"/>
  <text class="big" x="120" y="112">${g.days.toLocaleString()}</text><text class="lil" x="120" y="138">${g.days === 1 ? 'day' : 'days'} together</text></svg>
  ${now.length ? `<p><b>Happy ${now.map(m => m.label).join(' and ')} together!</b></p>` : g.days > 30 ? `<p>That's ${g.text}.</p>` : ''}<p>${next.label} ${C.diff(t, next.date) === 1 ? 'is tomorrow' : `in ${C.diff(t, next.date)} days`}, on ${fmt(next.date)}.</p>`;
}
const setSince = () => sheet('When did you get together?', [['since', 'Your first day', 'date', 1]], { since: d.since || today() },
  v => v.since > today() ? toast('Pick today or an earlier date.') : change('Saved', () => { d.since = v.since }), d.since && (() => change('Start date removed', () => { d.since = '' })));
function allMilestones() { // everything from day one to 100 years
  const t = today(), all = C.milestones(d.since, C.addMonths(d.since, 1200)), done = all.filter(m => m.date <= t).length;
  sheet('All milestones', [], {}, () => {}, null, `<p>${done} reached, ${all.length - done} to go, up to 100 years.</p><ul class="all">${all.map(m => `<li${m.date <= t ? ' class="done"' : ''}><b>${m.label}</b><span>${m.date <= t ? 'Reached ' : ''}${fmt(m.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span></li>`).join('')}</ul>`);
}
const milestoneRow = m => row('since', '', `${m.label} together`, '', `${when(m.date)}, ${fmt(m.date, { day: 'numeric', month: 'short', year: 'numeric' })}`);
async function reminders() {
  const c = C.calendar(d, today());
  if (!c.count) return toast('Add your start date or a date first.');
  if (document.documentElement.dataset.demo) return toast('This works in the installed app, not in the demo.');
  await share(new File([c.text], 'honey-jar-reminders.ics', { type: 'text/calendar' }), 'Open the file to add it to your calendar.');
}
const V = {
  today() {
    const s = C.cycleStats(d.periods, today()), n = upcoming().find(x => x.next >= today());
    const up = [...upcoming().filter(x => x.next >= today()).map(x => [x.next, row('date', x.id, x.name, '', `${when(x.next)}, ${fmt(x.next)}`)]), ...ahead().slice(0, 2).map(m => [m.date, milestoneRow(m)])].sort((a, b) => a[0] < b[0] ? -1 : 1);
    const cyc = d.cycleOn && s.last && s.day <= 90, loves = d.foods.filter(f => f.kind === 'Loves').sort((a, b) => (a.had.at(-1) || '') < (b.had.at(-1) || '') ? -1 : 1)[0];
    const no = d.foods.filter(f => f.kind === 'Allergy'), gift = d.things.find(x => x.kind === 'Gift ideas');
    return `<section class="hero">${d.since ? heart() : cyc ? ring(s) + `<p>${guess(s)}</p>${fertText(s) ? `<p>${fertText(s)}</p>` : ''}` : n ? `<strong class="count">${when(n.next)}</strong><p>${esc(n.name)}, ${fmt(n.next)}</p>` : `<strong class="count">Start with one thing</strong><p>Add a food she loves or a date to remember.</p>`}${d.since ? '' : '<div class="acts mid"><button data-add="since">Count our days together</button></div>'}</section>
    ${d.since && cyc ? `<section><h2>Cycle</h2><p class="empty">Day ${s.day} of about ${s.cycle}. ${guess(s)}</p></section>` : ''}
    ${no.length ? `<p class="warn"><b>Allergy:</b> ${no.map(f => esc(f.name)).join(', ')}</p>` : ''}
    <section><h2>Coming up</h2><ul>${up.slice(0, 4).map(x => x[1]).join('')}</ul>${up.length ? '' : empty('No dates yet.')}</section>
    ${loves || gift ? `<section><h2>Ideas for you</h2><ul>${loves ? row('food', loves.id, `Get her ${loves.name}`, '', loves.had.length ? `Last had ${fmt(loves.had.at(-1))}. ${loves.note}` : loves.note) : ''}${gift ? row('thing', gift.id, `Gift: ${gift.text}`, '', gift.note) : ''}</ul></section>` : ''}
    <div class="acts"><button data-add="food">Add food</button><button data-add="thing">Add detail</button><button data-add="date">Add date</button></div>`;
  },
  cycle() {
    if (!d.cycleOn) return `<section class="gate"><h2>Ask her first</h2><p>Cycle details are her health information. Turn this on once she knows about it and is happy for you to keep it here. She can ask you to show, change or delete it at any time.</p><div class="acts"><button class="main" id="cycon">She said yes, turn it on</button></div></section>`;
    const t = today(), s = C.cycleStats(d.periods, t), [y, m] = month.split('-').map(Number), first = month + '-01', wins = d.fertileOn ? C.fertile(s, t) : [];
    const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const days = Array.from({ length: count }, (_, i) => {
      const iso = C.addDays(first, i), on = C.periodOn(d.periods, iso, s.length, t), est = !on && s.last && iso > t && iso >= s.next && iso < C.addDays(s.next, s.length), fer = !on && !est && wins.some(w => w.from <= iso && iso <= w.to);
      return `<button class="day${on ? ' on' : ''}${est ? ' est' : ''}${fer ? ' fer' : ''}${iso === t ? ' now' : ''}" data-day="${iso}"${iso > t ? ' disabled' : ''} aria-label="${fmt(iso, { day: 'numeric', month: 'long' })}${on ? ', period' : ''}${est ? ', estimated period' : ''}${fer ? ', higher chance of pregnancy, estimated' : ''}${d.notes[iso] ? ', has a note' : ''}">${i + 1}${d.notes[iso] ? '<u></u>' : ''}</button>`;
    }).join('');
    const hist = [...d.periods].sort((a, b) => a.s < b.s ? 1 : -1);
    return `${s.last && s.day <= 90 ? `<section class="hero">${ring(s)}</section>` : ''}<section><p class="lead">${guess(s)}${fertText(s) ? `<br>${fertText(s)}` : ''}</p><div class="mon"><button data-mon="-1" aria-label="Previous month">‹</button><h2>${fmt(first, { month: 'long', year: 'numeric' })}</h2><button data-mon="1" aria-label="Next month">›</button></div>
    <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}${'<span></span>'.repeat(lead)}${days}</div>
    <p class="small">Tap a day to log a start, an end or a note. Outlined days are estimates${s.known ? ` from ${plural(s.known, 'past cycle')}` : ' based on a typical 28 days'}. Never use them for contraception or medical decisions.</p>
    ${d.fertileOn ? `<p class="small"><i class="key"></i><b>Yellow days: higher chance of pregnancy.</b> This is a rough guess from dates alone. Pregnancy is possible on any day, including unmarked days and during a period. To avoid pregnancy, use contraception. After unprotected sex, ask a pharmacist or doctor quickly, because emergency contraception works best early.</p>` : '<div class="acts"><button data-fer>Show likely fertile days</button></div>'}</section>
    <section><h2>History</h2><ul>${hist.map(p => `<li><button class="row" data-day="${p.s}"><b>${fmt(p.s, { day: 'numeric', month: 'short', year: 'numeric' })}</b><span>${p.e ? plural(C.diff(p.s, p.e) + 1, 'day') : 'End not logged'}</span></button></li>`).join('')}</ul>${hist.length ? '' : empty('Nothing logged yet.')}</section>`;
  },
  food() { return listView('foods', FOOD, x => x.name, 'food', 'What does she love to eat? Add the first one.',
    x => { const had = x.had.includes(today()); return ['Avoid', 'Allergy'].includes(x.kind) ? '' : `<button class="had" data-had="${esc(x.id)}" aria-pressed="${had}">${had ? 'Had today' : 'Ate today'}</button>` },
    x => [x.note, x.had.length ? `Last had ${fmt(x.had.at(-1))}` : ''].filter(Boolean).join(' · ')) },
  loves() { return listView('things', THING, x => x.text, 'thing', 'Add something she mentioned, so you remember it later.', () => '', x => x.note) },
  dates() {
    const all = upcoming(), next = all.filter(x => x.next >= today()), past = all.filter(x => x.next < today()).reverse(), li = x => row('date', x.id, x.name, '', `${when(x.next)}, ${fmt(x.next, { day: 'numeric', month: 'short', year: 'numeric' })}`);
    return `<section><div class="head"><h2>Together</h2><button data-add="since">${d.since ? 'Change start' : 'Set start date'}</button></div>${d.since ? `<ul>${ahead().slice(0, 4).map(milestoneRow).join('')}</ul>` : empty('Set the day you got together to see 1 month, 100 days, 1 year and more.')}
    <div class="acts">${d.since ? '<button id="allm">All milestones to 100 years</button>' : ''}<button class="main" id="remind">Add reminders to my calendar</button></div><p class="small">Saves a file with your milestones for the next two years, your anniversary every year after that, and the dates below. It holds no cycle or food details. Add it again after you change a date.</p></section>
    <section><div class="head"><h2>Dates</h2><button class="main" data-add="date">Add</button></div><ul>${next.map(li).join('')}</ul>${next.length ? '' : empty('Add her birthday or a trip.')}</section>${past.length ? `<section><h2>Past</h2><ul>${past.map(li).join('')}</ul></section>` : ''}`;
  }
};
function listView(list, kinds, name, type, none, side, note) {
  return `<section><div class="head"><input id="q" type="search" placeholder="Search" aria-label="Search" value="${esc(q)}"><button class="main" data-add="${type}">Add</button></div>
  <div class="chips">${['All', ...kinds].map(k => `<button data-kind="${k}" aria-pressed="${k === kind}">${k}</button>`).join('')}</div><ul id="list">${rows()}</ul></section>`;
  function rows() {
    const r = d[list].filter(x => (kind === 'All' || x.kind === kind) && (name(x) + ' ' + x.note).toLowerCase().includes(q.toLowerCase()));
    return r.map(x => row(type, x.id, name(x), x.kind, note(x), side(x))).join('') || `<li>${empty(d[list].length ? 'Nothing matches.' : none)}</li>`;
  }
}
function render() {
  if (!d) return;
  $('#title').textContent = d.name; $('#sub').textContent = isDemo ? 'Made-up data, nothing is saved' : fmt(today(), { weekday: 'long', day: 'numeric', month: 'long' });
  document.querySelectorAll('nav button').forEach(b => b.toggleAttribute('aria-current', b.dataset.tab === tab));
  app.innerHTML = V[tab]();
}

/* ---- day sheet ---- */
function daySheet(day) {
  const s = C.cycleStats(d.periods, today()), on = C.periodOn(d.periods, day, s.length, today()), end = C.canEnd(d.periods, day), box = `<div class="acts">
  ${on ? '' : '<button type="button" data-do="start">Period started</button>'}${end && end.e !== day ? '<button type="button" data-do="end">Period ended</button>' : ''}${on ? '<button type="button" class="bad" data-do="del">Remove this period</button>' : ''}</div>`;
  const el = sheet(fmt(day, { weekday: 'long', day: 'numeric', month: 'long' }), [['note', 'Note (how she felt, what helped)', 'area']], { note: d.notes[day] },
    v => change('Saved', () => { if (v.note) d.notes[day] = v.note; else delete d.notes[day] }), null, box);
  const act = { start: ['Start logged', () => { d.periods = C.startOn(d.periods, day, uid()) }],
    end: ['End logged', () => { d.periods = d.periods.map(p => p.id === end.id ? { ...p, e: day } : p) }],
    del: ['Period removed', () => { d.periods = d.periods.filter(p => p.id !== on.id) }] };
  el.querySelectorAll('[data-do]').forEach(b => b.onclick = () => { const v = el.querySelector('#s-note').value.trim(); el.close(); const [m, f] = act[b.dataset.do]; change(m, () => { f(); if (v) d.notes[day] = v }) });
}

/* ---- settings and backup ---- */
function settings() {
  const el = sheet('Settings', [['name', 'Her name or nickname', 'text', 1], ['cycleOn', 'Cycle tracking (she knows and agrees)', 'check'], ['fertileOn', 'Show likely fertile days (she agrees)', 'check']], d,
    v => change('Saved', () => Object.assign(d, v)), null,
    `<div class="acts"><button type="button" data-s="lock">${document.documentElement.dataset.demo ? 'Reset the demo' : isDemo ? 'Leave the demo' : 'Lock now'}</button>${isDemo ? '' : '<button type="button" data-s="backup">Save a backup</button><button type="button" data-s="restore">Restore a backup</button><button type="button" data-s="pass">Change passcode</button><button type="button" class="bad" data-s="cyc">Delete cycle data</button><button type="button" class="bad" data-s="wipe">Erase everything</button>'}</div>`);
  const go = { lock: () => queue.then(lock), backup, restore: pickBackup, pass: changePass,
    cyc: () => change('Cycle data deleted', () => { d.periods = []; d.notes = {}; d.cycleOn = d.fertileOn = false }),
    wipe: () => confirmSheet('Erase everything?', 'This deletes all data on this phone and can\'t be undone. Saved backup files are not affected.', 'Erase', async () => { await queue; localStorage.removeItem(STORE); lock() }) };
  el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { el.close(); go[b.dataset.s]() });
}
function confirmSheet(title, text, yes, fn) {
  const el = sheet(title, [], {}, () => {}, null, `<p>${esc(text)}</p><div class="acts"><button type="button" class="bad" data-yes>${yes}</button></div>`);
  el.querySelector('[data-yes]').onclick = () => { el.close(); fn() };
}
async function backup() {
  await queue;
  await share(new File([stored()], `honey-jar-${today()}.json`, { type: 'application/json' }), 'Backup saved. It needs your passcode to open.');
}
async function share(file, done) {
  if (window.Native) { window.onSaved = ok => { if (ok) toast(done) }; return Native.save(file.name, file.type, await file.text()) } // Android app
  try { if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] }) }
  catch (e) { if (e.name === 'AbortError') return }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
  toast(done);
}
function pickBackup() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    let text, box; try { text = await i.files[0].text(); box = C.readBox(text) } catch { return toast('That isn\'t a Honey Jar backup.') }
    const el = sheet('Restore a backup', [], {}, () => {}, null, `<p>${stored() ? 'This replaces what is on this phone now.' : 'Everything in the backup will be loaded onto this phone.'}</p><label for="bp">Passcode for this backup</label><input id="bp" type="password" autocomplete="off"><p class="err" role="alert"></p><div class="acts"><button class="main" type="submit">Restore</button></div>`);
    el.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      try { const k = await C.makeKey(el.querySelector('#bp').value, box.salt), data = await C.open(text, k); await queue; localStorage.setItem(STORE, text); d = data; key = k; salt = box.salt; isDemo = false; el.close(); enter(); toast('Backup restored') }
      catch { el.querySelector('.err').textContent = 'That passcode didn\'t open the backup.' }
    };
  };
  i.click();
}
function changePass() {
  const el = sheet('Change passcode', [], {}, () => {}, null, `${passField('n1', 'New passcode (6 or more characters)', 'new-password')}${passField('n2', 'Type it again', 'new-password')}<p class="err" role="alert"></p><div class="acts"><button class="main" type="submit">Change</button></div><p class="small">Older backups still open with the old passcode.</p>`);
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const a = el.querySelector('#n1').value;
    if (a !== el.querySelector('#n2').value) return el.querySelector('.err').textContent = 'The passcodes don\'t match.';
    const s = C.newSalt(), k = await C.makeKey(a, s); if (!d) return; salt = s; key = k; el.close(); await save(); toast('Passcode changed');
  };
}

/* ---- events ---- */
$('#gear').onclick = settings;
$('nav').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { q = ''; kind = 'All'; enter(b.dataset.tab) } };
app.onclick = e => {
  const b = e.target.closest('button'); if (!b || !d) return; const x = b.dataset;
  if (x.edit) edit[x.edit](x.id);
  else if (x.add) edit[x.add]();
  else if (x.day) daySheet(x.day);
  else if ('fer' in x) confirmSheet('Show likely fertile days?', 'This marks the days when pregnancy is more likely. Check that she is comfortable with it being here. It is only an estimate and can\'t be used to prevent pregnancy.', 'She agrees, show them', () => change('Fertile days are on', () => { d.fertileOn = true }));
  else if (x.kind) { kind = x.kind; render() }
  else if (x.mon) { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m - 1 + +x.mon, 1)).toISOString().slice(0, 7); render(); app.querySelector(`[data-mon="${x.mon}"]`).focus() }
  else if (x.had) change('Saved', () => { const f = d.foods.find(f => f.id === x.had), t = today(); f.had = f.had.includes(t) ? f.had.filter(h => h !== t) : [...f.had, t] });
  else if (b.id === 'allm') allMilestones();
  else if (b.id === 'remind') reminders();
  else if (b.id === 'cycon') change('Cycle tracking is on', () => { d.cycleOn = true });
};
app.oninput = e => { if (e.target.id !== 'q') return; q = e.target.value; const p = e.target.selectionStart; render(); const i = $('#q'); i.focus(); i.setSelectionRange(p, p) };
document.addEventListener('visibilitychange', () => { // hide in the app switcher, lock after a minute away
  document.body.classList.toggle('veil', document.hidden);
  if (document.hidden) hiddenAt = Date.now(); else if (key && Date.now() - hiddenAt > 60000) queue.then(lock); else if (d) render();
});
lock();
window.onBack = () => { // Android back button: true means handled here
  if ($('#sheet').open) { $('#sheet').close(); return true }
  if (d && tab !== 'today') { enter(); return true }
  return false;
};
if ('serviceWorker' in navigator && !window.Native && !document.documentElement.dataset.demo) navigator.serviceWorker.register('sw.js').catch(() => {});
