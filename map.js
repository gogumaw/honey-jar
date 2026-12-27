// Her people as a turning 3D map on a canvas. No libraries. The same people are listed below the map as plain rows.
// To stay smooth with many people: groups fold into one planet until opened, balls and names are drawn once and reused as
// pictures, anything off screen is skipped, crowded names are hidden, and detail drops by itself on a slow phone.
const BASE = { Family: 0, Friends: 1, Pets: 2, Work: 3, Other: 4 };
export const COLOURS = ['#ff8fa0', '#ffc46b', '#8fdcc0', '#c9a6ff', '#8fc7ff', '#f3a6e8', '#a9e27a', '#7fd6e8', '#ff9f68', '#d8c48a'];
export const FOLD = 15; // with more people than this, only the chosen group is open
const HER = '#ff7a9c', clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => 1 - (1 - t) ** 3;
export function groupsOf(people) { // the usual groups first, then her own in the order they were made
  const names = [...new Set(people.map(p => p.group))].sort((a, b) => (BASE[a] ?? 9) - (BASE[b] ?? 9)); let own = 5;
  return names.map(name => ({ name, id: 'g:' + name, colour: name in BASE ? BASE[name] : own < 10 ? own++ : 5 + own++ % 5, count: people.filter(p => p.group === name).length }));
}

// One group's people around its own centre. Linked people pull together and everyone else pushes apart.
function cluster(list, pulls) {
  const n = list.length, R = n === 1 ? 62 : 50 + 25 * Math.sqrt(n), at = list.map((_, i) => { const y = n === 1 ? .3 : 1 - 2 * (i + .5) / n, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r * R, y * R, Math.sin(a) * r * R] });
  const no = new Map(list.map((p, i) => [p.id, i])), ties = pulls.map(([a, b, d]) => [no.get(a), no.get(b), d]).filter(([a, b]) => a !== undefined && b !== undefined), steps = n > 150 ? 24 : 70;
  for (let s = 0; s < steps; s++) {
    for (const [a, b, d] of ties) { const A = at[a], B = at[b], v = [0, 1, 2].map(k => B[k] - A[k]), l = Math.hypot(...v) || 1, f = (l - d) / l * .22; for (let k = 0; k < 3; k++) { A[k] += v[k] * f; B[k] -= v[k] * f } }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const x = at[j][0] - at[i][0], y = at[j][1] - at[i][1], z = at[j][2] - at[i][2], q = x * x + y * y + z * z; if (q > 2700) continue;
      const l = Math.sqrt(q) || 1, f = (52 - l) / l * .4; at[i][0] -= x * f; at[i][1] -= y * f; at[i][2] -= z * f; at[j][0] += x * f; at[j][1] += y * f; at[j][2] += z * f;
    }
    for (const v of at) { const l = Math.hypot(...v) || 1, f = 1 + (Math.max(R * .8, 48) / l - 1) * .1; for (let k = 0; k < 3; k++) v[k] *= f }
  }
  return { at, R: Math.max(...at.map(v => Math.hypot(...v))) };
}
let memo = { key: '', of: null };
// Where everything sits. `open` lists the group names that are unfolded.
export function layout(people, links = [], open = null) {
  const groups = groupsOf(people), by = new Map(people.map(p => [p.id, p])), key = JSON.stringify([people.map(p => [p.id, p.group, p.via]), links.map(l => [l.a, l.b, l.kind])]);
  if (memo.key !== key) { // the slow part, kept until people change
    const pulls = [...people.filter(p => by.has(p.via)).map(p => [p.id, p.via, 66]), ...links.map(l => [l.a, l.b, l.kind === 'Couple' ? 74 : 80])];
    memo = { key, of: new Map(groups.map(g => [g.name, cluster(people.filter(p => p.group === g.name), pulls)])) };
  }
  const is = g => !open || open.includes(g.name), size = g => is(g) ? memo.of.get(g.name).R + 26 : 46, m = groups.length, big = Math.max(46, ...groups.map(size)), nodes = [{ id: '', type: 'her', x: 0, y: 0, z: 0, r: 40, open: true }];
  const D = Math.max(big + 74, m > 1 ? big * 1.55 / (2 * Math.sin(Math.PI / Math.max(m, 3))) : 0);
  groups.forEach((g, i) => {
    const a = 2 * Math.PI * i / m + .4, lift = m < 3 ? [.25, -.3][i] : [.3, -.4, .6, -.15, -.7, .1][i % 6], hub = [Math.cos(a) * Math.cos(lift) * D, Math.sin(lift) * D, Math.sin(a) * Math.cos(lift) * D], c = memo.of.get(g.name);
    nodes.push({ id: g.id, type: 'group', g, x: hub[0], y: hub[1], z: hub[2], r: is(g) ? 9 : 24 + Math.min(16, Math.sqrt(g.count) * 2), open: is(g), size: size(g), up: '' });
    people.filter(p => p.group === g.name).forEach((p, k) => { const v = is(g) ? c.at[k] : [0, 0, 0], up = by.get(p.via); nodes.push({ id: p.id, type: 'person', p, g, x: hub[0] + v[0], y: hub[1] + v[1], z: hub[2] + v[2], r: up && up.group === p.group ? 20 : 24, open: is(g), up: up && up.group === p.group ? up.id : g.id }) });
  });
  return nodes;
}

const cam = { yaw: .5, pitch: -.2, zoom: 1, x: 0, y: 0, z: 0, dist: 0, rise: 0 }, seen = new Map(); // kept between redraws, so saving a change does not jump
const stars = Array.from({ length: 120 }, (_, i) => { const y = 1 - 2 * (i + .5) / 120, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r, .4 + (i * 7 % 10) / 9] });
const pics = new Map(); // finished drawings, reused every frame
function pic(key, w, h, paint) { let c = pics.get(key); if (!c) { if (pics.size > 900) pics.clear(); c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); pics.set(key, c) } return c }
const ball = (c, heart) => pic('b' + c + heart, 256, 256, g => {
  const glow = g.createRadialGradient(128, 128, 24, 128, 128, 128); glow.addColorStop(0, c + '66'); glow.addColorStop(1, c + '00'); g.fillStyle = glow; g.fillRect(0, 0, 256, 256);
  const b = g.createRadialGradient(110, 107, 5, 128, 128, 56); b.addColorStop(0, '#fff6ec'); b.addColorStop(.35, c); b.addColorStop(1, '#7a2350'); g.fillStyle = b; g.beginPath();
  if (heart) { g.moveTo(128, 184); g.bezierCurveTo(40, 122, 78, 54, 128, 102); g.bezierCurveTo(178, 54, 216, 122, 128, 184) } else g.arc(128, 128, 51, 0, 7); g.fill();
});
const letter = t => pic('l' + t, 96, 96, g => { g.font = '800 68px Nunito,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#33091f'; g.fillText(t, 48, 52) });
function label(text, her) {
  const t = [...text].length > 18 ? [...text].slice(0, 17).join('') + '…' : text, font = her ? '400 44px Yeseva,Georgia,serif' : '700 38px Nunito,sans-serif';
  if (!label.g) label.g = document.createElement('canvas').getContext('2d'); label.g.font = font; const w = Math.ceil(label.g.measureText(t).width) + 20;
  return pic((her ? 'H' : 't') + t, w, 60, g => { g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#1f0716'; g.strokeText(t, w / 2, 31); g.fillStyle = '#fff0e4'; g.fillText(t, w / 2, 31) });
}

export function start(canvas, people, links, name, { onPick, picked = '', calm = false, intro = true, busy = () => false }) {
  const g = canvas.getContext('2d'), groups = groupsOf(people), fold = people.length > FOLD; people = [...people]; links = [...links];
  let nodes = [], by = new Map(), ties = new Map(), pick = '', group = '', reach = 200, W = 0, H = 0, last = 0, born = 0, spin = 0, tilt = 0, raf = 0, moved = 0, gap = 0, stopped = false, shown = true, lazy = 0, touched = 0, slow = 0, fine = 2, face = null, home = false, hand = null; const held = new Map();
  for (const l of [...links, ...people.filter(p => p.via).map(p => ({ a: p.id, b: p.via }))]) for (const [a, b] of [[l.a, l.b], [l.b, l.a]]) ties.set(a, (ties.get(a) || new Set()).add(b));
  if (intro) { Object.assign(cam, { yaw: .5, pitch: -.2, zoom: 1, x: 0, y: 0, z: 0, dist: 0, rise: 0 }); seen.clear() }
  function place() { // fold and unfold, keeping where each one is now so it glides
    nodes = layout(people, links, fold ? [group] : null); by = new Map(nodes.map(n => [n.id, n])); reach = Math.max(170, ...nodes.filter(n => n.open || n.type === 'group').map(n => Math.hypot(n.x, n.y, n.z)));
    for (const n of nodes) { const s = seen.get(n.id) || { x: calm || !intro ? n.x : 0, y: calm || !intro ? n.y : 0, z: calm || !intro ? n.z : 0, show: 0 }; seen.set(n.id, s); n.s = s }
  }
  function select(id) {
    const n = by.get(id) || nodes[0]; pick = n.type === 'person' ? n.id : ''; group = n.type === 'person' ? (fold || group ? n.g.name : '') : n.type === 'group' ? n.g.name : ''; place(); face = null; home = false;
    const l = pick && links.find(l => (l.a === pick || l.b === pick) && by.get(l.a).open && by.get(l.b).open), o = l && by.get(l.a === pick ? l.b : l.a); // turn so the two stand side by side
    if (o) { n.mate = [(o.x - n.x) * .4, (o.y - n.y) * .4, (o.z - n.z) * .4]; face = Math.atan2(n.z - o.z, o.x - n.x); if (calm) { cam.yaw = face; face = null } }
  }
  place(); select(picked);
  const goal = () => { const n = by.get(pick || (group ? 'g:' + group : '')); return n.type === 'person' ? [n.mate && links.length ? { x: n.x + n.mate[0], y: n.y + n.mate[1], z: n.z + n.mate[2] } : n, 260, .27] : n.type === 'group' ? [n, n.size * 2.15, .08] : [n, reach * 2.35, .07] };
  function fit() { const r = canvas.getBoundingClientRect(), k = Math.min([1, 1.5, 2][fine], devicePixelRatio || 1); W = r.width; H = r.height; canvas.width = Math.round(W * k); canvas.height = Math.round(H * k); g.setTransform(k, 0, 0, k, 0, 0) }
  function frame(now) {
    raf = 0; if (stopped || !canvas.isConnected) return; if (!calm) raf = requestAnimationFrame(frame);
    if (!shown || busy()) { last = now; return }
    if (now - touched > 6000 && born && now - born > 6000 && (lazy ^= 1)) return; // half speed when nobody is touching it, to save battery
    if (!last) { last = born = now } const gone = now - last, dt = Math.min(60, gone); last = now;
    if (canvas.clientWidth !== Math.round(W) || canvas.clientHeight !== Math.round(H)) fit();
    const k = calm ? 1 : 1 - Math.exp(-dt / 330), [to, far, up] = goal();
    for (const n of nodes) { const s = n.s, want = n.type === 'person' && !n.open ? 0 : 1, wait = intro && !calm && now - born < 250 + (n.type === 'person' ? 500 : 0); if (wait && n.id) continue; s.x += (n.x - s.x) * k; s.y += (n.y - s.y) * k; s.z += (n.z - s.z) * k; s.show += (want - s.show) * k }
    for (const a of ['x', 'y', 'z']) cam[a] += (to[a] - cam[a]) * k;
    cam.dist = cam.dist ? cam.dist + (far - cam.dist) * k : intro && !calm ? far * 3.2 : far; cam.rise += (up - cam.rise) * k;
    if (face !== null && !held.size) { const left = Math.atan2(Math.sin(face - cam.yaw), Math.cos(face - cam.yaw)); cam.yaw += left * k; cam.pitch += ((home ? -.2 : -.12) - cam.pitch) * k; if (home) cam.zoom += (1 - cam.zoom) * k; if (Math.abs(left) < .02 && (!home || Math.abs(cam.zoom - 1) < .01)) { face = null; home = false } }
    else if (hand && !calm) { touched = now; cam.yaw += hand[0] * dt * .0016; cam.pitch = clamp(cam.pitch + hand[1] * dt * .0012, -1.2, 1.2) }
    else if (!held.size && !calm) { cam.yaw += dt * (pick ? .00004 : .00012) + spin * dt; cam.pitch = clamp(cam.pitch + tilt * dt, -1.2, 1.2); spin *= .94; tilt *= .94 }
    const t = performance.now(); draw(now); canvas.cost = performance.now() - t;
    if (now - born > 1500 && now - touched < 6000) { slow = gone > 27 ? slow + 1 : Math.max(0, slow - 1); if (slow > 45 && fine) { fine--; slow = 0; W = 0 } } // too slow for this phone: a little less detail
  }
  const go = () => { if (!raf) raf = requestAnimationFrame(frame) };
  function draw(now) {
    const f = Math.min(W, H * .92) * 1.05, dist = cam.dist * cam.zoom, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const turn = (x, y, z) => { const a = x * cy - z * sy, b = x * sy + z * cy; return [a, y * cp - b * sp, y * sp + b * cp] };
    const see = (x, y, z) => { const q = turn(x - cam.x, y - cam.y, z - cam.z), d = q[2] + dist, s = d > 30 ? f / d : 0; return { x: W / 2 + q[0] * s, y: H * (.5 - cam.rise) - q[1] * s, s, d } };
    g.globalAlpha = 1; g.drawImage(pic('sky', 4, 256, c => { const s = c.createLinearGradient(0, 0, 0, 256); s.addColorStop(0, '#16040f'); s.addColorStop(1, '#4a1735'); c.fillStyle = s; c.fillRect(0, 0, 4, 256) }), 0, 0, W, H);
    if (fine) for (const [x, y, z, c, a] of [[.8, .35, .6, '#ff4d8d', .3], [-.9, -.2, .5, '#a65fc4', .34], [.2, -.5, -.9, '#ff9a5c', .22], [-.3, .5, -.8, '#ff5f8f', .24]]) { // soft clouds of light
      const q = turn(x, y, z); if (q[2] < .15) continue; const R = Math.max(W, H) * .55; g.globalAlpha = a * clamp((q[2] - .15) * 2, 0, 1);
      g.drawImage(pic('n' + c, 128, 128, p => { const n = p.createRadialGradient(64, 64, 0, 64, 64, 64); n.addColorStop(0, c); n.addColorStop(1, c + '00'); p.fillStyle = n; p.fillRect(0, 0, 128, 128) }), W / 2 + q[0] / q[2] * W * .5 - R, H / 2 - q[1] / q[2] * W * .5 - R, R * 2, R * 2);
    }
    g.fillStyle = '#ffe3c9'; for (const [x, y, z, b] of stars) { const q = turn(x, y, z); if (q[2] < .1) continue; const X = W / 2 + q[0] / q[2] * W * .6, Y = H / 2 - q[1] / q[2] * W * .6; if (X < 0 || Y < 0 || X > W || Y > H) continue; g.globalAlpha = b * .7 * (calm ? 1 : .75 + .25 * Math.sin(now / 900 + x * 40)); g.fillRect(X, Y, b * 2, b * 2) }

    const near = pick ? ties.get(pick) || new Set() : null, at = new Map(), spots = [];
    for (const n of nodes) {
      if (n.s.show < .02) continue; const s = see(n.s.x, n.s.y, n.s.z); if (!s.s) continue; s.n = n; s.r = clamp(n.r * s.s, 3, 95) * n.s.show;
      const on = !n.id || (pick ? n.id === pick || near.has(n.id) || n.type === 'group' && n.g === by.get(pick).g : !group || n.g?.name === group); s.on = on;
      s.a = clamp(1.95 - s.d / dist, .32, 1) * n.s.show * (on ? 1 : n.type === 'group' && !n.open ? .6 : .22); at.set(n.id, s);
      if (s.x > -s.r * 3 && s.y > -s.r * 3 && s.x < W + s.r * 3 && s.y < H + s.r * 3) spots.push(s);
    }
    canvas.spots = spots.filter(s => s.n.type !== 'her' && s.n.s.show > .5 && !(s.n.type === 'group' && s.n.open && s.n.g.name === group)).map(s => ({ id: s.n.id, type: s.n.type, x: s.x, y: s.y, r: s.r })); canvas.drawn = spots.length;
    const hearts = [], lots = spots.length > 70, sway = (a, b, c, wide, dash, alpha, heart) => { // one thread between two places
      if (Math.max(a.x, b.x) < 0 || Math.min(a.x, b.x) > W || Math.max(a.y, b.y) < 0 || Math.min(a.y, b.y) > H) return;
      const l = Math.hypot(b.x - a.x, b.y - a.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - l * .1; g.strokeStyle = c; g.setLineDash(dash ? [2, 6] : []); g.lineCap = 'round'; g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(mx, my, b.x, b.y);
      if (!lots && fine && !dash) { g.globalAlpha = alpha * .2; g.lineWidth = wide * 4.5; g.stroke() } g.globalAlpha = alpha * .85; g.lineWidth = wide; g.stroke(); g.setLineDash([]);
      if (heart) { const r = clamp(13 * (a.s + b.s) / 2, 8, 22); hearts.push([Math.min(1, alpha * 1.3), (a.x + mx * 2 + b.x) / 4 - r * 1.6, (a.y + my * 2 + b.y) / 4 - r * 1.6, r * 3.2]) }
      else if (!calm && !lots && fine && !dash) { const u = (now / 3600 + l * .003) % 1, v = 1 - u; g.fillStyle = '#fff4e6'; g.globalAlpha = alpha * Math.sin(u * Math.PI); g.beginPath(); g.arc(v * v * a.x + 2 * v * u * mx + u * u * b.x, v * v * a.y + 2 * v * u * my + u * u * b.y, 2.4, 0, 7); g.fill() }
    };
    for (const s of at.values()) { const a = s.n.up === undefined ? null : at.get(s.n.up); if (a) sway(a, s, COLOURS[s.n.g.colour], clamp(1.7 * s.s, .8, 4), false, Math.min(s.a, a.on ? 1 : .4)) }
    const end = id => { const n = by.get(id), s = at.get(id); return n && (n.open && s ? s : at.get('g:' + n.g.name)) };
    if (!fold || pick || group) {
      for (const l of links) { const mine = l.a === pick || l.b === pick, a = end(l.a), b = end(l.b); if (!a || !b || a === b || lots && !mine && l.kind !== 'Couple') continue; if (a.n.type === 'group' && b.n.type === 'group') continue; sway(a, b, l.kind === 'Couple' ? '#ff6f98' : '#fff0e4', l.kind === 'Couple' ? 2.6 : mine ? 2.4 : 1.6, l.kind !== 'Couple', pick && !mine ? .2 : Math.max(.35, Math.min(a.a, b.a)), l.kind === 'Couple') }
      for (const n of nodes) if (n.type === 'person' && n.p.via && by.get(n.p.via) && by.get(n.p.via).g !== n.g && (!pick || n.id === pick || n.p.via === pick)) { const a = end(n.id), b = end(n.p.via); if (a && b && a !== b && !(a.n.type === 'group' && b.n.type === 'group')) sway(a, b, COLOURS[n.g.colour], 1.4, true, .6) }
    }
    spots.sort((a, b) => b.d - a.d);
    for (const s of spots) {
      const n = s.n, her = !n.id, c = her ? HER : COLOURS[n.g.colour], r = s.r * (her && !calm ? 1 + .05 * Math.sin(now / 420) : 1), z = r * 2.5; g.globalAlpha = s.a; g.drawImage(ball(c, her), s.x - z, s.y - z, z * 2, z * 2);
      if (n.id && n.id === pick) { g.strokeStyle = '#fff0e4'; g.lineWidth = 2.5; g.beginPath(); g.arc(s.x, s.y, r, 0, 7); g.stroke() }
      const t = n.type === 'group' && !n.open ? String(n.g.count) : n.type === 'person' ? [...n.p.name][0].toUpperCase() : ''; if (t && r > 8) g.drawImage(letter(t), s.x - r * .75, s.y - r * .75, r * 1.5, r * 1.5);
    }
    for (const [a, x, y, w] of hearts) { g.globalAlpha = a; g.drawImage(ball('#ff4d7d', true), x, y, w, w) }
    canvas.hearts = hearts.length; const taken = [], rank = s => !s.n.id || s.n.id === pick ? 0 : s.n.type === 'group' && !s.n.open ? 1 : s.on ? 2 : 3; let left = 40; // names: the important and near ones first, and never on top of each other
    for (const s of spots.map(s => [rank(s), s]).sort((a, b) => a[0] - b[0] || a[1].d - b[1].d).map(x => x[1])) {
      if (!left) break; const n = s.n, her = !n.id; if (n.type === 'group' && n.open && !group && !lots && n.g.count < 2) continue; const L = label(her ? name : n.type === 'group' ? n.g.name : n.p.name, her), h = clamp((her ? 34 : n.type === 'group' ? 30 : 27) * s.s, 19, 40), w = L.width * h / 60, x = s.x - w / 2, y = s.y + s.r * (her ? 1.25 : 1.05);
      if (rank(s) > 0 && spots.some(o => o.d < s.d && o.on && o.r > 12 && Math.abs(o.x - s.x) < o.r * .75 + w / 2 && Math.abs(o.y - y - h / 2) < o.r * .75 + h / 2)) continue; // not across someone nearer
      if (taken.some(q => x < q[2] && x + w > q[0] && y < q[3] && y + h > q[1])) continue; taken.push([x + 3, y + 3, x + w - 3, y + h - 3]); left--; g.globalAlpha = Math.max(s.a, s.on ? .5 : .25); g.drawImage(L, x, y, w, h);
    }
    g.globalAlpha = 1;
  }
  const poke = () => { touched = performance.now(); go() };
  const choose = id => { select(id); if (calm) draw(performance.now()); onPick(pick, group); poke() };
  const spread = () => { const [a, b] = [...held.values()]; return Math.hypot(a.x - b.x, a.y - b.y) };
  canvas.onpointerdown = e => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId) } catch { } if (held.size === 1) moved = 0; else { gap = spread(); moved = 99 } spin = tilt = 0; face = null; home = false; poke() };
  canvas.onpointermove = e => {
    const h = held.get(e.pointerId); if (!h) return; const dx = e.clientX - h.x, dy = e.clientY - h.y; h.x = e.clientX; h.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (held.size > 1) { const now = spread(); zoom(gap / Math.max(20, now)); gap = now } else { cam.yaw += dx * .007; cam.pitch = clamp(cam.pitch - dy * .006, -1.2, 1.2); spin = dx * .0003; tilt = -dy * .0002 }
    poke();
  };
  canvas.onpointerup = e => {
    if (!held.delete(e.pointerId) || moved > 8) return; const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const hit = (canvas.spots || []).map(s => [Math.hypot(s.x - x, s.y - y) - s.r, s.id]).filter(s => s[0] < 16).sort((a, b) => a[0] - b[0])[0]; choose(hit ? hit[1] : pick && group ? 'g:' + group : '');
  };
  canvas.onpointercancel = e => held.delete(e.pointerId);
  function zoom(n) { face = null; home = false; cam.zoom = clamp(cam.zoom * n, .4, 2.4); poke() }
  function push(x, y) { // arrow buttons: turns while held, then glides to a stop. push() lets go
    if (x === undefined) { if (hand) { spin = hand[0] * .0016; tilt = hand[1] * .0012; hand = null; poke() } return }
    face = null; home = false; spin = tilt = 0; if (calm) { cam.yaw += x * .35; cam.pitch = clamp(cam.pitch + y * .25, -1.2, 1.2) } else hand = [x, y]; poke();
  }
  function reset() { choose(''); if (calm) Object.assign(cam, { yaw: .5, pitch: -.2, zoom: 1 }); else { spin = tilt = 0; face = .5; home = true } poke() }
  const eye = 'IntersectionObserver' in window ? new IntersectionObserver(e => { shown = e.at(-1).isIntersecting; if (shown) go() }) : null; eye?.observe(canvas);
  go(); document.fonts?.ready.then(() => { if (!stopped) { for (const k of [...pics.keys()]) if ('ltH'.includes(k[0])) pics.delete(k); go() } }); onPick(pick, group);
  return { zoom, push, reset, choose, go, stop: () => { stopped = true; cancelAnimationFrame(raf); eye?.disconnect() } };
}
