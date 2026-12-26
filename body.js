// Body measurements: pure sums and ranges, no page code. For adults who are not pregnant.
import { diff } from './core.js';
export const BMI = [18.5, 23, 27.5]; // Asian adult cut-offs used in Malaysia: healthy from 18.5 to under 23
export const age = (born, day) => { const [y, m, d] = born.split('-'), [Y, M, D] = day.split('-'); return Y - y - (M + D < m + d ? 1 : 0) };
export const bmi = (kg, cm) => kg / (cm / 100) ** 2;
export const healthyKg = cm => [Math.ceil(18.5 * (cm / 100) ** 2 * 10) / 10, Math.floor(22.9 * (cm / 100) ** 2 * 10) / 10];
export const restKcal = (kg, cm, years) => Math.round((10 * kg + 6.25 * cm - 5 * years - 161) / 10) * 10; // Mifflin-St Jeor, women
// Hodgdon-Beckett (US Navy) tape formula for women, in cm. In one study it was about 8 points off on average, so never rate it.
export const tapeFat = (cm, waist, hip, neck) => { const g = waist + hip - neck; return g > 0 ? 495 / (1.29579 - .35004 * Math.log10(g) + .221 * Math.log10(cm)) - 450 : NaN };
export const RATING = ['', 'Hidden obese', 'Obese', 'Solidly built', 'Under exercised', 'Standard', 'Standard muscular', 'Thin', 'Thin and muscular', 'Very muscular'];
// key, name, unit, lowest and highest number accepted
export const FIELDS = [['weight', 'Weight', 'kg', 25, 300], ['fat', 'Body fat', '%', 3, 75], ['visceral', 'Visceral fat rating', '', 1, 59], ['muscle', 'Muscle mass', 'kg', 10, 120], ['bone', 'Bone mass', 'kg', .5, 8],
  ['water', 'Body water', '%', 20, 80], ['bmr', 'Metabolic rate', 'kcal', 500, 5000], ['metAge', 'Metabolic age', 'years', 5, 120], ['physique', 'Physique rating', '', 1, 9], ['waist', 'Waist', 'cm', 40, 200], ['hip', 'Hips', 'cm', 50, 220], ['neck', 'Neck', 'cm', 20, 70]];
export const byDate = list => [...list].sort((a, b) => a.date < b.date ? -1 : 1);
const having = (list, k) => byDate(list).filter(x => x[k]);
// Entries can be partly filled in, so take the newest value of each measurement. `on` says which day each came from.
export function latest(list, maxAge = Infinity) {
  const s = byDate(list), last = s.at(-1), out = { date: last.date, on: {} };
  for (const [k] of FIELDS) { const x = having(s, k).at(-1); if (x && diff(x.date, last.date) <= maxAge) { out[k] = x[k]; out.on[k] = x.date } }
  return out;
}

// Ranges only make sense for adults, and not during pregnancy or breastfeeding.
export const canRate = (p, day) => !!p.height && !!p.born && !p.expecting && age(p.born, day) >= 18;
export function usual(key, m, p) { // the usual range for one measurement, or null when there isn't a fair one
  const y = age(p.born, m.date);
  if (key === 'fat') return y < 40 ? [21, 33] : y < 60 ? [23, 34] : null;
  if (key === 'visceral') return [1, 12];
  if (key === 'water') return [45, 60];
  return null;
}
export const place = (v, [lo, hi]) => v < lo ? 'Below usual' : v > hi ? 'Above usual' : 'In usual range';
export const boneAverage = kg => kg < 50 ? 1.95 : kg <= 75 ? 2.4 : 2.95;

// Fell 5% or more within about six months, compared with the highest weight in that time.
export function fastLoss(list) {
  const s = having(list, 'weight'), last = s.at(-1); if (!last) return 0;
  const top = Math.max(...s.filter(x => diff(x.date, last.date) <= 183).map(x => x.weight)), pc = (top - last.weight) / top * 100;
  return pc >= 5 ? Math.round(pc) : 0;
}
// A likely typo: over 10% away from the entry before it, within 60 days.
export function bigJump(list, m) {
  const before = having(list, 'weight').filter(x => x.id !== m.id && x.date <= m.date).at(-1);
  return m.weight && before && diff(before.date, m.date) <= 60 && Math.abs(m.weight - before.weight) / before.weight > .1 ? before : null;
}
export const RECENT = 60; // days: older readings are still shown, but no longer used for tips
// Muscle down 4% or more since the highest reading in six months. Smaller changes are just the scale.
export function muscleLoss(list) {
  const s = having(list, 'muscle'), last = s.at(-1); if (!last || diff(last.date, byDate(list).at(-1).date) > RECENT) return false;
  const top = Math.max(...s.filter(x => diff(x.date, last.date) <= 183).map(x => x.muscle));
  return (top - last.muscle) / top >= .04;
}
// Weight has stayed within 2% for at least four weeks.
export function steady(list) {
  const s = having(list, 'weight'), last = s.at(-1), near = s.filter(x => diff(x.date, last.date) <= 120), w = near.map(x => x.weight);
  return near.length > 2 && diff(near[0].date, last.date) >= 28 && (Math.max(...w) - Math.min(...w)) / Math.max(...w) <= .02;
}
export const TIPS = {
  loss: ['Check in about the weight loss', 'Her weight is down 5% or more within six months. If she wasn\'t trying to lose weight, she should see a doctor.'],
  under: ['Please don\'t aim to lose weight', 'Her weight is below the healthy range for her height. Regular, filling meals can help. A doctor should check this, especially if her periods have changed or eating feels stressful.'],
  lowFat: ['Make sure she eats enough', 'Body fat reads below the usual range. Regular meals with enough energy matter more than extra exercise. If her periods change or stop, she should see a doctor.'],
  visceral: ['Mention visceral fat to a doctor', 'The scale puts it above its usual range. A doctor can do proper checks, such as blood pressure and blood sugar.'],
  support: ['Get support from a professional', 'A doctor or dietitian can check her health and help her set a goal that suits her.'],
  rise: ['A small rise is normal now', 'Weight can go up a little just before a period, mostly from water. It usually settles afterwards.'],
  rest: ['Rest comes first', 'You logged that she isn\'t feeling her best. Offer an early night, a warm drink or a hot water bottle, and leave exercise for another day.'],
  muscle: ['Look after her muscle', 'Muscle reads lower than before. Protein at each meal and strength exercise on two days a week can help. Measure again in a few weeks, as scales vary.'],
  tone: ['Strength, not weight loss', 'Her weight is healthy, but body fat reads above the usual range. Strength exercise on two days a week helps more than eating less.'],
  food: ['Small food changes', 'Add vegetables and protein to meals and swap some sweet drinks for water. Skip crash diets and don\'t cut out foods she loves.'],
  well: ['Going well', 'Her weight is healthy and has stayed steady for weeks. Whatever she is doing works, so nothing needs to change.'],
  keep: ['Keep it steady', 'There is no need to change her weight. Regular meals, protein and good sleep are enough.'],
  gentle: ['Move gently', 'During her period, a slow walk, stretching or easy yoga can feel good. Skip it if she would rather rest.'],
  move: ['Move together', 'Aim for about 150 minutes a week of brisk walking, cycling or swimming. Start small and pick something fun.'],
  strength: ['Build strength', 'Do squats, push-ups, weights or Pilates on two days a week. This helps keep muscle and bone strong.'],
  water: ['Drink regularly', 'Body water reads low. Scales vary a lot, so measure again at the same time of day before reading much into it.']
};
export const DOCTOR = ['loss', 'under', 'lowFat', 'visceral', 'support'];
// The most useful tips, at most four. Doctor advice comes first and is never cut.
// now: { period, soon, unwell } says what her cycle and the last two days' log show.
export function ideas(list, p, now = {}) {
  const s = having(list, 'weight'), m = latest(list, RECENT), was = s.at(-2);
  if (!m.weight) return []; // nothing fair to say without a recent weight
  const b = bmi(m.weight, p.height), r = m.fat ? usual('fat', m, p) : null, out = [], add = (yes, k) => { if (yes) out.push(k) };
  const under = b < BMI[0], over = b >= BMI[1], low = !!r && m.fat < r[0], high = !!r && m.fat > r[1], loss = fastLoss(s) > 0, weak = muscleLoss(s), eat = under || low; // eat: no exercise push
  add(loss, 'loss'); add(under, 'under'); add(low && !under, 'lowFat'); add(m.visceral > 12, 'visceral'); add(b >= BMI[2], 'support');
  add(now.unwell, 'rest');
  add(now.soon && was && m.weight > was.weight && m.weight - was.weight <= 2, 'rise');
  add(weak && !eat, 'muscle');
  add(high && !over && !under && !loss, 'tone');
  add(over && !loss && !low, 'food');
  if (!eat && !over && !high && !loss && !weak) add(true, steady(s) ? 'well' : 'keep');
  add(!eat && !now.unwell, now.period ? 'gentle' : 'move');
  add(!eat && !now.unwell && !now.period && !weak && !(high && !over && !loss), 'strength');
  add(m.water && m.water < 45, 'water');
  return out.slice(0, Math.max(4, out.filter(k => DOCTOR.includes(k)).length));
}
