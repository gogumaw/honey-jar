// Drawings only: icons, the ring of hearts, and the hormone waves. All made for Honey Jar.
import { hormone, phaseOf } from './core.js';
const I = {
  happy: '<circle cx="24" cy="24" r="9" fill="url(#gc)"/><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11.500 11.500l3.500 3.500M33 33l3.500 3.500M36.500 11.500L33 15M15 33l-3.500 3.500" stroke="url(#gc)"/>',
  energised: '<path d="M27 5L12 27h10l-3 16 17-24H26z" fill="url(#gc)"/>',
  calm: '<path d="M24 12c5 5 7 10 7 15s-3 8-7 10c-4-2-7-5-7-10s2-10 7-15z" fill="url(#ga)"/><path d="M6 20c7 0 13 5 18 17C13 38 7 31 6 20zM42 20c-7 0-13 5-18 17 11 1 17-6 18-17z" fill="url(#gb)"/>',
  tired: '<path d="M29 7a17 17 0 1 0 11 25A15 15 0 0 1 29 7z" fill="url(#gb)"/><path d="M32 13h8l-8 9h8" stroke="#ffd9a0" stroke-width="2.500"/>',
  anxious: '<path d="M24 24c0-4 6-4 6 1s-9 8-13 2 2-15 10-14 13 9 9 16-14 9-20 5" stroke="url(#ga)" stroke-width="3.500"/>',
  irritable: '<path d="M25 5c2 8 12 12 12 23a13 13 0 0 1-26 1c0-6 3-9 5-13 1 4 3 5 4 5 2-5 1-10 5-16z" fill="url(#ga)"/><path d="M24 26c3 4 6 6 6 10a6 6 0 0 1-12 0c0-4 4-6 6-10z" fill="#ffe1ac"/>',
  sad: '<path d="M15 25a8 8 0 0 1 1-16 11 11 0 0 1 20 3 7 7 0 0 1-1 13z" fill="url(#gb)"/><path d="M17 31l-2 6M25 31l-2 9M33 31l-2 6" stroke="#ffb3c4"/>',
  sweet: '<path d="M7 24L31 12c6 2 10 6 10 12z" fill="#ffd9a0"/><path d="M7 24h34v13H7z" fill="url(#ga)"/><path d="M7 30h34" stroke="#ffe8d6" stroke-width="2.500"/><circle cx="29" cy="11" r="4" fill="#ff4d6d"/>',
  chocolate: '<path d="M14 6h20v26H14z" fill="#8a4a35"/><path d="M24 6v20M14 15h20M14 24h20" stroke="#5e2c22" stroke-width="2"/><path d="M11 24l6 3 7-4 7 4 6-3v18H11z" fill="url(#ga)"/>',
  salty: '<path d="M14 22L11 8M20 22L19 6M27 22l1-16M33 22l4-13" stroke="#ffc46b" stroke-width="5"/><path d="M9 20c9 5 21 5 30 0l-4 22H13z" fill="url(#ga)"/>',
  carbs: '<path d="M7 25h34a17 14 0 0 1-34 0z" fill="url(#ga)"/><path d="M13 25V13M19 25V10M25 25V12" stroke="#ffd9a0"/><path d="M8 13l32-6M8 17l32-6" stroke="#c98bd9" stroke-width="2.500"/>',
  spicy: '<path d="M33 14c5 14-7 27-25 27 10-4 13-10 14-18 1-7 7-11 11-9z" fill="url(#ga)"/><path d="M31 15c0-5 2-7 6-9" stroke="#8ecf8a"/>',
  fruit: '<path d="M24 43C12 36 8 26 10 19c3-6 10-5 14-2 4-3 11-4 14 2 2 7-2 17-14 24z" fill="url(#ga)"/><path d="M24 17l-8-6M24 17l8-6M24 17V7" stroke="#8ecf8a"/><path d="M18 24v2M30 24v2M24 29v2" stroke="#ffe1ac"/>',
  cramps: '<path d="M8 15c6-7 10 7 16 0s10 7 16 0M8 25c6-7 10 7 16 0s10 7 16 0M8 35c6-7 10 7 16 0s10 7 16 0" stroke="url(#ga)" stroke-width="4"/>',
  headache: '<path d="M10 26a14 14 0 1 1 25 8v8H20v-6c-6-1-10-5-10-10z" fill="url(#gb)"/><path d="M26 13l-5 8h6l-4 8" stroke="#ffd27a" stroke-width="3"/>',
  sore: '<path d="M8 12c2 6 4 8 7 9M40 12c-2 6-4 8-7 9" stroke="#ffb3c4"/><path d="M24 24c-4-5-14-4-15 4-1 7 13 9 15 0zM24 24c4-5 14-4 15 4 1 7-13 9-15 0z" fill="url(#ga)"/>',
  bloated: '<path d="M24 6c9 0 14 6 14 14S31 36 24 36 10 28 10 20 15 6 24 6z" fill="url(#gb)"/><path d="M24 36l-3 4h6zM24 40c-3 2 2 3 0 5" stroke="#ffb3c4" stroke-width="2"/><path d="M17 17c0-3 2-5 5-6" stroke="#fff0e4" stroke-width="2.500"/>',
  backache: '<path d="M16 6c-5 10 5 14 0 36M32 6c5 10-5 14 0 36" stroke="url(#gb)" stroke-width="3.500"/><circle cx="24" cy="27" r="5" fill="#ff4d6d"/><path d="M24 17v1M24 36v1" stroke="#ffb3c4"/>',
  noappetite: '<path d="M7 24h34a17 15 0 0 1-34 0z" fill="url(#gb)"/><path d="M18 41h12" stroke="#ffb3c4"/><path d="M19 11l10 6M29 11l-10 6" stroke="#ffb3c4" stroke-width="2.500"/>',
  breakout: '<circle cx="24" cy="24" r="16" fill="url(#gc)"/><circle cx="16" cy="27" r="2.500" fill="#ff4d6d"/><circle cx="31" cy="29" r="2" fill="#ff4d6d"/><circle cx="29" cy="14" r="2" fill="#ff4d6d"/><path d="M19 20v1M28 20v1M21 32h6" stroke="#5e2036" stroke-width="2.500"/>',
  gift: '<path d="M9 21h30v21H9z" fill="url(#ga)"/><path d="M6 14h36v8H6z" fill="url(#gc)"/><path d="M24 14v28" stroke="#ffe8d6" stroke-width="4"/><path d="M24 13c-9 0-12-8-6-8 4 0 6 5 6 8zM24 13c9 0 12-8 6-8-4 0-6 5-6 8z" stroke="#ff7a9c"/>',
  place: '<path d="M24 44C13 31 9 25 9 18a15 15 0 0 1 30 0c0 7-4 13-15 26z" fill="url(#ga)"/><path d="M24 25c-4-3-6-5-6-8a3.500 3.500 0 0 1 6-2 3.500 3.500 0 0 1 6 2c0 3-2 5-6 8z" fill="#ffe8d6"/>',
  todo: '<path d="M24 5l5.500 12.500L43 19 33 28l3 14-12-7-12 7 3-14L5 19l13.500-1.500z" fill="url(#gc)"/>',
  people: '<path d="M24 25L10 38M24 25l15 11M24 22L36 9" stroke="#ffb3c4"/><circle cx="24" cy="24" r="9" fill="url(#ga)"/><circle cx="9" cy="38" r="5" fill="url(#gc)"/><circle cx="39" cy="37" r="5" fill="url(#gb)"/><circle cx="37" cy="9" r="5" fill="url(#gc)"/>',
  hug: '<path d="M24 23C17 18 14 14 14 11a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 3-3 7-10 12z" fill="url(#ga)"/><path d="M6 27c5-2 8 1 11 4h8c4 0 4 5 0 5h-7M25 33l11-6c4-2 7 2 4 5L27 42H15l-9-4" stroke="#ffd9a0"/>',
  cup: '<path d="M12 15h24l-3 28H15z" fill="url(#gc)"/><path d="M9 15h30M26 15l4-11" stroke="#ffd9a0"/><circle cx="20" cy="36" r="2" fill="#7a2350"/><circle cx="27" cy="37" r="2" fill="#7a2350"/><circle cx="23" cy="30" r="2" fill="#7a2350"/>',
  ask: '<path d="M7 9h34v24H25l-9 9v-9H7z" fill="url(#gb)"/><path d="M20 17c0-5 9-5 9 0 0 4-5 3-5 7M24 28v.500" stroke="#33091f"/>',
  moment: '<path d="M9 8h30v33H9z" fill="#fff0e4"/><path d="M13 12h22v19H13z" fill="url(#gb)"/><path d="M24 28c-5-4-7-6-7-9a3.500 3.500 0 0 1 7-1 3.500 3.500 0 0 1 7 1c0 3-2 5-7 9z" fill="url(#ga)"/>',
  star: '<path d="M24 6v10M24 32v10M6 24h10M32 24h10" stroke="#ffd9a0"/><path d="M24 13l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="url(#gc)"/>',
  own: '<path d="M24 40C12 32 8 26 8 19a8 8 0 0 1 16-3 8 8 0 0 1 16 3c0 7-4 13-16 21z" fill="url(#ga)"/>'
};
export const icon = id => `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true">${Object.hasOwn(I, id) ? I[id] : I.own}</svg>`;
export const GROUPS = [
  ['Feelings', [['happy', 'Happy'], ['energised', 'Energetic'], ['calm', 'Calm'], ['tired', 'Tired'], ['anxious', 'Anxious'], ['irritable', 'Irritable'], ['sad', 'Sad']]],
  ['Cravings', [['sweet', 'Sweet'], ['chocolate', 'Chocolate'], ['salty', 'Salty'], ['carbs', 'Carbs'], ['spicy', 'Spicy'], ['fruit', 'Fruit']]],
  ['Symptoms', [['cramps', 'Cramps'], ['headache', 'Headache'], ['sore', 'Tender breasts'], ['bloated', 'Bloated'], ['backache', 'Backache'], ['noappetite', 'Low appetite'], ['breakout', 'Breakout']]]];

// name, what is happening, mood, body, how to help
export const PHASES = {
  period: ['Period', 'The womb lining sheds and hormones are low.', 'Low energy, or more sensitive than usual. Some feel relieved as PMS fades.', 'Cramps, backache, headache and tiredness.', 'Offer a wrapped hot water bottle, a gentle walk or her comfort food. If the pain is severe or worse than usual, suggest seeing a doctor.'],
  follicular: ['Follicular', 'Estrogen rises as an egg gets ready.', 'Often more energetic, focused and cheerful.', 'Usually fewer symptoms, with energy building.', 'A nice time to plan a date or try somewhere new.'],
  ovulation: ['Ovulation', 'An egg is usually released around now.', 'Often energetic and sociable. Some notice a higher sex drive.', 'Some feel a short pain low on one side, or notice clear, stretchy discharge.', 'Plan something together if she is up for it. Pain that is severe or lasts over 3 days needs a doctor.'],
  luteal: ['Luteal', 'Progesterone rises, then falls before the next period.', 'Steady for some, slower and quieter for others.', 'Breasts may feel fuller, with some bloating.', 'Keep plans relaxed and her favourite snack nearby.']
};
export const PMS = ['Before her period', 'Hormones drop in the last week or so. Many people get PMS.', 'Mood swings, irritability, or feeling anxious or low.', 'Bloating, tender breasts, tiredness, poor sleep, cravings or breakouts.', 'Listen first, and never blame her mood on hormones. If it upsets her daily life most months, a doctor can help.'];
export const HORMONES = [
  ['estrogen', 'Estrogen', 'It rises in the first half of the cycle, peaks just before ovulation, then rises again more gently. It builds the womb lining and also affects bones, skin and mood.'],
  ['progesterone', 'Progesterone', 'It rises after ovulation and prepares the womb lining for a possible pregnancy. Without a pregnancy it drops, and a period starts.'],
  ['lh', 'LH', 'Luteinising hormone stays low, then surges shortly before ovulation and triggers the release of an egg. Ovulation test kits look for this surge.'],
  ['fsh', 'FSH', 'Follicle-stimulating hormone helps egg follicles grow early in the cycle, with a small peak around ovulation.']];

const HEART = 'M0 9C-5 5-10 1-10-4c0-3 2.400-5.400 5.400-5.400C-2.600-9.400-1-8.300 0-6.600 1-8.300 2.600-9.400 4.600-9.400c3 0 5.400 2.400 5.400 5.400C10 1 5 5 0 9z';
const at = (n, N) => { const a = (n - 1) / N * 2 * Math.PI; return [170 + 142 * Math.sin(a), 170 - 142 * Math.cos(a)] };
export const spot = (n, N) => at(n, N).map(x => +x.toFixed(1));
export function ring(s, N) { // one heart a day, coloured by phase; days still to come are dimmed
  const k = Math.min(1.15, 28 / N * 1.15), [x, y] = spot(s.day, N);
  return `<svg class="hearts" viewBox="0 0 340 340" role="img" aria-label="Day ${s.day} of a cycle of about ${s.cycle} days">
  <circle cx="${x}" cy="${y}" r="27" fill="url(#glow)"/><circle id="picked" cx="${x}" cy="${y}" r="17"/>
  ${Array.from({ length: N }, (_, i) => { const n = i + 1, [a, b] = spot(n, N); return `<path class="p-${phaseOf(n, s)}${n > s.day ? ' soon' : ''}" d="${HEART}" transform="translate(${a} ${b + 1}) scale(${(n === s.day ? 1.25 * k : k).toFixed(2)})"/>` }).join('')}</svg>`;
}
export const STEP = 52;
export function curve(id, s, from, to, w, h) { // svg path for one hormone between two cycle days
  const pts = []; for (let n = from; n <= to + 1e-9; n += .25) pts.push(`${((n - from) / (to - from) * w).toFixed(1)} ${(h - 4 - hormone(id, n, s) * (h - 12)).toFixed(1)}`);
  return 'M' + pts.join('L');
}
export function waves(s, N) {
  const w = N * STEP, h = 132, one = id => { const c = curve(id, s, .5, N + .5, w, h); return `<path class="f h-${id}" d="${c}L${w} ${h}L0 ${h}z"/><path class="l h-${id}" d="${c}"/>` };
  return `<svg class="waves" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${Array.from({ length: N }, (_, i) => `<path class="tick" d="M${i * STEP + STEP / 2} 0V${h}"/>`).join('')}${['progesterone', 'estrogen', 'fsh', 'lh'].map(one).join('')}</svg>`;
}
