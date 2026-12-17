// The comparison video's guess and its answer (2026-10-24 round 4: "the guess was never answered"). The video asks
// one question the model can answer CLEARLY for this pair, shows the answer the moment it is decided ("Beer is out
// of the stomach first: after about 50 min"), and the end card asks "Did you guess right?" about that answer, with
// the overall verdict (analyze.ts verdictOf) as a separate line. A question whose answer is a tie or a near-tie is
// never asked: then the next question is tried, and if none is clear there is no guess at all.

import { isPluralName, lowerName } from './video-names';
export type GuessKind = 'stomach' | 'blood' | 'sugar' | 'bedtime' | 'alcohol' | 'sugarG' | 'kcal' | 'nutrient';
export interface GuessSide {
  name: string;
  alcohol?: boolean;
  /** round 5: how much went in (the most the stomach held, ml or g): the stomach race is only asked when both are
   *  within ±10 % (critic: 30 ml espresso vs 500 ml beer, 330 ml cola vs 250 ml water made it trivial) */ amount?: number;
  /** what is in the stomach per minute (0..1440), from the route model */ stomach?: ArrayLike<number> | null;
  /** caffeine (mg in the body) and blood alcohol (g/L) per minute */ caffeine?: ArrayLike<number> | null; bac?: ArrayLike<number> | null;
  /** blood sugar change per minute (mmol/L), when the food has a measured curve */ sugar?: ArrayLike<number> | null;
  /** round 13: grams of alcohol */ alcoholG?: number;
  /** round 15: grams of sugar */ sugarG?: number;
  /** round 18: the portion, in g (or ml) and as said ("330 ml") */ grams?: number; portion?: string;
  /** round 16: kcal */ kcal?: number;
  /** phase P4: grams of protein, fiber and fat, mg of sodium (a question when the others would be a tie) */ protein?: number; fiber?: number; fat?: number; sodium?: number;
}
export interface Guess {
  kind: GuessKind; question: string;
  winner: 0 | 1;          // the side that is out first / rises more
  decidedMin: number;     // the minute the answer is decided (the winner is out; or the bigger peak)
  answer1: string; answer2: string; // the answer beat ("Beer is out first." / "Out of the stomach after about 50 min.")
  recap: string;          // end card: "Answer: beer left the stomach first."
  progress: [Float32Array, Float32Array]; // the race bars, 0..1 per minute (1 = out)
}
const N = 1441;
/** First minute after the most it held that it is under 3 % of that (out), or undefined. */
export function outAt(series: ArrayLike<number> | null | undefined, floor = 0): number | undefined {
  if (!series || series.length < N) return undefined;
  let mx = 0, full = 0;
  for (let m = 0; m < N; m++) if (series[m] > mx) { mx = series[m]; full = m; }
  if (mx <= floor) return undefined;
  for (let m = full + 1; m < N; m++) if (series[m] < Math.max(mx * 0.03, floor)) return m;
  return undefined;
}
function race(series: ArrayLike<number>, floor = 0): Float32Array {
  let mx = 0, full = 0; for (let m = 0; m < N; m++) if (series[m] > mx) { mx = series[m]; full = m; }
  const done = outAt(series, floor) ?? Infinity;
  return Float32Array.from({ length: N }, (_, m) => (m <= full ? 0 : m >= done ? 1 : Math.max(0, Math.min(0.99, 1 - series[m] / (mx || 1)))));
}
/** "about 50 min", "about 3 h", "about 1½ h" (plain words for the answer). */
export function aboutTime(min: number): string {
  if (min < 55) return `about ${Math.max(5, Math.round(min / 5) * 5)} min`;
  const h = Math.round(min / 30) / 2, whole = Math.floor(h);
  return `about ${whole}${h - whole >= 0.5 ? '½' : ''} h`;
}
/** Two times are clearly different: at least 15 minutes and 25 % apart. */
export const clearlyApart = (a: number, b: number) => Math.abs(a - b) >= Math.max(15, 0.25 * Math.max(a, b));
const the = (n: string) => n;
/** Both sides about the same amount (±10 %): a fair race out of the stomach. Unknown amounts are measured from the
 *  stomach curves. */
export function sameAmount(a: GuessSide, b: GuessSide): boolean {
  const amt = (s: GuessSide) => s.amount ?? (s.stomach ? Math.max(0, ...Array.from(s.stomach)) : NaN);
  const x = amt(a), y = amt(b);
  // (round 14, owner: a comparison states its typical servings on screen first, so servings within 30 % race fairly:
  // a 250 ml glass of water vs a 330 ml can; 30 ml of espresso vs 500 ml of beer still never does)
  return x > 0 && y > 0 && Math.abs(x - y) <= 0.3 * Math.max(x, y);
}

/** The clearest question for this pair, or null when the model does not separate them clearly. */
/** Phase 4b (critique M5: both comparisons opened on the same "Guess: which has more sugar?"): each question has a few
 *  wordings with the same meaning; the pair's seed picks one (the same pair always asks it the same way). */
export const QUESTION_POOL: Record<string, readonly string[]> = {
  'Guess: which leaves your stomach first?': ['Guess: which leaves your stomach first?', 'Guess: which is out of your stomach first?', 'Guess: which one clears your stomach first?'],
  'Guess: which leaves your blood first?': ['Guess: which leaves your blood first?', 'Guess: which is out of your blood first?', 'Guess: which one clears your blood first?'],
  'Guess: which is still in you at bedtime?': ['Guess: which is still in you at bedtime?', 'Guess: which one lasts until bedtime?', 'Guess: which is still there at bedtime?'],
  'Guess: which raises your blood sugar more?': ['Guess: which raises your blood sugar more?', 'Guess: which pushes your blood sugar higher?', 'Guess: which spikes your blood sugar more?'],
  'Guess: which has more sugar?': ['Guess: which has more sugar?', 'Guess: which one hides more sugar?', 'Guess: which packs more sugar?', 'Guess: more sugar, left or right?'],
  // (phase P2b, critique M2: servings of another size asked per 100 ml or g)
  'Guess: which has more sugar per 100 ml?': ['Guess: which has more sugar per 100 ml?', 'Guess: per 100 ml, which has more sugar?', 'Guess: more sugar per 100 ml, left or right?'],
  'Guess: which has more sugar per 100 g?': ['Guess: which has more sugar per 100 g?', 'Guess: per 100 g, which has more sugar?', 'Guess: more sugar per 100 g, left or right?'],
  'Guess: which brings more alcohol?': ['Guess: which brings more alcohol?', 'Guess: which one has more alcohol?', 'Guess: more alcohol, left or right?'],
  'Guess: which has more calories?': ['Guess: which has more calories?', 'Guess: which one packs more calories?', 'Guess: more calories, left or right?'],
  // (phase 4j, critique M1: 115 g of soft pretzel vs 28 g of peanuts asked "which has more calories?": servings that
  // differ are asked about as servings, the amounts under the names, and answered with both)
  'Guess: which serving has more calories?': ['Guess: which serving has more calories?', 'Guess: which serving packs more calories?', 'Guess: more calories per serving, left or right?'],
  // (phase P4: when the plain questions would be a tie, the nutrient the two differ most in)
  'Guess: which has more calories per 100 g?': ['Guess: which has more calories per 100 g?', 'Guess: per 100 g, which has more calories?', 'Guess: gram for gram, which has more calories?'],
  'Guess: which has more protein?': ['Guess: which has more protein?', 'Guess: which one packs more protein?', 'Guess: more protein, left or right?'],
  'Guess: which has more fiber?': ['Guess: which has more fiber?', 'Guess: which one brings more fiber?', 'Guess: more fiber, left or right?'],
  'Guess: which has more fat?': ['Guess: which has more fat?', 'Guess: which one has more fat?', 'Guess: more fat, left or right?'],
  'Guess: which has more protein per 100 g?': ['Guess: which has more protein per 100 g?', 'Guess: per 100 g, which has more protein?'],
  'Guess: which has more fiber per 100 g?': ['Guess: which has more fiber per 100 g?', 'Guess: per 100 g, which has more fiber?'],
  'Guess: which has more fat per 100 g?': ['Guess: which has more fat per 100 g?', 'Guess: per 100 g, which has more fat?'],
};
/** Phase P4 (roadmap "comparisons without ties", AU-A1.7 "Almost the same. 15 g vs 16 g"): a question is asked only when
 *  its answer differs by at least this share of the larger value (and the ask's own least gap). */
export const TIE_SHARE = 0.1;
export const askedAs = (q: string, seed = 0) => { const p = QUESTION_POOL[q]; return p ? p[Math.abs(Math.floor(seed)) % p.length] : q; };
/** Phase P4: the nutrient a 'nutrient' question asks about, the story number it says and how a card would say it (so
 *  neither side says it before the answer). */
export type GuessNutrient = 'protein' | 'fiber' | 'fat' | 'sugar' | 'sodium';
export const nutrientAsked = (question: string): GuessNutrient => (/protein/.test(question) ? 'protein' : /fiber/.test(question) ? 'fiber' : /sodium/.test(question) ? 'sodium' : /sugar/.test(question) ? 'sugar' : 'fat');
export const NUTRIENT_KEYS: Record<GuessNutrient, string[]> = { protein: ['proteinG'], fiber: ['fiberG'], fat: ['fatG'], sugar: ['sugarG', 'sugarCubes'], sodium: ['sodiumMg'] };
export const nutrientSaid = (n: GuessNutrient): RegExp => (n === 'sodium' ? /\d+ mg (?:of )?sodium\b|\bsodium:? \d+ mg/i : n === 'sugar' ? /\d+(?:\.\d+)? g of sugar|teaspoons? of sugar/ : new RegExp(`\d+(?:\.\d+)? g (?:of )?${n}\b`));
export function chooseGuess(a: GuessSide, b: GuessSide, opts: { bedMin?: number; seed?: number } = {}): Guess | null {
  const g = chooseGuess0(a, b, opts);
  return g && opts.seed !== undefined ? { ...g, question: askedAs(g.question, opts.seed) } : g;
}
function chooseGuess0(a: GuessSide, b: GuessSide, opts: { bedMin?: number } = {}): Guess | null {
  const sides = [a, b];
  const anyAlcohol = !!(a.alcohol || b.alcohol);
  // 1) out of the stomach first
  const so = sides.map((s) => outAt(s.stomach));
  if (so[0] !== undefined && so[1] !== undefined && sameAmount(a, b) && clearlyApart(so[0], so[1])) {
    const w = (so[0] < so[1] ? 0 : 1) as 0 | 1;
    return { kind: 'stomach', question: 'Guess: which leaves your stomach first?', winner: w, decidedMin: so[w]!,
      answer1: `First out: ${the(sides[w].name)}.`, answer2: `Out of the stomach in ${aboutTime(so[w]!)}.`,
      recap: `Answer: ${sides[w].name} left the stomach first.`, progress: [race(a.stomach!), race(b.stomach!)] };
  }
  // 2) out of the blood first (alcohol under 0.005 g/L; caffeine under 10 mg); one still there at 24 h counts as later
  const blood = (s: GuessSide) => (s.bac && Math.max(...Array.from(s.bac)) > 0.05 ? { out: outAt(s.bac, 0.005), series: s.bac, floor: 0.005 }
    : s.caffeine && Math.max(...Array.from(s.caffeine)) >= 20 ? { out: outAt(s.caffeine, 10), series: s.caffeine, floor: 10 } : null);
  const bl = sides.map(blood);
  // (round 6, critic P0: "which leaves your blood first?" was won by the beer, with an unstated "under 10 mg" for
  // caffeine. With alcohol on a side the blood question is never asked; "still in you at bedtime" is, below)
  // (round 13, critic P1-3: red wine vs beer asked nothing): two alcoholic drinks race out of the blood too; the
  // honesty card "Faster out ≠ better for you." goes with it (share.ts)
  if ((!anyAlcohol || (a.alcohol && b.alcohol)) && bl[0] && bl[1]) {
    const t = bl.map((x) => x!.out ?? 1e9);
    if (Math.min(t[0], t[1]) < 1e9 && clearlyApart(Math.min(t[0], 1440), Math.min(t[1], 1440))) {
      const w = (t[0] < t[1] ? 0 : 1) as 0 | 1;
      return { kind: 'blood', question: 'Guess: which leaves your blood first?', winner: w, decidedMin: t[w],
        answer1: `First out: ${the(sides[w].name)}.`, answer2: `Out of the blood in ${aboutTime(t[w])}.`,
        recap: `Answer: ${sides[w].name} left the blood first.`, progress: [race(bl[0].series, bl[0].floor), race(bl[1].series, bl[1].floor)] };
    }
  }
  // 2b) with alcohol on a side: which is still in you at bedtime (each side says how much; nobody "wins")
  const bed = opts.bedMin !== undefined ? Math.round(opts.bedMin) : -1;
  if (anyAlcohol && bed >= 60 && bed <= 1440) {
    const left = sides.map((s) => (s.bac ? { still: (s.bac[bed] ?? 0) >= 0.01, what: 'alcohol' as const, v: s.bac[bed] ?? 0 } : s.caffeine ? { still: (s.caffeine[bed] ?? 0) >= 5, what: 'caffeine' as const, v: s.caffeine[bed] ?? 0 } : null));
    if (left[0] && left[1] && left[0].still !== left[1].still) {
      const w = (left[0].still ? 0 : 1) as 0 | 1, x = left[w]!, other = sides[1 - w].name;
      const flat = Float32Array.from({ length: N }, () => 0);
      return { kind: 'bedtime', question: 'Guess: which is still in you at bedtime?', winner: w, decidedMin: bed,
        answer1: `Still in you at bedtime: ${the(sides[w].name)}.`,
        answer2: x.what === 'caffeine' ? `About ${Math.round(x.v)} mg of caffeine. The ${other.toLowerCase()} is out.` : `Some alcohol. The ${other.toLowerCase()} is out.`,
        recap: `Answer: ${sides[w].name} was still in you at bedtime.`, progress: [flat, flat] };
    }
  }
  // 3) the bigger blood sugar rise (only when both have a measured curve, and the peaks differ clearly)
  const pk = sides.map((s) => { if (!s.sugar) return null; let mx = 0, at = 0; for (let m = 0; m < Math.min(N, s.sugar.length); m++) if (s.sugar[m] > mx) { mx = s.sugar[m]; at = m; } return { mx, at }; });
  // (round 12, critic P1-2: hamburger vs cola, +1.7 vs +2.3 mmol/L, asked nothing; the verdict already names that
  // difference: 0.5 mmol/L and a fifth of the bigger rise are clearly apart)
  if (pk[0] && pk[1] && Math.abs(pk[0].mx - pk[1].mx) >= 0.5 && Math.abs(pk[0].mx - pk[1].mx) >= 0.2 * Math.max(pk[0].mx, pk[1].mx)) {
    const w = (pk[0].mx > pk[1].mx ? 0 : 1) as 0 | 1;
    const rel = (s: ArrayLike<number>, mx: number) => Float32Array.from({ length: N }, (_, m) => Math.max(0, Math.min(1, (s[m] ?? 0) / (mx || 1))));
    const top = Math.max(pk[0].mx, pk[1].mx);
    return { kind: 'sugar', question: 'Guess: which raises your blood sugar more?', winner: w, decidedMin: pk[w]!.at,
      // (phase P2: the answer says both rises, against your usual level, as the gauges do)
      answer1: `Bigger rise: ${the(sides[w].name)}.`, answer2: `Up about ${Math.round((100 * pk[w]!.mx) / 5)} % vs ${Math.round((100 * pk[1 - w]!.mx) / 5)} % over usual.`,
      recap: `Answer: ${sides[w].name} raised blood sugar more.`, progress: [rel(a.sugar!, top), rel(b.sugar!, top)] };
  }
  // 3b) round 15 (critic J-1: cola vs orange juice, the same amount, asked nothing): which has more sugar (the model's
  // grams), answered at the later of the two sugar peaks; never with alcohol on a side
  const sa = a.sugarG ?? 0, sb = b.sugarG ?? 0;
  // round 18 (critic: "More sugar: Cola. 35 g vs 22 g" for 330 ml vs 250 ml): a count of grams is only asked when the
  // portions are about the same, or when the bigger total is also more per 100 g; different portions are said
  const ga0 = a.grams ?? 0, gb0 = b.grams ?? 0, sameSize = !(ga0 > 0 && gb0 > 0) || Math.abs(ga0 - gb0) <= 0.1 * Math.max(ga0, gb0);
  const fair = (x: number, y: number) => sameSize || (x - y) * (x / ga0 - y / gb0) > 0;
  const sizes = !sameSize && a.portion && b.portion ? ` (${a.portion} vs ${b.portion})` : '';
  const per100u = /\bml\b/.test(a.portion ?? '') && /\bml\b/.test(b.portion ?? '') ? 'ml' : 'g', per100 = (g: number, of: number) => Math.round((1000 * g) / Math.max(1, of)) / 10;
  // (phase P4: servings of another size are asked per 100 ml or g: those values must be clearly apart too, never 10.2 vs 10 g)
  const p100apart = sameSize || (ga0 > 0 && gb0 > 0 && Math.abs(per100(sa, ga0) - per100(sb, gb0)) >= Math.max(0.5, TIE_SHARE * Math.max(per100(sa, ga0), per100(sb, gb0))));
  if (!anyAlcohol && sa >= 3 && sb >= 3 && Math.abs(sa - sb) >= 3 && Math.abs(sa - sb) >= 0.1 * Math.max(sa, sb) && fair(sa, sb) && p100apart) {
    const w = (sa > sb ? 0 : 1) as 0 | 1, top = (s: GuessSide) => { const c = s.sugar; if (!c) return 30; let k = 0; for (let m = 1; m < Math.min(N, c.length); m++) if (c[m] > c[k]) k = m; return k; };
    const flat = Float32Array.from({ length: N }, () => 0);
    // (phase P2b, critique 2026-12-06 M2: "more sugar, left or right?" for 330 ml of cola against 250 ml of juice was no
    // fair question: servings of another size are asked per 100 ml (or g), and answered so)
    return { kind: 'sugarG', question: sameSize ? 'Guess: which has more sugar?' : `Guess: which has more sugar per 100 ${per100u}?`, winner: w, decidedMin: Math.max(top(a), top(b)),
      answer1: `More sugar: ${the(sides[w].name)}.`, answer2: sameSize ? `${Math.round(w ? sb : sa)} g vs ${Math.round(w ? sa : sb)} g of sugar.` : `${per100(w ? sb : sa, w ? gb0 : ga0)} g vs ${per100(w ? sa : sb, w ? ga0 : gb0)} g per 100 ${per100u}.`,
      recap: `Answer: ${sides[w].name} had more sugar.`, progress: [flat, flat] };
  }
  // 4) round 13 (critic P1-3: red wine vs beer asked nothing; they leave the blood about together): two alcoholic
  // drinks, which brings more alcohol (the model's grams), answered at the later blood alcohol peak. Neutral: nobody wins
  const ga = a.alcoholG ?? 0, gb = b.alcoholG ?? 0;
  if (a.alcohol && b.alcohol && a.bac && b.bac && Math.abs(ga - gb) >= 2 && Math.abs(ga - gb) >= 0.12 * Math.max(ga, gb)) {
    const w = (ga > gb ? 0 : 1) as 0 | 1, pkAt = (s: ArrayLike<number>) => { let k = 0; for (let m = 1; m < Math.min(N, s.length); m++) if (s[m] > s[k]) k = m; return k; };
    const top = Math.max(...Array.from(a.bac), ...Array.from(b.bac)) || 1, rel = (s: ArrayLike<number>) => Float32Array.from({ length: N }, (_, m) => Math.max(0, Math.min(1, (s[m] ?? 0) / top)));
    return { kind: 'alcohol', question: 'Guess: which brings more alcohol?', winner: w, decidedMin: Math.max(pkAt(a.bac), pkAt(b.bac)),
      answer1: `More alcohol: ${the(sides[w].name)}.`, answer2: `${Math.round(w ? gb : ga)} g vs ${Math.round(w ? ga : gb)} g of alcohol.`,
      recap: `Answer: ${sides[w].name} brought more alcohol.`, progress: [rel(a.bac), rel(b.bac)] };
  }
  // 5) round 16 (critic A-1: apple juice vs cola asked nothing): every comparison asks. When nothing above is clearly
  // apart, the plainest honest question, and a near tie is said as one: "Almost the same." / "25 g vs 27 g of sugar."
  const flat = Float32Array.from({ length: N }, () => 0);
  const later = (s: ArrayLike<number> | null | undefined) => { if (!s) return 30; let k = 0; for (let m = 1; m < Math.min(N, s.length); m++) if (s[m] > s[k]) k = m; return k; };
  const ask = (kind: GuessKind, question: string, x: number, y: number, unit: string, more: string, tieGap: number, at: number): Guess => {
    const w = (x >= y ? 0 : 1) as 0 | 1, tie = Math.abs(x - y) < Math.max(tieGap, 0.1 * Math.max(x, y));
    return { kind, question, winner: w, decidedMin: at,
      // (round 17: "25 g vs 27 g of sugar.", never "25 g of sugar vs 27 g of sugar."; no capital mid-sentence)
      answer1: tie ? 'Almost the same.' : `${more}: ${the(sides[w].name)}.`, answer2: `${Math.round(x)} ${unit.split(' ')[0]} vs ${Math.round(y)} ${unit}${kind === 'alcohol' ? '' : sizes}.`,
      recap: tie ? `Answer: ${sides[0].name} and ${lowerName(sides[1].name)}, almost the same.` : `Answer: ${sides[w].name}, ${more.toLowerCase()}.`, progress: [flat, flat] };
  };
  // (phase P4, roadmap "comparisons without ties": the plain questions in their order, the first whose answer is clearly
  // apart; never "Almost the same." Else the nutrient the two differ most in, per serving when the servings are alike,
  // else per 100 g; when nothing is clearly apart, no question at all: the end frame then says the two are alike)
  const asks: Guess[] = [];
  if (a.alcohol && b.alcohol) asks.push(ask('alcohol', 'Guess: which brings more alcohol?', ga, gb, 'g of alcohol', 'More alcohol', 2, Math.max(later(a.bac), later(b.bac))));
  // (phase P2b, critique M2: servings of another size are asked per 100 ml or g, and answered so)
  if (!anyAlcohol && sa >= 1 && sb >= 1 && fair(sa, sb)) {
    if (sameSize) asks.push(ask('sugarG', 'Guess: which has more sugar?', sa, sb, 'g of sugar', 'More sugar', 3, Math.max(later(a.sugar), later(b.sugar))));
    else {
      const g = ask('sugarG', `Guess: which has more sugar per 100 ${per100u}?`, per100(sa, ga0), per100(sb, gb0), `g per 100 ${per100u}`, 'More sugar', 0.5, Math.max(later(a.sugar), later(b.sugar)));
      asks.push({ ...g, answer2: `${per100(g.winner ? sb : sa, g.winner ? gb0 : ga0)} g vs ${per100(g.winner ? sa : sb, g.winner ? ga0 : gb0)} g per 100 ${per100u}.` });
    }
  }
  // (phase 4j, critique M1: "More calories: Soft pretzel. 389 kcal vs 167 kcal." for 115 g against 28 g of peanuts,
  // which have more gram for gram): servings that differ are asked about as servings and answered with both amounts;
  // when gram for gram it is the other way round, the answer says so per 100 g (never a win on a serving's size)
  const ka = a.kcal ?? 0, kb = b.kcal ?? 0, g = ask('kcal', sameSize ? 'Guess: which has more calories?' : 'Guess: which serving has more calories?', ka, kb, 'kcal', 'More calories', 10, 60);
  if (!sameSize && !/^Almost/.test(g.answer1) && !fair(ka, kb)) {
    const w = g.winner, l = (1 - w) as 0 | 1, p100 = (k: number, gr: number) => Math.round((100 * k) / Math.max(1, gr)), [kw, kl] = w ? [kb, ka] : [ka, kb], [gw, gl] = w ? [gb0, ga0] : [ga0, gb0];
    const has = (n: string) => (isPluralName(n) ? 'have' : 'has');
    // (the answer is read in one look, under 90 characters: the per-100 g numbers are on the end card's verdict)
    const a1 = `More per serving: ${the(sides[w].name)}.`, a2 = [`${g.answer2} Per 100 g, ${lowerName(sides[l].name)} ${has(sides[l].name)} more (${p100(kl, gl)} vs ${p100(kw, gw)}).`,
      `${g.answer2} Per 100 g, ${lowerName(sides[l].name)} ${has(sides[l].name)} more.`, g.answer2].find((x) => a1.length + x.length < 90) ?? g.answer2;
    asks.push({ ...g, answer1: a1, answer2: a2,
      recap: `Answer: ${sides[w].name}, per serving (${sides[w].portion} vs ${sides[l].portion}).` });
  } else asks.push(g);
  // (servings of another size: the "same 100 g" question, pretzel vs peanuts: calories, then sugar, gram for gram)
  if (!sameSize && ga0 > 0 && gb0 > 0) {
    const kx = Math.round((100 * ka) / ga0), ky = Math.round((100 * kb) / gb0), gk = ask('kcal', 'Guess: which has more calories per 100 g?', kx, ky, 'kcal per 100 g', 'More per 100 g', 10, 60);
    asks.push({ ...gk, answer2: `${Math.round(gk.winner ? ky : kx)} vs ${Math.round(gk.winner ? kx : ky)} kcal per 100 g.`, recap: `Answer: ${sides[gk.winner].name}, more calories per 100 g.` });
    if (!anyAlcohol && sa >= 1 && sb >= 1 && !fair(sa, sb)) {
      const g2 = ask('sugarG', 'Guess: which has more sugar per 100 g?', per100(sa, ga0), per100(sb, gb0), 'g per 100 g', 'More sugar', 0.5, Math.max(later(a.sugar), later(b.sugar)));
      asks.push({ ...g2, answer2: `${per100(g2.winner ? sb : sa, g2.winner ? gb0 : ga0)} g vs ${per100(g2.winner ? sa : sb, g2.winner ? ga0 : gb0)} g per 100 g.` });
    }
  }
  const clear = asks.find((x) => !/^Almost the same/.test(x.answer1));
  if (clear) return clear;
  // (the nutrient the two differ most in: at least TIE_SHARE of the larger and 1 g apart, each side at least 1 g of it;
  // the sugar or the sodium too, when nothing else is apart (two wines, two sodas of the same amount): those at least a
  // quarter apart, 0.5 g or 20 mg, said to the tenth of a gram under 10 g; never with grams that only differ by rounding)
  const nut = (['protein', 'fiber', 'fat', 'sugar', 'sodium'] as const).map((k) => {
    const x0 = (k === 'sugar' ? a.sugarG : k === 'sodium' ? a.sodium : a[k]) ?? 0, y0 = (k === 'sugar' ? b.sugarG : k === 'sodium' ? b.sodium : b[k]) ?? 0;
    const x = sameSize ? x0 : per100(x0, ga0), y = sameSize ? y0 : per100(y0, gb0), gap = Math.abs(x - y), rel = gap / Math.max(1e-9, Math.max(x, y));
    const ok = k === 'sodium' ? gap >= 20 && rel >= 0.25 : k === 'sugar' ? Math.max(x0, y0) >= 1 && gap >= 0.5 && rel >= 0.25 : Math.max(x0, y0) >= 1 && gap >= 1 && rel >= TIE_SHARE;
    return { k, x, y, rel, ok: ok && (sameSize || (x0 - y0) * (x - y) > 0) };
  }).filter((q) => q.ok).sort((p, q) => q.rel - p.rel)[0];
  if (nut) {
    const word = nut.k, unit = word === 'sodium' ? 'mg' : 'g', q = sameSize ? `Guess: which has more ${word}?` : `Guess: which has more ${word} per 100 g?`, u = sameSize ? `${unit} of ${word}` : `${unit} per 100 g`;
    const gq = ask('nutrient', q, nut.x, nut.y, u, `More ${word}`, word === 'sodium' ? 20 : word === 'sugar' ? 0.5 : 1, 90);
    const f = (v: number) => (unit === 'g' && v < 10 ? String(Math.round(v * 10) / 10) : String(Math.round(v))), [w0, w1] = gq.winner ? [nut.y, nut.x] : [nut.x, nut.y];
    return { ...gq, answer2: unit === 'mg' ? `${f(w0)} vs ${f(w1)} mg of ${word}${sameSize ? '' : ' per 100 g'}.` : `${f(w0)} ${unit} vs ${f(w1)} ${unit} of ${word}${sameSize ? '' : ' per 100 g'}.` };
  }
  return null;
}

/** A side of the race from the app's analysis of one food or drink (Compare / analyze.ts). */
export function guessSideOf(x: { label: string; glucose?: ArrayLike<number> | null; macros?: { sugars: number; grams?: number; protein?: number; fiber?: number; fat?: number; sodiumMg?: number }; kcal?: number; serving?: string; built: { route?: { segs: (m: number) => Partial<Record<string, { amount: number }>> } | null; caffeine: { doseMg: number; body: ArrayLike<number> }; bac?: ArrayLike<number>; alcoholG?: number } }, name?: string): GuessSide {
  const r = x.built.route;
  const stomach = r ? Float32Array.from({ length: N }, (_, m) => r.segs(m).stomach?.amount ?? 0) : null;
  return {
    name: name ?? x.label, alcohol: (x.built.alcoholG ?? 0) > 1, amount: stomach ? Math.max(0, ...Array.from(stomach)) : undefined,
    stomach,
    caffeine: x.built.caffeine.doseMg >= 10 ? x.built.caffeine.body : null,
    bac: (x.built.alcoholG ?? 0) > 1 ? x.built.bac ?? null : null, alcoholG: x.built.alcoholG ?? 0, sugarG: x.macros?.sugars ?? 0, protein: x.macros?.protein ?? 0, fiber: x.macros?.fiber ?? 0, fat: x.macros?.fat ?? 0, sodium: x.macros?.sodiumMg ?? 0, kcal: x.kcal ?? 0, grams: x.macros?.grams, portion: (x.serving ? /(\d+(?:[.,]\d+)?\s*(?:ml|g))\b/i.exec(x.serving.split('·').pop() ?? x.serving)?.[1] : undefined) ?? (x.macros?.grams ? `${Math.round(x.macros.grams)} g` : undefined), // (phase 4j, M1: "1 pretzel" is said in grams)
    sugar: x.glucose ? Float32Array.from({ length: N }, (_, m) => (x.glucose![m] ?? 0) / 18.016) : null,
  };
}
