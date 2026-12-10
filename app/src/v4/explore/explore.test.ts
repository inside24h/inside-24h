// Phase P5 (roadmap 2026-11-24): the site explorables' contract, swept over every item × variant (the fast tier every
// 24th): the drawable curve exists or You Draw It is hidden by its rule; the pins are the story's events inside the day;
// the best-time cells are fresh model runs with nothing about driving and no sugar heatmap; the depth layers name real
// sources; the Pro export round-trips; the links carry a guess and a what-if state; every new control is labeled.
import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { AUDIT_PROFILE, auditItems } from '../text-audit';
import { FAST_TIER, sweep } from '../sweep.testutil';
import { DEFAULT_PROFILE, type Profile } from '../../science/profile';
import { minutesToBed } from '../../science/daily';
import { alcoholClock } from '../../science/alcoholClock';
import { tipSource } from '../../content/tips';
import { parseMeal, suggest } from '../food/parse';
import { CATALOG } from '../catalog';
import { uFromMinutes } from '../../time';
import { storyOf } from '../story/foodStory';
import { passesCompliance } from '../story/compliance';
import { bacAtBed } from '../story/foodStory';
import { BEST_LABEL, bedFrom, bestTimeOf, SUGAR_NOTE } from '../story/bestTime';
import { depthKeys, depthOf } from '../story/depth';
import { COLS, drawableOf, guessCode, guessFromCode, keyStep, offText, scoreGuess } from '../story/drawable';
import { CURVE_COLUMN, exportKeys, parseCsv, storyCsv, storyJson } from '../story/export';
import { curveOf, mainCurveOf, runWhatIf } from '../story/twists';
import { readLink, writeLink } from '../deeplink';
import { pinsOf } from './EventPins';
import { bandOf, niceMax, pathOf, pushGhost } from './ghost';
import type { FoodStory } from '../story/types';
import YDI_SRC from './YouDrawIt.tsx?raw';
import WHATIF_SRC from './WhatIf.tsx?raw';
import BEST_SRC from './BestTime.tsx?raw';
import PINS_SRC from './EventPins.tsx?raw';
import DEPTH_SRC from './DepthToggle.tsx?raw';
import CHART_SRC from './Chart.tsx?raw';

const ITEMS = sweep(auditItems());
const stories = new Map<string, FoodStory>();
const storyFor = (it0: (typeof ITEMS)[number]) => { let s = stories.get(it0.id); if (!s) { s = storyOf(it0.x, it0.parts, AUDIT_PROFILE); stories.set(it0.id, s); } return s; };
const DRIVING = /\b(driv\w*|sober\w*|safe to|ok to|okay to|fit to|behind the wheel)\b/i;
const OUR_NAME = /inside ?24h/i;

describe('phase P5: You Draw It (every item × variant)', () => {
  it('the drawable curve exists exactly when the item has a main curve; it is the model run, inside its band', () => {
    const bad: string[] = [];
    let shown = 0;
    for (const it0 of ITEMS) {
      const c = mainCurveOf(it0.x), d = drawableOf(it0.x, AUDIT_PROFILE);
      if (!c) { if (d) bad.push(`${it0.id}: a drawable without a main curve`); continue; }
      if (!d) { bad.push(`${it0.id}: ${c} curve but nothing to draw`); continue; }
      shown++;
      const y = curveOf(it0.x, c);
      if (d.curve !== c || d.xs.length !== COLS || d.truth.length !== COLS || d.xs[0] !== 0 || d.xs[COLS - 1] !== d.spanMin) bad.push(`${it0.id}: shape`);
      if (d.line.length !== d.spanMin / 5 + 1) bad.push(`${it0.id}: line every 5 min`);
      d.xs.forEach((m, i) => { if (Math.abs(d.truth[i] - y[m]) > 1e-9) bad.push(`${it0.id}: truth at ${m} min`); });
      d.line.forEach((v, i) => { if (!(d.lo[i] <= v + 1e-9 && v <= d.hi[i] + 1e-9)) bad.push(`${it0.id}: band at ${i * 5} min`); });
      if (!(d.yMax >= d.peak.value)) bad.push(`${it0.id}: axis below the peak`);
      if (!['A', 'B', 'C'].includes(d.grade) || !d.sources.every((id) => tipSource(id))) bad.push(`${it0.id}: grade / sources`);
      for (const s of [d.question, d.axis, d.band]) if (!passesCompliance(s) || DRIVING.test(s)) bad.push(`${it0.id}: text ${s}`);
      // the model's own line as a guess is spot on
      const sc = scoreGuess(d, d.truth);
      if (sc.lines.some((l) => DRIVING.test(l) || !passesCompliance(l))) bad.push(`${it0.id}: score text`);
    }
    expect(bad).toEqual([]);
    expect(shown).toBeGreaterThan(0);
  });
  it('the caffeine band runs from the fast to the slow body (two fresh runs of the metabolism lever)', () => {
    const x = analyze(parseMeal('coffee'), DEFAULT_PROFILE), inp = { parts: parseMeal('coffee'), profile: DEFAULT_PROFILE, overMin: 0 };
    const d = drawableOf(x, DEFAULT_PROFILE, { fast: runWhatIf(inp, { metabolism: 0 }), slow: runWhatIf(inp, { metabolism: 2 }) })!;
    expect(d.curve).toBe('caffeine');
    expect(d.gone.word).toBe('half gone');
    const late = d.line.length - 1;
    expect(d.hi[late]).toBeGreaterThan(d.line[late]); expect(d.lo[late]).toBeLessThan(d.line[late]);
  });
  it('scores a guess: "You were 1 h 40 min off", early / late peaks, and a line that never comes down', () => {
    const d = drawableOf(analyze(parseMeal('coffee'), DEFAULT_PROFILE), DEFAULT_PROFILE)!;
    expect(scoreGuess(d, d.truth).lines[0]).toMatch(/spot on/); // (the model's line, read at the columns, is never "off")
    const late = d.truth.map((_, i) => d.truth[Math.max(0, i - 4)]); late[0] = 0; // the same line, 4 columns later
    expect(scoreGuess(d, late).lines[0]).toMatch(/too late/);
    const flat = new Array(COLS).fill(d.yMax / 2); flat[0] = 0;
    expect(scoreGuess(d, flat).lines.join(' ')).toMatch(/never got to half gone/);
    expect(offText(100)).toBe('1 h 40 min'); expect(offText(-25)).toBe('25 min'); expect(offText(120)).toBe('2 h');
  });
  it('the keyboard draws: arrows pick a column (never the start) and set its level inside the axis', () => {
    expect(keyStep('ArrowLeft', 1, 0, 10)).toEqual({ col: 1, value: 0 });
    expect(keyStep('ArrowRight', COLS - 1, 0, 10)).toEqual({ col: COLS - 1, value: 0 });
    expect(keyStep('ArrowUp', 5, 9.8, 10)).toEqual({ col: 5, value: 10 });
    expect(keyStep('ArrowDown', 5, 0.2, 10)).toEqual({ col: 5, value: 0 });
    expect(keyStep('PageUp', 5, 0, 10)!.value).toBeCloseTo(2);
    expect(keyStep('Home', 9, 3, 10)!.col).toBe(1);
    expect(keyStep('a', 5, 0, 10)).toBeNull();
  });
  it('a guess in a link: 24 base-36 digits that read back to the same line (to a 35th of the axis)', () => {
    const g = Array.from({ length: COLS }, (_, i) => (i ? (i % 7) * 1.3 : 0));
    const code = guessCode(g, 10);
    expect(code).toMatch(/^[0-9a-z]{24}$/);
    guessFromCode(code, 10)!.forEach((v, i) => expect(Math.abs(v - g[i])).toBeLessThanOrEqual(10 / 35 / 2 + 1e-9));
    expect(guessFromCode('abc', 10)).toBeNull(); expect(guessFromCode(null, 10)).toBeNull();
  });
});

describe('phase P5: event pins (every item × variant)', () => {
  it('the pins are the story events, in order, inside [0, 1440], on the slider', () => {
    const bad: string[] = [];
    for (const it0 of ITEMS) {
      const s = storyFor(it0), pins = pinsOf(s);
      const flat = pins.flatMap((p) => p.events);
      if (JSON.stringify(flat) !== JSON.stringify(s.events)) bad.push(`${it0.id}: pins differ from story.events`);
      for (const p of pins) {
        if (!(p.u >= 0 && p.u <= 1) || Math.abs(p.u - uFromMinutes(p.events[0].min)) > 1e-12) bad.push(`${it0.id}: pin at u ${p.u}`);
        for (const e of p.events) if (!(e.min >= 0 && e.min <= 1440)) bad.push(`${it0.id}: ${e.key} at ${e.min}`);
      }
      for (let i = 1; i < pins.length; i++) if (pins[i].u - pins[i - 1].u < 0.06 - 1e-12) bad.push(`${it0.id}: overlapping pins`);
    }
    expect(bad).toEqual([]);
  });
});

describe('phase P5: best-time heatmap (every item × variant)', () => {
  it('caffeine and alcohol only; each cell is a fresh model run with the drink at that hour; never a driving word; no sugar heatmap', () => {
    const bad: string[] = [];
    const kinds = { caffeine: 0, alcohol: 0, none: 0 };
    for (const it0 of ITEMS) {
      const bt = bestTimeOf(it0.x, AUDIT_PROFILE);
      kinds[bt.kind]++;
      for (const s of [bt.title, bt.note, BEST_LABEL, ...bt.cells.map((c) => c.text)]) {
        if (DRIVING.test(s)) bad.push(`${it0.id}: driving: ${s}`);
        if (!passesCompliance(s)) bad.push(`${it0.id}: lexicon: ${s}`);
      }
      if (bt.kind === 'none') {
        if (bt.cells.length) bad.push(`${it0.id}: cells without a kind`);
        if (mainCurveOf(it0.x) === 'glucose' && bt.note !== SUGAR_NOTE) bad.push(`${it0.id}: a sugar item without the "why not" note`);
        continue;
      }
      if (bt.cells.length !== 24 || !bt.sources.every((id) => tipSource(id))) bad.push(`${it0.id}: cells / sources`);
      // every 6th hour against a fresh run (all 24 in the full tier)
      for (const c of bt.cells.filter((c) => (FAST_TIER ? c.hour % 6 === 0 : true))) {
        const p: Profile = { ...AUDIT_PROFILE, drinkAtMin: c.drinkAtMin };
        const y = analyze(it0.parts, p, 0), toBed = minutesToBed(p);
        if (c.asleep !== (bedFrom(c.drinkAtMin, p).asleep)) bad.push(`${it0.id} ${c.hour}: asleep`);
        if (c.asleep) continue;
        if (bt.kind === 'caffeine') {
          if (c.caffeineAtBedMg !== Math.round(y.caffeineAtBedMg)) bad.push(`${it0.id} ${c.hour}: ${c.caffeineAtBedMg} mg vs fresh ${y.caffeineAtBedMg}`);
          if (Math.abs((c.extraMin ?? -1) - Math.round(y.sleepDelayMin * 10) / 10) > 1e-9) bad.push(`${it0.id} ${c.hour}: +${c.extraMin} min vs fresh ${y.sleepDelayMin}`);
        } else {
          const fresh = bacAtBed(y.built.bac!, toBed), gone = alcoholClock(y.built.bac!).goneMin;
          if (Math.abs((c.bacAtBed ?? -1) - Math.round(fresh * 1000) / 1000) > 1e-9) bad.push(`${it0.id} ${c.hour}: at bed ${c.bacAtBed} vs fresh ${fresh}`);
          if (c.clearBeforeBedMin !== Math.round(toBed - gone)) bad.push(`${it0.id} ${c.hour}: clear ${c.clearBeforeBedMin} vs fresh ${toBed - gone}`);
        }
      }
    }
    expect(bad).toEqual([]);
    expect(kinds.caffeine).toBeGreaterThan(0); expect(kinds.alcohol).toBeGreaterThan(0);
  }, 900_000);
  it('a sugary food shows no heatmap and says why', () => {
    const bt = bestTimeOf(analyze(parseMeal('cola'), DEFAULT_PROFILE), DEFAULT_PROFILE);
    expect(bt.kind).toBe('caffeine'); // (cola has caffeine: the sleep map is about that, never its sugar)
    const sweet = bestTimeOf(analyze(parseMeal('banana'), DEFAULT_PROFILE), DEFAULT_PROFILE);
    expect(sweet.kind).toBe('none'); expect(sweet.note).toBe(SUGAR_NOTE);
    expect(BEST_LABEL).toBe('Estimate for you · sleep only');
  });
});

describe('phase P5: depth layers and the Pro export (every item × variant)', () => {
  it('every number with a depth row has Story / Why / Science, a grade, and real sources (never our own name)', () => {
    const bad: string[] = [];
    for (const it0 of ITEMS) {
      const s = storyFor(it0);
      for (const k of depthKeys(s)) {
        const d = depthOf(s, k);
        if (!d) { bad.push(`${it0.id} ${k}: no depth`); continue; }
        if (!d.story.text || !d.story.estimateFor.startsWith('Estimate for ') || !['A', 'B', 'C', '?'].includes(d.science.grade)) bad.push(`${it0.id} ${k}: story layer`);
        if (!d.why.length || d.why.length > 3) bad.push(`${it0.id} ${k}: why ${d.why.length}`);
        const cites = [...d.science.cites, ...d.science.claims.flatMap((c) => c.cites)];
        if (cites.some((c) => OUR_NAME.test(c.cite) || !/^https?:\/\//.test(c.url))) bad.push(`${it0.id} ${k}: a source that is not a real source`);
        for (const t of [...d.why, ...d.science.params, d.science.origin]) if (!passesCompliance(t) || DRIVING.test(t)) bad.push(`${it0.id} ${k}: text ${t}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('the CSV round-trips: header with units, one row per 5 minutes from 0, the story curves exactly; the JSON matches', () => {
    const bad: string[] = [];
    for (const it0 of ITEMS) {
      const s = storyFor(it0), keys = exportKeys(s), csv = storyCsv(s);
      if (!csv.endsWith('\r\n')) bad.push(`${it0.id}: CSV line ends`);
      const back = parseCsv(csv), head = csv.split('\r\n')[0].split(',');
      if (head[0] !== 'minute' || head.slice(1).join() !== keys.map((k) => CURVE_COLUMN[k]).join()) bad.push(`${it0.id}: header ${head.join()}`);
      if (head.slice(1).some((h) => !/_(mmol_per_l|mu_per_l|permille|mg|kcal|g)$/.test(h))) bad.push(`${it0.id}: a column without its unit`);
      if (back.minutes.some((m, i) => m !== i * 5)) bad.push(`${it0.id}: not every 5 min`);
      for (const k of keys) if (JSON.stringify(back.cols[CURVE_COLUMN[k]]) !== JSON.stringify(s.curves[k]!.y)) bad.push(`${it0.id}: ${k} does not round-trip`);
      const j = JSON.parse(JSON.stringify(storyJson(s)));
      if (j.stepMin !== 5 || j.format !== 'inside24h-curves' || Object.keys(j.curves).join() !== keys.join()) bad.push(`${it0.id}: JSON shape`);
      for (const k of keys) if (JSON.stringify(j.curves[k].y) !== JSON.stringify(s.curves[k]!.y)) bad.push(`${it0.id}: JSON ${k}`);
      if (j.numbers.some((n: { sources: string[] }) => n.sources.some((c) => OUR_NAME.test(c)))) bad.push(`${it0.id}: JSON source`);
      if (!passesCompliance(j.note)) bad.push(`${it0.id}: note`);
    }
    expect(bad).toEqual([]);
  });
});

describe('phase P5: the link carries a guess (#g=) and a what-if state (#w=)', () => {
  it('writes and reads back; junk is dropped, never thrown', () => {
    const g = 'a'.repeat(24);
    const h = writeLink({ q: 'coffee', g, w: 'd960_b1380' });
    expect(readLink(h).g).toBe(g); expect(readLink(h).w).toBe('d960_b1380');
    expect(readLink('#q=coffee&g=xyz&w=<script>').g).toBeUndefined();
    expect(readLink('#q=coffee&g=xyz&w=<script>').w).toBeUndefined();
    expect(readLink('#q=coffee&w=').w).toBe('');
    expect(writeLink({ q: 'coffee', g: 'bad' })).not.toMatch(/g=/);
    expect(writeLink({ q: 'coffee' }, '#w=d960&g=' + g)).not.toMatch(/[&#](w|g)=/); // (own keys: gone when closed)
  });
});

describe('phase P5: the figures, their alternatives and the a11y of every new control', () => {
  it('paths, bands, the axis top and the ghost bookkeeping', () => {
    const s = { spanMin: 10, yMax: 2 };
    expect(pathOf([0, 1, 2], s)).toBe('M0.0,150.0L150.0,75.0L300.0,0.0');
    expect(bandOf([0, 0, 0], [2, 2, 2], s)).toMatch(/Z$/);
    expect(niceMax(0.27)).toBeCloseTo(0.3); expect(niceMax(47)).toBe(50);
    expect(pushGhost({ now: 1, ghost: null }, 2)).toEqual({ now: 2, ghost: 1 });
  });
  it('every chart has an SVG title, desc and a data table; every slider a label and valuetext; the draw box has a keyboard and its own touch area', () => {
    expect(CHART_SRC).toMatch(/<title id=/); expect(CHART_SRC).toMatch(/<desc id=/); expect(CHART_SRC).toMatch(/<table>/); expect(CHART_SRC).toMatch(/aria-labelledby/);
    for (const m of WHATIF_SRC.matchAll(/<input type="range"[^>]*>/g)) { expect(m[0]).toMatch(/aria-label=/); expect(m[0]).toMatch(/aria-valuetext=/); }
    expect(YDI_SRC).toMatch(/role="slider"/); expect(YDI_SRC).toMatch(/aria-valuetext=/); expect(YDI_SRC).toMatch(/onKeyDown=\{onKey\}/); expect(YDI_SRC).toMatch(/Skip/);
    expect(YDI_SRC).toMatch(/className="ydraw" style=\{\{ touchAction: 'none' \}\}/); // (its own draw area: the page never scrolls under a finger drawing)
    for (const src of [WHATIF_SRC, BEST_SRC, DEPTH_SRC]) for (const m of src.matchAll(/role="group"[^>]*/g)) expect(m[0]).toMatch(/aria-label=/);
    for (const m of BEST_SRC.matchAll(/<button[^>]*className=\{`bcell[^>]*/g)) expect(m[0]).toMatch(/aria-label=/);
    expect(PINS_SRC).toMatch(/aria-label=\{p\.events\.map\(label\)/);
    expect(BEST_SRC).toMatch(/BEST_LABEL/);
    // no driving times or "burn it off" in any explorable, and no exercise minutes
    for (const src of [YDI_SRC, WHATIF_SRC, BEST_SRC, PINS_SRC, DEPTH_SRC]) {
      const ui = src.replace(/\/\/.*$/gm, '');
      expect(ui).not.toMatch(/burn (it|them) off|safe to drive|min(utes)? of (walking|exercise)/i);
    }
  });
});

describe('phase P5: no dead end at "still in research" (AU-B6)', () => {
  it('every catalog entry that is not ready offers the closest foods of the database (the search box ranking)', () => {
    const waiting = CATALOG.filter((c) => c.status !== 'ready');
    const bad = waiting.filter((c) => !suggest(c.name, 3).filter((x) => x.parts.length).length).map((c) => c.name);
    expect(bad).toEqual([]);
  });
});
