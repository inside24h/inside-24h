// Phase P3: the curated versus list (owner decision: versus pages come only from a curated list, never every pair).
import { describe, expect, it } from 'vitest';
import { FOOD_BY_ID } from '../food/parse';
import { buildPages } from '../pages/entry';
import { pagePairs } from '../pages/data';
import { NO_SITE } from '../pages/site';
import { PAIRS, VERSUS_CURATED } from './versus-curated';
import { axisWinners } from './versus';
import { AXIS_KEYS } from './types';

describe('phase P3: curated versus pages', () => {
  it('every curated row names two different database foods, with a search phrase', () => {
    const bad: string[] = [];
    for (const c of VERSUS_CURATED) {
      for (const r of [c.a, c.b]) if (!FOOD_BY_ID[r.split('@')[0]]) bad.push(`${c.q}: unknown food ${r}`);
      if (c.a === c.b) bad.push(`${c.q}: the same food twice`);
      if (!/ vs /.test(c.q)) bad.push(`${c.q}: no "vs"`);
    }
    expect(bad).toEqual([]);
  });
  it('every pair resolves to one page, and the /compare/ pages are exactly the curated list (no generated pairs)', () => {
    const ps = pagePairs();
    expect(ps.length).toBeLessThanOrEqual(PAIRS.length + VERSUS_CURATED.length);
    expect(ps.length).toBeGreaterThanOrEqual(40);
    expect(ps.length).toBeLessThanOrEqual(80);
    const urls = buildPages(NO_SITE).filter((p) => p.path.startsWith('/compare/') && p.path !== '/compare/');
    expect(urls.map((p) => p.key).sort()).toEqual(ps.map((p) => p.slug).sort());
    // every curated row is on the list (a row that repeats one of the app's PAIRS is that page)
    for (const c of VERSUS_CURATED) expect(ps.some((p) => (p.a.food.id === c.a.split('@')[0] && p.b.food.id === c.b.split('@')[0]) || (p.a.food.id === c.b.split('@')[0] && p.b.food.id === c.a.split('@')[0]))).toBe(true);
  });
  it('every pair parts on at least one measure, or declares what it has in common', () => {
    const bad = pagePairs().filter((p) => { const w = axisWinners(p.a.story, p.b.story); return AXIS_KEYS.every((k) => w[k] === null) && !p.frame; }).map((p) => p.slug);
    expect(bad).toEqual([]);
  });
});
