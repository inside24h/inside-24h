// Phase P5 (roadmap 2026-11-24; the lever module P4 names story/twists.ts, built here first and shared): the what-if
// levers. Only inputs the model ALREADY has, nothing new in the science layer:
//   drinkAt   Profile.drinkAtMin    when you have it (the caffeine clock against your bedtime)
//   bedtime   Profile.bedtimeMin    your bedtime
//   metabolism  caffeineHalfLifeH's own profiles: like a smoker (3.5 h), typical (6 h), as on the pill (10.7 h)
//   weight    Profile.weightKg      body weight (Widmark, body water)
//   withMeal  Profile.withMeal      alcohol "fed" (fedForAlcohol), only when the meal has no food of its own
//   portion   the parts' grams × f  (the same scaling as the app's "How much?", scaleMeal in the model)
//   pace      analyze's overMin     "Over how long?" (PACE_OPTIONS), only where canPace
//   leaveOut  a meal without one of its items (the meal model's own items)
// Walking after a meal and food order are NOT levers before phase P8 (they need a new, sourced model piece).
// The site's what-if sliders (explore/WhatIf.tsx) and the later video twists (P4) read only this module; every value
// shown comes from a fresh analyze() run of the changed input. Pure: no DOM, no Date, no randomness.
import { analyze, type Analysis } from '../analyze';
import { sizesOf, type Part } from '../food/parse';
import { canPace, cleanPace, PACE_OPTIONS } from '../food/meal';
import { MG_DL_PER_MMOL_L, type Profile } from '../../science/profile';
import { caffeineHalfLifeH } from '../../science/espressoSim';
import { alcoholSleepTier, minutesToBed } from '../../science/daily';
import { alcoholClock } from '../../science/alcoholClock';
import { bacRange, GLUCOSE_SPREAD } from '../../science/ranges';
import { arcClass, factInOf } from '../video-facts';
import { bacAtBed, sugarTimes } from './foodStory';
import type { Level, StoryNumber } from './types';

export type LeverKey = 'drinkAt' | 'bedtime' | 'metabolism' | 'weight' | 'withMeal' | 'portion' | 'pace' | 'leaveOut';
export const LEVER_KEYS: LeverKey[] = ['drinkAt', 'bedtime', 'metabolism', 'weight', 'withMeal', 'portion', 'pace', 'leaveOut'];
/** A lever's value: minutes (drinkAt, bedtime: bedtime may run past midnight, 1200–1680), 0 · 1 · 2 (metabolism:
 *  fast · typical · slow), kg (weight), 0 · 1 (withMeal), × (portion), minutes (pace), an item's index (leaveOut, −1 =
 *  none). A lever left out of the state = what is on screen. */
export type LeverState = Partial<Record<LeverKey, number>>;
/** The curve a what-if (and You Draw It) is about. */
export type MainCurve = 'glucose' | 'caffeine' | 'bac';

export interface LeverDef {
  key: LeverKey; label: string; /** the model input it sets */ input: string;
  grade: Level; sources: string[]; /** claim ids (content/*.ts) that hold the evidence */ claims: string[];
}
export const LEVERS: Record<LeverKey, LeverDef> = {
  drinkAt: { key: 'drinkAt', label: 'When you have it', input: 'Profile.drinkAtMin', grade: 'B', sources: ['gardiner2023', 'drake2013'], claims: ['VS1', 'VS2', 'S2'] },
  bedtime: { key: 'bedtime', label: 'Your bedtime', input: 'Profile.bedtimeMin', grade: 'B', sources: ['gardiner2023', 'drake2013'], claims: ['VS2', 'VS3'] },
  metabolism: { key: 'metabolism', label: 'How fast your body clears caffeine', input: 'Profile.smoker / Profile.oralContraceptives (caffeineHalfLifeH)', grade: 'A', sources: ['parsons1978', 'patwardhan1980'], claims: ['M4', 'M6', 'M7'] },
  weight: { key: 'weight', label: 'Body weight', input: 'Profile.weightKg', grade: 'A', sources: ['watson1980', 'searle2015'], claims: ['AL3'] },
  withMeal: { key: 'withMeal', label: 'Food in your stomach', input: 'Profile.withMeal (fedForAlcohol)', grade: 'A', sources: ['jones1997', 'kechagias1999'], claims: ['AL1', 'AL2'] },
  portion: { key: 'portion', label: 'How much', input: 'the parts’ grams (scaleMeal)', grade: 'A', sources: ['usdaSR'], claims: [] },
  pace: { key: 'pace', label: 'Over how long', input: 'analyze(…, overMin)', grade: 'B', sources: ['oshima2022', 'searle2015', 'jones2010'], claims: ['AL14', 'AL16'] },
  leaveOut: { key: 'leaveOut', label: 'Leave one thing out', input: 'the meal’s parts', grade: 'C', sources: ['wolever2006', 'brandmiller2003'], claims: ['ML7', 'GL4'] },
};

/** The three metabolism profiles (caffeineHalfLifeH: smoker 3.5 h, typical 6 h, on the pill 10.7 h). */
export const METABOLISM = [
  { v: 0, word: 'Fast', note: 'like a smoker' },
  { v: 1, word: 'Typical', note: 'most adults' },
  { v: 2, word: 'Slow', note: 'as on the pill' },
] as const;
export function withMetabolism(p: Profile, v: number): Profile {
  const base = { ...p, smoker: false, oralContraceptives: false, latePregnancy: false };
  if (v <= 0) return { ...base, smoker: true };
  if (v >= 2) return { ...base, sex: 'female', oralContraceptives: true }; // (the pill only acts in a woman's profile: caffeineHalfLifeH)
  return base;
}
/** Where the metabolism lever stands for a profile (its half-life against the typical one). */
export function metabolismOf(p: Profile): number {
  const h = caffeineHalfLifeH(p), typ = caffeineHalfLifeH(withMetabolism(p, 1));
  return h < typ - 0.05 ? 0 : h > typ + 0.05 ? 2 : 1;
}

/** The input a what-if runs: the food, the person and the pace. */
export interface WhatIfInput { parts: Part[]; profile: Profile; overMin: number }

/** "a named size reads as itself; other multiples as 2 × 1 slice" (the app's own scaling, AppV4 scaleParts). */
export function scaleParts(base: Part[], f: number): Part[] {
  if (f === 1) return base;
  return base.map((p) => {
    const z = base.length === 1 ? sizesOf(p.food)?.find((x) => Math.abs(x.mult - f) < 1e-6) : undefined;
    const label = z ? (/\b(ml|l|dl|cl)$/.test(z.label) ? z.label : `${z.label} · ${Math.round(p.grams * f)} g`) : `${f === 0.5 ? '½ ×' : `${f} ×`} ${p.amountLabel}`;
    return { ...p, grams: p.grams * f, amountLabel: label };
  });
}

export const PORTION_STEPS = [0.5, 1, 2, 3] as const;
export const DRINK_AT = { min: 0, max: 1425, step: 15 } as const;
export const BEDTIME = { min: 20 * 60, max: 28 * 60, step: 15 } as const;
export const WEIGHT = { min: 40, max: 150, step: 1 } as const;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const snap = (v: number, step: number) => Math.round(v / step) * step;

/** A lever's value kept to what the lever offers (links and old states can carry anything). */
export function cleanLever(k: LeverKey, v: number, parts: Part[]): number | undefined {
  if (!Number.isFinite(v)) return undefined;
  switch (k) {
    case 'drinkAt': return clamp(snap(v, 5), DRINK_AT.min, 1435);
    case 'bedtime': return clamp(snap(v < 12 * 60 ? v + 1440 : v, 5), BEDTIME.min, BEDTIME.max);
    case 'metabolism': return clamp(Math.round(v), 0, 2);
    case 'weight': return clamp(Math.round(v), WEIGHT.min, WEIGHT.max);
    case 'withMeal': return v ? 1 : 0;
    case 'portion': return (PORTION_STEPS as readonly number[]).includes(v) ? v : undefined;
    case 'pace': return (PACE_OPTIONS as readonly number[]).includes(v) ? v : undefined;
    case 'leaveOut': return parts.length >= 2 && Number.isInteger(v) && v >= -1 && v < parts.length ? v : undefined;
  }
}

/** The changed input (only the levers in `st`; the rest stays as on screen). */
export function applyLevers(inp: WhatIfInput, st: LeverState): WhatIfInput {
  let { parts, profile: p, overMin } = inp;
  if (st.leaveOut !== undefined && st.leaveOut >= 0 && parts.length >= 2) parts = parts.filter((_, i) => i !== st.leaveOut);
  if (st.portion !== undefined && st.portion !== 1) parts = scaleParts(parts, st.portion);
  if (st.pace !== undefined) overMin = cleanPace(st.pace);
  if (!canPace(parts)) overMin = 0;
  if (st.drinkAt !== undefined) p = { ...p, drinkAtMin: st.drinkAt };
  if (st.bedtime !== undefined) p = { ...p, bedtimeMin: ((st.bedtime % 1440) + 1440) % 1440 };
  if (st.metabolism !== undefined) p = withMetabolism(p, st.metabolism);
  if (st.weight !== undefined) p = { ...p, weightKg: st.weight };
  if (st.withMeal !== undefined) p = { ...p, withMeal: !!st.withMeal };
  return { parts, profile: p, overMin };
}
/** A fresh model run of the changed input. */
export const runWhatIf = (inp: WhatIfInput, st: LeverState): Analysis => { const q = applyLevers(inp, st); return analyze(q.parts, q.profile, q.overMin); };

/** The class decides the main curve (alcohol → blood alcohol; caffeine → caffeine; else the sugar curve when there is
 *  one; else caffeine when there is some); null = nothing to draw or move (water, oil, plain items). */
export function mainCurveOf(x: Analysis): MainCurve | null {
  const cls = arcClass(factInOf(x)), alc = x.built.alcoholG ?? 0, caf = x.built.caffeine.doseMg;
  if (alc > 1 && x.built.bac && Math.max(...Array.from(x.built.bac)) > 0.005) return 'bac';
  if (cls === 'caffeine' && caf >= 10) return 'caffeine';
  if (x.glucose && (x.sugarPeak ?? 0) >= 0.3) return 'glucose';
  if (caf >= 10) return 'caffeine';
  return null;
}

/** The levers offered for an item (three at most, by class; the roadmap's contextual sliders):
 *  caffeine: time of drink, bedtime, metabolism · alcohol: body weight, with food (when the meal has none), how much and
 *  over how long · sugar: how much, and for a meal leaving one thing out. */
export function leversFor(x: Analysis, parts: Part[]): LeverKey[] {
  const c = mainCurveOf(x);
  if (c === 'bac') return ['weight', ...(x.built.alcoholFed ? [] : ['withMeal' as const]), 'portion', 'pace'];
  if (c === 'caffeine') return ['drinkAt', 'bedtime', 'metabolism'];
  if (c === 'glucose') return ['portion', ...(parts.length >= 2 ? ['leaveOut' as const] : [])];
  return [];
}

/** Where each lever stands for what is on screen (the slider's start). */
export function leverNow(k: LeverKey, inp: WhatIfInput): number {
  const p = inp.profile;
  switch (k) {
    case 'drinkAt': return p.drinkAtMin;
    case 'bedtime': return p.bedtimeMin < 12 * 60 ? p.bedtimeMin + 1440 : p.bedtimeMin;
    case 'metabolism': return metabolismOf(p);
    case 'weight': return p.weightKg;
    case 'withMeal': return p.withMeal ? 1 : 0;
    case 'portion': return 1;
    case 'pace': return cleanPace(inp.overMin);
    case 'leaveOut': return -1;
  }
}

// ---- curves ----
/** The main curve per minute (0–1440): glucose rise in mmol/L, caffeine in the body in mg, blood alcohol in g/L (‰). */
export function curveOf(x: Analysis, k: MainCurve): number[] {
  const n = 1441, out = new Array<number>(n).fill(0);
  const src: ArrayLike<number> | undefined = k === 'glucose' ? x.glucose : k === 'caffeine' ? x.built.caffeine.body : x.built.bac;
  if (!src) return out;
  const f = k === 'glucose' ? 1 / MG_DL_PER_MMOL_L : 1;
  for (let m = 0; m < n && m < src.length; m++) out[m] = Math.max(0, src[m] * f);
  return out;
}
/** Every 5 minutes (the story's step), for drawing and the export. */
export const every5 = (y: ArrayLike<number>): number[] => { const out: number[] = []; for (let m = 0; m < y.length && m <= 1440; m += 5) out.push(y[m]); return out; };

// ---- what changed ----
export interface DiffLine { key: string; label: string; from: string; to: string; changed: boolean; grade: Level; sources: string[] }
const hhmm = (m: number) => `${String(Math.floor((((m % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String(((Math.round(m) % 60) + 60) % 60).padStart(2, '0')}`;
/** A duration as said everywhere: to 5 min under 2 h, else to the half hour. */
export function durText(min: number): string {
  if (min < 120) return `${Math.max(0, Math.round(min / 5) * 5)} min`;
  const h = Math.round(min / 30) / 2;
  return `${h} h`;
}
const glucoseText = (mmol: number, unit: Profile['glucoseUnit']) => {
  const [lo, hi] = [mmol * (1 - GLUCOSE_SPREAD), mmol * (1 + GLUCOSE_SPREAD)];
  if (mmol < 0.3) return 'barely rises';
  return unit === 'mg/dL' ? `+${Math.round(lo * MG_DL_PER_MMOL_L)}–${Math.round(hi * MG_DL_PER_MMOL_L)} mg/dL` : `+${lo.toFixed(1)}–${hi.toFixed(1)} mmol/L`;
};
const bacText = (gl: number) => { if (gl < 0.005) return 'about zero'; const [lo, hi] = bacRange(gl); return `${lo.toFixed(2)}–${hi.toFixed(2)} ‰`; };

/** One run's numbers for the diff (all from that run alone). */
export interface WhatIfNumbers {
  kcal: number; sugarPeak: number | null; sugarBack: number | null; caffeineAtBedMg: number; sleepDelayMin: number; halfLifeH: number;
  bacPeak: number; bacAtBed: number; alcoholGoneMin: number | null; sleepTier: string | null; bed: number; drinkAt: number;
}
export function numbersOfRun(x: Analysis, p: Profile): WhatIfNumbers {
  const bed = minutesToBed(p), alc = x.built.alcoholG ?? 0, bac = x.built.bac;
  const st = x.glucose ? sugarTimes(x.glucose) : null;
  const clock = bac && alc > 1 ? alcoholClock(bac) : null;
  return {
    kcal: Math.round(x.kcal), sugarPeak: x.sugarPeak, sugarBack: st && st.backAt > st.peakAt ? st.backAt : null,
    caffeineAtBedMg: x.caffeineAtBedMg, sleepDelayMin: x.sleepDelayMin, halfLifeH: x.built.caffeine.halfLifeH,
    bacPeak: clock?.peak ?? 0, bacAtBed: bac && alc > 1 ? bacAtBed(bac, bed) : 0, alcoholGoneMin: clock ? clock.goneMin : null,
    sleepTier: alc > 1 ? alcoholSleepTier(alc / Math.max(30, p.weightKg)) : null, bed: p.bedtimeMin, drinkAt: p.drinkAtMin,
  };
}
const TIER_WORD: Record<string, string> = { low: 'a little lighter second half of the night', moderate: 'a lighter, more broken second half', high: 'a clearly broken second half' };
/** "What changed because of you": the lines of the main curve's class, before → after (every value a model run). */
export function diffOf(curve: MainCurve, a: WhatIfNumbers, b: WhatIfNumbers, unit: Profile['glucoseUnit']): DiffLine[] {
  const L = (key: string, label: string, from: string, to: string, grade: Level, sources: string[]): DiffLine => ({ key, label, from, to, changed: from !== to, grade, sources });
  const out: DiffLine[] = [];
  if (curve === 'caffeine') {
    const bedSame = a.bed === b.bed;
    out.push(L('caffeineAtBedMg', bedSame ? `Caffeine left at your ${hhmm(b.bed)} bedtime` : 'Caffeine left at your bedtime', `${Math.round(a.caffeineAtBedMg)} mg${bedSame ? '' : ` at ${hhmm(a.bed)}`}`, `${Math.round(b.caffeineAtBedMg)} mg${bedSame ? '' : ` at ${hhmm(b.bed)}`}`, 'B', ['grzegorzewski2021', 'iom2001']));
    out.push(L('sleepDelayMin', 'Extra time to fall asleep (estimate)', a.sleepDelayMin >= 1 ? `about ${Math.round(a.sleepDelayMin)} min` : 'none expected', b.sleepDelayMin >= 1 ? `about ${Math.round(b.sleepDelayMin)} min` : 'none expected', 'C', ['gardiner2025', 'gardiner2023']));
    out.push(L('caffeineHalfLifeH', 'Half-life of caffeine', `${Math.round(a.halfLifeH * 10) / 10} h`, `${Math.round(b.halfLifeH * 10) / 10} h`, 'A', ['parsons1978', 'patwardhan1980']));
  } else if (curve === 'bac') {
    out.push(L('bacPeak', 'Blood alcohol peak (range)', bacText(a.bacPeak), bacText(b.bacPeak), 'B', ['jones2010', 'maskell2020']));
    out.push(L('bacAtBed', 'At your bedtime', a.bacAtBed > 0.02 ? 'still in your blood' : 'about zero', b.bacAtBed > 0.02 ? 'still in your blood' : 'about zero', 'C', ['jones2010', 'ebrahim2013']));
    out.push(L('sleepTier', 'Sleep (dose for your weight)', TIER_WORD[a.sleepTier ?? 'low'], TIER_WORD[b.sleepTier ?? 'low'], 'B', ['ebrahim2013', 'pietila2018']));
    out.push(L('kcal', 'Energy', `${a.kcal} kcal`, `${b.kcal} kcal`, 'A', ['usdaSR']));
  } else {
    out.push(L('sugarPeak', 'Blood sugar peak (range)', a.sugarPeak === null ? 'not estimated' : glucoseText(a.sugarPeak, unit), b.sugarPeak === null ? 'not estimated' : glucoseText(b.sugarPeak, unit), 'C', ['brandmiller2003', 'berry2020']));
    out.push(L('sugarBackMin', 'Back near your usual level', a.sugarBack === null ? '—' : `after ${durText(a.sugarBack)}`, b.sugarBack === null ? '—' : `after ${durText(b.sugarBack)}`, 'C', ['brandmiller2003']));
    out.push(L('kcal', 'Energy', `${a.kcal} kcal (${Math.round(a.kcal / 20)}% of 2,000)`, `${b.kcal} kcal (${Math.round(b.kcal / 20)}% of 2,000)`, 'A', ['usdaSR', 'fdaDV']));
  }
  return out;
}

// ---- twists (the video's what-if ghost line, P4; the tests check each against a fresh model run) ----
export interface Twist {
  key: string; lever: LeverKey; curve: MainCurve; label: string;
  /** the lever's two settings */ from: LeverState; to: LeverState; fromText: string; toText: string;
  /** the model delta (to − from) on the class's headline number */ delta: StoryNumber;
  /** both curves every 5 min (the "old" grey one and the new one) */ base: number[]; alt: number[];
  grade: Level; sources: string[];
}
const r2 = (v: number) => Math.round(v * 100) / 100;
/** The twists an item has (zero to two): each two fresh runs of the model, the delta a StoryNumber. */
export function twistsOf(parts: Part[], profile: Profile, overMin = 0, x0?: Analysis): Twist[] {
  const inp: WhatIfInput = { parts, profile, overMin };
  const x = x0 ?? analyze(parts, profile, overMin);
  const curve = mainCurveOf(x);
  if (!curve) return [];
  const out: Twist[] = [];
  const mk = (key: string, lever: LeverKey, label: string, from: LeverState, to: LeverState, fromText: string, toText: string, num: (n: WhatIfNumbers) => number, unit: string, text: (d: number) => string) => {
    const a = runWhatIf(inp, from), b = runWhatIf(inp, to);
    const na = numbersOfRun(a, applyLevers(inp, from).profile), nb = numbersOfRun(b, applyLevers(inp, to).profile);
    const d = r2(num(nb) - num(na));
    if (!Number.isFinite(d)) return;
    const L = LEVERS[lever];
    out.push({ key, lever, curve, label, from, to, fromText, toText,
      delta: { key: `twist.${key}`, value: d, unit, text: text(d), grade: L.grade, sources: [...L.sources], origin: 'model', itemSpecific: true },
      base: every5(curveOf(a, curve)), alt: every5(curveOf(b, curve)), grade: L.grade, sources: [...L.sources] });
  };
  if (curve === 'bac') {
    if (!x.built.alcoholFed) mk('withMeal', 'withMeal', 'With a meal vs. on an empty stomach', { withMeal: 0 }, { withMeal: 1 }, 'Empty stomach', 'With a meal', (n) => n.bacPeak, '‰',
      (d) => `${d <= 0 ? '' : '+'}${d.toFixed(2)} ‰ at the peak (model)`);
    if (canPace(parts)) mk('pace', 'pace', 'All at once vs. over 3 hours', { pace: 0 }, { pace: 180 }, 'All at once', 'Over 3 h', (n) => n.bacPeak, '‰',
      (d) => `${d <= 0 ? '' : '+'}${d.toFixed(2)} ‰ at the peak (model)`);
    // (a meal with food already and one serving: body weight, the lever every drink has; Widmark through the model)
    if (!out.length) mk('weight', 'weight', 'A 55 kg vs. a 95 kg body', { weight: 55 }, { weight: 95 }, '55 kg', '95 kg', (n) => n.bacPeak, '‰',
      (d) => `${d <= 0 ? '' : '+'}${d.toFixed(2)} ‰ at the peak (model)`);
  } else if (curve === 'caffeine') {
    mk('drinkAt', 'drinkAt', 'At 8:00 vs. at 16:00', { drinkAt: 8 * 60 }, { drinkAt: 16 * 60 }, 'At 08:00', 'At 16:00', (n) => Math.round(n.caffeineAtBedMg), 'mg',
      (d) => `${d >= 0 ? '+' : ''}${Math.round(d)} mg at bedtime (model)`);
  } else {
    mk('portion', 'portion', 'A whole vs. half the amount', { portion: 1 }, { portion: 0.5 }, 'All of it', 'Half', (n) => n.sugarPeak ?? 0, 'mmol/L',
      (d) => `${d >= 0 ? '+' : ''}${d.toFixed(1)} mmol/L at the peak (model)`);
  }
  return out;
}

// ---- the link (#w=…): a lever state, short ----
const CODE: Record<LeverKey, string> = { drinkAt: 'd', bedtime: 'b', metabolism: 'm', weight: 'k', withMeal: 'f', portion: 'n', pace: 'o', leaveOut: 'x' };
/** "d960_b1380_m2" (only the levers set). */
export function leverCode(st: LeverState): string {
  return LEVER_KEYS.filter((k) => st[k] !== undefined).map((k) => `${CODE[k]}${st[k]}`).join('_');
}
/** The state a link carries, each value kept to what its lever offers (unknown parts are dropped, never thrown). */
export function leverState(code: string | null | undefined, parts: Part[]): LeverState {
  const out: LeverState = {};
  if (!code) return out;
  for (const tok of code.split('_')) {
    const m = /^([a-z])(-?\d+(?:\.\d+)?)$/.exec(tok.trim());
    if (!m) continue;
    const k = LEVER_KEYS.find((q) => CODE[q] === m[1]);
    if (!k || out[k] !== undefined) continue;
    const v = cleanLever(k, Number(m[2]), parts);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

// ---- Phase P4 (roadmap 2026-11-24, "Video twists, comparisons without ties, several bodies"): the video's twist ----
// One twist moment per medium or long single video, at about 70 % of its story: the same food with ONE lever changed,
// both runs fresh model runs (the levers above, nothing new in the science layer), or, for alcohol, the same drink in
// three bodies. Which twist an item gets is decided by its class:
//   alcohol   with a meal vs. on an empty stomach (withMeal, when the meal has no food of its own), else all at once vs.
//             over 3 h (pace, several servings); a long cut, or a drink with neither: the 3-bodies strip (55 kg F,
//             75 kg M, 95 kg M; Widmark through analyze), always with "Estimate · Never drive after drinking."
//   caffeine  how fast your body clears it (metabolism: typical vs. slow, caffeineHalfLifeH), what is left 8 h later
//   sugar     half the amount (portion), the blood sugar peak
//   the rest  half the amount (portion), how long it stays in your gut (the route model's own curve)
// Walking after a meal and food order are NOT twists before phase P8. Body labels are neutral: kg and sex only.
/** The curve a video twist draws: a main curve, or what is still in the gut (the route model: stomach, duodenum, small intestine). */
export type VideoCurve = MainCurve | 'gut';
/** The three bodies of the strip (neutral labels: kg and sex only). */
export const BODIES = [{ kg: 55, sex: 'female' as const, label: '55 kg F' }, { kg: 75, sex: 'male' as const, label: '75 kg M' }, { kg: 95, sex: 'male' as const, label: '95 kg M' }] as const;
/** The words the 3-bodies strip always carries (owner decision). */
export const BODIES_NOTE = 'Estimate · Never drive after drinking.';
export const BODIES_LIMITS = 'US limit 0.08 % · EU 0.05 %';
export interface BodyRow { label: string; kg: number; sex: 'female' | 'male'; /** blood alcohol peak, ‰ (g/L) */ peak: number; range: [number, number]; /** "0.03–0.06 %" */ text: string }
export interface VideoTwist {
  kind: 'ghost' | 'bodies'; key: string; lever: LeverKey | 'body'; curve: VideoCurve;
  /** the card ("With a meal: the blood alcohol peak about 40% lower.") and the panel's or strip's title */ line: string; title: string;
  fromText: string; toText: string;
  /** the model delta (to − from) on the twist's own number; `text` is the card's words for it */ delta: StoryNumber;
  /** the two runs' curves every 5 min (ghost: the old grey one and the new one in colour), in the curve's unit */ base: number[]; alt: number[];
  /** the 3 bodies (bodies), lightest first */ bodies?: BodyRow[];
  /** the small print the visual always carries */ note: string; grade: Level; sources: string[];
  /** every wording of the card, the seed's own first (video-segments spineStops takes the one the video's other words
   *  repeat least) */ alts?: string[];
}
/** What is still in the gut each minute (stomach, duodenum, small intestine; the route model), in the route's unit. */
export function gutOf(x: Analysis): number[] {
  const r = x.built.route, out = new Array<number>(1441).fill(0);
  if (!r) return out;
  for (let m = 0; m <= 1440; m++) { const sg = r.segs(m) as Partial<Record<string, { amount: number }>>; out[m] = ['stomach', 'duodenum', 'small'].reduce((a, k) => a + Math.max(0, sg[k]?.amount ?? 0), 0); }
  return out;
}
/** The minute after its fullest when what is in the gut is under 10 % of that (null: never within the day). */
export function gutClearMin(y: readonly number[]): number | null {
  let mx = 0, at = 0; for (let m = 0; m < y.length; m++) if (y[m] > mx) { mx = y[m]; at = m; }
  if (!(mx > 0)) return null;
  for (let m = at + 1; m < y.length; m++) if (y[m] < 0.1 * mx) return m;
  return null;
}
/** A body of the strip: the person's own profile with that weight and sex (Widmark's body water through analyze). */
export const bodyProfile = (p: Profile, b: { kg: number; sex: 'female' | 'male' }): Profile => ({ ...withMetabolism(p, metabolismOf(p)), weightKg: b.kg, sex: b.sex, oralContraceptives: false, latePregnancy: false });
/** The same drink in the three bodies: each a fresh model run; the peak as a range in % (the video's BAC unit). */
export function bodiesOf(parts: Part[], p: Profile, overMin = 0): BodyRow[] {
  return BODIES.map((b) => {
    const x = analyze(parts, bodyProfile(p, b), overMin), bac = x.built.bac, peak = bac && (x.built.alcoholG ?? 0) > 1 ? alcoholClock(bac).peak : 0, range = bacRange(peak);
    return { label: b.label, kg: b.kg, sex: b.sex, peak, range, text: `${(range[0] / 10).toFixed(2)}–${(range[1] / 10).toFixed(2)} %` };
  });
}
const pctOf = (d: number, base: number) => Math.round((100 * Math.abs(d)) / Math.max(1e-9, Math.abs(base)) / 5) * 5;
/** The video's twist for an item (null: none: water-like items with nothing to change are listed by the tests).
 *  `cut`: a long cut of alcohol shows the 3 bodies; `seed` picks a card's wording (two foods of a class word it apart). */
// (the twist's model runs are the same for every hook, wording seed and, but for alcohol, cut: they are made once per item,
// body and cut kind and kept with the item's parts, so a video planned again, for another hook or cut, costs no new runs;
// the card's wording is then picked by the seed. Only the runs are kept, never anything a run did not compute)
const twistMemo = new WeakMap<Part[], Map<string, { t: VideoTwist; alts: string[] } | null>>();
export function videoTwistOf(parts: Part[], profile: Profile, overMin = 0, x0?: Analysis, cut: 'long' | 'medium' | 'short' = 'medium', seed = 0): VideoTwist | null {
  const x = x0 ?? analyze(parts, profile, overMin);
  const key = `${JSON.stringify(profile)}|${overMin}|${mainCurveOf(x) === 'bac' && cut === 'long' ? 'long' : 'other'}`;
  let byKey = twistMemo.get(parts);
  if (!byKey) twistMemo.set(parts, (byKey = new Map()));
  let r = byKey.get(key);
  if (r === undefined) { r = twistRuns(parts, profile, overMin, x, cut); byKey.set(key, r); }
  if (!r) return null;
  const k = Math.abs(Math.floor(seed)) % r.alts.length, alts = [...r.alts.slice(k), ...r.alts.slice(0, k)];
  return { ...r.t, line: alts[0], alts };
}
/** videoTwistOf's model runs: the twist with its first wording, and every wording it may take (`alts`). */
function twistRuns(parts: Part[], profile: Profile, overMin: number, x: Analysis, cut: 'long' | 'medium' | 'short'): { t: VideoTwist; alts: string[] } | null {
  let alts: string[] = [];
  const t = twistOnce(parts, profile, overMin, x, cut, (xs) => { alts = [...xs]; return xs[0]; });
  return t && { t, alts };
}
function twistOnce(parts: Part[], profile: Profile, overMin: number, x: Analysis, cut: 'long' | 'medium' | 'short', pick: (xs: readonly string[]) => string): VideoTwist | null {
  const inp: WhatIfInput = { parts, profile, overMin };
  const curve = mainCurveOf(x);
  // (each lever state is run once: the portion runs serve both the sugar and the gut twist)
  const done = new Map<string, Analysis>(), run = (st: LeverState) => { const k = JSON.stringify(st); let y = done.get(k); if (!y) done.set(k, (y = runWhatIf(inp, st))); return y; };
  const runs = (from: LeverState, to: LeverState) => ({ a: run(from), b: run(to) });
  const num = (key: string, value: number, unit: string, text: string, grade: Level, sources: string[]): StoryNumber => ({ key: `twist.${key}`, value: r2(value), unit, text, grade, sources: [...sources], origin: 'model', itemSpecific: true });
  const ghost = (key: string, lever: LeverKey, c: VideoCurve, title: string, fromText: string, toText: string, line: string, d: StoryNumber, a: Analysis, b: Analysis, note: string): VideoTwist => {
    const L = LEVERS[lever], cv = (y: Analysis) => (c === 'gut' ? every5(gutOf(y)) : every5(curveOf(y, c)));
    return { kind: 'ghost', key, lever, curve: c, line, title, fromText, toText, delta: d, base: cv(a), alt: cv(b), note, grade: L.grade, sources: [...L.sources] };
  };
  if (curve === 'bac') {
    const est = `Estimate for ${profile.weightKg} kg · ${DRIVE_NOTE}`;
    const twist = (key: 'withMeal' | 'pace', from: LeverState, to: LeverState, title: string, fromText: string, toText: string, lines: (p: number) => string[]) => {
      const { a, b } = runs(from, to), pa = a.built.bac ? alcoholClock(a.built.bac).peak : 0, pb = b.built.bac ? alcoholClock(b.built.bac).peak : 0, d = pb - pa, p = pctOf(d, pa);
      if (!(pa > 0.005) || p < 10 || d >= 0) return null;
      const line = pick(lines(p));
      return ghost(key, key, 'bac', title, fromText, toText, line, num(key, d, '‰', `the peak about ${p}% lower`, LEVERS[key].grade, LEVERS[key].sources), a, b, est);
    };
    const g = cut === 'long' ? null : (!x.built.alcoholFed ? twist('withMeal', { withMeal: 0 }, { withMeal: 1 }, 'Empty stomach vs. with a meal', 'Empty stomach', 'With a meal',
      (p) => [`With a meal: a ${p}% lower peak.`, `Food first: the peak ${p}% lower.`, `Fed: blood alcohol peaks ${p}% lower.`, `Eat first: blood alcohol peaks ${p}% lower.`, `With food inside: a ${p}% lower peak.`]) : null)
      ?? (canPace(parts) ? twist('pace', { pace: 0 }, { pace: 180 }, 'All at once vs. over 3 h', 'All at once', 'Over 3 h',
        (p) => [`Over 3 h: the peak ${p}% lower.`, `Spread over 3 h: a ${p}% lower peak.`, `Sipped over 3 h: a ${p}% lower peak.`, `Slower, over 3 h: the peak ${p}% lower.`]) : null);
    if (g) return g;
    const bodies = bodiesOf(parts, profile, overMin);
    if (!(bodies[0].peak > 0.005) || !(bodies[0].peak > bodies[1].peak && bodies[1].peak > bodies[2].peak)) return null;
    const d = bodies[0].peak - bodies[2].peak, L = LEVERS.weight;
    const line = pick(['Which body are you? 55, 75, 95 kg.', 'One drink, three bodies: 55, 75, 95 kg.']);
    return { kind: 'bodies', key: 'bodies', lever: 'body', curve: 'bac', line, title: 'Same drink, three bodies', fromText: BODIES[0].label, toText: BODIES[2].label,
      delta: num('bodies', d, '‰', `${bodies[0].text} vs ${bodies[2].text} at the peak`, L.grade, L.sources), base: [], alt: [], bodies, note: BODIES_NOTE, grade: L.grade, sources: [...L.sources] };
  }
  if (curve === 'caffeine') {
    const m0 = metabolismOf(profile), m1 = m0 === 2 ? 0 : 2, { a, b } = runs({ metabolism: m0 }, { metabolism: m1 });
    const at = 480, va = curveOf(a, 'caffeine')[at], vb = curveOf(b, 'caffeine')[at], d = Math.round(vb) - Math.round(va);
    if (Math.abs(d) >= 2) {
      const slow = m1 === 2, hA = Math.round(caffeineHalfLifeH(applyLevers(inp, { metabolism: m0 }).profile) * 10) / 10, hB = Math.round(caffeineHalfLifeH(applyLevers(inp, { metabolism: m1 }).profile) * 10) / 10;
      const line = slow ? pick([`Cleared slowly: ${d} mg more after 8 h.`, `Slow clearance: ${d} mg more after 8 h.`, `Slow clearance: ${d} mg more a workday later.`, `Slow clearers: ${d} mg more at 8 h.`])
        : pick([`Cleared fast: ${-d} mg less after 8 h.`, `Fast clearance: ${-d} mg less after 8 h.`, `Fast clearance: ${-d} mg less a workday later.`, `Fast clearers: ${-d} mg less at 8 h.`]);
      return ghost('metabolism', 'metabolism', 'caffeine', `Half-life ${hA} h vs. ${hB} h`, `${METABOLISM[m0].word} · ${hA} h`, `${METABOLISM[m1].word} · ${hB} h`, line,
        num('metabolism', d, 'mg', `${d >= 0 ? '+' : ''}${d} mg 8 h later`, LEVERS.metabolism.grade, LEVERS.metabolism.sources), a, b, 'Estimate · how fast a body clears caffeine varies');
    }
  }
  if (curve === 'glucose' || curve === 'caffeine') {
    const { a, b } = runs({ portion: 1 }, { portion: 0.5 }), pa = a.sugarPeak ?? 0, pb = b.sugarPeak ?? 0, d = pb - pa, p = pctOf(d, pa);
    // (never "100% less rise": a half that barely rises at all says "over 90%")
    if (pa >= 0.3 && p >= 10 && d < 0) {
      const line = p > 90 ? pick([`Half as much: over 90% less rise.`, `Half the portion: over 90% less rise.`, `Half as much: over 90% less of a spike.`, `Just half: a curve over 90% flatter.`]) : pick([`Half as much: a ${p}% smaller rise.`, `Half the portion: ${p}% less rise.`, `Have half: blood sugar climbs ${p}% less.`, `Half the serving: a ${p}% smaller spike.`, `Half as much: blood sugar ${p}% lower.`, `Just half: the sugar spike ${p}% smaller.`, `Half the portion: a ${p}% gentler climb.`, `Have half: the climb is ${p}% gentler.`, `Half as much: a ${p}% lower glucose high.`, `Have half: glucose climbs ${p}% less.`, `Just half: a ${p}% flatter curve.`, `Half the serving: ${p}% less of a surge.`]);
      return ghost('portion', 'portion', 'glucose', 'All of it vs. half', 'All of it', 'Half', line, num('portion', d, 'mmol/L', `the rise about ${p}% smaller`, LEVERS.portion.grade, LEVERS.portion.sources), a, b, 'Estimate · people differ about ±40%');
    }
  }
  // (everything else: half the amount, how long it stays in your gut; the route model's own curve)
  {
    const { a, b } = runs({ portion: 1 }, { portion: 0.5 }), ga = gutOf(a), gb = gutOf(b), ca = gutClearMin(ga), cb = gutClearMin(gb);
    const unit = x.built.route?.unit ?? 'g', mxA = Math.max(...ga), mxB = Math.max(...gb);
    if (!(mxA >= 5)) return null;
    if (ca !== null && cb !== null && ca - cb >= 15) {
      // (said no more precisely than the model knows it: to 5 min under an hour, to the half hour from an hour on)
      const d = cb - ca, t = -d < 60 ? durText(-d) : `${Math.round(-d / 30) / 2} h`;
      const line = pick([`Half as much: gut empty ${t} sooner.`, `Half the portion: done ${t} sooner.`, `Have half: gut done ${t} sooner.`, `Half the serving: digested ${t} sooner.`, `Just half: through your gut ${t} sooner.`]);
      return ghost('portionGut', 'portion', 'gut', 'All of it vs. half', 'All of it', 'Half', line, num('portionGut', d, 'min', `${t} sooner`, LEVERS.portion.grade, LEVERS.portion.sources), a, b, 'Estimate · digestion speed varies');
    }
    const d = mxB - mxA, v = Math.round(-d);
    if (v < 2) return null;
    const line = pick([`Half as much: ${v} ${unit} less to digest.`, `Half the portion: ${v} ${unit} less inside.`, `Have half: ${v} ${unit} less for your gut.`, `Just half: ${v} ${unit} less to break down.`]);
    return ghost('portionGut', 'portion', 'gut', 'All of it vs. half', 'All of it', 'Half', line, num('portionGut', d, unit, `${v} ${unit} less at its fullest`, LEVERS.portion.grade, LEVERS.portion.sources), a, b, 'Estimate · digestion speed varies');
  }
}
/** The never-drive line in a twist's small print (the video's one approved driving wording, video-body DRIVE_WARN). */
const DRIVE_NOTE = 'Never drive after drinking.';
