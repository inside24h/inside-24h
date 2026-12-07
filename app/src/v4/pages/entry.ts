// Phase P3: the prerender entry. vite.pages.config.ts builds this file (with the whole model) into
// dist-pages/prerender.mjs; scripts/make-site-split.mjs imports it to write site/food/…, site/compare/…, site/method/
// and the sitemap, and scripts/make-og-pages.mjs imports it for the link-preview cards.
import { pageFoods, pagePairs, type PageFood, type PagePair } from './data';
import { foodCard, pairCard, type OgCard } from './og';
import { renderComparePage } from './renderComparePage';
import { renderFoodPage } from './renderFoodPage';
import { renderCompareIndex, renderFoodIndex, renderMethodPage } from './renderMethodPage';
import type { Page, PageCtx } from './site';
import { dedupe } from './similar';

export { CONTENT_UPDATED, NO_SITE } from './site';
export type { Page, PageCtx } from './site';
export type { OgCard } from './og';

/** Up to `n` other foods of the same class, closest in kcal (ties by name): the "Similar foods" links. */
function similarTo(pf: PageFood, all: PageFood[], n = 6): PageFood[] {
  const k = pf.story.numbers.kcal?.value ?? 0;
  return all.filter((o) => o !== pf && o.story.cls === pf.story.cls)
    .sort((x, y) => Math.abs((x.story.numbers.kcal?.value ?? 0) - k) - Math.abs((y.story.numbers.kcal?.value ?? 0) - k) || x.slug.localeCompare(y.slug))
    .slice(0, n);
}
const pairsOf = (pf: PageFood, pairs: PagePair[]) => pairs.filter((p) => p.a.food.id === pf.food.id || p.b.food.id === pf.food.id);

/** Food pages that nearly duplicate a more-searched one (similar.ts): id → the page kept in the index. Keep-first
 *  order: foods in more curated comparisons first (people search them more), then database order. */
let dups: Map<string, string> | null = null;
export function duplicates(ctx: PageCtx): Map<string, string> {
  if (dups) return dups;
  const foods = pageFoods(), pairs = pagePairs();
  const pop = (pf: PageFood) => pairsOf(pf, pairs).length;
  const order = foods.map((pf, i) => ({ pf, i })).sort((x, y) => pop(y.pf) - pop(x.pf) || x.i - y.i).map((z) => z.pf);
  const draft = order.map((pf) => ({ key: pf.slug, group: pf.story.cls, html: renderFoodPage(ctx, pf, { pairs: [], similar: [] }).html }));
  return (dups = new Map([...dedupe(draft)].map(([k, v]) => [k, v.like])));
}

/** Every static page: the food pages, the curated versus pages, the method page and the two index pages. */
export function buildPages(ctx: PageCtx): Page[] {
  const foods = pageFoods(), pairs = pagePairs(), dup = duplicates(ctx);
  const bySlug = new Map(foods.map((f) => [f.slug, f]));
  return [
    ...foods.map((pf) => renderFoodPage(ctx, pf, { pairs: pairsOf(pf, pairs), similar: similarTo(pf, foods), ...(dup.has(pf.slug) ? { dupOf: bySlug.get(dup.get(pf.slug)!)! } : {}) })),
    ...pairs.map((p) => renderComparePage(ctx, p)),
    renderMethodPage(ctx, { foods: foods.length, pairs: pairs.length }),
    renderFoodIndex(ctx, foods),
    renderCompareIndex(ctx, pairs),
  ];
}

/** Every page's preview card (the index and method pages use the site's /og.png). */
export function ogCards(): OgCard[] {
  return [...pageFoods().map(foodCard), ...pagePairs().map(pairCard)];
}
