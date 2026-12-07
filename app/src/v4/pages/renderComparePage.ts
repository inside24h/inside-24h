// Phase P3: /compare/<a>-vs-<b>/, one static page per CURATED pair (story/versus-curated.ts; never generated for every
// pair). The measure-by-measure result (story/versus.ts axisWinner: a ✓ only where one side is clearly ahead, and no
// overall score), both curves on one chart, the two foods' numbers side by side and both sets of sources.
import { verdictOf } from '../analyze';
import { RUBRIC } from '../story/axes';
import { axisWinners } from '../story/versus';
import { AXIS_KEYS, type CurveKey, type FoodStory } from '../story/types';
import type { PagePair } from './data';
import { jsonLd, type Faq } from './jsonld';
import { badge, shell } from './layout';
import { BED_AT, clip, DRINK_AT, inName, servingOf, sourceList, sourcesOf } from './renderFoodPage';
import { esc, PAGE_PROFILE, type Page, type PageCtx } from './site';
import { CURVE_BAND, CURVE_TITLE, svgCurve } from './svgCurve';

const COLORS = ['#ffc83d', '#5cd3ff'];
const strip = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
/** Numbers shown side by side (only rows where at least one side has the number). */
const ROWS: [key: string, label: string][] = [
  ['kcal', 'Energy'], ['kcalPct', 'Of a 2,000 kcal day'], ['caffeineMg', 'Caffeine'], ['caffeineAtBedMg', `Caffeine left at ${BED_AT}`], ['alcoholG', 'Pure alcohol'],
  ['bacPeak', 'Blood alcohol peak'], ['alcoholGoneMin', 'Until alcohol is gone'], ['sugarPeak', 'Blood sugar rise'], ['sugarBackMin', 'Sugar back to usual after'],
  ['carbsG', 'Carbs'], ['sugarG', 'Sugars'], ['fiberG', 'Fiber'], ['proteinG', 'Protein'], ['fatG', 'Fat'], ['satFatG', 'Saturated fat'], ['sodiumMg', 'Sodium'], ['stomachHalfMin', 'Half out of the stomach'],
];
/** One side's number, tagged with its side and key (pages.test.ts checks it against the story). */
const cell = (s: FoodStory, side: 'a' | 'b', key: string) => (s.numbers[key] ? `<span data-n="${side}.${esc(key)}">${esc(s.numbers[key].text)}</span>` : '—');

const DIFF: [key: string, what: string][] = [
  ['caffeineMg', 'caffeine'], ['alcoholG', 'alcohol'], ['kcal', 'energy'], ['sugarG', 'sugars'], ['sugarPeak', 'blood sugar rise'], ['proteinG', 'protein'],
  ['fiberG', 'fiber'], ['fatG', 'fat'], ['satFatG', 'saturated fat'], ['sodiumMg', 'sodium'], ['stomachHalfMin', 'time for half to leave the stomach'], ['caffeineAtBedMg', `caffeine left at ${BED_AT}`],
];
/** The pair's own comparisons: each number where the two clearly differ, as "about N times" or "N more". */
export function differences(p: PagePair): string[] {
  const sa = p.a.story, sb = p.b.story, out: string[] = [];
  for (const [key, what] of DIFF) {
    const x = sa.numbers[key], y = sb.numbers[key];
    if (!x && !y) continue;
    const xv = x?.value ?? 0, yv = y?.value ?? 0, hi = Math.max(xv, yv), lo = Math.min(xv, yv);
    if (hi <= 0 || (key === 'sugarPeak' && hi < 0.3) || hi - lo < 0.25 * hi) continue;
    const [big, small, bs, ss] = xv >= yv ? [sa, sb, 'a', 'b'] : [sb, sa, 'b', 'a'];
    const r = lo > 0 ? hi / lo : Infinity;
    const how = !Number.isFinite(r) || r >= 10 ? `${esc(small.name)} has ${small.numbers[key] ? `only <span data-n="${ss}.${key}">${esc(small.numbers[key].text)}</span>` : 'none'}` : `about ${r >= 1.9 ? `${Math.round(r * 2) / 2 === Math.round(r) ? Math.round(r) : (Math.round(r * 2) / 2).toString().replace('.5', '½')} times` : `${Math.round((r - 1) * 100)}% more than`} ${esc(inName(small))}${small.numbers[key] ? ` (<span data-n="${ss}.${key}">${esc(small.numbers[key].text)}</span>)` : ''}`;
    out.push(`<li>${key === 'stomachHalfMin' ? 'Slower out of the stomach' : `More ${esc(what)}`}: ${esc(big.name)}, <span data-n="${bs}.${key}">${esc(big.numbers[key].text)}</span>; ${how}.</li>`);
  }
  return out;
}

/** The curve both sides are compared on: alcohol, caffeine, else blood sugar (null when neither has it). */
export function pairCurve(a: FoodStory, b: FoodStory): CurveKey | null {
  for (const k of ['bac', 'caffeine', 'glucose'] as CurveKey[]) {
    if (k === 'bac' && !(a.safety.alcohol || b.safety.alcohol)) continue;
    if (k === 'caffeine' && !((a.numbers.caffeineMg?.value ?? 0) >= 30 || (b.numbers.caffeineMg?.value ?? 0) >= 30)) continue;
    if (k === 'glucose' && (!a.curves.glucose || !b.curves.glucose)) continue;
    if (a.curves[k] || b.curves[k]) return k;
  }
  return null;
}

/** The pair's answer: each measure where one side is clearly ahead, named; otherwise the curated framing. */
export function pairSummary(p: PagePair): string {
  const sa = p.a.story, sb = p.b.story, w = axisWinners(sa, sb);
  const named = (i: 0 | 1) => AXIS_KEYS.filter((k) => w[k] === i).map((k) => RUBRIC[k].label.toLowerCase());
  const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  // a measure either side cannot be rated on (no glycemic index, too few kcal) is "not rated", never "about even"
  const unrated = AXIS_KEYS.filter((k) => w[k] === null && (sa.axes[k].tier === null || sb.axes[k].tier === null));
  const wa = named(0), wb = named(1), ties = AXIS_KEYS.filter((k) => w[k] === null && !unrated.includes(k)).map((k) => RUBRIC[k].label.toLowerCase());
  const parts: string[] = [];
  if (wa.length) parts.push(`${esc(sa.name)} is clearly ahead on ${list(wa)}`);
  if (wb.length) parts.push(`${esc(wa.length ? inName(sb) : sb.name)}${wa.length ? '' : ' is clearly ahead'} on ${list(wb)}`);
  let out = parts.length ? `${parts.join('; ')}.` : ties.length ? `${esc(sa.name)} and ${esc(inName(sb))} come out about even on ${ties.length === 5 ? 'all five measures' : list(ties)}.` : '';
  if (parts.length && ties.length) out += ` About even on ${list(ties)}.`;
  if (unrated.length) out += ` Not compared on ${list(unrated.map((k) => RUBRIC[k].label.toLowerCase()))}: not rated for at least one of them.`;
  if (p.frame) out += ` ${esc(p.frame)}.`;
  return out.trim();
}

export function renderComparePage(ctx: PageCtx, p: PagePair): Page {
  const sa = p.a.story, sb = p.b.story, w = axisWinners(sa, sb);
  const path = `/compare/${p.slug}/`;
  const h1 = `${p.q}: what each does in your body`;
  const summary = pairSummary(p);
  const verdict = verdictOf(p.a.x, p.b.x, PAGE_PROFILE.glucoseUnit);
  const title = `${p.q}: ${sa.name} vs ${sb.name}, measure by measure | Inside 24h`;
  const description = clip(`${sa.name} (${servingOf(p.a.x)}) vs ${sb.name} (${servingOf(p.b.x)}): ${strip(summary)}`, 158);
  const k = pairCurve(sa, sb);
  const body: string[] = [];
  body.push(`<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Inside 24h</a> › <a href="/compare/">Compare</a> › ${esc(p.q)}</nav>`);
  body.push(`<h1>${esc(h1)}</h1>`);
  body.push(`<p class="answer">${summary}</p>`);
  body.push(`<p>${esc(verdict)}</p>`);
  body.push(`<p class="est">${esc(sa.name)}: ${esc(servingOf(p.a.x))} · ${esc(sb.name)}: ${esc(servingOf(p.b.x))} · estimate for ${esc(sa.body.label)}, having it at ${DRINK_AT}, in bed at ${BED_AT} · <a href="/method/">method</a></p>`);
  body.push(`<a class="run" href="${esc(p.appHref)}">Compare them in 3D, side by side</a>`);
  if (sa.safety.alcohol || sb.safety.alcohol) body.push('<p class="warn">Never drive after drinking: no number on this page tells you when you could.</p>');
  body.push('<h2>Five measures, side by side</h2>');
  body.push(`<table><thead><tr><th scope="col">Measure</th><th scope="col">${esc(sa.name)}</th><th scope="col">${esc(sb.name)}</th></tr></thead><tbody>${AXIS_KEYS.map((ax) => `<tr><th scope="row">${esc(RUBRIC[ax].label)}</th>${[sa, sb].map((s, i) => `<td${w[ax] === i ? ' class="win"' : ''}><b>${esc(s.axes[ax].word)}</b><small>${esc(s.axes[ax].why)}</small>${w[ax] === i ? '<span class="sr" hidden> (clearly ahead)</span>' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  body.push('<p class="est" data-shared>✓ = clearly ahead on that measure. There is no overall score: which measure matters most depends on you.</p>');
  if (k) {
    const ys = [sa, sb].map((s) => s.curves[k]);
    const lines = [sa, sb].map((s, i) => ({ s, i, c: ys[i] })).filter((z) => z.c).map(({ s, i, c }) => ({ y: c!.y, color: COLORS[i], label: s.name, ...(CURVE_BAND[k] ? { band: CURVE_BAND[k]! } : {}) }));
    const c = { title: `${CURVE_TITLE[k]}: ${sa.name} vs ${sb.name}`, desc: `${CURVE_TITLE[k]} over the hours after ${inName(sa)} and after ${inName(sb)}, typical lines${CURVE_BAND[k] ? ' with the range where most people fall' : ''}.`, unit: (ys[0] ?? ys[1])!.unit, lines, thresholds: (ys[0] ?? ys[1])!.thresholds };
    body.push(`<h2>${esc(CURVE_TITLE[k])}, both on one chart</h2>`);
    body.push(`<figure>${svgCurve(c)}<div class="key">${lines.map((l) => `<span><i style="background:${l.color}"></i>${esc(l.label)}</span>`).join('')}</div><figcaption data-shared>Typical lines${CURVE_BAND[k] ? '; shaded: where most people fall' : ''}. People differ: these are estimates, not measurements of you.</figcaption></figure>`);
  }
  body.push('<h2>The numbers</h2>');
  const rows = ROWS.filter(([key]) => sa.numbers[key] || sb.numbers[key]);
  body.push(`<table><thead><tr><th scope="col"></th><th scope="col">${esc(sa.name)}</th><th scope="col">${esc(sb.name)}</th></tr></thead><tbody>${rows.map(([key, label]) => `<tr><th scope="row">${esc(label)} ${badge((sa.numbers[key] ?? sb.numbers[key]).grade)}</th><td>${cell(sa, 'a', key)}</td><td>${cell(sb, 'b', key)}</td></tr>`).join('')}</tbody></table>`);
  const diffs = differences(p);
  if (diffs.length) { body.push('<h2>The differences that stand out</h2>'); body.push(`<ul>${diffs.join('')}</ul>`); }
  body.push(`<p>Each on its own: <a href="/food/${esc(p.a.slug)}/">${esc(sa.name)}</a> · <a href="/food/${esc(p.b.slug)}/">${esc(sb.name)}</a></p>`);
  const best = [sa, sb].map((s) => s.cheat.swapFor ?? s.cheat.pairWith ?? s.cheat.bestTime).map((a, i) => (a ? `<dt>${esc([sa, sb][i].name)} ${badge(a.grade)}</dt><dd>${esc(a.text)}</dd>` : '')).join('');
  if (best) { body.push('<h2>One thing to try</h2>'); body.push(`<dl class="cheat">${best}</dl>`); }
  const unk = [...sa.unknowns, ...sb.unknowns].filter((u, i, all) => all.findIndex((v) => v.text === u.text) === i);
  body.push(`<section data-shared><h2>What we don’t know</h2><ul>${unk.map((u) => `<li>${esc(u.text)} ${badge(u.grade)}</li>`).join('')}</ul></section>`);
  body.push(`<section data-shared><h2>Sources</h2>${sourceList(sourcesOf(sa, sb))}</section>`);
  const faq: Faq[] = [{ q: `${p.q}: which is ahead on each measure?`, a: strip(summary) }];
  const ld = jsonLd(ctx, { path, title, description, crumbs: [{ name: 'Inside 24h', path: '/' }, { name: 'Compare', path: '/compare/' }, { name: p.q, path }], faq });
  const html = shell({ ctx, path, title, description, ogKey: `compare/${p.slug}`, ogAlt: `${p.q}: ${strip(summary).slice(0, 90)}`, ld, body: body.join('\n') });
  return { path, html, title, description, noindex: false, kind: 'compare', key: p.slug };
}
