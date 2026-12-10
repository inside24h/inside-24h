// Phase P5 (roadmap 2026-11-24, R-B3): the depth layers of a story number. Story (the number, its everyday anchor and
// grade) · Why (two or three sentences from the ladder rung it belongs to) · Science (the model's own claims with their
// formula or method, this run's parameters, the range, the grade and the real sources) · Pro (the curves as CSV / JSON,
// story/export.ts). Pure: no DOM.
import { ESPRESSO } from '../../content/espresso';
import { FOOD_CLAIMS } from '../../content/food';
import { MEAL_CLAIMS } from '../../content/mealClaims';
import { tipSource } from '../../content/tips';
import { LEVEL_LABEL, type Claim } from '../../content/types';
import type { FoodStory, Level, StoryNumber } from './types';

/** Every claim the food model cites (the same merge foodProduct.ts gives its content). */
export const ALL_CLAIMS: Record<string, Claim> = { ...ESPRESSO.claims, ...FOOD_CLAIMS, ...MEAL_CLAIMS };

/** The claims (content/*.ts) behind each model number: formula, method, evidence. */
export const CLAIMS_OF: Record<string, string[]> = {
  sugarPeak: ['GL1', 'GL4'], sugarPeakMin: ['GL4'], sugarBackMin: ['GL4', 'GL7'], gi: ['GL1'],
  caffeinePeakMin: ['D2'], caffeineHalfLifeH: ['M4', 'M6', 'M7'], caffeineAtBedMg: ['M4', 'D5'], sleepDelayMin: ['VS1', 'VS2', 'VS3'],
  bacPeak: ['AL3', 'AL1'], bacPeakMin: ['AL1'], alcoholGoneMin: ['AL2', 'AL16'],
  stomachHalfMin: ['GE1', 'GE5', 'GE12'], tgPeakH: ['TG1'],
};
/** What each number is, in a few words (the row's name). */
export const NUMBER_LABEL: Record<string, string> = {
  kcal: 'Energy', kcalPct: 'Share of a 2,000 kcal day', grams: 'Amount', sugarG: 'Sugar', sugarCubes: 'Sugar in cubes', freeSugarG: 'Free sugars', carbsG: 'Carbohydrate',
  fiberG: 'Fiber', proteinG: 'Protein', fatG: 'Fat', satFatG: 'Saturated fat', sodiumMg: 'Sodium', proteinDv: 'Protein, % Daily Value', fiberDv: 'Fiber, % Daily Value',
  sodiumDv: 'Sodium, % Daily Value', satFatDv: 'Saturated fat, % Daily Value', freeSugarDv: 'Free sugars, % Daily Value', energyDensity: 'Energy density',
  proteinPer100kcal: 'Protein per 100 kcal', fiberPer100kcal: 'Fiber per 100 kcal', gi: 'Glycemic index', waterMl: 'Water', stomachHalfMin: 'Half out of your stomach',
  caffeineMg: 'Caffeine', caffeineAtBedMg: 'Caffeine left at bedtime', caffeineHalfLifeH: 'Caffeine half-life', caffeinePeakMin: 'Caffeine peaks after', sleepDelayMin: 'Extra time to fall asleep',
  alcoholG: 'Alcohol', stdDrinks: 'Standard drinks', bacPeak: 'Blood alcohol peak', bacPeakMin: 'Blood alcohol peaks after', alcoholGoneMin: 'Alcohol about zero after',
  sugarPeak: 'Blood sugar peak (rise)', sugarPeakMin: 'Blood sugar peaks after', sugarBackMin: 'Blood sugar back near usual after', tgPeakH: 'Blood fat peaks after',
};
export const numberLabel = (key: string) => NUMBER_LABEL[key] ?? key;

export interface DepthClaim { id: string; level: Level; levelWord: string; text: string; method?: string; cites: { cite: string; url: string }[] }
export interface Depth {
  key: string; label: string;
  story: { text: string; anchor?: string; grade: Level; gradeWord: string; estimateFor: string };
  why: string[];
  science: { claims: DepthClaim[]; params: string[]; range: string | null; grade: Level; gradeWord: string; cites: { cite: string; url: string }[]; origin: string };
}
const cites = (ids: string[]) => ids.map((id) => tipSource(id)).filter((s): s is NonNullable<typeof s> => !!s).map((s) => ({ cite: s.cite, url: s.url }));
const ORIGIN: Record<StoryNumber['origin'], string> = {
  db: 'From the food database: the value per 100 g times the amount you picked.',
  model: 'From our model, minute by minute, for a typical body like the one shown.',
  rule: 'Worked out from the numbers above (a share of a reference amount, or an everyday comparison).',
};

/** The story's numbers that get a depth row, most telling first: the ladder's effects, the events' numbers, then the rest
 *  of this food's own numbers (constants such as a typical half-life last). */
export function depthKeys(s: FoodStory): string[] {
  const seen = new Set<string>(), out: string[] = [];
  const add = (k: string | undefined) => { if (k && s.numbers[k] && !seen.has(k)) { seen.add(k); out.push(k); } };
  ['kcal', 'kcalPct'].forEach(add);
  s.ladders.forEach((l) => add(l.effectKey));
  s.events.forEach((e) => add(e.numberKey));
  s.surprises.forEach((u) => add(u.numberKey));
  Object.values(s.numbers).filter((n) => n.itemSpecific).forEach((n) => add(n.key));
  Object.values(s.numbers).forEach((n) => add(n.key));
  return out;
}

/** This run's parameters behind a number (from the story's own numbers). */
function paramsOf(s: FoodStory, key: string): string[] {
  const N = s.numbers, t = (k: string) => N[k]?.text;
  const out: string[] = [`Body: ${s.body.label}${s.body.isDefault ? ' (the default)' : ''}.`];
  if (/^caffeine|sleepDelay/.test(key)) {
    if (t('caffeineMg')) out.push(`Caffeine in it: ${t('caffeineMg')}.`);
    if (t('caffeineHalfLifeH')) out.push(`Half-life for this body: ${t('caffeineHalfLifeH')} (adults range from about 1.5 to 9.5 h).`);
    if (t('caffeinePeakMin')) out.push(`Highest in the blood after about ${t('caffeinePeakMin')}.`);
  } else if (/^(bac|alcohol|stdDrinks)/.test(key)) {
    if (t('alcoholG')) out.push(`Alcohol in it: ${t('alcoholG')}${N.stdDrinks ? ` (${t('stdDrinks')})` : ''}.`);
    out.push('Liver speed: about 0.10–0.25 g/L an hour between people.');
  } else if (/^sugar(Peak|Back)|^gi$/.test(key)) {
    if (t('carbsG')) out.push(`Carbohydrate: ${t('carbsG')}.`);
    if (t('gi')) out.push(`Glycemic index: ${t('gi')}.`);
  } else if (key === 'stomachHalfMin') {
    if (t('kcal')) out.push(`Energy: ${t('kcal')}.`);
  }
  return out;
}

export function depthOf(s: FoodStory, key: string): Depth | null {
  const n = s.numbers[key];
  if (!n) return null;
  const label = numberLabel(key);
  const rung = s.ladders.find((l) => l.effectKey === key);
  const axis = Object.values(s.axes).find((a) => a.numberKeys.includes(key));
  const why = rung ? [`${rung.cause}.`, `${label}: ${n.text}.`, rung.soWhat] : axis ? [`${label}: ${n.text}.`, axis.why] : [`${label}: ${n.text}.`, ORIGIN[n.origin]];
  const claims: DepthClaim[] = (CLAIMS_OF[key] ?? []).map((id) => ALL_CLAIMS[id]).filter((c): c is Claim => !!c)
    .map((c) => ({ id: c.id, level: c.level, levelWord: LEVEL_LABEL[c.level], text: c.text, ...(c.method ? { method: c.method } : {}), cites: cites(c.sources) }));
  const range = n.range ? `${n.range[0]}–${n.range[1]} ${n.unit}` : null;
  return {
    key, label,
    story: { text: n.text, ...(n.anchor ? { anchor: n.anchor } : {}), grade: n.grade, gradeWord: LEVEL_LABEL[n.grade], estimateFor: `Estimate for ${s.body.label}` },
    why: why.filter(Boolean).slice(0, 3),
    science: { claims, params: paramsOf(s, key), range, grade: n.grade, gradeWord: LEVEL_LABEL[n.grade], cites: cites(n.sources), origin: ORIGIN[n.origin] },
  };
}
