// Phase P3: /method/ (the Body Score rubric exactly as the code uses it: story/axes.ts RUBRIC and FULLNESS, the same
// data the app's "How we know" renders), what the grades mean, the everyday anchors, everything we don't know, and the
// rules the pages keep. Plus the two index pages, /food/ and /compare/, so every page is two clicks from the top.
import { LEVEL_LABEL, type Level } from '../../content/types';
import { tipSource } from '../../content/tips';
import { FULLNESS, FULLNESS_MIN_KCAL, RUBRIC } from '../story/axes';
import { ANCHORS, REFERENCE } from '../story/everyday';
import { UNKNOWNS } from '../story/unknowns';
import { AXIS_KEYS, type StoryClass } from '../story/types';
import type { PageFood, PagePair } from './data';
import { jsonLd } from './jsonld';
import { badge, shell } from './layout';
import { BED_AT, DRINK_AT } from './renderFoodPage';
import { CONTENT_UPDATED, esc, type Page, type PageCtx } from './site';

const srcLinks = (ids: readonly string[]) => ids.map((id) => tipSource(id)).filter(Boolean).map((s) => `<a href="${esc(s!.url)}" rel="nofollow noopener">${esc(s!.cite)}</a>`).join('; ');

export function renderMethodPage(ctx: PageCtx, counts: { foods: number; pairs: number }): Page {
  const path = '/method/';
  const title = 'Method: how Inside 24h estimates what food does in your body | Inside 24h';
  const description = 'The five Body Score measures and their rules, what the A/B/C evidence grades mean, the everyday comparisons, what we don’t know, and every source.';
  const b: string[] = [];
  b.push('<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Inside 24h</a> › Method</nav>');
  b.push('<h1>How we estimate what food does in your body</h1>');
  b.push(`<p class="answer">Every number on Inside 24h is an estimate for a typical body, computed from the USDA food database and published studies. Each one carries an evidence grade and its sources, and each page says what we don’t know. Nobody has reviewed this as a medical expert, so we show our method in full instead.</p>`);
  b.push(`<p class="est">Last updated <time datetime="${CONTENT_UPDATED}">${CONTENT_UPDATED}</time> · ${counts.foods} food pages · ${counts.pairs} comparisons</p>`);
  b.push('<h2>The rules these pages keep</h2><ul>');
  b.push('<li><b>Five separate measures, no overall score.</b> A coffee can be light in kcal and still cost you sleep; one number would hide that.</li>');
  b.push('<li><b>Energy is a number:</b> kcal and its share of the 2,000 kcal reference day on food labels. Never turned into exercise you would need to do.</li>');
  b.push('<li><b>Alcohol:</b> blood alcohol is always a range, and no number here tells you when you could drive. Never drive after drinking.</li>');
  b.push('<li><b>No diagnosis or treatment.</b> These are estimates for healthy adults, not medical advice.</li>');
  b.push(`<li><b>One body, one day:</b> every page is computed for ${esc('a 70 kg adult')}, having the food at ${DRINK_AT} and going to bed at ${BED_AT}. In the app you can enter your own body and times.</li>`);
  b.push('<li><b>Comparisons are hand-picked:</b> the versus pages are a short curated list of questions people ask, not every possible pair.</li></ul>');
  b.push('<h2>Evidence grades</h2>');
  b.push(`<table><tbody>${(['A', 'B', 'C', '?'] as Level[]).map((g) => `<tr><th scope="row">${badge(g)}</th><td>${esc(LEVEL_LABEL[g])}${g === 'A' ? ': measured in good studies or official tables' : g === 'B' ? ': measured, but the size differs between studies or people' : g === 'C' ? ': our own estimate from related measurements' : ': nobody has measured it'}</td></tr>`).join('')}</tbody></table>`);
  b.push('<h2>The five measures</h2>');
  for (const k of AXIS_KEYS) {
    const r = RUBRIC[k];
    b.push(`<h3>${esc(r.label)} ${badge(r.grade)}</h3>`);
    b.push(`<p>Measures ${esc(r.measures)}. ${esc(r.note)}</p>`);
    b.push(`<table><thead><tr><th scope="col">Word</th><th scope="col">When</th></tr></thead><tbody>${r.tiers.map((t) => `<tr><td>${esc(t.word)}</td><td>${esc(t.rule)}</td></tr>`).join('')}<tr><td>${esc(r.none.split(':')[0])}</td><td>${esc(r.none.includes(':') ? r.none.split(':').slice(1).join(':').trim() : '—')}</td></tr></tbody></table>`);
    if (k === 'fullness') {
      b.push(`<table aria-label="Fullness points"><thead><tr><th scope="col">Food property</th><th scope="col">Points</th></tr></thead><tbody>${[
        ...FULLNESS.density.map((d) => [`Energy density ${d.label}`, d.pts > 0 ? `+${d.pts}` : String(d.pts)]),
        ...FULLNESS.protein.map((d) => [`Protein ${d.label}`, `+${d.pts}`]), ...FULLNESS.fiber.map((d) => [`Fiber ${d.label}`, `+${d.pts}`]),
        [`It is ${FULLNESS.liquid.label}`, String(FULLNESS.liquid.pts)], [`Under ${FULLNESS_MIN_KCAL} kcal`, 'not rated'],
      ].map(([a, p]) => `<tr><td>${esc(a)}</td><td>${esc(p)}</td></tr>`).join('')}</tbody></table>`);
    }
    b.push(`<p class="est">Sources: ${srcLinks(r.sources)}</p>`);
  }
  b.push('<h2>Everyday comparisons</h2><ul>');
  for (const a of Object.values(ANCHORS)) b.push(`<li>${esc(a.note)} ${badge(a.grade)} <span class="est">${srcLinks(a.sources)}</span></li>`);
  for (const r of [REFERENCE.kcalDay, REFERENCE.caffeineSingle, REFERENCE.caffeineDay, REFERENCE.freeSugarsWho, REFERENCE.saltWho]) b.push(`<li>${esc(r.note)} ${badge(r.grade)} <span class="est">${srcLinks(r.sources)}</span></li>`);
  b.push('</ul><p class="est">Reference amounts from labels and official bodies, never a target or a limit set for you.</p>');
  b.push('<h2>What we don’t know</h2><ul>');
  for (const u of Object.values(UNKNOWNS)) b.push(`<li>${esc(u.text)} ${badge(u.grade)} <span class="est">${srcLinks(u.sources)}</span></li>`);
  b.push('</ul>');
  b.push('<h2>Where the numbers come from</h2>');
  b.push('<p>Food values: USDA FoodData Central (SR Legacy), with label values for branded drinks; the glycemic index from the international GI tables (Atkinson 2008 and 2021). The body’s response over 24 hours comes from published models: stomach emptying, blood sugar from the glycemic load, caffeine with a typical half-life, blood alcohol with the Widmark method and a fixed liver clearance rate. The app’s “How we know” panel lists every claim with its grade and source.</p>');
  const ld = jsonLd(ctx, { path, title, description, crumbs: [{ name: 'Inside 24h', path: '/' }, { name: 'Method', path }] });
  return { path, html: shell({ ctx, path, title, description, ogKey: 'method', ogAlt: 'Inside 24h: how we estimate', ld, body: b.join('\n') }), title, description, noindex: false, kind: 'method', key: 'method' };
}

const GROUP: [StoryClass[], string][] = [
  [['caffeine'], 'Coffee, tea and caffeine'], [['alcohol'], 'Alcohol'], [['water', 'drink'], 'Water and other drinks'], [['sugar'], 'Sugary foods and drinks'],
  [['starch'], 'Bread, grains and starchy foods'], [['fat'], 'Protein and fat'], [['meal'], 'Meals, vegetables and more'],
];
export function renderFoodIndex(ctx: PageCtx, foods: PageFood[]): Page {
  const path = '/food/';
  const title = `What ${foods.length} foods and drinks do in your body over 24 hours | Inside 24h`;
  const description = 'Every food and drink in Inside 24h: blood sugar, caffeine, alcohol, kcal and sleep, each with its own page, sources and evidence grades.';
  const b: string[] = ['<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Inside 24h</a> › Foods</nav>', `<h1>Foods and drinks: what each does in your body</h1>`,
    `<p class="answer">${foods.length} foods and drinks, each with its own estimate of blood sugar, caffeine, alcohol, kcal and sleep over 24 hours, with sources and evidence grades.</p>`];
  for (const [cls, label] of GROUP) {
    const xs = foods.filter((f) => cls.includes(f.story.cls)).sort((x, y) => x.story.name.localeCompare(y.story.name));
    if (!xs.length) continue;
    b.push(`<h2>${esc(label)}</h2><ul class="cols">${xs.map((f) => `<li><a href="/food/${esc(f.slug)}/">${esc(f.story.name)}</a> <span class="est">${esc(f.story.numbers.kcal?.text ?? '')}</span></li>`).join('')}</ul>`);
  }
  const ld = jsonLd(ctx, { path, title, description, crumbs: [{ name: 'Inside 24h', path: '/' }, { name: 'Foods', path }] });
  return { path, html: shell({ ctx, path, title, description, ogKey: 'food', ogAlt: 'Inside 24h: foods and drinks', ld, body: b.join('\n') }), title, description, noindex: false, kind: 'index', key: 'food' };
}
export function renderCompareIndex(ctx: PageCtx, pairs: PagePair[]): Page {
  const path = '/compare/';
  const title = `${pairs.length} food comparisons, measure by measure | Inside 24h`;
  const description = 'Coffee vs tea, beer vs wine, white vs brown rice and more: hand-picked comparisons of what two foods do in your body, five measures side by side.';
  const b = ['<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Inside 24h</a> › Compare</nav>', '<h1>Food comparisons, measure by measure</h1>',
    `<p class="answer">${pairs.length} hand-picked comparisons people ask about. Each shows five measures side by side, with no overall score, and both curves on one chart.</p>`,
    `<ul class="cols">${pairs.map((p) => `<li><a href="/compare/${esc(p.slug)}/">${esc(p.q)}</a></li>`).join('')}</ul>`];
  const ld = jsonLd(ctx, { path, title, description, crumbs: [{ name: 'Inside 24h', path: '/' }, { name: 'Compare', path }] });
  return { path, html: shell({ ctx, path, title, description, ogKey: 'compare', ogAlt: 'Inside 24h: food comparisons', ld, body: b.join('\n') }), title, description, noindex: false, kind: 'index', key: 'compare' };
}
