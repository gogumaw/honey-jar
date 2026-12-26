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
  const s = byDate(list), last = s.at(-1); if (!last) return 0;
  const top = Math.max(...s.filter(x => diff(x.date, last.date) <= 183).map(x => x.weight)), pc = (top - last.weight) / top * 100;
  return pc >= 5 ? Math.round(pc) : 0;
}
// A likely typo: over 10% away from the entry before it, within 60 days.
export function bigJump(list, m) {
  const before = byDate(list.filter(x => x.id !== m.id && x.date <= m.date)).at(-1);
  return before && diff(before.date, m.date) <= 60 && Math.abs(m.weight - before.weight) / before.weight > .1 ? before : null;
}
// What to do next. Each one is [title, text]. Things to see a doctor about come first.
export function ideas(list, p) {
  const m = byDate(list).at(-1), out = [], b = bmi(m.weight, p.height), loss = fastLoss(list), fat = m.fat && usual('fat', m, p);
  if (loss) out.push(['Check in about the weight loss', `Her weight is down about ${loss}% within six months. If she wasn't trying to lose weight, she should see a doctor.`]);
  if (b < BMI[0]) out.push(['Please don\'t aim to lose weight', 'Her weight is below the healthy range for her height. Regular, filling meals can help. A doctor should check this, especially if her periods have changed or eating feels stressful.']);
  if (m.visceral > 12) out.push(['Mention visceral fat to a doctor', 'The scale puts it above its usual range. A doctor can do proper checks, such as blood pressure and blood sugar.']);
  if (b >= BMI[2]) out.push(['Get support from a professional', 'A doctor or dietitian can check her health and help her set a goal that suits her.']);
  if (b >= BMI[0]) {
    out.push(['Move together', 'Aim for about 150 minutes a week of brisk walking, cycling or swimming. Start small and pick something fun.']);
    out.push(['Build strength', 'Do squats, push-ups, weights or Pilates on two days a week. This helps keep muscle and bone strong.']);
    if (b >= BMI[1] || fat && m.fat > fat[1]) out.push(['Small food changes', 'Add vegetables and protein to meals and swap some sweet drinks for water. Skip crash diets and don\'t cut out foods she loves.']);
    else out.push(['Keep it steady', 'There is no need to change her weight. Regular meals, protein and good sleep are enough.']);
  }
  if (m.water && m.water < 45) out.push(['Drink regularly', 'Body water reads low. Scales vary a lot, so measure again at the same time of day before reading much into it.']);
  return out;
}
