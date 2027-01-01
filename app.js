import * as C from './core.js';
import * as G from './visuals.js';
import * as B from './body.js';
import * as M from './map.js';
import { QUESTIONS, KINDS } from './questions.js';
import { clean, weakPass, noLoops, LINK, PEOPLE, ORDER, WHEN } from './clean.js';
const STORE = 'little-things', $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, '0')).join('');
const formats = new Map(), SHORT = { day: 'numeric', month: 'short' }; // building a date formatter is slow, so each kind is made once and kept
const fmt = (iso, o = SHORT) => { const k = JSON.stringify(o); if (!formats.has(k)) formats.set(k, new Intl.DateTimeFormat(undefined, { ...o, timeZone: 'UTC' })); return formats.get(k).format(C.dayNum(iso) * 864e5) };
const full = iso => fmt(iso, { day: 'numeric', month: 'short', year: 'numeric' }); // for past dates, which can be from any year
let dates = null; const datesNow = () => dates ||= C.allDates(d); // worked out once each time a page is drawn
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const FOOD = ['Loves', 'Okay', 'Avoid', 'Allergy'], THING = ['Loves', 'Dislikes', 'Sizes', 'Other'];
// Each kind of wish moves through three steps, saved as '0', '1' and '2'.
const WISH = { Gift: { many: 'Gifts', icon: 'gift', steps: ['Idea', 'Bought', 'Given'] }, Place: { many: 'Places', icon: 'place', steps: ['Wants to go', 'Planned', 'Been'] }, 'To do': { many: 'To do', icon: 'todo', steps: ['Wants to do', 'Planned', 'Done'] } };

let d = null, key = null, head = null, isDemo = false, tab = 'today', month = null, q = '', kind = 'All', hiddenAt = 0, chartKey = 'weight', chartAt = -1, sel = 0, queue = Promise.resolve();
const today = () => C.localToday();
const stored = () => { try { return localStorage.getItem(STORE) } catch { return null } };

/* ---- saving ---- */
function save() {
  render();
  if (isDemo) return;
  const copy = structuredClone(d), k = key, h = head;
  queue = queue.then(async () => localStorage.setItem(STORE, await C.seal(copy, k, h)))
    .catch(() => toast('Could not save. Your phone may be out of space.'));
  return queue;
}
let undoTimer;
function toast(msg, undo) {
  const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Undo</button>' : ''}<button type="button" class="shut" aria-label="Close message">×</button>`; t.hidden = false; t.style.transform = '';
  const shut = () => { clearTimeout(undoTimer); t.hidden = true }; t.querySelector('.shut').onclick = shut;
  if (undo) t.querySelector('button').onclick = () => { shut(); undo() };
  let from = null; // swipe it away sideways or down
  t.onpointerdown = e => { from = e.target.closest('button') ? null : [e.clientX, e.clientY] };
  t.onpointermove = e => { if (!from) return; const x = e.clientX - from[0], y = Math.max(0, e.clientY - from[1]); t.style.transform = `translate(${x}px,${y}px)`; if (Math.abs(x) > 60 || y > 30) { from = null; shut() } };
  t.onpointerup = t.onpointercancel = t.onpointerleave = () => { from = null; t.style.transform = '' };
  clearTimeout(undoTimer); undoTimer = setTimeout(shut, 6000);
}
function change(msg, fn) { // every edit goes through here, so every edit can be undone
  const before = structuredClone(d); fn(); save();
  toast(msg, () => { if (d) { d = before; save() } });
}

/* ---- lock and first run ---- */
function lock(show) { // 'login' shows the login page in the demo, which normally skips it
  d = key = head = null; isDemo = false; q = ''; kind = 'All'; tab = 'today';
  map?.stop(); map = null; M.forget(); dates = null; picked = ''; skip = 0; mapSeen = false; document.body.classList.remove('fixed');
  $('#sheet').close(); $('#sheet').innerHTML = $('#toast').innerHTML = ''; $('#toast').hidden = true; $('nav').hidden = true; $('#gear').hidden = true;
  $('#title').textContent = 'Honey Jar'; $('#sub').textContent = '';
  if (document.documentElement.dataset.demo && show !== 'login') return startDemo();
  document.body.classList.add('out'); stored() || show === 'login' ? unlockView() : setupView(); scrollTo(0, 0);
}
function enter(tabName = 'today') { document.body.classList.remove('out'); d = C.upgrade(d); tab = tabName; sel = 0; month = today().slice(0, 7); $('nav').hidden = false; $('#gear').hidden = false; render(); scrollTo(0, 0) }
const passField = (id, label, ac, min = 6) => `<label for="${id}">${label}</label><input id="${id}" type="password" autocomplete="${ac}" required minlength="${min}">`;
function busy(form, on) { const b = form.querySelector('.main'); b.disabled = on }
const JAR = '<svg class="jar" viewBox="0 0 96 104" aria-hidden="true"><path d="M20 34h56c8 5 12 12 12 21v27c0 10-7 17-17 17H25C15 99 8 92 8 82V55c0-9 4-16 12-21z" fill="#ffffff14" stroke="#ffd3dc" stroke-width="3"/><path d="M12 60c10-6 20 5 36 0s26-5 36 0v21c0 8-6 14-14 14H26c-8 0-14-6-14-14z" fill="url(#gc)"/><path d="M48 88C35 79 30 73 30 67a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 6-5 12-18 21z" fill="url(#ga)"/><rect x="17" y="12" width="62" height="19" rx="7" fill="url(#ga)"/></svg>';
const passBox = (hint, ac, min = 6, id = 'p1') => `<div class="pass"><input id="${id}" type="password" autocomplete="${ac}" aria-label="${hint}" placeholder="${hint}" required minlength="${min}"><button type="button" class="peek" aria-pressed="false" aria-label="Show passcode">Show</button></div>`;
function peek(root = app) { // typed once, so it can be checked by looking instead of typing it again
  root.querySelector('.peek').onclick = e => { showPass(root, e.target.textContent === 'Show'); e.target.previousElementSibling.focus() };
}
function showPass(root, on) {
  const b = root.querySelector('.peek'); b.previousElementSibling.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', on);
}
function setupView() { // only a passcode: everything about her is added later, inside the app
  app.innerHTML = `<section class="gate in">${JAR}<h2>Honey Jar</h2><form id="setup">${passBox('Create a passcode', 'new-password', 8)}
  <p class="err" role="alert"></p><button class="main">Create</button></form><p class="small mid">8 or more characters. Three random words work well.</p>
  <div class="acts"><button id="restore" type="button">Restore a backup</button>${window.Native ? '' : '<button id="demo" type="button">Try it with made-up data</button>'}</div></section>`;
  peek();
  $('#setup').onsubmit = async e => {
    e.preventDefault(); const f = e.target, pass = $('#p1').value, weak = weakPass(pass);
    if (weak) return f.querySelector('.err').textContent = weak;
    busy(f, true); showPass(f, false);
    try { head = C.newSalt(); key = await C.makeKey(pass, head); d = C.blank('Her'); navigator.storage?.persist?.().catch(() => {}); enter(); await save(); codeSheet(pass, 'Save your recovery code', 'If you ever forget your passcode, this code lets you choose a new one. If you lose both, nobody can open your data.', 'Recovery code is on') }
    catch { f.querySelector('.err').textContent = 'This browser can\'t encrypt here. Open the app over https.'; busy(f, false) }
  };
  if ($('#demo')) $('#demo').onclick = startDemo; $('#restore').onclick = pickBackup;
}
function startDemo() { isDemo = true; d = C.demo(today()); enter() }
function unlockView() {
  app.innerHTML = `<section class="gate in">${JAR}<h2>Honey Jar</h2><form id="unlock">${passBox('Passcode', 'current-password', 1)}
  <p class="err" role="alert"></p><button class="main">Unlock</button></form><div class="acts"><button id="forgot" type="button">Forgot passcode?</button></div></section>`;
  $('#forgot').onclick = () => forgotView();
  peek();
  $('#unlock').onsubmit = async e => {
    e.preventDefault(); if (document.documentElement.dataset.demo) return startDemo(); // only a preview there, so anything opens it
    const f = e.target; busy(f, true); showPass(f, false); let got;
    try { got = await C.unlock(stored(), $('#p1').value) }
    catch { f.querySelector('.err').textContent = 'That passcode didn\'t work.'; busy(f, false); return $('#p1').select() }
    try { d = clean(got.data) } catch { f.querySelector('.err').textContent = 'The saved data is damaged. Tap Forgot passcode to restore a backup.'; return busy(f, false) }
    key = got.key; head = got.head; enter();
  };
}
function forgotView(code = '') { // with a code, choose a new passcode; without one, a backup or a fresh start
  let has = false; try { has = !!C.readBox(stored()).rec } catch { }
  app.innerHTML = `<section class="gate">${JAR}<h2>${code ? 'Choose a new passcode' : 'Forgot your passcode?'}</h2>${has ? `<p class="mid">${code ? 'Your code worked. Now choose a passcode you will remember.' : 'Type your newest recovery code and choose a new passcode. Nothing will be lost.'}</p><form id="recover">
  <div${code ? ' hidden' : ''}><label for="rc">Recovery code</label><input id="rc" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="60" value="${esc(code)}" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"></div>
  ${passBox('New passcode', 'new-password', 8)}<p class="err" role="alert"></p><button class="main">Save new passcode</button></form><p class="small mid">8 or more characters. Three random words work well.</p>` : '<p class="mid">No recovery code was set up on this phone, so the passcode can\'t be reset. You can restore a backup if you remember the passcode or recovery code it was made with.</p>'}
  <div class="acts"><button id="back" type="button">Back</button><button id="restore" type="button">Restore a backup</button><button id="fresh" type="button" class="bad">Erase and start again</button></div></section>`;
  $('#back').onclick = unlockView; $('#restore').onclick = pickBackup; $('#fresh').onclick = eraseAll;
  if (has) peek();
  if (has) $('#recover').onsubmit = async e => {
    e.preventDefault(); const f = e.target, err = f.querySelector('.err'), right = C.readCode($('#rc').value), pass = $('#p1').value, weak = weakPass(pass);
    if (!right) return err.textContent = 'Check the code. It has 24 letters and numbers.';
    if (weak) return err.textContent = weak;
    busy(f, true); err.textContent = ''; showPass(f, false);
    try {
      const got = await C.unlock(stored(), right, true), data = clean(got.data), safe = await C.protect(pass, right);
      d = data; key = safe.key; head = safe.head; enter(); await save(); // the old code still works until the new one is confirmed
      codeSheet(pass, 'Save your new recovery code', 'You used your old code, so here is a new one for next time. The old code keeps working on this phone until you confirm.', 'New passcode and code saved');
    } catch { err.textContent = 'That code didn\'t work. If you have more than one, use the newest.'; busy(f, false) }
  };
}
const eraseAll = () => confirmSheet('Erase everything?', 'This deletes all data on this phone and can\'t be undone. Saved backup files are not affected.', 'Erase', async () => { await queue; localStorage.removeItem(STORE); localStorage.removeItem(LATER); localStorage.removeItem(NAMED); lock() });

/* ---- recovery code ---- */
const LATER = STORE + '-code-later', NAMED = STORE + '-name-later';
function codeSheet(pass, title, text, done) { // nothing changes until the person says the code is saved
  const code = C.newCode();
  const el = sheet(title, [], {}, () => {}, null, `<p>${text}</p><p class="code" data-code>${code.split('-').map(x => `<span>${x}</span>`).join(' ')}</p><div class="acts"><button type="button" id="copy">Copy code</button></div>
  <p class="small">Keep it in a password manager or on paper, not in the same place as your backups. Anyone with this code and your phone or a backup can open everything. It won't be shown again.</p>
  <label class="check"><input id="kept" type="checkbox"> I have saved this code</label><p class="err" role="alert"></p><div class="acts"><button class="main" type="submit">Finish</button></div>`);
  el.querySelector('#copy').onclick = async e => { const b = e.target; try { await navigator.clipboard.writeText(code); b.textContent = 'Copied' } catch { getSelection().selectAllChildren(el.querySelector('.code')); b.textContent = 'Press and hold to copy' } };
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault(); if (!el.querySelector('#kept').checked) return el.querySelector('.err').textContent = 'Save the code first, then tick the box.';
    const b = el.querySelector('.main'); b.disabled = true; const safe = await C.protect(pass, code); if (!d) return;
    key = safe.key; head = safe.head; el.close(); await save(); toast(done);
  };
}
function setCode() { // ask for the passcode, so someone holding an unlocked phone can't make their own code
  const el = sheet(head?.rec ? 'Get a new recovery code' : 'Set up a recovery code', [], {}, () => {}, null, `<p>${head?.rec ? 'This replaces your current code on this phone.' : 'If you forget your passcode, this code lets you choose a new one.'}</p>${passField('n1', 'Your current passcode', 'current-password')}<p class="err" role="alert"></p><div class="acts"><button class="main" type="submit">Show my code</button></div>`);
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const b = el.querySelector('.main'), pass = el.querySelector('#n1').value; b.disabled = true;
    try { await queue; await C.unlock(stored(), pass) } catch { b.disabled = false; return el.querySelector('.err').textContent = 'That passcode didn\'t work.' }
    if (!d) return; el.close(); codeSheet(pass, 'Save your recovery code', 'Use this if you ever forget your passcode.', 'Recovery code is on');
  };
}

/* ---- bottom sheet form ---- */
function sheet(title, fields, val, onSave, onDelete, extra = '', check) {
  const s = $('#sheet'); let agreed;
  s.innerHTML = `<form><h2>${esc(title)}</h2>${extra}${fields.map(([k, label, type, opt, max = 80]) => {
    const v = val[k] ?? '';
    if (type === 'select') return `<label for="s-${k}">${label}</label><select id="s-${k}">${opt.map(o => Array.isArray(o) ? o : [o, o]).map(([o, t]) => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    if (type === 'say') return `<p>${label}</p>`;
    if (type === 'head') return `<h3>${label}</h3>`;
    if (type === 'num') return `<label for="s-${k}">${label}</label><input id="s-${k}" inputmode="decimal" value="${esc(v)}" maxlength="7" autocomplete="off">`;
    if (type === 'check') return `<label class="check"><input id="s-${k}" type="checkbox"${v ? ' checked' : ''}> ${label}</label>`;
    if (type === 'area') return `<label for="s-${k}">${label}</label><textarea id="s-${k}" rows="3" maxlength="2000">${esc(v)}</textarea><p class="count">${v.length.toLocaleString('en-US')} / 2,000</p>`;
    return `<label for="s-${k}">${label}</label><input id="s-${k}" type="${type}" value="${esc(v)}" maxlength="${max}" autocomplete="off"${opt ? ' required' : ''}>`;
  }).join('')}${check ? '<p class="err" role="alert"></p>' : ''}<div class="acts">${fields.length ? '<button class="main">Save</button>' : ''}<button type="button" data-x>Close</button>${onDelete ? '<button type="button" class="bad" data-del>Delete</button>' : ''}</div></form>`;
  s.querySelector('[data-x]').onclick = () => s.close();
  if (onDelete) s.querySelector('[data-del]').onclick = () => { s.close(); onDelete() };
  s.querySelector('form').onsubmit = e => {
    e.preventDefault(); const out = {};
    for (const [k, , type] of fields) { if (type === 'head' || type === 'say') continue; const x = s.querySelector('#s-' + k), v = x.value.trim(); out[k] = type === 'check' ? x.checked : type === 'num' && v ? Number(v.replace(',', '.')) : v }
    const said = check?.(out), now = JSON.stringify(out), save = s.querySelector('.main'); // { bad } can't be saved, { odd } can after a second tap
    if (said && (said.bad || agreed !== now)) { agreed = said.bad ? null : now; s.querySelector('.err').textContent = said.bad || said.odd; save.textContent = said.bad ? 'Save' : 'Save anyway'; return }
    s.close(); onSave(out);
  };
  s.showModal(); s.scrollTop = 0; return s;
}
function editItem(list, id, title, fields, defaults) {
  const it = d[list].find(x => x.id === id);
  return sheet(it ? `Edit ${title}` : `Add ${title}`, fields, it || defaults,
    v => change(it ? 'Saved' : 'Added', () => { it ? Object.assign(d[list].find(x => x.id === id), v) : d[list].unshift({ ...defaults, ...v, id: uid() }) }),
    it && (() => change('Deleted', () => { d[list] = d[list].filter(x => x.id !== id) })));
}
const edit = { ...more(),
  since: () => setSince(),
  born: () => profileSheet(),
  food: id => editItem('foods', id, 'food', [['name', 'Food or drink', 'text', 1], ['kind', 'How does she feel about it?', 'select', FOOD], ['note', 'Note', 'area']], { name: '', kind: 'Loves', note: '', had: [] }),
  thing: id => editItem('things', id, 'detail', [['text', 'What is it?', 'text', 1], ['kind', 'Type', 'select', THING], ['note', 'Note', 'area']], { text: '', kind: 'Loves', note: '' }),
  wish: id => {
    const it = d.wishes.find(x => x.id === id), type = it?.type || (tab === 'wish' && WISH[kind] ? kind : 'Gift'), steps = t => WISH[t].steps.map((s, i) => [String(i), s]);
    const dates = [['', 'No date'], ...(d.since ? [['since', 'Your anniversary']] : []), ...upcoming().filter(x => x.next >= today() || x.id === it?.on).map(x => [x.id, x.name])];
    const el = editItem('wishes', id, 'wish', [['type', 'Type', 'select', Object.keys(WISH).map(t => [t, { Gift: 'Gift', Place: 'Place to go', 'To do': 'Thing to do' }[t]])], ['text', 'What does she want?', 'text', 1], ['detail', 'Size, colour or shop', 'text'], ['price', 'Price', 'text'],
      ['step', 'Status', 'select', steps(type)], ['on', 'For which date?', 'select', dates], ['said', 'When she mentioned it', 'date'], ['note', 'Note', 'area']], { type, text: '', detail: '', price: '', step: '0', on: '', said: today(), note: '' });
    const pick = el.querySelector('#s-type'), step = el.querySelector('#s-step');
    const fit = () => { // sizes and prices are only for gifts
      for (const k of ['detail', 'price']) { const x = el.querySelector('#s-' + k); x.hidden = x.previousElementSibling.hidden = pick.value !== 'Gift' }
      const at = step.value; step.innerHTML = steps(pick.value).map(([v, t]) => `<option value="${v}">${t}</option>`).join(''); step.value = at;
    };
    pick.onchange = fit; fit();
  },
  special: () => sheet('Special days', C.SPECIAL.map(x => [x.id, `${x.emoji} ${x.name}`, 'check']), Object.fromEntries(d.special.map(x => [x, true])), v => change('Saved', () => { d.special = C.SPECIAL.map(x => x.id).filter(x => v[x]) }), null, '<p class="small">Choose the ones you two celebrate. Each gets a countdown on Today from 30 days before, and goes into your calendar reminders.</p>'),
  date: id => editItem('dates', id, 'date', [['name', 'What is it?', 'text', 1], ['date', 'Date', 'date', 1], ['yearly', 'Repeats every year', 'check']], { name: '', date: today(), yearly: true })
};

/* ---- her people, support, orders, questions and moments ---- */
const HER = [['food', 'Food'], ['loves', 'Details'], ['people', 'People'], ['care', 'Support'], ['orders', 'Orders'], ['wish', 'Wishlist'], ['ask', 'Questions'], ['moments', 'Moments'], ['body', 'Body']];
const CARE = { Sad: ['sad', ['sad']], Stressed: ['anxious', ['anxious']], Upset: ['irritable', ['irritable']], Tired: ['tired', ['tired']], Unwell: ['headache', ['headache', 'backache', 'noappetite', 'bloated']], 'On her period': ['cramps', ['cramps']], 'Any time': ['hug', []] };
const whenShe = w => w === 'Any time' ? 'Any time' : w === 'On her period' ? 'When she is on her period' : `When she is ${w.toLowerCase()}`;
let map = null, picked = '', skip = 0, mapSeen = false;
function more() { // forms for the newer lists; `edit` gathers them
  return {
    person: id => {
      const it = d.people.find(x => x.id === id), below = new Set([id]); // someone can't be known through a person they introduced
      for (let grew = !!it; grew;) { grew = false; for (const p of d.people) if (below.has(p.via) && !below.has(p.id)) { below.add(p.id); grew = true } }
      const el = sheet(it ? 'Edit person' : 'Add someone', [['name', 'Name', 'text', 1], ['rel', 'Who are they to her?', 'text'], ['group', 'Group', 'select', [...new Set([...PEOPLE, ...d.people.map(p => p.group)]), ['+', 'New group…']]], ['fresh', 'Name of the new group', 'text', 0, 24], ['via', 'Known through', 'select', [['', 'Her directly'], ...d.people.filter(p => !below.has(p.id)).map(p => [p.id, p.name])]], ['born', 'Birthday (any year is fine)', 'date'], ['note', 'Good to know', 'area']],
        it || { name: '', rel: '', group: picked.startsWith('g:') ? picked.slice(2) : d.people.find(p => p.id === picked)?.group || 'Family', via: '', born: '', note: '' }, ({ fresh, ...v }) => change(it ? 'Saved' : 'Added', () => {
          const p = { ...v, group: v.group === '+' ? fresh.slice(0, 24).trim() || 'Other' : v.group, id: it ? id : uid() }; d.people = noLoops(it ? d.people.map(x => x.id === id ? p : x) : [...d.people, p]); picked = p.id; d = C.sameBirthday(d, p);
        }), it && (() => change('Deleted', () => { picked = ''; d.links = d.links.filter(l => l.a !== id && l.b !== id); d.people = d.people.filter(x => x.id !== id).map(x => x.via === id ? { ...x, via: it.via } : x) })), '<p class="small">Keep it kind: only things she would be happy for you to remember.</p>');
      const pick = el.querySelector('#s-group'), own = el.querySelector('#s-fresh'), fit = () => { own.hidden = own.previousElementSibling.hidden = own.required = false; if (pick.value !== '+') own.hidden = own.previousElementSibling.hidden = true; else { own.required = true; own.focus() } }; pick.onchange = fit; fit();
    },
    circle: circleSheet,
    care: id => editItem('care', id, 'support note', [['when', 'When?', 'select', WHEN.map(w => [w, whenShe(w)])], ['kind', 'Does it help?', 'select', [['Helps', 'It helps'], ['Avoid', 'It makes things worse']]], ['text', 'What is it?', 'text', 1]], { when: tab === 'care' && CARE[kind] ? kind : 'Any time', kind: 'Helps', text: '' }),
    order: id => editItem('orders', id, 'order', [['place', 'Shop or kind of place', 'text', 1], ['text', 'What does she order?', 'text', 1], ['kind', 'Type', 'select', ORDER], ['note', 'Note', 'area']], { place: '', text: '', kind: 'Drink', note: '' }),
    moment: id => editItem('moments', id, 'moment', [['text', 'What happened?', 'area'], ['date', 'When', 'date', 1]], { text: '', date: today() }),
    answer: id => { const it = d.answers.find(x => x.id === id); if (it) answerSheet(it.q, it) },
    ask: i => QUESTIONS[i] && answerSheet(QUESTIONS[i].q),
    own: () => sheet('Your own question', [['q', 'What do you want to ask her?', 'text', 1], ['text', 'Her answer', 'area'], ['date', 'When', 'date', 1]], { date: today() }, v => change('Added', () => { d.answers.unshift({ ...v, id: uid() }) })),
    event: id => { const it = d.dates.find(x => x.id === id), past = it && it.date <= today();
      sheet(it ? 'Edit her big day' : 'Add her big day', [['name', 'What is it?', 'text', 1], ['date', 'Date', 'date', 1], ['note', 'Good to know', 'area'], ...(past ? [['how', 'How did it go?', 'area']] : [])], it || { name: '', date: today(), note: '' },
        v => change(it ? 'Saved' : 'Added', () => { it ? Object.assign(d.dates.find(x => x.id === id), v) : d.dates.unshift({ how: '', ...v, yearly: false, hers: true, asked: false, id: uid() }) }), it && (() => change('Deleted', () => { d.dates = d.dates.filter(x => x.id !== id) })), it ? '' : '<p class="small">An exam, interview, trip or anything that matters to her. Today will remind you to ask how it went.</p>'); }
  };
}
const answerSheet = (q, it) => sheet(q, [['text', 'Her answer', 'area'], ['date', 'When she told you', 'date', 1]], it || { text: '', date: today() },
  v => change('Saved', () => { it ? Object.assign(d.answers.find(x => x.id === it.id), v) : d.answers.unshift({ q, ...v, id: uid() }) }), it && (() => change('Deleted', () => { d.answers = d.answers.filter(x => x.id !== it.id) })));
const card = (icon, title, body, acts) => `<section class="odd note"><div class="top">${G.icon(icon)}<h3>${title}</h3></div>${body}${acts ? `<div class="acts">${acts}</div>` : ''}</section>`;
function careNow() { // what helps, when today's log or period says she may need it
  if (!d.cycleOn) return '';
  const t = today(), log = d.logs[t] || {}, s = C.cycleStats(d.periods, t), on = WHEN.filter(w => CARE[w][1].some(k => log[k]) || w === 'On her period' && s.last && C.periodOn(d.periods, t, s.length, t)).filter(w => d.care.some(x => x.when === w));
  return on.slice(0, 2).map(w => card(CARE[w][0], whenShe(w), ['Helps', 'Avoid'].map(k => d.care.filter(x => x.when === w && x.kind === k)).map((l, i) => l.length ? `<p><b>${i ? 'Avoid' : 'Helps'}:</b> ${l.map(x => esc(x.text)).join('. ')}</p>` : '').join(''), '')).join('');
}
function forToday() { // the small cards on Today
  const t = today(), r = C.recall(d.moments, t), x = d.answers.some(a => a.date === t) ? null : C.questionFor(QUESTIONS, d.answers, t, skip);
  const days = C.followUps(d.dates, t).slice(0, 2).map(e => { const n = C.diff(e.date, t), on = n < 0 ? 'tomorrow' : n ? n === 1 ? 'yesterday' : `${n} days ago` : 'today';
    return card('star', `${esc(e.name)}: ${on}`, `<p>${n < 1 ? 'Wish her luck, or ask how she feels about it.' : 'Ask her how it went.'}${e.note ? ` ${esc(e.note)}.` : ''}</p>`, n < 0 ? '' : `<button class="main" data-edit="event" data-id="${esc(e.id)}">Write it down</button><button data-asked="${esc(e.id)}">Done</button>`) }).join('');
  return careNow() + days + (r ? card('moment', r.ago, `<p>${esc(r.text.length > 300 ? r.text.slice(0, 280).trimEnd() + '…' : r.text)}</p>`, r.text.length > 300 ? `<button data-edit="moment" data-id="${esc(r.id)}">Read it all</button>` : '') : '') + (x ? card('ask', 'Ask her today', `<p class="lead">${esc(x.q)}</p>`, `<button class="main" data-edit="ask" data-id="${QUESTIONS.indexOf(x)}">Save her answer</button><button data-skip>Another one</button>`) : '');
}
const FEST = { 'sp-newyear': ['Plan how you will spend midnight together.', y => `Happy New Year ${y}! Be the first to wish her.`], 'sp-valentine': ['Book dinner early, because places fill up fast.', () => "Happy Valentine's Day! Tell her why you love her."],
  'sp-520': ['5-2-0 sounds like "I love you" in Mandarin.', () => 'Happy 520! Send her a message at 5:20.'], 'sp-christmas': ['Write her card before you wrap the gift.', () => 'Merry Christmas! Make it a warm one.'] };
function festive() { // the countdown to the next special day
  return C.countdowns(d, today()).map(x => { const now = x.date === today(), t = C.clockTo(x.date), [plan, hi] = FEST[x.id];
    return `<section class="fest ${x.id}"><div class="top"><i>${x.emoji}</i><div><h3>${esc(x.name)}${now ? ' is today' : ''}</h3><p>${now ? hi(x.date.slice(0, 4)) : `${when(x.date)}, ${fmt(x.date, { weekday: 'long', day: 'numeric', month: 'long' })}`}</p></div></div>
    ${now ? '' : `<div class="clock" role="timer" aria-label="Time until ${esc(x.name)}" data-to="${x.date}">${['days', 'hours', 'min', 'sec'].map((u, i) => `<span><b>${i ? String(t[i]).padStart(2, '0') : t[i]}</b>${u}</span>`).join('')}</div><p>${plan}</p>`}
    ${x.gifts || x.ideas || x.bought ? `<div class="acts"><button data-gifts>${[x.ideas && plural(x.ideas, 'gift idea'), x.bought && `${x.bought} bought`].filter(Boolean).join(', ') || 'Plan a gift'}</button></div>` : ''}</section>` }).join('');
}
let ticking;
function startClock() { // counts down while Today is open
  clearInterval(ticking); const el = $('.clock'); if (!el) return; const b = el.querySelectorAll('b');
  ticking = setInterval(() => { if (!el.isConnected) return clearInterval(ticking); if (el.dataset.to <= today()) { clearInterval(ticking); return $('#sheet').open ? null : render() } C.clockTo(el.dataset.to).forEach((n, i) => { const t = i ? String(n).padStart(2, '0') : String(n); if (b[i].textContent !== t) b[i].textContent = t }) }, 250);
}
const V2 = {
  people() {
    if (!d.people.length) return `${seg()}<section class="gate"><h2>Who matters to her?</h2><p>Add her family, friends and pets, and see them around her as a 3D map. Next time she mentions someone, you will know who it is.</p><div class="acts"><button class="main" data-add="person">Add the first person</button></div></section>`;
    const groups = M.groupsOf(d.people), many = d.people.length > M.FOLD, via = p => d.people.find(x => x.id === p.via)?.name;
    return `${seg()}<section><div class="head"><h2>Her people</h2><button data-add="circle">New group</button><button class="main" data-add="person">Add</button></div>
    ${d.people.length > 5 ? `<div class="head find"><input id="who2" type="search" placeholder="Find someone" aria-label="Find someone" autocomplete="off"></div><div class="chips" id="found" hidden></div>` : ''}
    <div class="phases circles" id="circles"><button data-circle="" aria-pressed="true">Everyone</button>${groups.map(g => `<button data-circle="${esc(g.name)}" aria-pressed="false"><i class="g${g.colour}"></i>${esc(g.name)} ${g.count}</button>`).join('')}</div>
    <div class="stage" id="stage"><canvas id="map" role="img" aria-label="A 3D map of ${d.people.length === 1 ? '1 person' : `${d.people.length} people`} around ${esc(d.name)}. The same people are listed below."></canvas>
    <div class="mapbtns"><div class="turn">${[['-1 0', 'Turn left', '←'], ['1 0', 'Turn right', '→'], ['0 1', 'Tilt up', '↑'], ['0 -1', 'Tilt down', '↓']].map(([v, n, t]) => `<button data-push="${v}" aria-label="${n}">${t}</button>`).join('')}<button data-zoom="1.25" aria-label="Zoom out">−</button><button data-zoom=".8" aria-label="Zoom in">+</button></div>
    <div><button id="mapback" hidden>Back</button><button id="mapreset">Reset view</button><button id="full">Full screen</button></div></div><div id="pcard" aria-live="polite" hidden></div></div>
    <p class="small">Drag anywhere on the map or hold an arrow to turn, pinch or use + and − to zoom, and tap someone to fly to them. Reset view brings you back to the start. ${many ? 'Tap a planet to open that group. ' : ''}Hearts join couples, and dotted lines join people who know each other.</p>
    ${isDemo ? `<div class="acts"><button data-crowd>${d.people.some(p => p.id === 'z0') ? 'Remove the crowd' : 'Try it with 150 people'}</button></div>` : ''}</section>
    <section><h2>List</h2>${groups.map(g => `<details${many ? '' : ' open'}><summary><i class="g${g.colour}"></i>${esc(g.name)} <span>${g.count}</span></summary><div class="acts"><button data-edit="circle" data-id="${esc(g.name)}">Edit group</button></div><ul>${d.people.filter(p => p.group === g.name).map(p => row('person', p.id, p.name, '', [p.rel, p.via && via(p) && `Through ${via(p)}`, ...linksOf(p.id).map(l => sayLink(l, p.id)), p.born && `🎂 ${fmt(p.born)}`, p.note].filter(Boolean).join(' · '))).join('')}</ul></details>`).join('')}</section>`;
  },
  care() {
    const all = WHEN.filter(w => (kind === 'All' || kind === w) && d.care.some(x => x.when === w));
    return `${seg()}<section><div class="head"><h2>How to support her</h2><button class="main" data-add="care">Add</button></div><div class="chips">${['All', ...WHEN].map(k => `<button data-kind="${k}" aria-pressed="${k === kind}">${k}</button>`).join('')}</div>
    ${all.length ? '' : empty(d.care.length ? 'Nothing here yet.' : 'Ask her what helps on a hard day, and what makes it worse. Save it here for when you need it.')}</section>
    ${all.map(w => `<section><div class="top">${G.icon(CARE[w][0])}<h2>${whenShe(w)}</h2></div><ul>${['Helps', 'Avoid'].flatMap(k => d.care.filter(x => x.when === w && x.kind === k)).map(x => row('care', x.id, x.text, x.kind, '')).join('')}</ul></section>`).join('')}
    <section><p class="small">${d.cycleOn ? 'When you log how she feels, matching notes show on Today.' : 'With cycle tracking on, matching notes show on Today when you log how she feels.'} If she is often very low or not safe, encourage her to talk to someone she trusts or a doctor.</p></section>`;
  },
  orders() { return listView('orders', ORDER, x => `${x.place}: ${x.text}`, 'order', 'Save her bubble tea, coffee or usual dinner, so you can order without asking.', x => `<button class="had" data-copy="${esc(x.id)}">Copy</button>`, x => x.note) },
  ask() {
    const got = d.answers.filter(a => kind === 'All' || QUESTIONS.find(x => x.q === a.q)?.kind === kind), done = new Set(d.answers.map(a => a.q)), left = QUESTIONS.map((x, i) => [x, i]).filter(([x]) => (kind === 'All' || x.kind === kind) && !done.has(x.q));
    return `${seg()}<section><div class="head"><h2>Questions</h2><button class="main" data-add="own">Add your own</button></div><div class="chips">${['All', ...KINDS].map(k => `<button data-kind="${k}" aria-pressed="${k === kind}">${k}</button>`).join('')}</div></section>
    ${got.length ? `<section><h2>What she told you</h2><ul>${got.map(a => row('answer', a.id, a.q, '', [a.text || 'No answer written yet', fmt(a.date, { day: 'numeric', month: 'short', year: 'numeric' })].join(' · '))).join('')}</ul></section>` : ''}
    <section><h2>Still to ask</h2><ul>${left.map(([x, i]) => row('ask', String(i), x.q, '', '')).join('')}</ul>${left.length ? '' : empty('You have asked them all.')}<p class="small">Let it come up naturally. She can always say she would rather not answer.</p></section>`;
  },
  moments() {
    const l = [...d.moments].sort((a, b) => a.date < b.date ? 1 : -1);
    return `${seg()}<section><div class="head"><h2>Little moments</h2><button class="main" data-add="moment">Add</button></div><ul>${l.map(m => row('moment', m.id, m.text, '', fmt(m.date, { day: 'numeric', month: 'long', year: 'numeric' }))).join('')}</ul>${l.length ? '' : empty('One line about something sweet or funny. It comes back on Today a month, six months and a year later.')}</section>`;
  }
};
const LINKS = { Couple: ['Couple', '❤️ Together with'], Family: ['Family', 'Family of'], Friends: ['Friends', 'Friends with'], Work: ['Work or study together', 'Works or studies with'], Exes: ['Used to date', 'Used to date'], Other: ['Know each other', 'Knows'] };
const nameOf = id => d.people.find(x => x.id === id)?.name || '', linksOf = id => d.links.filter(l => l.a === id || l.b === id);
const sayLink = (l, from) => `${LINKS[l.kind][1]} ${nameOf(l.a === from ? l.b : l.a)}`;
function linkSheet(from, id) { // how two people know each other
  const it = d.links.find(l => l.id === id), others = d.people.filter(p => p.id !== from).sort((a, b) => a.name.localeCompare(b.name));
  if (!it && !others.length) return toast('Add another person first.');
  sheet(it ? `${nameOf(it.a)} and ${nameOf(it.b)}` : `Who does ${nameOf(from)} know?`, [...(it ? [] : [['to', 'Person', 'select', others.map(p => [p.id, `${p.name} (${p.group})`])]]), ['kind', 'How do they know each other?', 'select', LINK.map(k => [k, LINKS[k][0]])], ['note', 'Good to know', 'text']], it || { kind: 'Couple', note: '' },
    ({ to, kind, note }) => change('Saved', () => {
      const old = it ? it.id : d.links.find(l => [l.a, l.b].includes(from) && [l.a, l.b].includes(to))?.id;
      d.links = old ? d.links.map(l => l.id === old ? { ...l, kind, note } : l) : [...d.links, { id: uid(), a: from, b: to, kind, note }]; picked = from;
    }), it && (() => change('Connection removed', () => { d.links = d.links.filter(l => l.id !== it.id) })));
}
function circleSheet(name) { // name a group and tick who belongs in it
  const old = d.people.some(p => p.group === name) ? name : '', list = [...d.people].sort((a, b) => (b.group === old) - (a.group === old) || a.name.localeCompare(b.name));
  sheet(old ? 'Edit group' : 'New group', [['circle', 'Group name', 'text', 1, 24], ['h', 'Who is in it?', 'head'], ...list.map((p, i) => ['m' + i, `${esc(p.name)} <small>${esc(p.group)}</small>`, 'check'])], { circle: old, ...Object.fromEntries(list.map((p, i) => ['m' + i, !!old && p.group === old])) },
    v => change('Saved', () => { const to = v.circle.slice(0, 24).trim(), on = new Map(list.map((p, i) => [p.id, v['m' + i]])); d.people = d.people.map(p => on.get(p.id) ? { ...p, group: to } : old && p.group === old ? { ...p, group: 'Other' } : p); picked = 'g:' + to }), null,
    `<p class="small">For example University or Climbing gym. Each person is in one group${old ? ', and anyone you untick moves to Other' : ''}.</p>`, v => !v.circle.trim() ? { bad: 'Give the group a name.' } : !list.some((p, i) => v['m' + i]) ? { bad: 'Tick at least one person.' } : null);
}
function startMap() {
  map?.stop(); map = null; const c = $('#map'); if (!c) return;
  if (!d.people.some(p => p.id === picked || 'g:' + p.group === picked)) picked = '';
  map = M.start(c, d.people, d.links, d.name, { picked, intro: !mapSeen, calm: matchMedia('(prefers-reduced-motion:reduce)').matches, busy: () => $('#sheet').open, onPick: showPerson }); mapSeen = true;
}
function showPerson(id, group) { // the card, the group buttons and the Back button follow the map
  picked = id || (group ? 'g:' + group : ''); const el = $('#pcard'); if (!el || !d) return;
  const p = d.people.find(x => x.id === id); el.hidden = !p; $('#mapback').hidden = !picked;
  document.querySelectorAll('[data-circle]').forEach(b => { const on = b.dataset.circle === (group || ''); b.setAttribute('aria-pressed', on); if (on) { const r = b.parentElement; r.scrollLeft = b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2 } });
  if (!p) return; const next = p.born && C.nextDate({ date: p.born, yearly: true }, today());
  el.innerHTML = `<div><b>${esc(p.name)}</b><span>${esc([p.rel || p.group, nameOf(p.via) && `Through ${nameOf(p.via)}`].filter(Boolean).join(' · '))}</span>${next ? `<span>🎂 ${fmt(next)}, ${when(next).toLowerCase()}</span>` : ''}${p.note ? `<span>${esc(p.note)}</span>` : ''}</div>
  <div class="ties">${linksOf(id).map(l => `<button data-tie="${esc(l.id)}">${esc(sayLink(l, id))}${l.note ? `<small>${esc(l.note)}</small>` : ''}</button>`).join('')}<button data-connect="${esc(id)}">Connect</button><button data-edit="person" data-id="${esc(id)}">Edit</button></div>`;
}
app.addEventListener('pointerdown', e => { const b = e.target.closest('[data-push]'); if (b) map?.push(...b.dataset.push.split(' ').map(Number)) });
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => map?.push());
app.addEventListener('contextmenu', e => { if (e.target.closest('.mapbtns')) e.preventDefault() }); // holding an arrow should only turn
function fullMap(on) { const s = $('#stage'); if (!s) return; s.classList.toggle('full', on); document.body.classList.toggle('fixed', on); $('#full').textContent = on ? 'Close' : 'Full screen'; map?.go() }

/* ---- body measurements ---- */
const num = (v, n = 1) => String(+(+v).toFixed(n));
const badBorn = v => !v ? '' : v > today() || B.age(v, today()) > 110 ? 'Check her birthday.' : B.age(v, today()) < 13 ? 'Check the year she was born.' : '';
function profileSheet() { // the one place for facts that several pages share
  const was = d.born || d.dates.find(x => C.isHerBirthday(x, d.name))?.date || '';
  sheet('About her', [['name', 'Her name or nickname', 'text', 1, 40], ['born', 'Her birthday, with the year she was born', 'date'], ...(d.bodyOn ? [['height', 'Height (cm)', 'num'], ['expecting', 'Pregnant or breastfeeding', 'check']] : [])],
    { name: d.name, born: was, ...d.body }, ({ name, born, ...body }) => change('Saved', () => { d.name = name; d.born = born; if (d.bodyOn) d.body = body; d = C.upgrade(d) }), null,
    `<p class="small">Fill this in once. Your dates, reminders and wishlist use it${d.bodyOn ? ', and so do BMI, healthy weight and metabolic rate. The body sums are for women' : ''}.</p>`,
    v => !v.name ? { bad: 'Add her name or a nickname.' } : badBorn(v.born) ? { bad: badBorn(v.born) } : v.height && !(v.height >= 100 && v.height <= 230) || Number.isNaN(v.height) ? { bad: 'Height should be between 100 and 230 cm.' } : null);
}
const person = () => ({ ...d.body, born: d.born });
function aboutHer() {
  const next = d.born && C.nextDate({ date: d.born, yearly: true }, today()), line = (k, v, more = '') => `<li><b>${k}</b><strong>${v}</strong>${more ? `<span>${more}</span>` : ''}</li>`;
  return `<section class="about"><div class="head"><h2>About ${d.name === 'Her' ? 'her' : esc(d.name)}</h2><button data-profile>${d.born ? 'Edit' : 'Add birthday'}</button></div><ul class="stats">${line('🎂 Birthday', d.born ? fmt(d.born, { day: 'numeric', month: 'long', year: 'numeric' }) : 'Not added', d.born ? `${B.age(d.born, today())} years old. Next birthday ${when(next).toLowerCase()}` : 'Add it once and it also shows in Dates')}${d.bodyOn && d.body.height ? line('Height', `${num(d.body.height)} cm`) : ''}</ul></section>`;
}
function weighSheet(id) {
  const it = d.weighs.find(x => x.id === id), label = k => { const [, name, unit] = B.FIELDS.find(f => f[0] === k); return name + (unit ? ` (${unit})` : '') };
  const f = k => [k, label(k), 'num'];
  sheet(it ? 'Edit measurements' : 'Add measurements', [['h0', 'Fill in what you have. You can leave the rest empty and add it later.', 'say'], ['date', 'Date', 'date', 1], f('weight'), ['h1', 'From a smart scale (optional)', 'head'], ...['fat', 'visceral', 'muscle', 'bone', 'water', 'bmr', 'metAge', 'physique'].map(f), ['h2', 'Tape measure (optional)', 'head'], ...['waist', 'hip', 'neck'].map(f), ['note', 'Note', 'area']],
    it || { date: today() }, v => change(it ? 'Saved' : 'Added', () => { chartAt = -1; it ? Object.assign(d.weighs.find(x => x.id === id), v) : d.weighs.push({ ...v, id: uid() }) }),
    it && (() => change('Deleted', () => { chartAt = -1; d.weighs = d.weighs.filter(x => x.id !== id) })), '',
    v => {
      if (!v.date || v.date > today()) return { bad: 'Check the date.' };
      if (!B.FIELDS.some(([k]) => v[k] !== '')) return { bad: 'Fill in at least one measurement.' };
      for (const [k, name, unit, lo, hi] of B.FIELDS) if (v[k] !== '' && !(v[k] >= lo && v[k] <= hi)) return { bad: `${name} should be a number from ${lo} to ${hi}${unit ? ' ' + unit : ''}.` };
      if (v.weight && (v.muscle || 0) + (v.bone || 0) > v.weight) return { bad: 'Muscle and bone add up to more than her weight.' };
      if (d.weighs.some(x => x.date === v.date && x.id !== id)) return { bad: 'There is already an entry for this date. Tap Edit on it to add what is missing.' };
      const was = B.bigJump(d.weighs, { ...v, id }); return was && { odd: `That is a big change from ${num(was.weight)} kg on ${full(was.date)}. Is it right?` };
    });
}
function bmiBar(b) { // where her BMI sits; the healthy part is marked and labelled, not just coloured
  const x = v => 10 + (Math.min(35, Math.max(15, v)) - 15) / 20 * 300, [lo, hi] = B.BMI;
  return `<svg class="bmi" viewBox="0 0 320 62" role="img" aria-label="BMI ${num(b)}. The healthy range is 18.5 to 22.9"><rect class="t" x="10" y="26" width="300" height="10" rx="5"/><rect class="ok" x="${x(lo)}" y="26" width="${x(hi) - x(lo)}" height="10"/>
  <text x="${(x(lo) + x(hi)) / 2}" y="56">Healthy 18.5 to 22.9</text><circle cx="${x(b)}" cy="31" r="9"/><text class="v" x="${Math.min(290, Math.max(30, x(b)))}" y="15">${num(b)}</text></svg>`;
}
function trend() { // one measurement at a time; tap a point to read it
  const list = B.byDate(d.weighs), keys = B.FIELDS.filter(([k]) => list.filter(m => m[k]).length > 1);
  if (!keys.length) return '';
  if (!keys.some(([k]) => k === chartKey)) { chartKey = keys[0][0]; chartAt = -1 }
  const [, name, unit] = keys.find(([k]) => k === chartKey), pts = list.filter(m => m[chartKey]).slice(-12), vals = pts.map(m => m[chartKey]), mid = (Math.max(...vals) + Math.min(...vals)) / 2;
  const half = Math.max((Math.max(...vals) - Math.min(...vals)) / 2, mid * .03, .5) * 1.25, t0 = C.dayNum(pts[0].date), span = C.dayNum(pts.at(-1).date) - t0; // at least a few percent tall, so tiny changes stay small
  const X = m => 42 + (C.dayNum(m.date) - t0) / span * 262, Y = v => 80 - (v - mid) / half * 62, at = chartAt < 0 || chartAt >= pts.length ? pts.length - 1 : chartAt, p = pts[at], say = m => `${num(m[chartKey])}${unit === '%' ? '%' : unit ? ' ' + unit : ''}`;
  return `<section><h2>Over time</h2><div class="chips">${keys.map(([k, n]) => `<button data-chart="${k}" aria-pressed="${k === chartKey}">${n}</button>`).join('')}</div>
  <div class="plot"><p aria-live="polite"><b>${say(p)}</b> on ${fmt(p.date, { day: 'numeric', month: 'short', year: 'numeric' })}</p><svg viewBox="0 0 320 180" role="group" aria-label="${name} over time">
  ${[mid + half * .8, mid, mid - half * .8].map(v => `<path class="g" d="M42 ${Y(v)}H304"/><text class="y" x="36" y="${Y(v) + 4}">${num(v)}</text>`).join('')}
  <path class="ln" d="M${pts.map(m => `${X(m).toFixed(1)} ${Y(m[chartKey]).toFixed(1)}`).join('L')}"/>
  ${pts.map((m, i) => `<g class="pt${i === at ? ' on' : ''}" data-pt="${i}" tabindex="0" role="button" aria-label="${fmt(m.date)}: ${say(m)}"><circle class="hit" cx="${X(m)}" cy="${Y(m[chartKey])}" r="16"/><circle cx="${X(m)}" cy="${Y(m[chartKey])}" r="${i === at ? 7 : 4.5}"/></g>`).join('')}
  <text x="42" y="172">${fmt(pts[0].date)}</text><text class="end" x="304" y="172">${fmt(pts.at(-1).date)}</text></svg></div></section>`;
}
function bodyNow() { // what her cycle and recent log add to the tips, only while cycle tracking is on
  if (!d.cycleOn) return {};
  const t = today(), s = C.cycleStats(d.periods, t), latest = B.byDate(d.weighs).filter(x => x.weight).at(-1), logs = [t, C.addDays(t, -1)].map(x => d.logs[x] || {});
  return { period: !!C.periodOn(d.periods, t, s.length, t), soon: !!s.last && !s.unsure && s.day <= s.cycle && s.day > s.cycle - 7 && !!latest && C.diff(latest.date, t) <= 3,
    unwell: logs.some(l => ['tired', 'cramps', 'headache'].some(k => l[k])) };
}
function bodyView() {
  if (!d.bodyOn) return `${seg()}<section class="gate"><h2>Ask her first</h2><p>Weight and body measurements are personal, and can be a sensitive subject. Turn this on only if she wants it. She chooses what is recorded, and can ask you to show, change or delete it at any time.</p><div class="acts"><button class="main" id="bodyon">She wants this, turn it on</button></div></section>`;
  const p = person(), list = B.byDate(d.weighs), m = list.length ? B.latest(list) : null, was = list.filter(x => x.weight).at(-2);
  if (!p.height || !p.born) return `${seg()}<section class="gate"><h2>${p.born ? 'Add her height' : p.height ? 'Add her birthday' : 'Add her height and birthday'}</h2><p>${p.born ? 'Her birthday is already filled in, so height is the only thing left. ' : p.height ? 'Her height is already filled in. ' : ''}Both are needed for BMI and metabolic rate.</p><div class="acts"><button class="main" data-profile>${p.born ? 'Add height' : p.height ? 'Add birthday' : 'Add her details'}</button></div></section>`;
  const tools = `<div class="acts mid"><button class="main" data-weigh="">Add measurements</button><button data-profile>About her</button></div>`;
  if (!m) return `${seg()}<section class="hero"><strong class="count">No entries yet</strong><p>Add her weight, and anything else her scale shows.</p>${tools}</section>`;
  const rate = B.canRate(p, m.date), y = B.age(p.born, m.date), b = m.weight && B.bmi(m.weight, p.height), [lo, hi] = B.healthyKg(p.height), gone = was ? m.weight - was.weight : 0, old = k => m.on[k] < m.date ? `. From ${full(m.on[k])}` : ''; // say when a value is from an earlier entry
  const stat = (name, value, note = '') => `<li><b>${name}</b><strong>${value}</strong>${note ? `<span>${note}</span>` : ''}</li>`;
  const ranged = (k, name, unit = '') => { if (!m[k]) return ''; const r = rate && B.usual(k, m, p); return stat(name, num(m[k]) + unit, (r ? `${B.place(m[k], r)} (${r[0]} to ${r[1]}${unit})` : '') + old(k)) };
  const tape = (!m.fat || m.on.fat < m.on.waist) && m.waist && m.hip && m.neck ? B.tapeFat(p.height, m.waist, m.hip, m.neck) : NaN;
  const mus = list.filter(x => x.muscle).at(-1);
  const stats = [stat('Height', `${num(p.height)} cm`), rate ? stat('Healthy weight', `${lo} to ${hi} kg`, 'For her height, using the range for Asian adults') : '',
    ranged('fat', 'Body fat', '%'), tape > 5 && tape < 70 ? stat('Body fat, from tape', `About ${Math.round(tape)}%`, 'Very rough. It can be 8 points off or more') : '', ranged('visceral', 'Visceral fat rating'),
    m.muscle ? stat('Muscle mass', `${num(m.muscle)} kg`, (mus.weight ? `${Math.round(m.muscle / mus.weight * 100)}% of her weight` : '') + old('muscle')) : '', m.bone ? stat('Bone mass', `${num(m.bone, 2)} kg`, (rate && m.weight ? `Average for her weight is ${B.boneAverage(m.weight)} kg. Not a test of bone strength` : '') + old('bone')) : '', ranged('water', 'Body water', '%'),
    m.bmr ? stat('Metabolic rate', `${num(m.bmr, 0)} kcal a day`, 'From her scale, at complete rest' + old('bmr')) : rate && m.weight ? stat('Metabolic rate', `About ${B.restKcal(m.weight, p.height, y)} kcal a day`, 'Estimated, at complete rest. She needs more than this to live and move') : '',
    m.metAge ? stat('Metabolic age', num(m.metAge, 0), `She is ${y}. Each scale brand works this out differently${old('metAge')}`) : '', m.physique ? stat('Physique rating', `${num(m.physique, 0)} of 9`, `Tanita calls this "${B.RATING[Math.round(m.physique)].toLowerCase()}". It describes fat and muscle, not looks${old('physique')}`) : ''].join('');
  return `${seg()}<section class="hero"><strong class="count">${m.weight ? num(m.weight) + ' kg' : 'No weight yet'}</strong><p>${m.weight ? full(m.on.weight) : 'Add it when you can to see her BMI.'}${was ? `. ${Math.abs(gone) < .05 ? 'Same as' : `${num(Math.abs(gone))} kg ${gone > 0 ? 'more' : 'less'} than`} ${fmt(was.date)}` : ''}</p>${rate ? b ? `<h3>BMI</h3>${bmiBar(b)}` : '' : `<p>${p.expecting ? 'BMI and healthy ranges are hidden, because they don\'t apply during pregnancy or breastfeeding. Follow her doctor\'s or midwife\'s advice.' : 'BMI and healthy ranges are hidden, because these are only for adults.'}</p>`}${tools}</section>
  <section><h2>Latest results</h2><ul class="stats">${stats}</ul><p class="small">Home scales estimate everything except weight. Water, food and her cycle can shift the numbers, so look at the trend over weeks. Measure at the same time of day. Anything you skipped shows her last reading and its date.</p></section>
  ${trend()}${rate ? `<section><h2>What could help</h2>${B.ideas(list, p, bodyNow()).map(k => B.TIPS[k]).map(([t, x]) => `<div class="odd"><h3>${t}</h3><p>${x}</p></div>`).join('') || empty('Add a recent weight to see suggestions.')}<p class="small">General ideas, not medical advice. Offer to join in, and let her decide. If weight or food starts to cause worry, stop logging and talk to a doctor.</p></section>` : ''}
  <section><h2>All entries</h2><ul>${[...list].reverse().map(x => `<li><button class="row" data-weigh="${esc(x.id)}"><b>${x.weight ? num(x.weight) + ' kg' : 'Weight not added'}</b><span>${[fmt(x.date, { day: 'numeric', month: 'short', year: 'numeric' }), x.fat && `Fat ${num(x.fat)}%`, x.muscle && `Muscle ${num(x.muscle)} kg`, !x.weight && !x.fat && !x.muscle && B.FIELDS.filter(([k]) => x[k]).slice(0, 2).map(([k, n, u]) => `${n} ${num(x[k])}${u && ' ' + u}`).join(', '), x.note && esc(x.note)].filter(Boolean).join(' · ')}</span></button><button class="had" data-weigh="${esc(x.id)}" aria-label="Edit ${fmt(x.date)}">Edit</button></li>`).join('')}</ul></section>`;
}

/* ---- views ---- */
const upcoming = () => datesNow().map(x => ({ ...x, next: C.nextDate(x, today()) })).sort((a, b) => a.next < b.next ? -1 : 1);
const when = iso => { const n = C.diff(today(), iso); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 0 ? `In ${n} days` : `${plural(-n, 'day')} ago` };
const row = (type, id, title, tag, note, side = '') => `<li><button class="row" data-edit="${type}" data-id="${esc(id)}"><b>${esc(title)}</b>${tag ? `<i class="tag t-${esc(tag.split(' ')[0].toLowerCase())}">${esc(tag)}</i>` : ''}${note ? `<span>${esc(note)}</span>` : ''}</button>${side}</li>`;
const dateRow = (x, long) => row(x.special ? 'special' : x.id === 'born' ? 'born' : x.person ? 'person' : x.hers ? 'event' : 'date', x.person || x.id, C.isBirthday(x) ? `🎂 ${x.name}` : x.special ? `${x.emoji} ${x.name}` : x.name, '', `${when(x.next)}, ${fmt(x.next, long ? { day: 'numeric', month: 'short', year: 'numeric' } : undefined)}${x.id === 'born' ? `. Turning ${B.age(x.date, x.next)}` : ''}${long && x.hers && (x.how || x.note) ? ` · ${x.how || x.note}` : ''}`);
const wishRow = w => {
  const k = WISH[w.type], on = w.on === 'since' ? (d.since ? 'your anniversary' : '') : datesNow().find(x => x.id === w.on)?.name, gift = w.type === 'Gift', next = k.steps[+w.step + 1];
  const note = [gift && w.detail, gift && w.price, on && `For ${on}`, w.said && `Mentioned ${full(w.said)}`, w.note].filter(Boolean).join(' · ');
  return `<li class="wish">${G.icon(k.icon)}${row('wish', w.id, w.text, k.steps[w.step], note, next ? `<button class="had" data-step="${esc(w.id)}" aria-label="Mark ${esc(w.text)} as ${next.toLowerCase()}">${next}?</button>` : '').slice(4)}`;
};
const empty = t => `<p class="empty">${t}</p>`;

function fertText(s) {
  if (!d.fertileOn || !s.last) return '';
  const t = today(), w = C.fertile(s, t).find(x => x.to >= t);
  return !w ? '' : w.from <= t ? `Higher chance of pregnancy now, until about ${fmt(w.to)}.` : `Higher chance of pregnancy around ${fmt(w.from)} to ${fmt(w.to)}.`;
}
const span = s => Math.max(s.cycle, s.day); // days to draw, longer when a period is late
function orb(s) { // ring of hearts with today's headline in the middle
  const on = C.phaseOf(s.day, s) === 'period', left = C.diff(today(), s.next);
  const [a, b] = on ? ['Period', `Day ${s.day}`] : left > 0 ? ['Period in about', plural(left, 'day')] : left === 0 ? ['Period expected', 'Today'] : ['Later than estimated', plural(-left, 'day')];
  return `<div class="orb">${G.ring(s, span(s))}<div><span>${a}</span><strong>${b}</strong><button data-day="${today()}">${on ? 'Log today' : 'Add period'}</button></div></div>`;
}
function cycleTop(s) {
  const N = span(s), day = n => C.addDays(s.last.s, n - 1);
  return `<section class="cyc">${orb(s)}<div class="strip" id="strip" tabindex="0" aria-label="Days in this cycle"><div class="track"><div class="sdays">${Array.from({ length: N }, (_, i) => `<button class="sd${i + 1 === s.day ? ' now' : ''}" data-pick="${i + 1}" aria-label="${fmt(day(i + 1), { weekday: 'long', day: 'numeric', month: 'long' })}, cycle day ${i + 1}"><span>${fmt(day(i + 1), { weekday: 'short' })}</span>${+day(i + 1).slice(8)}</button>`).join('')}</div>${G.waves(s, N)}</div></div>
  <div class="phases">${Object.entries(G.PHASES).map(([k, p]) => `<button class="b-${k}" data-phase="${k}">${p[0]}</button>`).join('')}</div>
  <div id="about" aria-live="polite"></div></section>`;
}
const labelOf = id => d.customs.find(x => x.id === id)?.label || G.GROUPS.flatMap(g => g[1]).find(x => x[0] === id)?.[1];
const LEVEL = ['', 'Light', 'Medium', 'Strong'];
const feel = p => `<dl class="feel"><dt>Mood</dt><dd>${p[2]}</dd><dt>Body</dt><dd>${p[3]}</dd><dt>For you</dt><dd>${p[4]}</dd></dl>`;
const pct = c => c * 100 < 4.5 ? '<5%' : `${Math.round(c * 100)}%`;
function howSheet() { // where the numbers come from, with her own dates filled in
  const s = C.cycleStats(d.periods, today()), all = Array.from({ length: s.cycle }, (_, i) => C.chance(i + 1, s)), top = Math.max(...all);
  sheet('How the percentage is worked out', [], {}, () => {}, null, `<p>It uses a published study and the period dates you log. It is a rough estimate, not a measurement.</p>
  <h3>1. The study</h3><p>Researchers followed women who were trying to get pregnant. The chance depended on how close to ovulation the couple had sex:</p>
  <ul class="stats">${[5, 4, 3, 2, 1, 0].map(k => `<li><b>${k ? `${plural(k, 'day')} before ovulation` : 'Ovulation day'}</b><strong>${pct(C.onDay(k))}</strong></li>`).join('')}</ul>
  <p class="small">The study gives the first and last numbers, 10% and 33%. The ones between are evenly spaced by this app. Wilcox and others, New England Journal of Medicine, 1995.</p>
  <h3>2. Her dates</h3><p>${s.known ? `From ${plural(s.known, 'logged cycle')}, hers last about ${s.cycle} days` : 'With no full cycle logged yet, the app assumes 28 days'}. That puts ovulation most likely around day ${s.cycle - 13}, but it is often days earlier or later.</p>
  <h3>3. The average</h3><p>Dates can't show the real ovulation day, so the app averages over all the days it could be. That is why each day has its own number, and why none reaches 33%. Her highest is day ${all.indexOf(top) + 1}, at about ${pct(top)}.</p>
  <p class="small">It doesn't know about age, health or birth control. A day marked under 5% can still lead to pregnancy.</p>`);
}
function chanceCard(n, s) { // only when she has agreed to fertile days
  if (!d.fertileOn) return '';
  if (n > s.cycle) return `<div class="chance"><h3>Chance of pregnancy</h3><p>Her period is later than estimated, so dates can't show this. If pregnancy is possible, take a test.</p></div>`;
  if (s.unsure) return `<div class="chance"><h3>Chance of pregnancy</h3><p>Her logged cycles are too irregular to give a percentage. Treat every day as possible.</p></div>`;
  const c = pct(C.chance(n, s));
  return `<div class="chance"><h3>Chance of pregnancy</h3><strong>${c === '<5%' ? 'Under 5%' : `About ${c}`}</strong><p>${c === '<5%' ? 'Low, but never zero. ' : ''}From having unprotected sex once on this day.</p><p class="small">An estimate from dates alone. It can be higher if she ovulates earlier or later than expected. Don't use this as birth control.</p><div class="acts"><button data-how>How is this worked out?</button></div></div>`;
}
function feelSheet() {
  sheet('How she may feel', [], {}, () => {}, null, `<p>Common patterns, not rules. Some people feel all of these and some feel none, so ask her.</p>${[...Object.values(G.PHASES), G.PMS].map(p => `<h3>${p[0]}</h3><p>${p[1]}</p>${feel(p)}`).join('')}`);
}
function about(n, s) { // the words under the wave, for the chosen day
  const iso = C.addDays(s.last.s, n - 1), ph = C.phaseOf(n, s), p = ph === 'luteal' && n > s.cycle - 7 ? G.PMS : G.PHASES[ph], log = d.logs[iso] || {}, before = C.patterns(d.periods, d.logs, s.last, n).filter(x => labelOf(x.id)).slice(0, 4);
  return `<h2>Cycle day ${n}</h2><p>${p[1]}</p>${feel(p)}${chanceCard(n, s)}
  ${Object.keys(log).length || d.notes[iso] ? `<h3>${iso === today() ? 'Today' : 'That day'}</h3><div class="pills">${Object.entries(log).filter(([k]) => labelOf(k)).map(([k, v]) => `<span>${G.icon(k)}${esc(labelOf(k))}, ${LEVEL[v].toLowerCase()}</span>`).join('')}</div>${d.notes[iso] ? `<p>${esc(d.notes[iso])}</p>` : ''}` : ''}
  ${before.length ? `<h3>Around this day in past cycles</h3><div class="pills">${before.map(x => `<span>${G.icon(x.id)}${esc(labelOf(x.id))}${x.times > 1 ? `, ${x.times} times` : ''}</span>`).join('')}</div>` : ''}
  <div class="acts mid">${iso <= today() ? `<button class="main" data-day="${iso}">Log ${iso === today() ? 'today' : 'this day'}</button>` : ''}<button data-feels>Feelings in every phase</button><button data-hormones>About these waves</button></div><p class="small">A typical pattern, not a measurement. Everyone is different.</p>`;
}
function goTo(n, scroll) { // choose a day: the ring, the strip, the phase and the words all follow
  const s = C.cycleStats(d.periods, today()), N = span(s); n = Math.min(N, Math.max(1, n));
  if (scroll) $('#strip').scrollTo({ left: (n - 1) * G.STEP, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  if (n === sel && $('#about').innerHTML) return;
  sel = n; const [x, y] = G.spot(n, N), ph = C.phaseOf(n, s);
  $('#picked').setAttribute('cx', x); $('#picked').setAttribute('cy', y);
  app.querySelectorAll('.sd').forEach(b => b.setAttribute('aria-pressed', +b.dataset.pick === n));
  app.querySelectorAll('[data-phase]').forEach(b => b.setAttribute('aria-pressed', b.dataset.phase === ph));
  const chip = app.querySelector(`[data-phase=${ph}]`), bar = chip.parentElement; bar.scrollLeft = chip.offsetLeft - bar.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2;
  $('#about').innerHTML = about(n, s);
}
function startStrip() {
  const el = $('#strip'); if (!el) return;
  const s = C.cycleStats(d.periods, today()), n = Math.min(sel || s.day, span(s)); sel = 0;
  el.scrollLeft = (n - 1) * G.STEP; goTo(n);
  let wait; el.onscroll = () => { clearTimeout(wait); wait = setTimeout(() => d && el.isConnected && goTo(Math.round(el.scrollLeft / G.STEP) + 1), 60) };
  el.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); goTo(sel + k, true) } };
}
function hormoneSheet() {
  const s = C.cycleStats(d.periods, today());
  sheet('Four hormones, one cycle', [], {}, () => {}, null, `<p>These messengers rise and fall together each month. The waves show the usual pattern across her cycle length.</p>${G.HORMONES.map(([id, name, text]) => `<section class="horm h-${id}"><svg viewBox="0 0 320 90" role="img" aria-label="${name} across a typical cycle"><path class="f" d="${G.curve(id, s, 1, s.cycle, 320, 90)}L320 90L0 90z"/><path class="l" d="${G.curve(id, s, 1, s.cycle, 320, 90)}"/></svg><h3>${name}</h3><p>${text}</p></section>`).join('')}<p class="small">For learning only. Honey Jar can't measure hormones or give medical advice.</p>`);
}
function addSheet() {
  const el = sheet('Add something sweet', [], {}, () => {}, null, `<div class="adds">${[['food', 'Food', 'sweet'], ['thing', 'Detail', 'own'], ['wish', 'Wish', 'gift'], ['person', 'Person', 'people'], ['care', 'Support', 'hug'], ['order', 'Order', 'cup'], ['moment', 'Moment', 'moment'], ['event', 'Her big day', 'star'], ['date', 'Date', 'happy'], ...(d.cycleOn ? [['day', 'How she feels', 'calm']] : []), ...(d.bodyOn ? [['body', 'Body', 'energised']] : [])].map(([k, t, i]) => `<button type="button" data-new="${k}">${G.icon(i)}${t}</button>`).join('')}</div>`);
  el.querySelectorAll('[data-new]').forEach(b => b.onclick = () => { el.close(); b.dataset.new === 'day' ? daySheet(today()) : b.dataset.new === 'body' ? (enter('body'), d.body.height && d.born ? weighSheet() : profileSheet()) : edit[b.dataset.new]() });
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
function heart() { // fills with honey from one milestone to the next
  const t = today(), g = C.together(d.since, t), all = C.milestones(d.since, C.addMonths(t, 24)), now = all.filter(m => m.date === t);
  const next = all.find(m => m.date > t), prev = all.filter(m => m.date <= t).at(-1)?.date || d.since;
  const part = now.length ? 1 : C.diff(prev, t) / C.diff(prev, next.date), top = 212 - 178 * part;
  return `<svg class="ring heart" viewBox="0 0 240 226" role="img" aria-label="${plural(g.days, 'day')} together"><defs><clipPath id="hc"><path d="${HEART}"/></clipPath></defs>
  <path class="h0" d="${HEART}"/><path class="h1" clip-path="url(#hc)" d="M0 ${top}q30-10 60 0t60 0 60 0 60 0V226H0z"/><path class="h2" d="${HEART}"/>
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
    const up = [...upcoming().filter(x => x.next >= today()).map(x => [x.next, dateRow(x)]), ...ahead().slice(0, 2).map(m => [m.date, milestoneRow(m)])].sort((a, b) => a[0] < b[0] ? -1 : 1);
    const cyc = d.cycleOn && s.last && s.day <= 90, loves = d.foods.filter(f => f.kind === 'Loves').sort((a, b) => (a.had.at(-1) || '') < (b.had.at(-1) || '') ? -1 : 1)[0];
    const no = d.foods.filter(f => f.kind === 'Allergy'), open = d.wishes.filter(w => w.step === '0'), gift = open.find(w => w.type === 'Gift'), out = open.find(w => w.type !== 'Gift'), occ = C.giftFor(d, today());
    const fest = festive(), top = fest && C.countdowns(d, today())[0].date <= C.addDays(today(), 1); // first of all on the day and the day before
    return `${top ? fest : ''}<section class="hero">${d.since ? heart() : cyc ? orb(s) + `<p>${guess(s)}</p>` : n ? `<strong class="count">${when(n.next)}</strong><p>${C.isBirthday(n) ? '🎂 ' : n.special ? n.emoji + ' ' : ''}${esc(n.name)}, ${fmt(n.next)}</p>` : `<strong class="count">Start with one thing</strong><p>Add a food she loves or a date to remember.</p>`}${d.since ? '' : '<div class="acts mid"><button data-add="since">Count our days together</button></div>'}</section>
    ${top ? '' : fest}
    ${d.since && cyc ? `<section><h2>Cycle</h2><p class="empty">Day ${s.day} of about ${s.cycle}. ${guess(s)}</p></section>` : ''}
    ${no.length ? `<p class="warn"><b>Allergy:</b> ${no.map(f => esc(f.name)).join(', ')}</p>` : ''}
    ${occ ? `<button class="occ" data-gifts>${G.icon('gift')}<span><b>${C.isBirthday(occ) ? '🎂 ' : ''}${esc(occ.name)}: ${when(occ.date).toLowerCase()}</b>${occ.ideas + occ.bought ? [occ.ideas && `${plural(occ.ideas, 'gift idea')} saved`, occ.bought && `${plural(occ.bought, 'gift')} bought`].filter(Boolean).join(', ') : 'No gift ideas saved yet'}</span></button>` : ''}
    ${forToday()}
    ${!isDemo && d.name === 'Her' && !localStorage.getItem(NAMED) ? '<section class="odd"><h3>Make it hers</h3><p>Add her name and birthday if you like. They are locked with your passcode, like everything else here.</p><div class="acts"><button class="main" data-profile>Add</button><button data-unnamed>No thanks</button></div></section>' : ''}
    ${!isDemo && !head?.rec && !localStorage.getItem(LATER) ? '<section class="odd"><h3>In case you forget your passcode</h3><p>Set up a recovery code now. It can\'t be added after you forget.</p><div class="acts"><button class="main" data-setcode>Set it up</button><button data-later>Not now</button></div></section>' : ''}
    <section><h2>Coming up</h2><ul>${up.slice(0, 4).map(x => x[1]).join('')}</ul>${up.length ? '' : empty('No dates yet.')}</section>
    ${loves || gift || out ? `<section><h2>Ideas for you</h2><ul>${loves ? row('food', loves.id, `Get her ${loves.name}`, '', loves.had.length ? `Last had ${full(loves.had.at(-1))}. ${loves.note}` : loves.note) : ''}${gift ? row('wish', gift.id, `Gift: ${gift.text}`, '', [gift.detail, gift.note].filter(Boolean).join(' · ')) : ''}${out ? row('wish', out.id, `${out.type === 'Place' ? 'Take her to' : 'Do together'}: ${out.text}`, '', out.note) : ''}</ul></section>` : ''}
    <div class="acts"><button data-add="food">Add food</button><button data-add="thing">Add detail</button><button data-add="wish">Add wish</button><button data-add="date">Add date</button></div>`;
  },
  cycle() {
    if (!d.cycleOn) return `<section class="gate"><h2>Ask her first</h2><p>Cycle details are her health information. Turn this on once she knows about it and is happy for you to keep it here. She can ask you to show, change or delete it at any time.</p><div class="acts"><button class="main" id="cycon">She said yes, turn it on</button></div></section>`;
    const t = today(), s = C.cycleStats(d.periods, t), [y, m] = month.split('-').map(Number), first = month + '-01', wins = d.fertileOn ? C.fertile(s, t) : [], cakes = C.allDates(d).filter(C.isBirthday);
    const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const days = Array.from({ length: count }, (_, i) => {
      const iso = C.addDays(first, i), on = C.periodOn(d.periods, iso, s.length, t), est = !on && s.last && iso > t && iso >= s.next && iso < C.addDays(s.next, s.length), c = d.fertileOn ? C.chanceOn(iso, s, t) : null, p = c === null ? '' : pct(c), fer = !on && !est && (wins.some(w => w.from <= iso && iso <= w.to) || !!p && p !== '<5%'), cake = cakes.find(x => C.nextDate(x, iso) === iso), noted = d.notes[iso] || d.logs[iso];
      return `<button class="day${on ? ' on' : ''}${est ? ' est' : ''}${fer ? ' fer' : ''}${iso === t ? ' now' : ''}${p ? ' pc' : ''}" data-day="${iso}"${iso > t ? ' disabled' : ''} aria-label="${fmt(iso, { day: 'numeric', month: 'long' })}${on ? ', period' : ''}${est ? ', estimated period' : ''}${fer ? ', higher chance of pregnancy, estimated' : ''}${p ? `, ${p === '<5%' ? 'under 5%' : 'about ' + p} chance of pregnancy` : ''}${cake ? `, ${esc(cake.name)}` : ''}${noted ? ', has a log' : ''}">${i + 1}${p ? `<small>${esc(p)}</small>` : ''}${cake ? '<em>🎂</em>' : ''}${noted ? '<u></u>' : ''}</button>`;
    }).join('');
    const hist = [...d.periods].sort((a, b) => a.s < b.s ? 1 : -1);
    return `${s.last && s.day <= 90 ? cycleTop(s) : '<section class="acts"><button class="main" data-day="' + t + '">Log a period</button></section>'}<section><p class="lead">${guess(s)}${fertText(s) ? `<br>${fertText(s)}` : ''}</p><div class="mon"><button data-mon="-1" aria-label="Previous month">‹</button><h2>${fmt(first, { month: 'long', year: 'numeric' })}</h2><button data-mon="1" aria-label="Next month">›</button></div>
    <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}${'<span></span>'.repeat(lead)}${days}</div>
    <p class="small">Tap a day to log a period, how she felt or a note. Outlined days are estimates${s.known ? ` from ${plural(s.known, 'past cycle')}` : ' based on a typical 28 days'}. Never use them for contraception or medical decisions.</p>
    ${d.fertileOn ? `<p class="small"><i class="key"></i><b>Yellow days: higher chance of pregnancy.</b> ${s.unsure ? 'Her logged cycles are too irregular to show percentages.' : 'The small number is the chance from unprotected sex once on that day. Next cycle\'s numbers are less certain. The yellow area is wider on purpose.'} This is a rough guess from dates alone. Pregnancy is possible on any day, including unmarked days and during a period. To avoid pregnancy, use contraception. After unprotected sex, ask a pharmacist or doctor quickly, because emergency contraception works best early.</p>${s.last && !s.unsure ? '<div class="acts"><button data-how>How is this worked out?</button></div>' : ''}` : '<div class="acts"><button data-fer>Show chance of pregnancy</button></div>'}</section>
    <section><h2>History</h2><ul>${hist.map(p => `<li><button class="row" data-period="${esc(p.id)}"><b>${fmt(p.s, { day: 'numeric', month: 'short', year: 'numeric' })}</b><span>${p.e ? plural(C.diff(p.s, p.e) + 1, 'day') : 'End not logged'}</span></button><button class="had" data-period="${esc(p.id)}" aria-label="Edit period from ${fmt(p.s)}">Edit</button></li>`).join('')}</ul>${hist.length ? '' : empty('Nothing logged yet.')}${oddNote()}</section>`;
  },
  food() { return listView('foods', FOOD, x => x.name, 'food', 'What does she love to eat? Add the first one.',
    x => { const had = x.had.includes(today()); return ['Avoid', 'Allergy'].includes(x.kind) ? '' : `<button class="had" data-had="${esc(x.id)}" aria-pressed="${had}">${had ? 'Had today' : 'Ate today'}</button>` },
    x => [x.note, x.had.length ? `Last had ${full(x.had.at(-1))}` : ''].filter(Boolean).join(' · ')) },
  loves() { return seg() + aboutHer() + listView('things', THING, x => x.text, 'thing', 'Add something she mentioned, so you remember it later.', () => '', x => x.note) },
  body: bodyView, ...V2,
  wish() {
    const r = d.wishes.filter(w => (kind === 'All' || w.type === kind) && [w.text, w.detail, w.note].join(' ').toLowerCase().includes(q.toLowerCase())), open = r.filter(w => w.step !== '2'), done = r.filter(w => w.step === '2');
    return `${seg()}<section><div class="head">${search()}<button class="main" data-add="wish">Add</button></div>
    <div class="chips">${['All', ...Object.keys(WISH)].map(k => `<button data-kind="${k}" aria-pressed="${k === kind}">${WISH[k]?.many || k}</button>`).join('')}</div><ul id="list">${open.map(wishRow).join('')}</ul>${open.length ? '' : empty(!d.wishes.length ? 'When she says "I want that" or "let\'s go there", save it here.' : r.length ? 'Everything here is done.' : 'Nothing matches.')}</section>
    ${done.length ? `<section><h2>Made happen</h2><ul>${done.map(wishRow).join('')}</ul></section>` : ''}`;
  },
  dates() {
    const hers = upcoming().filter(x => x.hers), fest = upcoming().filter(x => x.special), all = upcoming().filter(x => !x.hers && !x.special), next = all.filter(x => x.next >= today()), past = all.filter(x => x.next < today()).reverse(), li = x => dateRow(x, true);
    return `<section><div class="head"><h2>Together</h2><button data-add="since">${d.since ? 'Change start' : 'Set start date'}</button></div>${d.since ? `<ul>${ahead().slice(0, 4).map(milestoneRow).join('')}</ul>` : empty('Set the day you got together to see 1 month, 100 days, 1 year and more.')}
    <div class="acts">${d.since ? '<button id="allm">All milestones to 100 years</button>' : ''}<button class="main" id="remind">Add reminders to my calendar</button></div><p class="small">Saves a file with your milestones for the next two years, your anniversary every year after that, and the dates below. That includes birthdays, special days and her big days, by name. Gift days also remind you a week before. It holds no cycle, food or wishlist details. Add it again after you change a date.</p></section>
    <section><div class="head"><h2>Dates</h2><button class="main" data-add="date">Add</button></div><ul>${next.map(li).join('')}</ul>${next.length ? '' : empty('Add a trip, a concert or anything to look forward to.')}${d.born ? '' : '<div class="acts"><button data-add="born">Add her birthday</button></div>'}</section>
    <section><div class="head"><h2>Special days</h2><button data-add="special">Choose</button></div><ul>${fest.map(li).join('')}</ul>${fest.length ? '' : empty('All switched off. Tap Choose to count down to Valentine\'s Day, 520, Christmas or New Year.')}</section>
    <section><div class="head"><h2>Her big days</h2><button data-add="event">Add</button></div><ul>${[...hers.filter(x => x.next >= today()), ...hers.filter(x => x.next < today()).reverse()].map(li).join('')}</ul>${hers.length ? '' : empty('Exams, interviews and trips, so you can wish her luck and ask how it went.')}</section>${past.length ? `<section><h2>Past</h2><ul>${past.map(li).join('')}</ul></section>` : ''}`;
  }
};
const seg = () => `<div class="seg">${HER.map(([k, t]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${t}</button>`).join('')}</div>`;
const search = () => `<input id="q" type="search" placeholder="Search" aria-label="Search" value="${esc(q)}">`;
function listView(list, kinds, name, type, none, side, note) {
  return `${type === 'thing' ? '' : seg()}<section><div class="head">${search()}<button class="main" data-add="${type}">Add</button></div>
  <div class="chips">${['All', ...kinds].map(k => `<button data-kind="${k}" aria-pressed="${k === kind}">${k}</button>`).join('')}</div><ul id="list">${rows()}</ul></section>`;
  function rows() {
    const r = d[list].filter(x => (kind === 'All' || x.kind === kind) && (name(x) + ' ' + x.note).toLowerCase().includes(q.toLowerCase()));
    return r.map(x => row(type, x.id, name(x), x.kind, note(x), side(x))).join('') || `<li>${empty(d[list].length ? 'Nothing matches.' : none)}</li>`;
  }
}
function render() {
  dates = null; if (!d) return;
  $('#title').textContent = d.name === 'Her' ? 'Honey Jar' : d.name; $('#sub').textContent = isDemo ? 'Made-up data, nothing is saved' : fmt(today(), { weekday: 'long', day: 'numeric', month: 'long' });
  document.querySelectorAll('nav [data-tab]').forEach(b => (b.dataset.tab === tab || b.dataset.tab === 'food' && HER.some(x => x[0] === tab)) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  app.innerHTML = V[tab]();
  document.body.classList.remove('fixed');
  const bar = $('.seg'), on = bar?.querySelector('[aria-pressed=true]'); if (on) bar.scrollLeft = on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
  if (tab !== 'people') { map?.stop(); map = null }
  if (tab === 'people') startMap();
  if (tab === 'cycle') startStrip();
  if (tab === 'today') startClock();
}

/* ---- change a logged period ---- */
const oddText = x => ({ long: `That makes it ${x.n} days long. Periods usually last 2 to 7 days.`, close: `That is only ${x.n} days between two periods starting. Usually it is 21 to 35. Spotting between periods is not a new period, so add it as a note instead.` })[x.kind];
const oddNow = (periods, id) => C.unusual(periods, id).map(oddText).filter(Boolean).join(' ');
function oddNote() { // under History, when recent entries are outside the usual range
  const list = C.unusual(d.periods).reverse(), s = C.cycleStats(d.periods, today());
  const lines = list.map(x => x.kind === 'long' ? `${full(x.s)}: lasted ${x.n} days (usually 2 to 7).` : `${full(x.s)}: started ${x.n} days after the one before (usually 21 to 35).`);
  if (s.last && s.day > 90) lines.unshift(`No period logged for ${s.day - 1} days.`);
  return lines.length ? `<div class="odd"><h3>Outside the usual range</h3>${lines.map(l => `<p>${l}</p>`).join('')}<p class="small">First check that nothing is missing or mistyped. If it is right, it can still be normal for her, but it is worth asking a doctor. Very heavy bleeding or severe pain needs help quickly.</p></div>` : '';
}
function periodSheet(id) {
  const p = d.periods.find(x => x.id === id), length = C.cycleStats(d.periods, today()).length;
  const el = sheet('Change this period', [['s', 'Started', 'date', 1], ['e', 'Ended (leave empty if not logged)', 'date']], { s: p.s, e: p.e || '' }, () => {},
    () => change('Period removed', () => { d.periods = d.periods.filter(x => x.id !== id) }));
  const [s, e] = ['s', 'e'].map(k => el.querySelector('#s-' + k)), err = document.createElement('p'); let agreed;
  for (const x of [s, e]) x.oninput = () => { agreed = null; err.textContent = ''; el.querySelector('.main').textContent = 'Save' };
  err.className = 'err'; err.setAttribute('role', 'alert'); el.querySelector('form > .acts:last-child').before(err); s.max = e.max = today();
  el.querySelector('form').noValidate = true; // our own messages say what is wrong
  el.querySelector('form').onsubmit = ev => {
    ev.preventDefault(); const bad = s.validity.badInput || e.validity.badInput ? 'Check the dates.' : C.periodError(d.periods, id, s.value, e.value, length, today());
    if (bad) return err.textContent = bad;
    const odd = oddNow(d.periods.map(x => x.id === id ? { ...x, s: s.value, e: e.value || null } : x), id), now = s.value + e.value, save = el.querySelector('.main');
    if (odd && agreed !== now) { agreed = now; err.textContent = odd; save.textContent = 'Save anyway'; return }
    el.close(); change('Period changed', () => { Object.assign(d.periods.find(x => x.id === id), { s: s.value, e: e.value || null }); sel = 0 });
  };
}

/* ---- day sheet ---- */
function daySheet(day) {
  const s = C.cycleStats(d.periods, today()), on = C.periodOn(d.periods, day, s.length, today()), end = C.canEnd(d.periods, day);
  let log = { ...d.logs[day] }, own = d.customs.map(x => ({ ...x }));
  const pick = (id, label) => `<button type="button" class="pick" data-log="${esc(id)}" aria-pressed="${!!log[id]}"><i>${G.icon(id)}</i>${log[id] ? `<em>${LEVEL[log[id]]}</em>` : ''}<span>${esc(label)}</span></button>`;
  const groups = () => G.GROUPS.map(([g, items]) => `<h3>${g}</h3><div class="picks">${[...items, ...own.filter(x => x.group === g).map(x => [x.id, x.label])].map(x => pick(...x)).join('')}<button type="button" class="pick" data-own="${g}"><i>+</i><span>Add your own</span></button></div>`).join('');
  const box = `<div class="acts">${on ? '' : '<button type="button" data-do="start">Period started</button>'}${end && end.e !== day ? '<button type="button" data-do="end">Period ended</button>' : ''}${on ? '<button type="button" id="dates">Change dates</button><button type="button" class="bad" data-do="del">Remove this period</button>' : ''}</div><p class="err" role="alert"></p>
  <p class="small">Tap once for light, again for medium, and again for strong.</p><div id="groups">${groups()}</div>
  <div class="head" id="ownrow" hidden><input id="own" maxlength="24" autocomplete="off" aria-label="Name" placeholder="Name it"><button type="button" id="ownadd">Add</button></div>`;
  const keep = note => { if (note) d.notes[day] = note; else delete d.notes[day]; if (Object.keys(log).length) d.logs[day] = log; else delete d.logs[day]; d.customs = own };
  const el = sheet(fmt(day, { weekday: 'long', day: 'numeric', month: 'long' }), [['note', 'Note (how she felt, what helped)', 'area']], { note: d.notes[day] }, v => change('Saved', () => keep(v.note)), null, box);
  const g = el.querySelector('#groups'), row = el.querySelector('#ownrow'), name = el.querySelector('#own'); let group;
  const draw = () => { const at = [...g.querySelectorAll('.picks')].map(x => x.scrollLeft); g.innerHTML = groups(); g.querySelectorAll('.picks').forEach((x, i) => x.scrollLeft = at[i]) };
  g.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.own) { group = b.dataset.own; row.hidden = false; name.placeholder = `New in ${group.toLowerCase()}`; return name.focus() }
    const id = b.dataset.log, v = ((log[id] || 0) + 1) % 4; if (v) log[id] = v; else delete log[id]; draw(); g.querySelector(`[data-log="${id}"]`).focus();
  };
  const addOwn = () => { const label = name.value.trim(); if (!label) return; const id = 'x' + uid(); own.push({ id, group, label }); log[id] = 1; name.value = ''; row.hidden = true; draw() };
  el.querySelector('#ownadd').onclick = addOwn; name.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addOwn() } };
  if (on) el.querySelector('#dates').onclick = () => { el.close(); periodSheet(on.id) };
  const act = { start: ['Start logged', () => { d.periods = C.startOn(d.periods, day, uid()) }],
    end: ['End logged', () => { d.periods = d.periods.map(p => p.id === end.id ? { ...p, e: day } : p) }],
    del: ['Period removed', () => { d.periods = d.periods.filter(p => p.id !== on.id) }] };
  el.querySelectorAll('[data-do]').forEach(b => b.onclick = () => {
    const v = el.querySelector('#s-note').value.trim(), [m, f] = act[b.dataset.do], after = b.dataset.do === 'start' ? C.startOn(d.periods, day, 'new') : b.dataset.do === 'end' ? d.periods.map(p => p.id === end.id ? { ...p, e: day } : p) : null;
    const odd = after && oddNow(after, b.dataset.do === 'end' ? end.id : after.find(p => p.s === day).id);
    if (odd && !b.dataset.sure) { el.querySelectorAll('[data-sure]').forEach(x => { delete x.dataset.sure; x.textContent = x.dataset.was }); b.dataset.sure = 1; b.dataset.was = b.textContent; b.textContent = 'Save anyway'; el.querySelector('.err').textContent = odd; return }
    el.close(); change(m, () => { f(); keep(v); sel = 0 }) });
}

/* ---- settings and backup ---- */
function settings() {
  const el = sheet('Settings', [['cycleOn', 'Cycle tracking (she knows and agrees)', 'check'], ['fertileOn', 'Show fertile days and chance of pregnancy (she agrees)', 'check'], ['bodyOn', 'Body measurements (she wants this)', 'check']], d,
    v => change('Saved', () => Object.assign(d, v)), null,
    `<div class="acts"><button type="button" data-s="about">Name, birthday and details</button><button type="button" data-s="lock">${document.documentElement.dataset.demo ? 'Reset the demo' : isDemo ? 'Leave the demo' : 'Lock now'}</button>${document.documentElement.dataset.demo ? '<button type="button" data-s="login">See the login page</button>' : ''}${isDemo ? '' : '<button type="button" data-s="backup">Save a backup</button><button type="button" data-s="restore">Restore a backup</button><button type="button" data-s="pass">Change passcode</button><button type="button" data-s="code">' + (head?.rec ? 'New recovery code' : 'Set up recovery code') + '</button><button type="button" class="bad" data-s="cyc">Delete cycle data</button><button type="button" class="bad" data-s="bod">Delete body data</button><button type="button" class="bad" data-s="wipe">Erase everything</button>'}</div>`);
  const go = { about: profileSheet, lock: () => queue.then(lock), login: () => lock('login'), backup, restore: pickBackup, pass: changePass, code: setCode,
    bod: () => change('Body data deleted', () => { const x = C.blank(''); d.body = x.body; d.weighs = []; d.bodyOn = false }),
    cyc: () => change('Cycle data deleted', () => { d.periods = []; d.notes = {}; d.logs = {}; d.customs = []; d.cycleOn = d.fertileOn = false }),
    wipe: eraseAll };
  el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { el.close(); go[b.dataset.s]() });
}
function confirmSheet(title, text, yes, fn) {
  const el = sheet(title, [], {}, () => {}, null, `<p>${esc(text)}</p><div class="acts"><button type="button" class="bad" data-yes>${yes}</button></div>`);
  el.querySelector('[data-yes]').onclick = () => { el.close(); fn() };
}
async function backup() {
  await queue;
  await share(new File([stored()], `honey-jar-${today()}.json`, { type: 'application/json' }), head?.rec ? 'Backup saved. It opens with your passcode or recovery code.' : 'Backup saved. It needs your passcode to open.');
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
    let text; if (i.files[0].size > 2e7) return toast('That file is too big to be a Honey Jar backup.'); try { text = await i.files[0].text(); C.readBox(text) } catch { return toast('That isn\'t a Honey Jar backup.') }
    const el = sheet('Restore a backup', [], {}, () => {}, null, `<p>${stored() ? 'This replaces what is on this phone now.' : 'Everything in the backup will be loaded onto this phone.'}</p><label for="bp">Passcode or recovery code for this backup</label><input id="bp" type="password" autocomplete="off"><p class="err" role="alert"></p><div class="acts"><button class="main" type="submit">Restore</button></div>`);
    el.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const typed = el.querySelector('#bp').value, b = el.querySelector('.main'); b.disabled = true;
      try {
        let got, code = ''; try { got = await C.unlock(text, typed) } catch { code = C.readCode(typed); if (!code) throw 0; got = await C.unlock(text, code, true) }
        const data = clean(got.data); await queue; localStorage.setItem(STORE, text); el.close();
        if (code) { lock(); return forgotView(code) } // opened with the code, so a new passcode is needed
        d = data; key = got.key; head = got.head; isDemo = false; enter(); toast('Backup restored');
      }
      catch { el.querySelector('.err').textContent = 'That didn\'t open. Check the passcode or code, or the file may be damaged. Nothing was changed.'; b.disabled = false }
    };
  };
  i.click();
}
function changePass() { // asks for the current one, so someone holding an unlocked phone can't lock the owner out
  const el = sheet('Change passcode', [], {}, () => {}, null, `${passField('n0', 'Current passcode', 'current-password', 1)}<label for="n1">New passcode</label>${passBox('8 or more characters', 'new-password', 8, 'n1')}<p class="err" role="alert"></p><div class="acts"><button class="main" type="submit">Change</button></div><p class="small">${head?.rec ? 'You will get a new recovery code too. ' : ''}Older backups still open with the passcode and code you had when you made them.</p>`);
  peek(el); el.querySelector('#n1').removeAttribute('aria-label');
  el.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const b = el.querySelector('.main'), err = el.querySelector('.err'), old = el.querySelector('#n0').value, a = el.querySelector('#n1').value, weak = weakPass(a);
    if (weak) return err.textContent = weak;
    if (a === old) return err.textContent = 'That is the same passcode. Choose a different one.';
    b.disabled = true; err.textContent = ''; showPass(el, false);
    try { await queue; await C.unlock(stored(), old) } catch { b.disabled = false; return err.textContent = `Your current passcode is not right.${head?.rec ? ' If you forgot it, lock the app and use your recovery code.' : ''}` }
    if (!d || !el.open) return; // locked or closed while checking
    if (head?.rec) { el.close(); return codeSheet(a, 'Save your new recovery code', 'Your new passcode starts working when you finish this step. Until then, the old passcode and code still work.', 'Passcode and recovery code changed') }
    const s = C.newSalt(), k = await C.makeKey(a, s); if (!d) return; head = s; key = k; el.close(); await save(); toast('Passcode changed');
  };
}

/* ---- events ---- */
$('#gear').onclick = settings;
$('#plus').onclick = addSheet;
$('nav').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { q = ''; kind = 'All'; enter(b.dataset.tab) } };
const readPoint = e => { const g = e.target.closest?.('[data-pt]'); if (!g || !d || g.classList.contains('on')) return; chartAt = +g.dataset.pt; render(); app.querySelector(`[data-pt="${chartAt}"]`).focus({ preventScroll: true }) };
app.onpointerover = e => { if (e.pointerType === 'mouse') readPoint(e) };
app.onfocusin = readPoint;
app.onclick = e => {
  readPoint(e);
  const b = e.target.closest('button'); if (!b || !d) return; const x = b.dataset;
  if (x.tab) { q = ''; kind = 'All'; picked = ''; mapSeen = false; enter(x.tab) }
  else if (x.zoom) map?.zoom(+x.zoom);
  else if (x.push) { if (!e.detail) { map?.push(...x.push.split(' ').map(Number)); setTimeout(() => map?.push(), 180) } } // keyboard and screen readers: one small turn
  else if (b.id === 'mapreset') map?.reset();
  else if ('circle' in x) map?.choose(x.circle ? 'g:' + x.circle : '');
  else if (b.id === 'mapback') map?.choose(picked && !picked.startsWith('g:') && $('[data-circle][aria-pressed=true]')?.dataset.circle ? 'g:' + $('[data-circle][aria-pressed=true]').dataset.circle : '');
  else if (x.find) { map?.choose(x.find); $('#found').hidden = true; $('#who2').value = ''; $('#stage').scrollIntoView({ block: 'center' }) }
  else if (x.tie) linkSheet(picked, x.tie);
  else if (x.connect) linkSheet(x.connect);
  else if ('crowd' in x) { picked = ''; mapSeen = false; change(d.people.some(p => p.id === 'z0') ? 'Crowd removed' : '150 made-up people added', () => { const has = d.people.some(p => p.id === 'z0'), c = C.crowd(150 - d.people.length); d.people = has ? d.people.filter(p => !/^z\d/.test(p.id)) : [...d.people, ...c.people]; d.links = has ? d.links.filter(l => !/^zl/.test(l.id)) : [...d.links, ...c.links] }) }
  else if (b.id === 'full') fullMap(!$('#stage').classList.contains('full'));
  else if ('skip' in x) { skip++; render() }
  else if (x.asked) change('Done', () => { d.dates.find(e => e.id === x.asked).asked = true });
  else if (x.copy) { const o = d.orders.find(o => o.id === x.copy); navigator.clipboard?.writeText(o.text).then(() => toast('Copied'), () => toast('Could not copy.')) }
  else if (x.pick) goTo(+x.pick, true);
  else if (x.phase) { const s = C.cycleStats(d.periods, today()); for (let n = 1; n <= span(s); n++) if (C.phaseOf(n, s) === x.phase) { goTo(n, true); break } }
  else if ('setcode' in x) setCode();
  else if ('unnamed' in x) { localStorage.setItem(NAMED, '1'); render() }
  else if ('later' in x) { localStorage.setItem(LATER, '1'); render() }
  else if ('how' in x) howSheet();
  else if ('feels' in x) feelSheet();
  else if ('hormones' in x) hormoneSheet();
  else if ('gifts' in x) { q = ''; kind = 'Gift'; enter('wish') }
  else if (x.step) { const w = d.wishes.find(w => w.id === x.step), to = String(+w.step + 1); change(`Moved to ${WISH[w.type].steps[to].toLowerCase()}`, () => { d.wishes.find(w => w.id === x.step).step = to }) }
  else if (x.edit) edit[x.edit](x.id);
  else if (x.add) edit[x.add]();
  else if ('profile' in x) profileSheet();
  else if ('weigh' in x) weighSheet(x.weigh);
  else if (x.chart) { chartKey = x.chart; chartAt = -1; render() }
  else if (x.period) periodSheet(x.period);
  else if (x.day) daySheet(x.day);
  else if ('fer' in x) confirmSheet('Show chance of pregnancy?', 'This marks the days when pregnancy is more likely and shows an estimated percentage for each day. Check that she is comfortable with it being here. It is only an estimate and can\'t be used to prevent pregnancy.', 'She agrees, show them', () => change('Chance of pregnancy is on', () => { d.fertileOn = true }));
  else if (x.kind) { kind = x.kind; render() }
  else if (x.mon) { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m - 1 + +x.mon, 1)).toISOString().slice(0, 7); render(); app.querySelector(`[data-mon="${x.mon}"]`).focus() }
  else if (x.had) change('Saved', () => { const f = d.foods.find(f => f.id === x.had), t = today(); f.had = f.had.includes(t) ? f.had.filter(h => h !== t) : [...f.had, t] });
  else if (b.id === 'allm') allMilestones();
  else if (b.id === 'remind') reminders();
  else if (b.id === 'bodyon') change('Body measurements are on', () => { d.bodyOn = true });
  else if (b.id === 'cycon') change('Cycle tracking is on', () => { d.cycleOn = true });
};
function countLeft(e) { // how much is used, such as 1,850 / 2,000: always on long boxes, and near the limit on short ones
  const x = e.target, max = x.maxLength; if (!(max >= 24) || x.id === 'rc') return;
  let c = x.nextElementSibling; const has = c?.classList.contains('count'), near = x.tagName === 'TEXTAREA' || x.value.length >= max * .8;
  if (!near) { if (has) c.remove(); return }
  if (!has) { c = document.createElement('p'); c.className = 'count'; x.after(c) }
  c.textContent = `${x.value.length.toLocaleString('en-US')} / ${max.toLocaleString('en-US')}${x.value.length >= max ? ', full' : ''}`; c.classList.toggle('max', x.value.length >= max);
}
document.addEventListener('input', countLeft); document.addEventListener('focusin', countLeft);
app.oninput = e => {
  if (e.target.id === 'who2') { // find someone without redrawing the map
    const t = e.target.value.trim().toLowerCase(), r = t ? d.people.filter(p => (p.name + ' ' + p.rel).toLowerCase().includes(t)).slice(0, 8) : [], el = $('#found'); el.hidden = !t;
    el.innerHTML = r.map(p => `<button data-find="${esc(p.id)}">${esc(p.name)}</button>`).join('') || empty('Nobody by that name.'); return;
  }
  if (e.target.id !== 'q') return; q = e.target.value; const p = e.target.selectionStart; render(); const i = $('#q'); i.focus(); i.setSelectionRange(p, p) };
document.addEventListener('visibilitychange', () => { // hide in the app switcher, lock after a minute away
  document.body.classList.toggle('veil', document.hidden);
  if (document.hidden) hiddenAt = Date.now(); else if (key && Date.now() - hiddenAt > ($('#sheet[open] [data-code]') ? 300000 : 60000)) queue.then(lock); else if (d) render();
});
lock();
window.onBack = () => { // Android back button: true means handled here
  if ($('#sheet').open) { $('#sheet').close(); return true }
  if ($('.stage.full')) { fullMap(false); return true }
  if (d && tab !== 'today') { enter(); return true }
  return false;
};
if ('serviceWorker' in navigator && !window.Native && !document.documentElement.dataset.demo) navigator.serviceWorker.register('sw.js').catch(() => {});
