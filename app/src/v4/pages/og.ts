// Phase P3: each page's link-preview card (1200 × 630) as an SVG: the name, ONE big number with its label and grade,
// and the page's curve. scripts/make-og-pages.mjs turns these into site/og/<key>.png with a headless browser,
// one at a time, and skips a card whose hash has not changed. Pure (no DOM), like the pages.
import type { CurveKey, FoodStory } from '../story/types';
import type { PageFood, PagePair } from './data';
import { focusOf } from './renderFoodPage';
import { pairCurve } from './renderComparePage';
import { esc } from './site';
import { CURVE_BAND, storyCurve, svgCurve, type CurveSvg } from './svgCurve';

export interface OgCard { key: string; svg: string; hash: string }

/** A short stable hash (FNV-1a, hex): the cache key of a card. */
export function hashOf(s: string): string { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h.toString(16).padStart(8, '0'); }

/** The one number a food's card shows, and what it is. */
export function bigNumber(s: FoodStory): { text: string; label: string; grade: string } {
  const N = s.numbers;
  const pick = (k: string, label: string) => (N[k] ? { text: N[k].text, label, grade: N[k].grade } : null);
  switch (focusOf(s)) {
    case 'alcohol': return pick('bacPeak', 'blood alcohol peak (range)') ?? pick('alcoholG', 'pure alcohol')!;
    case 'caffeine': return pick('caffeineMg', 'of caffeine')!;
    case 'sugar': return pick('sugarPeak', 'blood sugar rise (range)')!;
    default: return pick('kcal', `${N.kcalPct?.text ?? ''} of a 2,000 kcal day`.trim())!;
  }
}

const FONT = 'font-family="Segoe UI, system-ui, Arial, sans-serif"';
const name = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);
/** The curve drawn into the right half of the card. */
const curveInto = (c: CurveSvg) => svgCurve({ ...c, marks: [] }).replace('<svg class="curve"', '<svg x="560" y="150" width="600" height="336" class="curve"');
const STYLE = '<style>.g{stroke:#1d2a3a;stroke-width:1}.ax{fill:#9fb0c4;font-size:12.5px;font-family:Segoe UI,Arial,sans-serif}.band{opacity:.22;stroke:none}.ln{fill:none;stroke-width:2.5}.ln2{stroke-dasharray:6 4}.th{stroke:#ff7a7a;stroke-dasharray:4 3}.thl{fill:#ffb3b3;font-size:12.5px;font-family:Segoe UI,Arial,sans-serif}</style>';

function frame(inner: string, alcohol = false): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">${STYLE}<rect width="1200" height="630" fill="#04070c"/><rect x="0" y="0" width="1200" height="8" fill="#5cd3ff"/>`
    + `<text x="60" y="80" ${FONT} font-size="30" font-weight="700" fill="#5cd3ff">Inside 24h</text>${inner}`
    + `<text x="60" y="590" ${FONT} font-size="24" fill="#9fb0c4">${alcohol ? 'Estimate for a typical adult · Never drive after drinking' : 'Estimate for a typical adult · sources and grades on the page'}</text></svg>`;
}

export function foodCard(pf: PageFood): OgCard {
  const s = pf.story, big = bigNumber(s), curve = (['bac', 'caffeine', 'glucose', 'tg'] as CurveKey[]).map((k) => storyCurve(s, k)).find(Boolean) ?? null;
  const inner = `<text x="60" y="170" ${FONT} font-size="54" font-weight="700" fill="#e6edf5">${esc(name(s.name, 26))}</text>`
    + `<text x="60" y="300" ${FONT} font-size="${big.text.length > 12 ? 64 : 88}" font-weight="800" fill="#ffffff">${esc(big.text)}</text>`
    + `<text x="60" y="350" ${FONT} font-size="30" fill="#c8d3e0">${esc(big.label)} · grade ${esc(big.grade)}</text>`
    + `<text x="60" y="420" ${FONT} font-size="28" fill="#9fb0c4">Energy: ${esc(s.axes.energy.word)} · Sleep: ${esc(s.axes.sleep.word)}</text>`
    + (curve ? curveInto(curve) : '');
  const svg = frame(inner, s.safety.alcohol);
  return { key: `food/${pf.slug}`, svg, hash: hashOf(svg) };
}

export function pairCard(p: PagePair): OgCard {
  const sa = p.a.story, sb = p.b.story, k = pairCurve(sa, sb);
  const lines = k ? [sa, sb].map((s, i) => ({ s, i })).filter(({ s }) => s.curves[k]).map(({ s, i }) => ({ y: s.curves[k]!.y, color: i ? '#5cd3ff' : '#ffc83d', label: s.name, ...(CURVE_BAND[k] ? { band: CURVE_BAND[k]! } : {}) })) : [];
  const ba = bigNumber(sa), bb = bigNumber(sb);
  const inner = `<text x="60" y="160" ${FONT} font-size="50" font-weight="700" fill="#e6edf5">${esc(name(p.q, 34))}</text>`
    + `<text x="60" y="260" ${FONT} font-size="46" font-weight="800" fill="#ffc83d">${esc(ba.text)}</text><text x="60" y="300" ${FONT} font-size="26" fill="#c8d3e0">${esc(name(sa.name, 30))}</text>`
    + `<text x="60" y="390" ${FONT} font-size="46" font-weight="800" fill="#5cd3ff">${esc(bb.text)}</text><text x="60" y="430" ${FONT} font-size="26" fill="#c8d3e0">${esc(name(sb.name, 30))}</text>`
    + (k && lines.length ? curveInto({ title: p.q, desc: p.q, unit: (sa.curves[k] ?? sb.curves[k])!.unit, lines, thresholds: (sa.curves[k] ?? sb.curves[k])!.thresholds }) : '');
  const svg = frame(inner, sa.safety.alcohol || sb.safety.alcohol);
  return { key: `compare/${p.slug}`, svg, hash: hashOf(svg) };
}
