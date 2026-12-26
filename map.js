// Her people as a slowly turning 3D map, drawn on a canvas. No libraries. The same people are listed below the map as plain rows.
export const COLOURS = { Family: '#ff8fa0', Friends: '#ffc46b', Pets: '#8fdcc0', Work: '#c9a6ff', Other: '#8fc7ff' };
const ORDER = Object.keys(COLOURS), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => 1 - (1 - t) ** 3;

// Where everyone sits. She is in the middle; people known through someone else grow outward from that person.
export function layout(people) {
  const ids = new Map(people.map(p => [p.id, p])), kids = new Map(), out = [{ id: '', x: 0, y: 0, z: 0, depth: 0, up: null }];
  const root = p => { const seen = new Set([p.id]); for (let at = p.via; at && ids.has(at); at = ids.get(at).via) { if (seen.has(at)) return false; seen.add(at) } return true };
  for (const p of people) { const up = p.via && ids.has(p.via) && root(p) ? p.via : ''; kids.set(up, [...(kids.get(up) || []), p]) }
  const first = [...(kids.get('') || [])].sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group)), n = first.length;
  const add = (p, at, depth, up) => { const node = { id: p.id, p, x: at[0], y: at[1], z: at[2], depth, up }; out.push(node); grow(node) };
  first.forEach((p, i) => {
    const a = 2 * Math.PI * (i + .5) / n, lift = [.2, .95, -.75, .5, -.3, -1.05][i % 6], r = 165 + (n > 8 ? i % 3 * 55 : 0);
    add(p, [Math.cos(a) * Math.cos(lift) * r, Math.sin(lift) * r, Math.sin(a) * Math.cos(lift) * r], 1, '');
  });
  function grow(node) {
    const list = kids.get(node.id) || [], len = Math.hypot(node.x, node.y, node.z), u = [node.x / len, node.y / len, node.z / len];
    const side = Math.hypot(u[2], u[0]) || 1, v = [u[2] / side, 0, -u[0] / side], w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    list.forEach((p, i) => {
      const a = 2 * Math.PI * i / list.length + node.depth, tilt = list.length === 1 ? 1 : 1.05, far = (node.depth === 1 ? 88 : 70) + Math.floor(i / 6) * 45;
      add(p, [0, 1, 2].map(k => [node.x, node.y, node.z][k] + far * (u[k] * Math.cos(tilt) + (v[k] * Math.cos(a) + w[k] * Math.sin(a)) * Math.sin(tilt))), node.depth + 1, node.id);
    });
  }
  return out;
}

const cam = { yaw: .5, pitch: -.22, zoom: 1, x: 0, y: 0, z: 0, near: 1 }; // kept between redraws, so saving a change does not jump
const stars = Array.from({ length: 130 }, (_, i) => { const y = 1 - 2 * (i + .5) / 130, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r, .4 + (i * 7 % 10) / 9] });

export function start(canvas, people, name, { onPick, picked = '', calm = false, intro = true }) {
  const pick0 = !!picked;
  const g = canvas.getContext('2d'), nodes = layout(people), by = new Map(nodes.map(n => [n.id, n])), reach = Math.max(170, ...nodes.map(n => Math.hypot(n.x, n.y, n.z)));
  let rise = pick0 ? .14 : 0, W = 0, H = 0, t0 = 0, last = 0, spin = 0, tilt = 0, raf = 0, pick = by.has(picked) ? picked : '', moved = 0, gap = 0, stopped = false; const held = new Map();
  if (intro) Object.assign(cam, { yaw: .5, pitch: -.22, zoom: 1, x: 0, y: 0, z: 0, near: 1 });
  const line = id => { const s = new Set(['']); for (let n = by.get(id); n && n.id; n = by.get(n.up)) s.add(n.id); return s };
  const fit = () => { const r = canvas.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; canvas.width = Math.round(W * k); canvas.height = Math.round(H * k); g.setTransform(k, 0, 0, k, 0, 0) };
  function frame(now) {
    raf = 0; if (stopped || !canvas.isConnected) return;
    if (!t0) { t0 = now; last = now } const dt = Math.min(50, now - last); last = now;
    if (canvas.clientWidth !== Math.round(W) || canvas.clientHeight !== Math.round(H)) fit();
    const p = calm || !intro ? 1 : clamp((now - t0) / 2800, 0, 1), aim = by.get(pick), k = calm ? 1 : 1 - Math.exp(-dt / 260);
    for (const a of ['x', 'y', 'z']) cam[a] += ((pick ? aim[a] * .8 : 0) - cam[a]) * k;
    rise += ((pick ? .14 : 0) - rise) * k;
    cam.near += ((pick ? .62 : 1) - cam.near) * k;
    if (!held.size && !calm) { cam.yaw += dt * (pick ? .00004 : .00013) + spin * dt; cam.pitch = clamp(cam.pitch + tilt * dt, -1.2, 1.2); spin *= .94; tilt *= .94 }
    draw(p, now);
    if (!calm) raf = requestAnimationFrame(frame);
  }
  const go = () => { if (!raf) raf = requestAnimationFrame(frame) };
  function draw(p, now) {
    const f = Math.min(W, H * .92) * 1.05, dist = reach * 2.05 * cam.zoom * cam.near + (1 - ease(p)) * reach * 5, yaw = cam.yaw - (1 - ease(p)) * 2.2;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const turn = (x, y, z) => { const a = x * cy - z * sy, b = x * sy + z * cy; return [a, y * cp - b * sp, y * sp + b * cp] };
    const see = (x, y, z) => { const q = turn(x - cam.x, y - cam.y, z - cam.z), d = q[2] + dist; return { x: W / 2 + q[0] * f / d, y: H * (.5 - rise) - q[1] * f / d, s: d > 20 ? f / d : 0, d } };
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#16040f'); sky.addColorStop(1, '#4a1735'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (const [x, y, z, c, a] of [[.8, .35, .6, '#ff4d8d', .3], [-.9, -.2, .5, '#a65fc4', .34], [.2, -.5, -.9, '#ff9a5c', .22], [-.3, .5, -.8, '#ff5f8f', .24]]) { // soft clouds of light, far behind everyone
      const q = turn(x, y, z); if (q[2] < .15) continue; const X = W / 2 + q[0] / q[2] * W * .5, Y = H / 2 - q[1] / q[2] * W * .5, R = Math.max(W, H) * .55, n = g.createRadialGradient(X, Y, 0, X, Y, R);
      n.addColorStop(0, c); n.addColorStop(1, c + '00'); g.globalAlpha = a * clamp((q[2] - .15) * 2, 0, 1); g.fillStyle = n; g.fillRect(0, 0, W, H);
    }
    for (const [x, y, z, b] of stars) { const q = turn(x, y, z); if (q[2] < .1) continue; g.globalAlpha = b * .7 * (calm ? 1 : .75 + .25 * Math.sin(now / 900 + x * 40)); g.fillStyle = '#ffe3c9'; g.beginPath(); g.arc(W / 2 + q[0] / q[2] * W * .6, H / 2 - q[1] / q[2] * W * .6, b * 1.3, 0, 7); g.fill() }
    const lit = pick ? line(pick) : null, spots = nodes.map((n, i) => ({ n, ...see(n.x, n.y, n.z), show: n.id ? ease(clamp(p * 2.4 - n.depth * .45 - i / nodes.length * .5, 0, 1)) : 1 })), at = new Map(spots.map(s => [s.n.id, s]));
    canvas.spots = spots.map(s => ({ id: s.n.id, x: s.x, y: s.y }));
    const fade = s => clamp(1.55 - s.d / (reach * 3.5 * Math.max(.6, cam.zoom)), .35, 1) * s.show * (!lit || lit.has(s.n.id) ? 1 : .28);
    for (const s of spots) { // threads of light
      const a = s.n.id && at.get(s.n.up); if (!a || !s.show || !s.s || !a.s) continue;
      const m = see((s.n.x + a.n.x) / 2, (s.n.y + a.n.y) / 2 + 22, (s.n.z + a.n.z) / 2), e = s.show, x = a.x + (s.x - a.x) * e, y = a.y + (s.y - a.y) * e, c = COLOURS[s.n.p.group] || COLOURS.Other;
      const l = g.createLinearGradient(a.x, a.y, x, y); l.addColorStop(0, a.n.id ? COLOURS[a.n.p.group] || c : '#ffd9a0'); l.addColorStop(1, c);
      g.globalAlpha = fade(s) * .22; g.strokeStyle = l; g.lineWidth = 7 * s.s; g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(m.x, m.y, x, y); g.stroke();
      g.globalAlpha = fade(s) * .85; g.lineWidth = Math.max(1, 1.8 * s.s); g.stroke();
      if (!calm && e > .95) { const u = (now / 3600 + s.n.x * .013 % 1 + 1) % 1, v = 1 - u; g.fillStyle = '#fff4e6'; g.globalAlpha = fade(s) * Math.sin(u * Math.PI); g.beginPath(); g.arc(v * v * a.x + 2 * v * u * m.x + u * u * x, v * v * a.y + 2 * v * u * m.y + u * u * y, 2.6 * s.s + .6, 0, 7); g.fill() }
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const s of [...spots].sort((a, b) => b.d - a.d)) {
      if (!s.s || !s.show) continue;
      const her = !s.n.id, c = her ? '#ff7a9c' : COLOURS[s.n.p.group] || COLOURS.Other, beat = her && !calm ? 1 + .05 * Math.sin(now / 420) : 1, r = clamp((her ? 40 : s.n.depth === 1 ? 27 : 21) * s.s, 6, 90) * s.show * beat;
      g.globalAlpha = fade(s);
      const glow = g.createRadialGradient(s.x, s.y, r * .5, s.x, s.y, r * 2.5); glow.addColorStop(0, c + '88'); glow.addColorStop(1, c + '00'); g.fillStyle = glow; g.beginPath(); g.arc(s.x, s.y, r * 2.5, 0, 7); g.fill();
      const ball = g.createRadialGradient(s.x - r * .35, s.y - r * .4, r * .1, s.x, s.y, r * 1.1); ball.addColorStop(0, '#fff6ec'); ball.addColorStop(.35, c); ball.addColorStop(1, '#7a2350'); g.fillStyle = ball; g.beginPath();
      if (her) { const q = r * 1.15; g.moveTo(s.x, s.y + q * .95); g.bezierCurveTo(s.x - q * 1.5, s.y - q * .1, s.x - q * .85, s.y - q * 1.25, s.x, s.y - q * .45); g.bezierCurveTo(s.x + q * .85, s.y - q * 1.25, s.x + q * 1.5, s.y - q * .1, s.x, s.y + q * .95) } else g.arc(s.x, s.y, r, 0, 7);
      g.fill(); if (s.n.id && s.n.id === pick) { g.strokeStyle = '#fff0e4'; g.lineWidth = 2.5; g.stroke() }
      if (!her && r > 9) { g.fillStyle = '#33091f'; g.font = `800 ${r}px Nunito,sans-serif`; g.fillText([...s.n.p.name][0].toUpperCase(), s.x, s.y + r * .05) }
      const text = her ? name : s.n.p.name, size = clamp((her ? 22 : 17) * s.s, 13, 26), short = [...text].length > 16 ? [...text].slice(0, 15).join('') + '…' : text;
      g.font = her ? `400 ${size}px Yeseva,Georgia,serif` : `700 ${size}px Nunito,sans-serif`; g.strokeStyle = '#1f0716'; g.lineWidth = 4; g.fillStyle = '#fff0e4'; const ty = s.y + r * (her ? 1.25 : 1) + size * .85; g.strokeText(short, s.x, ty); g.fillText(short, s.x, ty);
    }
    g.globalAlpha = 1;
  }
  const choose = id => { pick = id && by.has(id) ? id : ''; onPick(pick); go() };
  const spread = () => { const [a, b] = [...held.values()]; return Math.hypot(a.x - b.x, a.y - b.y) };
  canvas.onpointerdown = e => { held.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId) } catch { } if (held.size === 1) moved = 0; else { gap = spread(); moved = 99 } spin = tilt = 0 };
  canvas.onpointermove = e => {
    const h = held.get(e.pointerId); if (!h) return; const dx = e.clientX - h.x, dy = e.clientY - h.y; h.x = e.clientX; h.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (held.size > 1) { const now = spread(); zoom(gap / Math.max(20, now)); gap = now } else { cam.yaw += dx * .007; cam.pitch = clamp(cam.pitch - dy * .006, -1.2, 1.2); spin = dx * .0003; tilt = -dy * .0002 }
    go();
  };
  canvas.onpointerup = e => {
    if (!held.delete(e.pointerId) || moved > 8) return; const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const hit = (canvas.spots || []).filter(s => s.id).map(s => [Math.hypot(s.x - x, s.y - y), s.id]).sort((a, b) => a[0] - b[0])[0]; choose(hit && hit[0] < 34 ? hit[1] : '');
  };
  canvas.onpointercancel = e => held.delete(e.pointerId);
  function zoom(by) { cam.zoom = clamp(cam.zoom * by, .45, 2.2); go() }
  go(); document.fonts?.ready.then(() => { if (!stopped) go() });
  return { zoom, choose, go, stop: () => { stopped = true; cancelAnimationFrame(raf) } };
}
