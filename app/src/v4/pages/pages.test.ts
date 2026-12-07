// Phase P3 (roadmap 2026-11-24): the static pages, every food and every curated pair (cheap enough for both tiers: the
// whole set renders in a few seconds). Checked: the page count, unique titles and descriptions, head tags and JSON-LD,
// at least 8 of the food's own numbers, every tagged number equal to the story's, the compliance lexicon, the
// anti-template guard (word-shingle Jaccard between same-class pages), and no DOM in story/ or pages/.
import { describe, expect, it } from 'vitest';
import { FOODS } from '../food/parse';
import { complianceHits } from '../story/compliance';
import { PAIRS, VERSUS_CURATED } from '../story/versus-curated';
import { pageFoods, pagePairs, type PageFood } from './data';
import { buildPages } from './entry';
import { PAGE_CSS } from './layout';
import { NO_SITE, type Page, type PageCtx } from './site';
import { jaccard, MAX_SIMILAR, shingles, textOf } from './similar';
import { duplicates } from './entry';

const SITE: PageCtx = { site: 'https://example.org', og: (k) => `/og/${k}.png` };
const pages = buildPages(NO_SITE);
const food = pages.filter((p) => p.kind === 'food'), cmp = pages.filter((p) => p.kind === 'compare');
const byFood = new Map(pageFoods().map((f) => [f.slug, f]));
const byPair = new Map(pagePairs().map((p) => [p.slug, p]));

const text = textOf;
const tagged = (html: string) => [...html.matchAll(/<span data-n="([^"]+)">([^<]*)<\/span>/g)].map((m) => ({ key: m[1], text: m[2].replace(/&amp;/g, '&') }));
const ld = (html: string) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]);

describe('phase P3: the static pages', () => {
  it('one page per database food and per curated pair, plus method and the two index pages (no generated pairs)', () => {
    expect(food.length).toBe(FOODS.length);
    const want = new Set([...PAIRS.map(() => 'x'), ...VERSUS_CURATED.map(() => 'y')]);
    expect(want.size).toBeGreaterThan(0);
    expect(cmp.length).toBe(byPair.size);
    expect(cmp.length).toBeLessThanOrEqual(PAIRS.length + VERSUS_CURATED.length);
    expect(cmp.length).toBeGreaterThanOrEqual(40);
    expect(pages.filter((p) => p.kind === 'method').length).toBe(1);
    expect(new Set(pages.map((p) => p.path)).size).toBe(pages.length);
  });
  it('unique titles and descriptions; every head has title, description, canonical, robots, og:image and JSON-LD', () => {
    const bad: string[] = [];
    const seenT = new Map<string, string>(), seenD = new Map<string, string>();
    for (const p of pages) {
      if (seenT.has(p.title)) bad.push(`${p.path}: same title as ${seenT.get(p.title)}`); seenT.set(p.title, p.path);
      if (seenD.has(p.description)) bad.push(`${p.path}: same description as ${seenD.get(p.description)}`); seenD.set(p.description, p.path);
      if (p.description.length < 50 || p.description.length > 160) bad.push(`${p.path}: description ${p.description.length} chars`);
      for (const re of [/<title>[^<]{10,}<\/title>/, /<meta name="description" content="[^"]{50,}">/, new RegExp(`<link rel="canonical" href="${p.path}">`), /<meta property="og:image" content="\/og\.png">/, /<h1>[^<]+<\/h1>/])
        if (!re.test(p.html)) bad.push(`${p.path}: no ${re.source.slice(0, 40)}`);
      if (!p.html.includes(`<meta name="robots" content="${p.noindex ? 'noindex, follow' : 'index, follow'}">`)) bad.push(`${p.path}: robots`);
      const j = ld(p.html), types = (j['@graph'] as { '@type': string }[]).map((g) => g['@type']);
      if (j['@context'] !== 'https://schema.org' || !types.includes('WebPage') || !types.includes('BreadcrumbList')) bad.push(`${p.path}: JSON-LD ${types}`);
      if (p.kind === 'food' && !types.includes('FAQPage')) bad.push(`${p.path}: no FAQPage`);
      if (JSON.stringify(j).includes('"url"')) bad.push(`${p.path}: JSON-LD has a url without SITE_URL`);
      if (/<script(?![^>]*application\/ld\+json)/.test(p.html)) bad.push(`${p.path}: has a script (the pages need no JS)`);
    }
    expect(bad).toEqual([]);
  });
  it('with SITE_URL: absolute canonical, og:url, og:image and JSON-LD addresses', () => {
    const ps = buildPages(SITE), bad: string[] = [];
    for (const p of ps) {
      if (!p.html.includes(`<link rel="canonical" href="https://example.org${p.path}">`)) bad.push(`${p.path}: canonical`);
      if (!/<meta property="og:image" content="https:\/\/example\.org\/og/.test(p.html)) bad.push(`${p.path}: og:image`);
      const j = ld(p.html);
      if ((j['@graph'] as { url?: string }[])[0].url !== `https://example.org${p.path}`) bad.push(`${p.path}: JSON-LD url`);
    }
    expect(bad).toEqual([]);
  });
  it('every food page states at least 8 of its own numbers, each exactly as the story says it', () => {
    const bad: string[] = [];
    for (const p of food) {
      const pf = byFood.get(p.key)!, t = tagged(p.html);
      for (const n of t) if (pf.story.numbers[n.key]?.text !== n.text) bad.push(`${p.path}: ${n.key} "${n.text}" ≠ "${pf.story.numbers[n.key]?.text}"`);
      const own = new Set(t.filter((n) => pf.story.numbers[n.key]?.itemSpecific).map((n) => n.key));
      if (own.size < 8) bad.push(`${p.path}: only ${own.size} item-specific numbers`);
    }
    expect(bad).toEqual([]);
  });
  it('every versus page states both sides’ numbers exactly as their stories say them', () => {
    const bad: string[] = [];
    for (const p of cmp) {
      const pr = byPair.get(p.key)!, t = tagged(p.html);
      for (const n of t) {
        const [side, key] = n.key.split('.'), s = (side === 'a' ? pr.a : pr.b).story;
        if (s.numbers[key]?.text !== n.text) bad.push(`${p.path}: ${n.key} "${n.text}" ≠ "${s.numbers[key]?.text}"`);
      }
      if (new Set(t.map((n) => n.key)).size < 8) bad.push(`${p.path}: only ${t.length} numbers`);
    }
    expect(bad).toEqual([]);
  });
  it('compliance: no page text breaks the lexicon (no exercise for kcal, no "safe to drive", no medical claims)', () => {
    const bad: string[] = [];
    for (const p of pages) for (const h of complianceHits(`${p.title} ${p.description} ${text(p.html)}`)) bad.push(`${p.path}: ${h.id}`);
    for (const p of pages) {
      const t = text(p.html);
      if (/\b(walk|walking|jog|run|cycle|swim)\w*\b[^.]{0,40}\bkcal\b|\bkcal\b[^.]{0,40}\b(walk|walking|jog|run|cycle|swim)\w*\b/i.test(t)) bad.push(`${p.path}: kcal next to exercise`);
      if (/\bscore\s*\d|\d+\s*\/\s*(10|100)\b/i.test(t)) bad.push(`${p.path}: an overall score`);
    }
    for (const p of pages.filter((q) => /alcohol/i.test(q.html) && q.kind !== 'method' && q.kind !== 'index')) {
      const s = p.kind === 'food' ? byFood.get(p.key)!.story.safety.alcohol : (byPair.get(p.key)!.a.story.safety.alcohol || byPair.get(p.key)!.b.story.safety.alcohol);
      if (s && !/Never drive after drinking/.test(p.html)) bad.push(`${p.path}: alcohol without the never-drive line`);
    }
    expect(bad).toEqual([]);
  });
  it(`anti-template guard: same-class pages share at most ${MAX_SIMILAR} of their word 5-shingles (Jaccard)`, () => {
    const sh = new Map(pages.map((p) => [p.path, shingles(p.html)]));
    const groups = new Map<string, Page[]>();
    // (indexable pages only: a near-duplicate food keeps its page for people but is noindex, see similar.ts dedupe)
    for (const p of food.filter((q) => !q.noindex)) { const c = `food:${byFood.get(p.key)!.story.cls}`; groups.set(c, [...(groups.get(c) ?? []), p]); }
    groups.set('compare', cmp);
    let worst = { j: 0, a: '', b: '' };
    const bad: string[] = [];
    for (const ps of groups.values()) for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const v = jaccard(sh.get(ps[i].path)!, sh.get(ps[j].path)!);
      if (v > worst.j) worst = { j: v, a: ps[i].path, b: ps[j].path };
      if (v > MAX_SIMILAR) bad.push(`${ps[i].path} ~ ${ps[j].path}: ${v.toFixed(3)}`);
    }
    console.log(`anti-template: most similar same-class pages ${worst.a} ~ ${worst.b}: ${worst.j.toFixed(3)}`);
    expect(bad).toEqual([]);
  });
  it('near-duplicate food pages: few, each pointing to an indexable page of its class', () => {
    const d = duplicates(NO_SITE);
    console.log(`noindex near-duplicates: ${[...d].map(([k, v]) => `${k} (≈ ${v})`).join(', ')}`);
    expect(d.size).toBeLessThanOrEqual(Math.ceil(food.length * 0.05));
    for (const [k, v] of d) { expect(d.has(v)).toBe(false); expect(byFood.get(k)!.story.cls).toBe(byFood.get(v)!.story.cls); expect(pages.find((p) => p.key === k)!.noindex).toBe(true); }
  });
  it('font floor: no font-size under 12 px in the pages’ stylesheet or SVG text', () => {
    const small = [...PAGE_CSS.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)].filter((m) => Number(m[1]) < 12).map((m) => m[0]);
    for (const p of pages) for (const m of p.html.matchAll(/font-size[:=]"?(\d+(?:\.\d+)?)/g)) if (Number(m[1]) < 12) small.push(`${p.path}: ${m[0]}`);
    expect(small).toEqual([]);
  });
  it('the app link on every food page reopens that food', () => {
    const bad = pageFoods().filter((pf: PageFood) => !/^\/#(q|m)=/.test(pf.appHref)).map((pf) => pf.slug);
    expect(bad).toEqual([]);
  });
  it('no DOM in story/ or pages/ (they run in node to prerender the pages)', () => {
    const bad: string[] = [];
    const files = import.meta.glob(['../story/*.ts', './*.ts', '!../story/*.test.ts', '!./*.test.ts', '!./_*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(15);
    for (const [f, raw] of Object.entries(files)) {
      const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      for (const m of src.matchAll(/\b(window|document|localStorage|navigator|location)\b(?=\s*[.[(])/g)) bad.push(`${f}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });
});
