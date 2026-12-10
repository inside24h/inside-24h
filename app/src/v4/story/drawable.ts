// Phase P5 (roadmap 2026-11-24, R-B9#1): You Draw It, the model side. The curve a person guesses (the story's main
// curve: blood sugar, caffeine or blood alcohol, by class), the 25 points their line is read at, the model's own line
// with its range band, and how far the guess was off ("You were 1 h 40 min off on when it's half gone").
// An item without a curve to guess (water, oil, plain tea) gets null: the feature is hidden by that rule.
// Pure: no DOM, no Date.
import type { Analysis } from '../analyze';
import { MG_DL_PER_MMOL_L, type Profile } from '../../science/profile';
import { alcoholClock } from '../../science/alcoholClock';
import { bacRange, GLUCOSE_SPREAD } from '../../science/ranges';
import { sugarTimes } from './foodStory';
import { curveOf, mainCurveOf, type MainCurve } from './twists';
import type { Level } from './types';

export const COLS = 25;
export interface Drawable {
  curve: MainCurve; unit: string; /** the question above the drawing */ question: string; /** what the y axis shows */ axis: string;
  spanMin: number; xs: number[]; yMax: number;
  /** the model at the 25 columns, and every 5 min (for the line), in the shown unit */ truth: number[]; line: number[];
  /** the range band every 5 min (people differ) */ lo: number[]; hi: number[];
  peak: { min: number; value: number };
  /** the "when it's gone" moment: back near your usual level (sugar), half gone (caffeine), about zero (alcohol) */
  gone: { word: string; min: number | null };
  grade: Level; sources: string[]; band: string;
}
const nice = (v: number) => { const e = 10 ** Math.floor(Math.log10(Math.max(1e-9, v))), f = v / e; return (f <= 1 ? 1 : f <= 1.5 ? 1.5 : f <= 2 ? 2 : f <= 3 ? 3 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 6 ? 6 : f <= 8 ? 8 : 10) * e; };
const firstBelowAfter = (y: ArrayLike<number>, from: number, lim: number, end: number): number | null => { for (let m = from; m <= end && m < y.length; m++) if (y[m] < lim) return m; return null; };

/** The drawable curve of a model run, or null (nothing to guess). `band` = the fast and slow caffeine runs (twists'
 *  metabolism lever) for the caffeine band; sugar and alcohol use their published spreads (ranges.ts). */
export function drawableOf(x: Analysis, p: Pick<Profile, 'glucoseUnit'>, band?: { fast: Analysis; slow: Analysis }): Drawable | null {
  const c = mainCurveOf(x);
  if (!c) return null;
  const y = curveOf(x, c);
  let peakAt = 0; for (let m = 1; m < y.length; m++) if (y[m] > y[peakAt]) peakAt = m;
  const peak = y[peakAt];
  if (!(peak > 0)) return null;
  let span: number, gone: Drawable['gone'], unitF = 1, unit: string, question: string, axis: string, lo: (v: number, m: number) => number, hi: (v: number, m: number) => number, grade: Level, sources: string[], bandText: string;
  if (c === 'glucose') {
    const st = sugarTimes(x.glucose!), back = st.backAt > st.peakAt ? st.backAt : null;
    span = back !== null && back > 200 ? 360 : 240;
    gone = { word: 'back near your usual level', min: back };
    unit = p.glucoseUnit; unitF = p.glucoseUnit === 'mg/dL' ? MG_DL_PER_MMOL_L : 1;
    question = 'Draw your blood sugar: how high, and when is it back?'; axis = `Rise above your usual level (${unit})`;
    lo = (v) => v * (1 - GLUCOSE_SPREAD); hi = (v) => v * (1 + GLUCOSE_SPREAD); grade = 'C'; sources = ['brandmiller2003', 'berry2020']; bandText = 'People differ: about 40% lower to 40% higher.';
  } else if (c === 'caffeine') {
    const half = firstBelowAfter(y, peakAt, peak / 2, 1440);
    span = half !== null && half <= 540 ? 720 : 1440;
    gone = { word: 'half gone', min: half };
    unit = 'mg'; question = 'Draw the caffeine in your body: when is half of it gone?'; axis = 'Caffeine in your body (mg)';
    const f = band ? curveOf(band.fast, 'caffeine') : null, s = band ? curveOf(band.slow, 'caffeine') : null;
    lo = (v, m) => Math.min(v, f?.[m] ?? v, s?.[m] ?? v); hi = (v, m) => Math.max(v, f?.[m] ?? v, s?.[m] ?? v);
    grade = 'A'; sources = ['parsons1978', 'patwardhan1980', 'iom2001']; bandText = 'People differ: the band runs from a fast body (3.5 h half-life) to a slow one (10.7 h).';
  } else {
    const ck = alcoholClock(x.built.bac!);
    gone = { word: 'about zero', min: ck.beyond24 ? null : ck.goneMin };
    span = Math.max(240, Math.min(1440, Math.ceil(((ck.beyond24 ? 1440 : ck.goneMin) + 60) / 60) * 60));
    unit = '‰'; question = 'Draw your blood alcohol: how high, and when is it about zero?'; axis = 'Blood alcohol (‰)';
    lo = (v) => bacRange(v)[0]; hi = (v) => bacRange(v)[1]; grade = 'B'; sources = ['jones2010', 'searle2015', 'maskell2020']; bandText = 'People differ: about 40% lower to 50% higher.';
  }
  const xs = Array.from({ length: COLS }, (_, i) => Math.round((i * span) / (COLS - 1)));
  const at = (m: number) => y[Math.min(y.length - 1, m)] * unitF;
  const line: number[] = [], L: number[] = [], H: number[] = [];
  for (let m = 0; m <= span; m += 5) { const v = y[m]; line.push(v * unitF); L.push(lo(v, m) * unitF); H.push(hi(v, m) * unitF); }
  // (caffeine: from its own peak, so the axis stays put when the fast / slow band arrives a moment later)
  const yMax = nice(c === 'caffeine' ? peak * unitF * 1.3 : Math.max(...H) * 1.15);
  return { curve: c, unit, question, axis, spanMin: span, xs, yMax, truth: xs.map(at), line, lo: L, hi: H, peak: { min: peakAt, value: peak * unitF }, gone, grade, sources, band: bandText };
}

/** The keyboard draws too (the box is a slider): ← → pick a column (never the start), ↑ ↓ set its level by a 20th of
 *  the axis, Page Up / Down by a fifth, Home / End the first / last column. null = not a drawing key. */
export function keyStep(key: string, col: number, value: number, yMax: number): { col: number; value: number } | null {
  const st = yMax / 20, clampV = (v: number) => Math.max(0, Math.min(yMax, v));
  switch (key) {
    case 'ArrowLeft': return { col: Math.max(1, col - 1), value };
    case 'ArrowRight': return { col: Math.min(COLS - 1, col + 1), value };
    case 'Home': return { col: 1, value };
    case 'End': return { col: COLS - 1, value };
    case 'ArrowUp': return { col, value: clampV(value + st) };
    case 'ArrowDown': return { col, value: clampV(value - st) };
    case 'PageUp': return { col, value: clampV(value + 4 * st) };
    case 'PageDown': return { col, value: clampV(value - 4 * st) };
    default: return null;
  }
}

/** A gap in minutes as said on screen ("25 min", "1 h 40 min"), to 5 min. */
export function offText(min: number): string {
  const m = Math.round(Math.abs(min) / 5) * 5;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
/** A moment as said ("45 min", "5 h 30 min"). */
export const atText = (min: number) => offText(min);

export interface GuessScore { peakMin: number; peakValue: number; goneMin: number | null; lines: string[]; peakOff: number; goneOff: number | null }
/** How a guess (COLS values in the shown unit, the first one the start) compares with the model. */
export function scoreGuess(d: Drawable, g: number[]): GuessScore {
  let k = 0; for (let i = 1; i < g.length; i++) if (g[i] > g[k]) k = i;
  const pv = g[k] ?? 0, pm = d.xs[k] ?? 0;
  // when the guess falls below its own "gone" level (the same rule as the model's: 15 % · half · 5 % of its peak)
  const frac = d.curve === 'glucose' ? 0.15 : d.curve === 'caffeine' ? 0.5 : 0.05;
  let gm: number | null = null;
  if (pv > 0) for (let i = k + 1; i < g.length; i++) if (g[i] < pv * frac) { const a = g[i - 1], b = g[i], t = a === b ? 1 : (a - pv * frac) / (a - b); gm = Math.round(d.xs[i - 1] + t * (d.xs[i] - d.xs[i - 1])); break; }
  const fmtV = (v: number) => (d.unit === 'mg' ? `${Math.round(v)} mg` : d.unit === '‰' ? `${v.toFixed(2)} ‰` : d.unit === 'mg/dL' ? `+${Math.round(v)} mg/dL` : `+${v.toFixed(1)} mmol/L`);
  const lines: string[] = [];
  // "spot on" within 15 min, or where the columns are further apart: a peak on either column around the model's peak (a
  // drawn line can only peak at a column), a "gone" moment within half a column (it is read between columns)
  const gap = d.xs[1] - d.xs[0], tol = Math.max(15, gap / 2);
  const peakOff = pm - d.peak.min;
  lines.push(Math.abs(peakOff) < Math.max(15, gap) ? `Your peak time was spot on (${atText(d.peak.min)} in the model).` : `Your peak came ${offText(peakOff)} ${peakOff < 0 ? 'too early' : 'too late'}: the model peaks at ${atText(d.peak.min)}.`);
  lines.push(`Your highest point: ${fmtV(pv)}; the model: ${fmtV(d.peak.value)}.`);
  let goneOff: number | null = null;
  if (d.gone.min === null) lines.push(`In the model it is not ${d.gone.word} within the chart.`);
  else if (gm === null) lines.push(`Your line never got to ${d.gone.word}; the model gets there after ${atText(d.gone.min)}.`);
  else { goneOff = gm - d.gone.min; lines.push(Math.abs(goneOff) <= tol ? `Spot on for when it’s ${d.gone.word} (${atText(d.gone.min)}).` : `You were ${offText(goneOff)} off on when it’s ${d.gone.word} (the model: ${atText(d.gone.min)}).`); }
  return { peakMin: pm, peakValue: pv, goneMin: gm, lines, peakOff, goneOff };
}

// ---- a guess in a link (#g=…): 24 characters, one base-36 digit per column after the start ----
export function guessCode(g: number[], yMax: number): string {
  return g.slice(1, COLS).map((v) => Math.max(0, Math.min(35, Math.round((35 * v) / Math.max(1e-9, yMax)))).toString(36)).join('');
}
/** The guess a link carries (null when it is not a guess code). */
export function guessFromCode(code: string | null | undefined, yMax: number): number[] | null {
  if (!code || !/^[0-9a-z]{24}$/.test(code)) return null;
  return [0, ...[...code].map((ch) => (parseInt(ch, 36) / 35) * yMax)];
}
