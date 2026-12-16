// Phase P5 (roadmap 2026-11-24; P4's story/twists.ts, built here as the shared lever module): every lever is an input the
// model already has, every what-if value is a fresh model run, and the sliders use no lever this module does not declare.
// Swept over every item × variant (the fast tier every 24th).
import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { AUDIT_PROFILE, auditItems } from '../text-audit';
import { sweep } from '../sweep.testutil';
import { DEFAULT_PROFILE, type Profile } from '../../science/profile';
import { caffeineHalfLifeH } from '../../science/espressoSim';
import { alcoholClock } from '../../science/alcoholClock';
import { tipSource } from '../../content/tips';
import { parseMeal } from '../food/parse';
import { canPace } from '../food/meal';
import { passesCompliance } from './compliance';
import { ALL_CLAIMS } from './depth';
import { applyLevers, cleanLever, curveOf, diffOf, every5, LEVER_KEYS, leverCode, LEVERS, leversFor, leverNow, leverState, mainCurveOf, METABOLISM, metabolismOf, numbersOfRun,
  runWhatIf, twistsOf, withMetabolism, type LeverKey, type LeverState, type WhatIfInput } from './twists';
import { bodiesOf, BODIES, BODIES_NOTE, bodyProfile, gutClearMin, gutOf, videoTwistOf } from './twists';
import { driveIssues, videoComplianceHits } from './compliance';
import { DRIVE_WARN } from '../video-body';
import { genericCard, isCard } from '../video-beats';
import WHATIF_SRC from '../explore/WhatIf.tsx?raw';

const ITEMS = sweep(auditItems());
const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const DRIVING = /\b(driv\w*|sober\w*|safe to|ok to|okay to|fit to)\b/i;

describe('phase P5: the lever module (story/twists.ts)', () => {
  it('every lever names its model input, grade, sources and claims, and they resolve', () => {
    const bad: string[] = [];
    for (const k of LEVER_KEYS) {
      const L = LEVERS[k];
      if (L.key !== k || !L.input || !L.label) bad.push(`${k}: incomplete`);
      if (!['A', 'B', 'C'].includes(L.grade)) bad.push(`${k}: grade ${L.grade}`);
      for (const id of L.sources) if (!tipSource(id)) bad.push(`${k}: source ${id}`);
      for (const id of L.claims) if (!ALL_CLAIMS[id]) bad.push(`${k}: claim ${id}`);
    }
    expect(bad).toEqual([]);
  });
  it('no walking or food-order lever before phase P8', () => {
    expect(LEVER_KEYS.filter((k) => /walk|order|step|exercise/i.test(k))).toEqual([]);
  });
  it('each lever changes only its own model input', () => {
    const parts = parseMeal('pizza and 2 beers'), p: Profile = { ...DEFAULT_PROFILE }, inp: WhatIfInput = { parts, profile: p, overMin: 60 };
    const changed = (k: LeverKey, v: number) => {
      const q = applyLevers(inp, { [k]: v } as LeverState);
      const keys = (Object.keys(q.profile) as (keyof Profile)[]).filter((f) => q.profile[f] !== p[f]);
      return { profile: keys.sort(), parts: q.parts !== inp.parts, over: q.overMin !== inp.overMin };
    };
    expect(changed('drinkAt', 600)).toEqual({ profile: ['drinkAtMin'], parts: false, over: false });
    expect(changed('bedtime', 1500)).toEqual({ profile: ['bedtimeMin'], parts: false, over: false });
    expect(applyLevers(inp, { bedtime: 1500 }).profile.bedtimeMin).toBe(60); // past midnight wraps to the clock
    expect(changed('weight', 90)).toEqual({ profile: ['weightKg'], parts: false, over: false });
    expect(changed('withMeal', 1)).toEqual({ profile: ['withMeal'], parts: false, over: false });
    expect(changed('metabolism', 0)).toEqual({ profile: ['smoker'], parts: false, over: false });
    expect(changed('portion', 2)).toEqual({ profile: [], parts: true, over: false });
    expect(changed('pace', 180)).toEqual({ profile: [], parts: false, over: true });
    expect(changed('leaveOut', 0)).toEqual({ profile: [], parts: true, over: false }); // (the 2 beers stay: still paced)
    expect(changed('leaveOut', 1)).toEqual({ profile: [], parts: true, over: true }); // (pizza alone: nothing left to pace)
    expect(applyLevers(inp, { portion: 2 }).parts.map((q) => q.grams)).toEqual(parts.map((q) => q.grams * 2));
  });
  it('the metabolism profiles are fast < typical < slow (caffeineHalfLifeH: smoker, typical, on the pill), for both sexes', () => {
    for (const p of [DEFAULT_PROFILE, { ...DEFAULT_PROFILE, sex: 'female' as const, weightKg: 60 }]) {
      const h = METABOLISM.map((m) => caffeineHalfLifeH(withMetabolism(p, m.v)));
      expect(h[0]).toBeLessThan(h[1]); expect(h[1]).toBeLessThan(h[2]);
      expect(h.map((x) => Math.round(x * 10) / 10)).toEqual([3.5, 6, 10.4]); // (6.0 × 10.7/6.2 = 10.35)
      expect(METABOLISM.map((m) => metabolismOf(withMetabolism(p, m.v)))).toEqual([0, 1, 2]);
    }
    expect(metabolismOf(DEFAULT_PROFILE)).toBe(1);
  });
  it('lever values from a link are kept to what each lever offers; the code round-trips', () => {
    const parts = parseMeal('burger and fries');
    const st: LeverState = { drinkAt: 960, bedtime: 1380, metabolism: 2, weight: 82, withMeal: 1, portion: 0.5, pace: 120, leaveOut: 1 };
    expect(leverState(leverCode(st), parts)).toEqual(st);
    expect(leverCode({ drinkAt: 960, portion: 0.5 })).toBe('d960_n0.5');
    expect(leverState('d99999_b100_m7_k10_f3_n0.7_o45_x9_zz1_q', parts)).toEqual({ drinkAt: 1435, bedtime: 1540, metabolism: 2, weight: 40, withMeal: 1 });
    expect(leverState('', parts)).toEqual({}); expect(leverState(undefined, parts)).toEqual({});
    expect(cleanLever('leaveOut', 0, parseMeal('cola'))).toBeUndefined(); // one thing: nothing to leave out
  });
});

describe('phase P5: what-if runs are fresh model runs (every item × variant)', () => {
  it('no change = exactly what is on screen; the levers offered follow the class; the main curve exists for every offer', () => {
    const bad: string[] = [];
    for (const it0 of ITEMS) {
      const inp: WhatIfInput = { parts: it0.parts, profile: AUDIT_PROFILE, overMin: 0 };
      const x = runWhatIf(inp, {});
      if (x.kcal !== it0.x.kcal || !every5(curveOf(x, 'caffeine')).every((v, i) => near(v, every5(curveOf(it0.x, 'caffeine'))[i]))) bad.push(`${it0.id}: no-change run differs`);
      const c = mainCurveOf(it0.x), ls = leversFor(it0.x, it0.parts);
      if (!c && ls.length) bad.push(`${it0.id}: levers without a curve`);
      if (c && !ls.length) bad.push(`${it0.id}: a curve without levers`);
      if (ls.some((k) => !LEVER_KEYS.includes(k))) bad.push(`${it0.id}: undeclared lever`);
      if (ls.length > 4) bad.push(`${it0.id}: ${ls.length} levers`);
      if (c === 'caffeine' && ls.join() !== 'drinkAt,bedtime,metabolism') bad.push(`${it0.id}: caffeine levers ${ls.join()}`);
      if (c === 'bac' && (ls[0] !== 'weight' || !ls.includes('portion'))) bad.push(`${it0.id}: alcohol levers ${ls.join()}`);
      if (c === 'glucose' && ls[0] !== 'portion') bad.push(`${it0.id}: sugar levers ${ls.join()}`);
      for (const k of ls) if (!Number.isFinite(leverNow(k, inp))) bad.push(`${it0.id}: ${k} has no start`);
    }
    expect(bad).toEqual([]);
  });
  it('a twist for every item with a curve to move; each delta equals a fresh model run; texts pass the lexicon, nothing about driving', () => {
    const bad: string[] = [];
    let withCurve = 0, withTwist = 0;
    for (const it0 of ITEMS) {
      const c = mainCurveOf(it0.x);
      const ts = twistsOf(it0.parts, AUDIT_PROFILE, 0, it0.x);
      if (!c) { if (ts.length) bad.push(`${it0.id}: a twist without a curve`); continue; }
      withCurve++; if (ts.length) withTwist++;
      for (const t of ts) {
        const inp: WhatIfInput = { parts: it0.parts, profile: AUDIT_PROFILE, overMin: 0 };
        const qa = applyLevers(inp, t.from), qb = applyLevers(inp, t.to);
        const a = analyze(qa.parts, qa.profile, qa.overMin), b = analyze(qb.parts, qb.profile, qb.overMin);
        const na = numbersOfRun(a, qa.profile), nb = numbersOfRun(b, qb.profile);
        const want = c === 'bac' ? nb.bacPeak - na.bacPeak : c === 'caffeine' ? Math.round(nb.caffeineAtBedMg) - Math.round(na.caffeineAtBedMg) : (nb.sugarPeak ?? 0) - (na.sugarPeak ?? 0);
        if (Math.abs(t.delta.value - Math.round(want * 100) / 100) > 1e-9) bad.push(`${it0.id} ${t.key}: delta ${t.delta.value} vs fresh ${want}`);
        if (!every5(curveOf(b, c)).every((v, i) => near(v, t.alt[i]))) bad.push(`${it0.id} ${t.key}: alt curve is not the fresh run`);
        if (!LEVER_KEYS.includes(t.lever) || !(t.lever in t.to)) bad.push(`${it0.id} ${t.key}: lever ${t.lever}`);
        if (t.lever === 'withMeal' && it0.x.built.alcoholFed) bad.push(`${it0.id}: "with a meal" twist on a meal with food`);
        if (t.lever === 'pace' && !canPace(it0.parts)) bad.push(`${it0.id}: pace twist on one serving`);
        for (const s of [t.label, t.fromText, t.toText, t.delta.text]) { if (!passesCompliance(s)) bad.push(`${it0.id}: lexicon: ${s}`); if (DRIVING.test(s)) bad.push(`${it0.id}: driving: ${s}`); }
        if (!t.sources.every((id) => tipSource(id))) bad.push(`${it0.id} ${t.key}: source`);
      }
    }
    expect(bad).toEqual([]);
    expect(withTwist).toBe(withCurve);
  }, 900_000);
  it('"What changed" lines: every value from its own run, the lexicon, never a driving time', () => {
    const bad: string[] = [];
    for (const it0 of ITEMS) {
      const c = mainCurveOf(it0.x);
      if (!c) continue;
      const inp: WhatIfInput = { parts: it0.parts, profile: AUDIT_PROFILE, overMin: 0 };
      for (const k of leversFor(it0.x, it0.parts)) {
        const v = k === 'drinkAt' ? 21 * 60 : k === 'bedtime' ? 22 * 60 : k === 'metabolism' ? 2 : k === 'weight' ? 55 : k === 'withMeal' ? 1 : k === 'portion' ? 2 : k === 'pace' ? 120 : 0;
        const st = { [k]: v } as LeverState, q = applyLevers(inp, st);
        const nb = numbersOfRun(runWhatIf(inp, st), q.profile), fresh = numbersOfRun(analyze(q.parts, q.profile, q.overMin), q.profile);
        if (JSON.stringify(nb) !== JSON.stringify(fresh)) bad.push(`${it0.id} ${k}: not the fresh run`);
        for (const l of diffOf(c, numbersOfRun(it0.x, AUDIT_PROFILE), nb, 'mmol/L')) for (const s of [l.label, l.from, l.to]) {
          if (!passesCompliance(s)) bad.push(`${it0.id} ${k}: lexicon: ${s}`);
          if (DRIVING.test(s)) bad.push(`${it0.id} ${k}: driving: ${s}`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 900_000);
  it('blood alcohol peaks fall with body weight (55 → 75 → 95 kg) for every alcohol item', () => {
    const bad: string[] = [];
    for (const it0 of ITEMS.filter((i) => mainCurveOf(i.x) === 'bac')) {
      const inp: WhatIfInput = { parts: it0.parts, profile: AUDIT_PROFILE, overMin: 0 };
      const pk = [55, 75, 95].map((w) => alcoholClock(runWhatIf(inp, { weight: w }).built.bac!).peak);
      if (!(pk[0] > pk[1] && pk[1] > pk[2])) bad.push(`${it0.id}: ${pk.map((x) => x.toFixed(3)).join(' ')}`);
    }
    expect(bad).toEqual([]);
  }, 900_000);
});

describe('phase P5: the sliders use only the levers twists.ts declares', () => {
  it('WhatIf.tsx runs the model only through runWhatIf / applyLevers and names no other lever', () => {
    const src = WHATIF_SRC.replace(/\/\/.*$/gm, '');
    expect(src).not.toMatch(/\banalyze\(/);
    expect(src).toMatch(/runWhatIf\(inp, st\)/);
    const named = [...src.matchAll(/\bk === '([a-zA-Z]+)'/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(5);
    expect(named.filter((k) => !LEVER_KEYS.includes(k as LeverKey))).toEqual([]);
    expect(src).toMatch(/leversFor\(run\.x, parts\)/);
  });
});

// ---- Phase P4 (roadmap 2026-11-24, "Video twists, comparisons without ties, several bodies"): the video's twist ----
describe('phase P4: the video twist (story/twists videoTwistOf), every item × variant × cut', () => {
  const CUTS = ['medium', 'long'] as const;
  /** Items × cuts with no twist (none today; a new one is listed here, never silently). */
  const NO_TWIST: string[] = [];
  it('a twist for every medium and long video; each delta and curve is a fresh model run; only declared levers; the lexicon', () => {
    const bad: string[] = [], none: string[] = [];
    let n = 0;
    for (const it0 of ITEMS) for (const cut of CUTS) {
      n++;
      const t = videoTwistOf(it0.parts, AUDIT_PROFILE, 0, it0.x, cut, n);
      if (!t) { none.push(`${it0.id}/${cut}`); continue; }
      const inp: WhatIfInput = { parts: it0.parts, profile: AUDIT_PROFILE, overMin: 0 };
      if (t.lever !== 'body' && !LEVER_KEYS.includes(t.lever)) bad.push(`${it0.id}: undeclared lever ${t.lever}`);
      if (/walk|order|step|exercise/i.test(`${t.lever} ${t.key}`)) bad.push(`${it0.id}: a P8 lever ${t.lever}`);
      for (const s of [t.line, t.title, t.fromText, t.toText, t.delta.text, t.note, ...(t.bodies ?? []).flatMap((b) => [b.label, b.text])]) {
        if (videoComplianceHits(s).length && s !== t.note) bad.push(`${it0.id}: video lexicon: ${s}`);
        if (!passesCompliance(s)) bad.push(`${it0.id}: lexicon: ${s}`);
      }
      if (driveIssues([t.line, t.title, t.fromText, t.toText, t.delta.text, t.note]).length) bad.push(`${it0.id}: driving words: ${driveIssues([t.line, t.note]).join(' / ')}`);
      if (!isCard(t.line) || genericCard(t.line)) bad.push(`${it0.id}: the card "${t.line}" is no numbered card`);
      if (!t.sources.length || !t.sources.every((id) => tipSource(id))) bad.push(`${it0.id}: sources ${t.sources.join()}`);
      if (t.delta.origin !== 'model' || !Number.isFinite(t.delta.value)) bad.push(`${it0.id}: delta ${JSON.stringify(t.delta)}`);
      if (t.kind === 'bodies') {
        if (mainCurveOf(it0.x) !== 'bac' || t.curve !== 'bac') bad.push(`${it0.id}: bodies without alcohol`);
        if (t.note !== BODIES_NOTE || !t.note.includes(DRIVE_WARN) || !/^Estimate\b/.test(t.note)) bad.push(`${it0.id}: the strip's note "${t.note}"`);
        const rows = t.bodies ?? [];
        if (rows.length !== 3 || rows.some((b) => !/^\d+ kg [FM]$/.test(b.label))) bad.push(`${it0.id}: body labels ${rows.map((b) => b.label).join(' / ')}`);
        rows.forEach((b, i) => { const fresh = analyze(it0.parts, bodyProfile(AUDIT_PROFILE, BODIES[i]), 0); const pk = alcoholClock(fresh.built.bac!).peak; if (!near(b.peak, pk)) bad.push(`${it0.id} ${b.label}: ${b.peak} vs fresh ${pk}`); });
        if (!(rows[0].peak > rows[1].peak && rows[1].peak > rows[2].peak)) bad.push(`${it0.id}: peaks not falling with weight ${rows.map((b) => b.peak.toFixed(3)).join(' ')}`);
        if (Math.abs(t.delta.value - Math.round((rows[0].peak - rows[2].peak) * 100) / 100) > 1e-9) bad.push(`${it0.id}: bodies delta`);
        continue;
      }
      const lever = t.lever as LeverKey, from = { [lever]: lever === 'portion' ? 1 : lever === 'metabolism' ? metabolismOf(AUDIT_PROFILE) : lever === 'withMeal' ? 0 : 0 } as LeverState;
      const to = { [lever]: lever === 'portion' ? 0.5 : lever === 'metabolism' ? (metabolismOf(AUDIT_PROFILE) === 2 ? 0 : 2) : lever === 'withMeal' ? 1 : 180 } as LeverState;
      const qa = applyLevers(inp, from), qb = applyLevers(inp, to), a = analyze(qa.parts, qa.profile, qa.overMin), b = analyze(qb.parts, qb.profile, qb.overMin);
      const cv = (x: typeof a) => (t.curve === 'gut' ? every5(gutOf(x)) : every5(curveOf(x, t.curve)));
      if (!cv(a).every((v, i) => near(v, t.base[i])) || !cv(b).every((v, i) => near(v, t.alt[i]))) bad.push(`${it0.id} ${t.key}: curves are not the fresh runs`);
      const want = t.curve === 'bac' ? alcoholClock(b.built.bac!).peak - alcoholClock(a.built.bac!).peak : t.curve === 'caffeine' ? Math.round(curveOf(b, 'caffeine')[480]) - Math.round(curveOf(a, 'caffeine')[480])
        : t.curve === 'glucose' ? (b.sugarPeak ?? 0) - (a.sugarPeak ?? 0) : t.delta.unit === 'min' ? (gutClearMin(gutOf(b)) ?? NaN) - (gutClearMin(gutOf(a)) ?? NaN) : Math.max(...gutOf(b)) - Math.max(...gutOf(a));
      if (Math.abs(t.delta.value - Math.round(want * 100) / 100) > 1e-9) bad.push(`${it0.id} ${t.key}: delta ${t.delta.value} vs fresh ${want}`);
      if (t.lever === 'withMeal' && it0.x.built.alcoholFed) bad.push(`${it0.id}: "with a meal" on a meal with food`);
      if (t.lever === 'pace' && !canPace(it0.parts)) bad.push(`${it0.id}: pace on one serving`);
    }
    console.log(`[P4 twists] ${n - none.length} of ${n} item × cut have a twist`);
    expect(bad.slice(0, 20)).toEqual([]);
    expect(none.filter((x) => !NO_TWIST.includes(x))).toEqual([]);
    expect((n - none.length) / n).toBeGreaterThanOrEqual(0.9);
  }, 900_000);
  it('the 3 bodies: blood alcohol peaks fall with weight for every alcohol item; a long cut of alcohol shows them', () => {
    const bad: string[] = [];
    for (const it0 of ITEMS.filter((i) => mainCurveOf(i.x) === 'bac')) {
      const rows = bodiesOf(it0.parts, AUDIT_PROFILE, 0);
      if (!(rows[0].peak > rows[1].peak && rows[1].peak > rows[2].peak)) bad.push(`${it0.id}: ${rows.map((b) => b.peak.toFixed(3)).join(' ')}`);
      if (videoTwistOf(it0.parts, AUDIT_PROFILE, 0, it0.x, 'long')?.kind !== 'bodies') bad.push(`${it0.id}: no bodies in the long cut`);
    }
    expect(bad).toEqual([]);
  }, 900_000);
});
