import test from 'node:test';
import a from 'node:assert/strict';
import * as C from '../core.js';
test('passcode and code both open the data, and nothing else does', async () => {
  const code = C.newCode(), { key, head } = await C.protect('first pass', code), t = await C.seal({ x: 'secret' }, key, head);
  a.ok(!t.includes('secret') && !t.includes(code)); a.deepEqual((await C.unlock(t, 'first pass')).data, { x: 'secret' }); a.deepEqual((await C.unlock(t, code, true)).data, { x: 'secret' });
  await a.rejects(C.unlock(t, 'wrong pass')); await a.rejects(C.unlock(t, C.newCode(), true)); await a.rejects(C.unlock(t, code)); await a.rejects(C.unlock(t, 'first pass', true));
  const two = C.newCode(), n = await C.protect('second pass', two), u = await C.seal({ x: 'newer' }, n.key, n.head); // forgot once, then again
  await a.rejects(C.unlock(u, code, true)); await a.rejects(C.unlock(u, 'first pass')); a.equal((await C.unlock(u, two, true)).data.x, 'newer');
});
test('version 1 data still opens', async () => {
  const s = C.newSalt(), t = await C.seal({ x: 1 }, await C.makeKey('old pass', s), s), g = await C.unlock(t, 'old pass'); a.equal(g.data.x, 1); a.equal(g.head, s); await a.rejects(C.unlock(t, 'old pass', true));
});
test('codes are random, forgiving to type, and catch mistakes', () => {
  const set = new Set(Array.from({ length: 500 }, C.newCode)); a.equal(set.size, 500); let missed = 0, tried = 0;
  for (const c of set) { a.equal(C.readCode(c), c); a.equal(C.readCode(` ${c.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l')} `), c);
    const s = c.replaceAll('-', ''); for (let i = 0; i < 23; i++) { const bad = s.slice(0, i) + (s[i] === 'A' ? 'B' : 'A') + s.slice(i + 1); tried++; if (C.readCode(bad)) missed++ } }
  a.equal(missed, 0, `${missed} of ${tried}`); for (const x of ['', 'abc', 'mango lamp river']) a.equal(C.readCode(x), '');
});
