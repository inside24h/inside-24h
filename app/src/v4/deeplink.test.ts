import { describe, expect, it } from 'vitest';
import { formatTime, isCuratedServing, linkFor, mealText, parsePortion, parseTime, pathHash, readLink, resolveLink, writeLink } from './deeplink';
import { analyze } from './analyze';
import { DEFAULT_PROFILE } from '../science/profile';
import { parseMeal } from './food/parse';

describe('deep link time', () => {
  it('reads minutes, hours and the old plain-number form', () => {
    expect(parseTime('45m')).toBe(45);
    expect(parseTime('2h')).toBe(120);
    expect(parseTime('1h30m')).toBe(90);
    expect(parseTime('1.5h')).toBe(90);
    expect(parseTime('90')).toBe(90); // old links: #t=90
    expect(parseTime('0.4m')).toBe(0.4);
    expect(parseTime('99h')).toBe(1440); // clamped to the day
    expect(parseTime('soon')).toBeNull();
    expect(parseTime('')).toBeNull();
    expect(parseTime(null)).toBeNull();
  });
  it('writes short, readable times that read back to the same minute', () => {
    expect(formatTime(45)).toBe('45m');
    expect(formatTime(120)).toBe('2h');
    expect(formatTime(90.4)).toBe('1h30m');
    expect(formatTime(0.43)).toBe('0.4m');
    for (const m of [0, 0.4, 3.2, 5, 45, 59, 60, 61, 125, 719, 1440]) expect(parseTime(formatTime(m))).toBeCloseTo(m, 5);
  });
  it('accepts only the app portions', () => {
    expect(parsePortion('0.5')).toBe(0.5);
    expect(parsePortion('½')).toBe(0.5);
    expect(parsePortion('3')).toBe(3);
    expect(parsePortion('7')).toBe(1);
    expect(parsePortion(null)).toBe(1);
  });
});

describe('deep link round trip', () => {
  it('encodes food, amount, minute, view and comparison partner', () => {
    const h = writeLink({ q: 'cola', n: 2, t: 45, view: 'full', vs: 'glass of water' });
    expect(h).toBe('#q=cola&n=2&t=45m&view=full&vs=glass+of+water');
    expect(readLink(h)).toEqual({ q: 'cola', p: undefined, n: 2, t: 45, view: 'full', vs: 'glass of water' });
  });
  it('round-trips meals with grams and a "+"', () => {
    const l = { q: '118 g Banana + 250 g Milk', n: 0.5, t: 90, view: 'detailed' as const, vs: '30 g Almonds' };
    expect(readLink(writeLink(l))).toEqual({ ...l, p: undefined });
  });
  it('leaves defaults out', () => {
    expect(writeLink({ q: 'banana', n: 1, t: null, view: 'simple' })).toBe('#q=banana');
    expect(writeLink({})).toBe('');
  });
  it('keeps unrelated keys, drops stale UI keys and old aliases', () => {
    const h = writeLink({ q: 'cola', t: 20 }, '#p=espresso&t=5&dose=120&city=Zagreb&organ=liver&panel=body&compare=water');
    const p = new URLSearchParams(h.slice(1));
    expect(p.get('q')).toBe('cola');
    expect(p.get('t')).toBe('20m');
    expect(p.get('dose')).toBe('120');
    expect(p.get('city')).toBe('Zagreb');
    expect(p.has('p') || p.has('organ') || p.has('panel') || p.has('compare')).toBe(false);
  });
});

describe('old links keep working', () => {
  it('#q=banana', () => {
    expect(readLink('#q=banana')).toEqual({ q: 'banana', p: undefined, n: 1, t: null, view: 'simple', vs: undefined });
  });
  it('#q=… encoded with encodeURIComponent', () => {
    expect(readLink(`#q=${encodeURIComponent('118 g Banana + 250 g Milk')}`).q).toBe('118 g Banana + 250 g Milk');
  });
  it('#p=cola&t=90&view=detailed', () => {
    expect(readLink('#p=cola&t=90&view=detailed')).toMatchObject({ p: 'cola', t: 90, view: 'detailed', n: 1 });
  });
  it('#compare=… is the comparison partner', () => {
    expect(readLink('#q=cola&compare=diet%20cola').vs).toBe('diet cola');
  });
  it('junk does not break anything', () => {
    expect(readLink('#t=abc&n=9&view=weird')).toEqual({ q: undefined, p: undefined, n: 1, t: null, view: 'simple', vs: undefined });
    expect(readLink('')).toMatchObject({ n: 1, t: null, view: 'simple' });
  });
});

describe('food text in links', () => {
  it('uses the shortest text that parses back to the same food and grams', () => {
    expect(mealText(parseMeal('1 can of cola'))).toBe('cola');
    expect(mealText(parseMeal('glass of water'))).toBe('glass of water');
    expect(mealText(parseMeal('1 banana'))).toBe('banana');
    expect(mealText(parseMeal('200 g banana'))).toBe('200 g Banana');
  });
  it('round-trips through the hash', () => {
    for (const q of ['1 banana', 'pizza', 'beer', '200 g banana', '1 banana + glass of milk']) {
      const parts = parseMeal(q);
      const back = parseMeal(readLink(writeLink({ q: mealText(parts) })).q!);
      expect(back.map((p) => [p.food.id, Math.round(p.grams)])).toEqual(parts.map((p) => [p.food.id, Math.round(p.grams)]));
    }
  });
  it('curated servings are recognised (they reopen in their detailed model)', () => {
    expect(isCuratedServing(parseMeal('cola'))).toBe(true);
    expect(isCuratedServing(parseMeal('2 cans of cola'))).toBe(false);
    expect(isCuratedServing(parseMeal('banana'))).toBe(false);
  });
});

describe('meal deep links (#m=)', () => {
  it('round-trips a meal exactly: ids, servings, grams, order', async () => {
    const { mealFromCode, mealCode, PRESETS, presetParts } = await import('./food/meal');
    const { linkParts } = await import('./deeplink');
    const meal = [...mealFromCode('hamburger fries*2 cola'), ...parseMeal('200 g rice')];
    const h = writeLink({ ...linkFor(meal), n: 1, t: 90 });
    expect(h).toBe('#m=hamburger+fries*2+cola+rice-white*200g&t=1h30m');
    const back = linkParts(readLink(h));
    expect(back.map((p) => p.food.id)).toEqual(meal.map((p) => p.food.id));
    back.forEach((p, i) => expect(p.grams).toBeCloseTo(meal[i].grams, 0));
    // every preset survives the trip
    for (const pr of PRESETS) {
      const parts = presetParts(pr);
      expect(parts.length).toBeGreaterThan(1);
      expect(mealCode(linkParts(readLink(writeLink(linkFor(parts)))))).toBe(mealCode(parts));
    }
  });
  it('keeps old links working and ignores junk in m', async () => {
    const { linkParts } = await import('./deeplink');
    expect(linkParts(readLink('#q=118%20g%20Banana%20%2B%20250%20g%20Milk')).map((p) => p.food.id)).toEqual(['banana', expect.stringMatching(/^milk/)]);
    expect(linkParts(readLink('#m=nope+cola*99+banana*0'))).toEqual([]);
    expect(linkParts(readLink('#m=cola*0.5')).map((p) => Math.round(p.grams))).toEqual([171]);
    // a single food keeps the short text form
    expect(writeLink(linkFor(parseMeal('banana')))).toBe('#q=banana');
    // max 5 things
    expect(linkParts(readLink('#m=cola+banana+apple+pizza+beer+water')).length).toBe(5);
  });
  it('passes other keys through and m wins over q', () => {
    expect(writeLink({ m: 'cola banana', q: 'x' }, '#dose=80')).toBe('#m=cola+banana&dose=80');
  });
});

describe('broken, old and hand-edited links never crash (QA 2026-10-15 #3, #17)', () => {
  it('an unknown comparison partner is ignored and reported, the food still opens', () => {
    const r = resolveLink('#q=cola&vs=nonsense');
    expect(r.base[0].food.id).toBe('cola');
    expect(r.vs).toBeUndefined();
    expect(r.vsMiss).toBe('nonsense');
    const r2 = resolveLink('#q=cola&t=999h&n=99&vs=nonsense');
    expect(r2.link).toMatchObject({ t: 1440, n: 1 });
    expect(r2.vs).toBeUndefined();
  });
  it('a known partner is resolved', () => {
    const r = resolveLink('#q=cola&n=2&t=45m&vs=water');
    expect(r.vs?.[0].food.id).toBe('water');
    expect(r.vsMiss).toBeUndefined();
  });
  it('an unknown food is reported as a miss, never silently replaced', () => {
    expect(resolveLink('#q=zzzz')).toMatchObject({ base: [], miss: 'zzzz' });
    expect(resolveLink('#m=zzzz*2').miss).toBe('zzzz*2');
    expect(resolveLink('#p=nonsense').miss).toBe('nonsense');
    expect(resolveLink('#q=&t=').miss).toBeUndefined(); // nothing asked for: plain start screen
    expect(resolveLink('').miss).toBeUndefined();
    expect(resolveLink('#p=cola').miss).toBeUndefined();
  });
  it('Object.prototype names are just unknown words', () => {
    for (const w of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
      expect(() => resolveLink(`#q=${w}`)).not.toThrow();
      expect(() => resolveLink(`#m=${w}*2`)).not.toThrow();
      expect(resolveLink(`#p=${w}`).miss).toBe(w);
      expect(resolveLink(`#m=${w}`).base).toEqual([]);
      expect(() => resolveLink(`#q=cola&vs=${w}`)).not.toThrow();
    }
  });
  it('survives garbage of every kind', () => {
    const junk = ['#', '#&&&', '#q', '#q=%', '#q=%E0%A4%A', '#t=abc', '#t=-5', '#t=1e9', '#n=NaN', '#n=-1', '#view=<script>', '#vs=', '#vs=%00',
      '#q=' + 'a'.repeat(5000), '#m=' + 'cola+'.repeat(50), '#q=🍕🍺', '#q=1e309 g cola', '#q=-3 cola', '#q=0 g banana', '#compare=zzz', '#q=cola&q=water'];
    for (const h of junk) {
      const r = resolveLink(h);
      expect(r.link.n).toBeGreaterThan(0);
      expect(r.link.t === null || (r.link.t >= 0 && r.link.t <= 1440)).toBe(true);
      expect(['simple', 'full', 'detailed']).toContain(r.link.view);
      for (const p of r.base) expect(Number.isFinite(p.grams)).toBe(true);
    }
    // random strings: a cheap fuzz
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const chars = 'abcz019 +*&=#%gmlh.,-_~ćš';
    for (let i = 0; i < 300; i++) {
      const s = Array.from({ length: 1 + Math.floor(rnd() * 30) }, () => chars[Math.floor(rnd() * chars.length)]).join('');
      expect(() => resolveLink(`#q=${s}&m=${s}&vs=${s}&t=${s}&n=${s}`)).not.toThrow();
    }
  });
  it('whatever a link resolves to can be analysed (the Compare view does this for the partner)', () => {
    for (const h of ['#q=cola&vs=water', '#q=zzzz&vs=beer', '#m=hamburger+fries*2+cola&vs=1+apple']) {
      const r = resolveLink(h);
      if (r.base.length) expect(() => analyze(r.base, DEFAULT_PROFILE)).not.toThrow();
      if (r.vs) expect(() => analyze(r.vs!, DEFAULT_PROFILE)).not.toThrow();
    }
  });
});

// phase P3: a static page's address opens the same food (or pair) in the app
describe('page addresses', () => {
  it('maps /food/<id>/ and /compare/<a>-vs-<b>/ to the app hash; anything else to null', () => {
    expect(pathHash('/food/cola/')).toBe('#q=cola');
    expect(pathHash('/food/banana')).toBe('#q=banana');
    const r = resolveLink(pathHash('/compare/filter-coffee-vs-black-tea/')!);
    expect(r.base[0].food.id).toBe('filter-coffee');
    expect(r.vs?.[0].food.id).toBe('black-tea');
    expect(resolveLink(pathHash('/food/beer.radler/')!).base[0].food.v).toBe('radler');
    for (const p of ['/', '/food/', '/food/no-such-food/', '/method/', '/compare/cola/', '/food/constructor/', '/food/__proto__/']) expect(pathHash(p)).toBeNull();
  });
});
describe('phase P5: the explorables in the link', () => {
  it('g = a You Draw It guess, w = a what-if state: written, read back, junk dropped', () => {
    const g = '0123456789abcdefghijklmn';
    const h = writeLink({ q: 'coffee', g, w: 'd960_b1380_m2' });
    expect(readLink(h)).toMatchObject({ g, w: 'd960_b1380_m2' });
    expect(readLink('#q=coffee&g=0123&w=d960_zz').g).toBeUndefined();
    expect(readLink('#q=coffee&g=0123&w=d960_zz').w).toBeUndefined();
    expect(readLink('#q=coffee&w=').w).toBe(''); // (an empty what-if: the panel open, nothing changed yet)
    expect(writeLink({ q: 'coffee' }, `#g=${g}&w=d960&dose=2`)).toBe('#q=coffee&dose=2'); // closed: gone; other keys kept
  });
});
