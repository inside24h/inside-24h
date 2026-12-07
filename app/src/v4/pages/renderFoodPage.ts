// Phase P3: /food/<slug>/, one static page per food, made only from its Food Story (story/foodStory.ts) and the quick
// answers the app shows: the question and its direct answer above the fold, the curve with its range band and events,
// the five measures (no overall score), the cheat sheet, the steps, "What we don't know", every source, and a button
// that opens the 3D app on this food. Every number the page states from the story sits in <span data-n="key">, so
// pages.test.ts can check it equals the story's own text.
import { servingText, type Analysis } from '../analyze';
import { tipSource } from '../../content/tips';
import { RUBRIC } from '../story/axes';
import { minText } from '../story/foodStory';
import { AXIS_KEYS, type CurveKey, type FoodStory, type StoryNumber } from '../story/types';
import { lowerName } from '../video-names';
import { standingOf, type PageFood, type PagePair } from './data';
import { jsonLd, type Faq } from './jsonld';
import { badge, shell } from './layout';
import { CONTENT_UPDATED, esc, PAGE_PROFILE, type Page, type PageCtx } from './site';
import { storyCurve, svgCurve, type CurveSvg } from './svgCurve';

const hh = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const DRINK_AT = hh(PAGE_PROFILE.drinkAtMin), BED_AT = hh(PAGE_PROFILE.bedtimeMin);

/** A story number as page text, tagged with its key (empty when the story has no such number). */
export const num = (s: FoodStory, key: string, text?: string) => (s.numbers[key] ? `<span data-n="${esc(key)}">${esc(text ?? s.numbers[key].text)}</span>` : '');
/** A number's everyday anchor, unless it only names the food itself ("an espresso ≈ 1 espresso"). */
export const anchorOf = (s: FoodStory, key: string) => { const a = s.numbers[key]?.anchor ?? ''; const w = a.replace(/^≈\s*[\d½]+\s*/, '').toLowerCase().replace(/e?s$/, ''); return w && s.name.toLowerCase().includes(w) ? '' : a; };
const has = (s: FoodStory, key: string, min = -Infinity) => !!s.numbers[key] && s.numbers[key].value >= min;
const strip = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
/** A name inside a sentence ("filter coffee", but "Nutella"). */
export const inName = (s: FoodStory) => lowerName(s.name);
export const servingOf = (x: Analysis) => servingText(x.parts[0]?.amountLabel ?? x.serving);
const drinkish = (x: Analysis) => !/bite/i.test(x.built.story.chapters[0]?.title ?? '');

/** What a food page is mainly about: its alcohol, its caffeine, its blood sugar, or what it brings (kcal, protein…). */
export type Focus = 'alcohol' | 'caffeine' | 'sugar' | 'body';
export function focusOf(s: FoodStory): Focus {
  if (s.safety.alcohol && has(s, 'alcoholG')) return 'alcohol';
  if (has(s, 'caffeineMg', 30)) return 'caffeine';
  if (has(s, 'sugarPeak', 0.3)) return 'sugar';
  return 'body';
}

/** The question the page answers (its H1). */
export function questionOf(s: FoodStory, drink: boolean): string {
  switch (focusOf(s)) {
    case 'alcohol': return `${s.name}: how long does the alcohol stay in your blood?`;
    case 'caffeine': return `${s.name}: how much caffeine, and how long does it last?`;
    case 'sugar': return `${s.name}: how much does it raise blood sugar?`;
    default: return `${s.name}: what happens in your body after you ${drink ? 'drink' : 'eat'} it?`;
  }
}
const TOPIC: Record<Focus, string> = {
  alcohol: 'blood alcohol, sleep and how long it stays', caffeine: 'caffeine, sleep and how long it lasts',
  sugar: 'blood sugar, kcal and fullness', body: 'kcal, nutrients and digestion over 24 hours',
};

/** The direct answer, 2–3 sentences of the food's own numbers (HTML, numbers tagged). */
export function answerOf(pf: PageFood): string {
  const s = pf.story, N = s.numbers, nm = s.name, serv = esc(servingOf(pf.x));
  const kcal = `${num(s, 'kcal')}${has(s, 'kcal', 5) ? ` (${num(s, 'kcalPct')} of a 2,000 kcal day)` : ''}`;
  const out: string[] = [];
  switch (focusOf(s)) {
    case 'alcohol': {
      out.push(`${esc(nm)} (${serv}) holds ${num(s, 'alcoholG')} of pure alcohol${has(s, 'stdDrinks', 0.5) ? `, ${num(s, 'stdDrinks')}` : ''}.`);
      if (N.bacPeak) out.push(`In a typical ${esc(s.body.label.replace(/^a /, ''))}, blood alcohol peaks at about ${num(s, 'bacPeak')}${N.bacPeakMin ? ` around ${num(s, 'bacPeakMin')} after the first sip` : ''}${N.alcoholGoneMin ? `, and the liver needs about ${num(s, 'alcoholGoneMin')} to clear it` : ''}.`);
      out.push('Never drive after drinking: no number here can tell you when you could.');
      break;
    }
    case 'caffeine': {
      out.push(`${esc(nm)} (${serv}) has about ${num(s, 'caffeineMg')} of caffeine${anchorOf(s, 'caffeineMg') ? ` (${esc(anchorOf(s, 'caffeineMg'))})` : ''} and ${kcal}.`);
      out.push(`${N.caffeinePeakMin ? `It peaks after about ${num(s, 'caffeinePeakMin')}; ` : ''}a typical liver clears half of it in ${num(s, 'caffeineHalfLifeH')} (1.5–9.5 h between people), so having it at ${DRINK_AT} leaves ${num(s, 'caffeineAtBedMg')} at a ${BED_AT} bedtime.`);
      break;
    }
    case 'sugar': {
      out.push(`${esc(nm)} (${serv}) brings ${kcal}${has(s, 'carbsG') ? ` and ${num(s, 'carbsG')} of carbs` : ''}${has(s, 'sugarG', 2) ? `, ${num(s, 'sugarG')} of them sugars${N.sugarG.anchor ? ` (${esc(N.sugarG.anchor)})` : ''}` : ''}.`);
      out.push(`In a typical body, blood sugar rises by about ${num(s, 'sugarPeak')}${N.sugarPeakMin ? ` after ${num(s, 'sugarPeakMin')}` : ''}${N.sugarBackMin ? ` and is back to usual after about ${num(s, 'sugarBackMin')}` : ''}; the same food can raise one person’s blood sugar twice as much as another’s.`);
      break;
    }
    default: {
      const bits = [has(s, 'proteinG', 1) && `${num(s, 'proteinG')} protein`, has(s, 'fatG', 1) && `${num(s, 'fatG')} fat`, has(s, 'fiberG', 1) && `${num(s, 'fiberG')} fiber`, has(s, 'carbsG', 1) && `${num(s, 'carbsG')} carbs`].filter(Boolean) as string[];
      out.push(`${esc(nm)} (${serv}) brings ${kcal}${bits.length ? `, with ${bits.join(', ')}` : ''}${has(s, 'waterMl', 100) && !has(s, 'kcal', 100) ? ` and ${num(s, 'waterMl')} of water${N.waterMl.anchor ? ` (${esc(N.waterMl.anchor)})` : ''}` : ''}.`);
      if (N.sugarPeak) out.push(`Blood sugar stays about steady in a typical body${has(s, 'carbsG', 1) ? `: its ${num(s, 'carbsG')} of carbs barely move it` : ''}.`);
      else if (!has(s, 'carbsG', 1) && !has(s, 'kcal', 5)) out.push('There is nothing in it to raise blood sugar.');
      else if (s.axes.sugar.tier === null && has(s, 'carbsG', 3)) out.push('Its glycemic index has not been measured, so we draw no blood sugar curve rather than guess.');
      if (N.stomachHalfMin) out.push(`Half of it has left your stomach after about ${num(s, 'stomachHalfMin')}.`);
      break;
    }
  }
  return out.join(' ');
}

/** The numbers grid: every number of the food that says something, each with its grade. */
const GRID: [key: string, label: string][] = [
  ['kcal', 'energy'], ['kcalPct', 'of a 2,000 kcal day'], ['caffeineMg', 'caffeine'], ['caffeineAtBedMg', `caffeine left at ${BED_AT}`], ['sleepDelayMin', 'longer to fall asleep'],
  ['alcoholG', 'pure alcohol'], ['stdDrinks', 'in standard drinks'], ['bacPeak', 'blood alcohol peak (range)'], ['alcoholGoneMin', 'until the alcohol is gone'],
  ['sugarPeak', 'blood sugar rise (range)'], ['sugarPeakMin', 'to the sugar peak'], ['sugarBackMin', 'until sugar is back to usual'],
  ['carbsG', 'carbs'], ['sugarG', 'sugars'], ['freeSugarG', 'free sugars'], ['fiberG', 'fiber'], ['proteinG', 'protein'], ['fatG', 'fat'], ['satFatG', 'saturated fat'],
  ['sodiumMg', 'sodium'], ['gi', 'glycemic index'], ['energyDensity', 'energy density'], ['waterMl', 'water'], ['stomachHalfMin', 'half out of the stomach'], ['tgPeakH', 'blood fat peaks after'],
];
function gridOf(s: FoodStory): string {
  const li = GRID.filter(([k]) => s.numbers[k] && !(s.numbers[k].value === 0 && /^(sleepDelayMin|caffeineAtBedMg)$/.test(k)) && !(k === 'sugarPeak' && s.numbers[k].value < 0.3))
    .map(([k, label]) => { const n: StoryNumber = s.numbers[k]; return `<li><b>${num(s, k)}</b><span>${esc(label)}${anchorOf(s, k) ? ` · ${esc(anchorOf(s, k))}` : ''} ${badge(n.grade)}</span></li>`; });
  return `<ul class="nums">${li.join('')}</ul>`;
}

const CAPTION: Partial<Record<CurveKey, string>> = {
  glucose: 'Line: a typical body. Shaded: where most people fall (40% lower to 40% higher). Only a glucose sensor shows yours.',
  bac: 'Line: a typical body on an empty stomach. Shaded: where most people fall (40% lower to 50% higher). Dashed red: the US 0.08% and EU 0.05% driving limits; never drive after drinking, whatever the line shows.',
  caffeine: 'One typical line: caffeine half-life ranges from 1.5 to 9.5 hours between people, so yours can fall faster or slower.',
  tg: 'One typical line of the rise in blood fat after a meal with fat; people differ a lot.',
};
/** The curves a food page draws: its main one, and blood sugar too when it rises and is not the main one. */
export function curvesOf(s: FoodStory): { key: CurveKey; c: CurveSvg }[] {
  const f = focusOf(s), keys: CurveKey[] = f === 'alcohol' ? ['bac', 'glucose'] : f === 'caffeine' ? ['caffeine', 'glucose'] : f === 'sugar' ? ['glucose'] : ['glucose', 'tg'];
  const out: { key: CurveKey; c: CurveSvg }[] = [];
  for (const k of keys) {
    if (k === 'glucose' && !has(s, 'sugarPeak', f === 'body' ? 0 : 0.3)) continue;
    const c = storyCurve(s, k, k === 'bac' ? '#ff9f7a' : k === 'caffeine' ? '#c9a2ff' : k === 'tg' ? '#ffc83d' : '#5cd3ff');
    if (c) out.push({ key: k, c });
  }
  return out;
}
export const figureOf = (k: CurveKey, c: CurveSvg, extra = '') => `<figure>${svgCurve(c)}<figcaption data-shared>${esc(CAPTION[k] ?? '')}${extra}</figcaption></figure>`;

/** The source list of a story, in order of first use (numbers, measures, tips, limits). */
export function sourcesOf(...stories: FoodStory[]): { id: string; cite: string; url: string }[] {
  const ids: string[] = [];
  const add = (xs: readonly string[]) => { for (const k of xs) if (!ids.includes(k)) ids.push(k); };
  for (const s of stories) {
    for (const n of Object.values(s.numbers)) add(n.sources);
    for (const k of AXIS_KEYS) add(s.axes[k].sources);
    for (const a of s.actions) add(a.sources);
    for (const u of s.unknowns) add(u.sources);
    for (const c of Object.values(s.curves)) add((c?.thresholds ?? []).map((t) => t.source));
  }
  return ids.map((id) => { const t = tipSource(id); return { id, cite: t?.cite ?? '', url: t?.url ?? '' }; }).filter((x) => x.cite);
}
export const sourceList = (xs: ReturnType<typeof sourcesOf>) => `<ol class="src">${xs.map((x) => `<li><a href="${esc(x.url)}" rel="nofollow noopener">${esc(x.cite)}</a></li>`).join('')}</ol>`;

/** A step's cause with its number tagged: inside the sentence when the cause already says it, else after it. */
function stepText(s: FoodStory, cause: string, key: string): string {
  const t = s.numbers[key]?.text;
  if (t && cause.includes(t)) { const i = cause.indexOf(t); return `${esc(cause.slice(0, i))}${num(s, key)}${esc(cause.slice(i + t.length))}.`; }
  return `${esc(cause)}: ${num(s, key)}.`;
}

/** The five measures as a table: word, why, grade. No overall score. */
function axesTable(s: FoodStory): string {
  return `<table><thead><tr><th scope="col">Measure</th><th scope="col">For this serving</th></tr></thead><tbody>${AXIS_KEYS.map((k) => {
    const a = s.axes[k];
    return `<tr><th scope="row">${esc(RUBRIC[k].label)} ${badge(a.grade)}</th><td><b>${esc(a.word)}</b><small>${esc(a.why)}</small></td></tr>`;
  }).join('')}</tbody></table>`;
}

/** The quick answers as the page says them: the app's own words, minus the app's buttons. */
export function answersOf(x: Analysis): Faq[] {
  return x.answers.map((a) => ({ q: a.q, a: a.a.replace(/\s*\(pick “Over how long\?” to spread it\)/g, '').replace(/\s+/g, ' ').trim() })).filter((a) => a.a);
}

const STAND: [key: string, more: string][] = [['kcal', 'energy'], ['sugarG', 'sugar'], ['proteinG', 'protein'], ['fiberG', 'fiber'], ['fatG', 'fat'], ['sodiumMg', 'sodium'], ['caffeineMg', 'caffeine'], ['sugarPeak', 'blood sugar rise']];
/** "Where it stands": per serving, its place among all the foods on the site, with its nearest neighbours by name. */
function standingList(pf: PageFood): string {
  const s = pf.story, rows: string[] = [];
  let of = 0;
  for (const [key, what] of STAND) {
    const st = standingOf(pf, key);
    if (!st || (key === 'sugarPeak' && s.numbers[key].value < 0.3)) continue;
    of = Math.max(of, st.of);
    const nb = (o: PageFood | null) => (o ? `<a href="/food/${esc(o.slug)}/">${esc(o.story.name)}</a> ${esc(o.story.numbers[key].text)}` : '');
    rows.push(`<tr><th scope="row">${esc(what.charAt(0).toUpperCase() + what.slice(1))}</th><td>${num(s, key)}</td><td>${st.share}%</td><td>${[nb(st.below), nb(st.above)].filter(Boolean).join(' · ')}</td></tr>`);
  }
  return rows.length ? `<h2>Where it stands, serving for serving</h2><table><thead><tr><th scope="col"></th><th scope="col">${esc(s.name)}</th><th scope="col">More than</th><th scope="col">Nearest foods</th></tr></thead><tbody>${rows.join('')}</tbody></table><p class="est" data-shared>“More than”: the share of the ${of} foods and drinks on this site with less, per usual serving.</p>` : '';
}

export interface FoodLinks { pairs: PagePair[]; similar: PageFood[]; /** a near-duplicate of this page that people search more: this one gets noindex */ dupOf?: PageFood }

export function renderFoodPage(ctx: PageCtx, pf: PageFood, links: FoodLinks): Page {
  const s = pf.story, x = pf.x, drink = drinkish(x), f = focusOf(s);
  const path = `/food/${pf.slug}/`;
  const h1 = questionOf(s, drink);
  const answer = answerOf(pf);
  const title = `${s.name} (${servingOf(x)}): ${TOPIC[f]} | Inside 24h`;
  const description = clip(`${strip(answer)} Estimates with sources and grades.`, 158);
  const faq = answersOf(x);
  const cheat: [string, typeof s.cheat.bestTime][] = [['Best time', s.cheat.bestTime], ['Pair with', s.cheat.pairWith], ['Swap for', s.cheat.swapFor]];
  const sur = s.surprises[0];
  const curves = curvesOf(s);
  const body: string[] = [];
  body.push(`<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Inside 24h</a> › <a href="/food/">Foods</a> › ${esc(s.name)}</nav>`);
  body.push(`<h1>${esc(h1)}</h1>`);
  body.push(`<p class="answer">${answer}</p>`);
  body.push(`<p class="est" data-shared>Estimate for ${esc(s.body.label)}, having it at ${DRINK_AT}, in bed at ${BED_AT} · grades: ${badge('A')} established, ${badge('B')} supported, ${badge('C')} our estimate · <a href="/method/">method</a></p>`);
  body.push(`<a class="run" href="${esc(pf.appHref)}">Run it in your body: 24 hours in 3D</a>`);
  if (s.safety.alcohol) body.push('<p class="warn">Never drive after drinking. Blood alcohol differs by hours between people, and attention is already worse at low levels: no number on this page tells you when you could drive.</p>');
  body.push(`<h2>${esc(s.name)} in numbers</h2>`);
  body.push(gridOf(s));
  if (curves.length) {
    body.push(`<h2>Over the hours after ${drink ? 'drinking' : 'eating'} it</h2>`);
    for (const { key, c } of curves) body.push(figureOf(key, c));
  } else body.push(`<p>${s.axes.sugar.tier === null ? 'No curve: its glycemic index has not been measured, so we leave the blood sugar curve out rather than guess.' : `No curve to draw: ${esc(inName(s))} barely moves blood sugar, and has no caffeine or alcohol.`}</p>`);
  if (s.ladders.length) {
    body.push('<h2>What happens, step by step</h2>');
    body.push(`<ol class="steps">${s.ladders.map((l) => `<li><span class="t">after ${esc(minText(l.min))}</span><br>${stepText(s, l.cause, l.effectKey)} ${esc(l.soWhat)}</li>`).join('')}</ol>`);
  }
  body.push(standingList(pf));
  body.push('<h2>Body Score: five measures, no overall number</h2>');
  body.push(axesTable(s));
  body.push(`<p class="est" data-shared>Each measure stands alone: a single score would hide what matters. <a href="/method/">How each word is chosen</a>.</p>`);
  const ch = cheat.filter(([, a]) => a);
  if (ch.length) {
    body.push('<h2>Cheat sheet</h2>');
    body.push(`<dl class="cheat">${ch.map(([k, a]) => `<dt>${k} ${badge(a!.grade)}</dt><dd>${esc(a!.text)}</dd>`).join('')}</dl>`);
  }
  if (sur) body.push(`<details><summary>Guess: ${esc(sur.question.replace(/^Guess:\s*/i, ''))}</summary><p>${sur.options.map((o, i) => (i === sur.answer ? `<b>${esc(o)}</b>` : esc(o))).join(' · ')}</p><p>${esc(sur.claim)}${sur.anchor ? ` (${esc(sur.anchor)})` : ''}</p></details>`);
  if (faq.length) {
    body.push('<h2>Quick answers</h2>');
    body.push(`<dl class="qa">${faq.map((a) => `<dt>${esc(a.q)}</dt><dd>${esc(a.a)}</dd>`).join('')}</dl>`);
  }
  body.push(`<section data-shared><h2>What we don’t know</h2><ul>${s.unknowns.map((u) => `<li>${esc(u.text)} ${badge(u.grade)}</li>`).join('')}</ul></section>`);
  if (links.pairs.length) {
    body.push(`<section data-shared><h2>Compare ${esc(inName(s))}</h2><ul class="links">${links.pairs.map((p) => `<li><a href="/compare/${esc(p.slug)}/">${esc(p.q)}</a></li>`).join('')}</ul></section>`);
  }
  if (links.similar.length) {
    body.push(`<section data-shared><h2>Similar foods</h2><ul class="links">${links.similar.map((o) => `<li><a href="/food/${esc(o.slug)}/">${esc(o.story.name)}</a></li>`).join('')}</ul></section>`);
  }
  body.push(`<section data-shared><h2>Sources</h2>${sourceList(sourcesOf(s))}</section>`);
  body.push(`<p class="est">Food values: USDA FoodData Central${pf.food.fdc ? ` (record ${pf.food.fdc})` : ''}${pf.food.proxy ? ', closest matching record' : ''}${pf.food.recipe ? ', our recipe from USDA parts' : ''}. Last updated ${CONTENT_UPDATED}.</p>`);
  const ld = jsonLd(ctx, { path, title, description, crumbs: [{ name: 'Inside 24h', path: '/' }, { name: 'Foods', path: '/food/' }, { name: s.name, path }], faq });
  if (links.dupOf) body.push(`<p class="est" data-shared>Almost the same as <a href="/food/${esc(links.dupOf.slug)}/">${esc(links.dupOf.story.name)}</a> in every number, so search engines are pointed there.</p>`);
  const html = shell({ ctx, path, title, description, noindex: !!links.dupOf, ogKey: `food/${pf.slug}`, ogAlt: `${s.name}: ${strip(answer).slice(0, 90)}`, ld, body: body.join('\n') });
  return { path, html, title, description, noindex: !!links.dupOf, kind: 'food', key: pf.slug };
}

/** Cut text at a word boundary, under `n` characters. */
export function clip(t: string, n: number): string {
  if (t.length <= n) return t;
  const cut = t.slice(0, n - 1), at = cut.lastIndexOf(' ');
  return `${cut.slice(0, at > n * 0.6 ? at : cut.length).replace(/[,;:·(–-]\s*$/, '').trim()}…`;
}
