// Phase P3: a static SVG of a Food Story curve (no JS): the typical line, the range band where people differ (blood
// sugar ±40%, blood alcohol −40% / +50%: science/ranges.ts, the same bands as the app and the video), threshold lines
// (the US and EU driving limits) and the story's events as markers. Text sits in the SVG at 12.5 user units on a
// 340-unit-wide picture, so on a 360 px phone it is still about 12 px.
import { BAC_SPREAD, BAC_SPREAD_UP, GLUCOSE_SPREAD } from '../../science/ranges';
import type { CurveKey, FoodStory, StoryCurve, StoryEvent } from '../story/types';
import { esc } from './site';

export interface CurveLine { y: number[]; band?: [number, number]; color: string; label: string }
export interface CurveSvg { title: string; desc: string; unit: string; lines: CurveLine[]; thresholds?: StoryCurve['thresholds']; marks?: { min: number; label: string }[]; hours?: number }

export const CURVE_TITLE: Record<CurveKey, string> = {
  glucose: 'Blood sugar rise', bac: 'Blood alcohol', caffeine: 'Caffeine in your body', tg: 'Blood fat rise', insulin: 'Insulin', kcal: 'Energy', stomach: 'Stomach',
};
/** The range around the typical line, as factors below / above it (none: one typical line, said in the caption). */
export const CURVE_BAND: Partial<Record<CurveKey, [number, number]>> = { glucose: [1 - GLUCOSE_SPREAD, 1 + GLUCOSE_SPREAD], bac: [1 - BAC_SPREAD, 1 + BAC_SPREAD_UP] };
export const EVENT_LABEL: Record<StoryEvent['key'], string> = {
  peak: 'peak', backToUsual: 'back to usual', halfCaffeine: 'half gone', caffeineAtBed: 'bedtime', alcoholZero: 'gone', stomachEmpty: 'stomach empty', fiberColon: 'fiber in colon', bedtime: 'bedtime', fatPeak: 'peak',
};
/** The events drawn on each curve. */
export const CURVE_EVENTS: Partial<Record<CurveKey, StoryEvent['key'][]>> = {
  glucose: ['peak', 'backToUsual', 'bedtime'], caffeine: ['halfCaffeine', 'bedtime'], bac: ['alcoholZero', 'bedtime'], tg: ['fatPeak', 'bedtime'],
};

const W = 340, H = 190, L = 40, R = 10, T = 14, B = 30;
const nice = (v: number) => { if (v <= 0) return 1; const e = 10 ** Math.floor(Math.log10(v)), f = v / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; };
const fx = (x: number) => Math.round(x * 10) / 10;
const tick = (v: number) => (v >= 10 ? String(Math.round(v)) : String(Math.round(v * 100) / 100));

/** The hours shown: until every line has settled (back under 3% of its peak, and the marks), at least 6 h, at most 24 h. */
function spanHours(c: CurveSvg): number {
  if (c.hours) return c.hours;
  let last = 0;
  for (const l of c.lines) { const pk = Math.max(...l.y); for (let i = 0; i < l.y.length; i++) if (l.y[i] > 0.03 * pk) last = Math.max(last, i * 5); }
  for (const m of c.marks ?? []) last = Math.max(last, m.min);
  return Math.min(24, Math.max(6, Math.ceil((last + 30) / 60 / 3) * 3));
}

export function svgCurve(c: CurveSvg): string {
  const hours = spanHours(c), n = Math.min(...c.lines.map((l) => l.y.length), hours * 12 + 1);
  const top = nice(Math.max(...c.lines.map((l) => Math.max(...l.y.slice(0, n)) * (l.band?.[1] ?? 1)), ...(c.thresholds ?? []).map((t) => t.y * 1.05), 1e-6));
  const X = (i: number) => L + ((W - L - R) * i * 5) / (hours * 60), Y = (v: number) => T + (H - T - B) * (1 - Math.max(0, v) / top);
  const pts = (y: number[], k = 1) => { const s: string[] = []; for (let i = 0; i < n; i += 2) s.push(`${fx(X(i))},${fx(Y(y[i] * k))}`); return s; };
  const out: string[] = [];
  out.push(`<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t-${esc(c.title.replace(/\W+/g, ''))}"><title id="t-${esc(c.title.replace(/\W+/g, ''))}">${esc(c.title)}</title><desc>${esc(c.desc)}</desc>`);
  // axes and grid: 4 horizontal lines, hour ticks every 3 h (every hour up to 6 h)
  for (let k = 0; k <= 4; k++) { const v = (top * k) / 4, y = fx(Y(v)); out.push(`<line class="g" x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/><text class="ax" x="${L - 4}" y="${fx(y + 4)}" text-anchor="end">${tick(v)}</text>`); }
  const step = hours <= 6 ? 1 : 3;
  for (let h = 0; h <= hours; h += step) out.push(`<text class="ax" x="${fx(X(h * 12))}" y="${H - B + 16}" text-anchor="${h === 0 ? 'start' : h === hours ? 'end' : 'middle'}">${h === 0 ? '0' : `${h} h`}</text>`);
  out.push(`<text class="ax" x="${L}" y="${T - 3}">${esc(c.unit)}</text>`);
  for (const t of c.thresholds ?? []) if (t.y <= top) { const y = fx(Y(t.y)); out.push(`<line class="th" x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/><text class="thl" x="${W - R}" y="${fx(y - 3)}" text-anchor="end">${esc(t.label)}</text>`); }
  c.lines.forEach((l, i) => {
    if (l.band) out.push(`<polygon class="band" fill="${l.color}" points="${[...pts(l.y, l.band[1]), ...pts(l.y, l.band[0]).reverse()].join(' ')}"/>`);
    out.push(`<polyline class="ln${i ? ' ln2' : ''}" stroke="${l.color}" points="${pts(l.y).join(' ')}"/>`);
  });
  for (const m of c.marks ?? []) if (m.min <= hours * 60) { const x = fx(X(m.min / 5)); out.push(`<line class="mk" x1="${x}" x2="${x}" y1="${T}" y2="${H - B}"/><text class="mkl" x="${fx(Math.min(W - R - 2, Math.max(L + 2, x + 3)))}" y="${T + 12}" text-anchor="${x > W - 80 ? 'end' : 'start'}">${esc(m.label)}</text>`); }
  out.push('</svg>');
  return out.join('');
}

/** A story's curve as a page draws it (null when the story has no such curve). */
export function storyCurve(s: FoodStory, k: CurveKey, color = '#5cd3ff'): CurveSvg | null {
  const c = s.curves[k];
  if (!c) return null;
  const want = CURVE_EVENTS[k] ?? [];
  const seen = new Set<string>();
  const marks = s.events.filter((e) => want.includes(e.key) && e.min > 0).filter((e) => { const l = EVENT_LABEL[e.key]; if (seen.has(l)) return false; seen.add(l); return true; })
    .map((e) => ({ min: e.min, label: EVENT_LABEL[e.key] }));
  const band = CURVE_BAND[k];
  return {
    title: `${CURVE_TITLE[k]} after ${s.name}`, unit: c.unit,
    desc: `${CURVE_TITLE[k]} over the hours after having ${s.name}, typical line${band ? ' with the range where most people fall' : ''}${marks.length ? `; marked: ${marks.map((m) => m.label).join(', ')}` : ''}.`,
    lines: [{ y: c.y, ...(band ? { band } : {}), color, label: s.name }], thresholds: c.thresholds, marks,
  };
}
