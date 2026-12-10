// Phase P5: the drawing math the explorables share (You Draw It, the what-if ghost curve): a curve sampled every `step`
// minutes → an SVG path in a W×H box, a band between two curves, and the ghost bookkeeping (the previous curve stays
// grey while the new one is drawn in color). Pure, so the tests can run it.
export const W = 300, H = 150;

export interface Scale { spanMin: number; yMax: number }
export const xOf = (min: number, s: Scale) => (Math.max(0, Math.min(s.spanMin, min)) / s.spanMin) * W;
export const yOf = (v: number, s: Scale) => H - (Math.max(0, Math.min(s.yMax, v)) / s.yMax) * H;

/** "M0,150L5,149…" for values every `step` min, up to the scale's span. */
export function pathOf(ys: readonly number[], s: Scale, step = 5): string {
  let d = '';
  for (let i = 0; i < ys.length && i * step <= s.spanMin; i++) d += `${i ? 'L' : 'M'}${xOf(i * step, s).toFixed(1)},${yOf(ys[i], s).toFixed(1)}`;
  return d;
}
/** A closed band between lo and hi. */
export function bandOf(lo: readonly number[], hi: readonly number[], s: Scale, step = 5): string {
  const n = Math.min(lo.length, hi.length, Math.floor(s.spanMin / step) + 1);
  if (n < 2) return '';
  let d = '';
  for (let i = 0; i < n; i++) d += `${i ? 'L' : 'M'}${xOf(i * step, s).toFixed(1)},${yOf(hi[i], s).toFixed(1)}`;
  for (let i = n - 1; i >= 0; i--) d += `L${xOf(i * step, s).toFixed(1)},${yOf(lo[i], s).toFixed(1)}`;
  return `${d}Z`;
}
/** A round top for an axis ("0.3", "60", "4"). */
export function niceMax(v: number): number {
  const e = 10 ** Math.floor(Math.log10(Math.max(1e-9, v))), f = v / e;
  return (f <= 1 ? 1 : f <= 1.5 ? 1.5 : f <= 2 ? 2 : f <= 3 ? 3 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 6 ? 6 : f <= 8 ? 8 : 10) * e;
}
/** Hour marks for a span (≤ 6 of them). */
export function hourTicks(spanMin: number): number[] {
  const every = spanMin <= 240 ? 60 : spanMin <= 480 ? 120 : spanMin <= 720 ? 180 : 360;
  const out: number[] = [];
  for (let m = every; m < spanMin; m += every) out.push(m);
  return out;
}
export const tickText = (m: number) => `${m / 60} h`;

/** The ghost: the curve before the last change. `push` returns the new pair (the old current becomes the ghost). */
export interface GhostPair<T> { now: T; ghost: T | null }
export const pushGhost = <T,>(g: GhostPair<T>, next: T): GhostPair<T> => ({ now: next, ghost: g.now });

/** A value in the shown unit ("31 mg", "+2.3 mmol/L", "0.25 ‰"). */
export function valueText(v: number, unit: string): string {
  if (unit === 'mg') return `${Math.round(v)} mg`;
  if (unit === '‰') return `${v.toFixed(2)} ‰`;
  if (unit === 'mg/dL') return `+${Math.round(v)} mg/dL`;
  return `+${v.toFixed(1)} ${unit}`;
}
