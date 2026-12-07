// Phase P3: what the static pages are made of. One page per food in the database (its usual serving), and one versus
// page per curated pair (story/versus-curated.ts: Compare's PAIRS + the owner's list). Never a page for every pair.
import { analyze, type Analysis } from '../analyze';
import { FOODS, FOOD_BY_ID, gramsPart, parseMeal, servingPart, type Food, type Part } from '../food/parse';
import { mealText, writeLink, linkFor } from '../deeplink';
import { storyOf } from '../story/foodStory';
import type { FoodStory } from '../story/types';
import { PAIRS, VERSUS_CURATED } from '../story/versus-curated';
import { PAGE_PROFILE } from './site';

export interface PageFood { slug: string; food: Food; parts: Part[]; x: Analysis; story: FoodStory; /** the app opened on this food */ appHref: string }
export interface PagePair { slug: string; q: string; a: PageFood; b: PageFood; frame?: string; /** the app's Compare opened on this pair */ appHref: string; fromApp: boolean }

/** A food's page address segment: its database id ("red-wine"); the base foods' ids are already URL-safe. */
export const foodSlug = (f: Food) => f.id;

const memo = new Map<string, PageFood>();
/** One food (at `parts`) as a page sees it, computed once. */
export function pageFoodOf(parts: Part[], slug: string): PageFood {
  const key = `${slug}|${parts.map((p) => `${p.food.id}@${Math.round(p.grams)}`).join('+')}`;
  let pf = memo.get(key);
  if (!pf) {
    const x = analyze(parts, PAGE_PROFILE);
    pf = { slug, food: parts[0].food, parts, x, story: storyOf(x, parts, PAGE_PROFILE), appHref: `/${writeLink({ ...linkFor(parts) })}` };
    memo.set(key, pf);
  }
  return pf;
}

let foods: PageFood[] | null = null;
/** Every food page, in database order. */
export function pageFoods(): PageFood[] {
  return (foods ??= FOODS.map((f) => pageFoodOf([servingPart(f, 1)], foodSlug(f))));
}
/** The page of one food id (null when the id is not a database food). */
export const pageFoodById = (id: string): PageFood | null => (FOOD_BY_ID[id] ? pageFoodOf([servingPart(FOOD_BY_ID[id], 1)], id) : null);

/** "water" or "water@330" (grams) → parts. */
function refParts(ref: string): Part[] {
  const [id, g] = ref.split('@');
  const f = FOOD_BY_ID[id];
  if (!f) return [];
  return [g ? gramsPart(f, Number(g)) : servingPart(f, 1)];
}

let pairs: PagePair[] | null = null;
/** Every versus page: Compare's PAIRS first (as the app parses them), then the curated list; one page per address. */
export function pagePairs(): PagePair[] {
  if (pairs) return pairs;
  const out: PagePair[] = [], seen = new Set<string>();
  const add = (pa: Part[], pb: Part[], q: string, fromApp: boolean, frame?: string) => {
    if (pa.length !== 1 || pb.length !== 1) throw new Error(`versus pair does not resolve to one food each: ${q}`);
    const slug = `${foodSlug(pa[0].food)}-vs-${foodSlug(pb[0].food)}`;
    if (seen.has(slug)) return;
    seen.add(slug);
    const a = pageFoodOf(pa, foodSlug(pa[0].food)), b = pageFoodOf(pb, foodSlug(pb[0].food));
    const appHref = `/${writeLink({ q: mealText(pa), vs: mealText(pb) })}`;
    out.push({ slug, q, a, b, appHref, fromApp, ...(frame ? { frame } : {}) });
  };
  const short = (s: string) => s.replace(/^(1 can of |glass of |1 |\d+ ml of )/, '');
  for (const [x, y] of PAIRS) { const sx = short(x), sy = short(y); add(parseMeal(x), parseMeal(y), `${sx.charAt(0).toUpperCase()}${sx.slice(1)} vs ${sy}`, true); }
  for (const c of VERSUS_CURATED) add(refParts(c.a), refParts(c.b), c.q, false, c.frame);
  return (pairs = out);
}

/** Where a food stands among all the food pages on one number (per serving): the share of foods with less, and its two
 *  nearest neighbours. Only foods that have the number count (caffeine among caffeinated ones, the sugar rise among foods
 *  with a curve). */
export interface Standing { key: string; share: number; of: number; below: PageFood | null; above: PageFood | null }
export function standingOf(pf: PageFood, key: string): Standing | null {
  const v = pf.story.numbers[key]?.value;
  if (v === undefined) return null;
  const xs = pageFoods().filter((o) => o.story.numbers[key] !== undefined && (key !== 'caffeineMg' || o.story.numbers[key].value >= 1));
  if (xs.length < 20) return null;
  const less = xs.filter((o) => o.story.numbers[key].value < v).length;
  const others = xs.filter((o) => o.food.id !== pf.food.id).sort((a, b) => a.story.numbers[key].value - b.story.numbers[key].value || a.slug.localeCompare(b.slug));
  const below = [...others].reverse().find((o) => o.story.numbers[key].value <= v) ?? null, above = others.find((o) => o.story.numbers[key].value > v) ?? null;
  return { key, share: Math.round((100 * less) / xs.length), of: xs.length, below, above };
}
