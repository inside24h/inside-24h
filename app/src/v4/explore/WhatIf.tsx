// Phase P5 (roadmap 2026-11-24, R-B2.2 / R-B2.5): what-if sliders with a ghost curve. Up to three levers per class, all
// declared in story/twists.ts (inputs the model already has): caffeine = when you have it, bedtime, how fast you clear it;
// alcohol = body weight, food in your stomach, how much and over how long; sugar = how much, and for a meal leaving one
// thing out. Each change is a fresh model run (debounced, after the slider has moved, so the slider itself stays quick);
// the curve before the change stays as a grey ghost and "What changed because of you" lists the difference.
// No driving times anywhere: alcohol shows its peak, bedtime and sleep only.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Part } from '../food/parse';
import type { Profile } from '../../science/profile';
import { MG_DL_PER_MMOL_L } from '../../science/profile';
import { minutesToBed } from '../../science/daily';
import { bacRange, GLUCOSE_SPREAD } from '../../science/ranges';
import { tipSource } from '../../content/tips';
import { canPace, PACE_OPTIONS, paceLabel, shortName } from '../food/meal';
import { applyLevers, BEDTIME, curveOf, diffOf, DRINK_AT, every5, leverCode, LEVERS, leversFor, leverNow, leverState, mainCurveOf, METABOLISM, numbersOfRun, PORTION_STEPS, runWhatIf,
  WEIGHT, type LeverKey, type LeverState, type MainCurve, type WhatIfNumbers } from '../story/twists';
import type { Analysis } from '../analyze';
import { bodyOf } from '../story/foodStory';
import { Chart } from './Chart';
import { niceMax, pushGhost, valueText, type GhostPair } from './ghost';
import { useRun } from './idle';

const hhmm = (m: number) => `${String(Math.floor((((m % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
interface Shot { y: number[]; nums: WhatIfNumbers; bed: number }
const AXIS: Record<MainCurve, string> = { glucose: 'Blood sugar rise', caffeine: 'Caffeine in your body (mg)', bac: 'Blood alcohol (‰)' };

function shotOf(x: Analysis, p: Profile, c: MainCurve): Shot {
  const f = c === 'glucose' && p.glucoseUnit === 'mg/dL' ? MG_DL_PER_MMOL_L : 1;
  return { y: every5(curveOf(x, c)).map((v) => v * f), nums: numbersOfRun(x, p), bed: minutesToBed(p) };
}
const spanOf = (c: MainCurve, ys: number[][]): number => {
  if (c === 'caffeine') return 1440;
  // until every curve is near zero again, an hour more, rounded to hours (at least 4 h)
  let last = 0; for (const y of ys) { const pk = Math.max(...y); for (let i = y.length - 1; i >= 0; i--) if (y[i] > pk * (c === 'glucose' ? 0.05 : 0.02)) { last = Math.max(last, i * 5); break; } }
  return Math.max(240, Math.min(1440, Math.ceil((last + 60) / 60) * 60));
};

export function WhatIf({ parts, profile, overMin = 0, code, onCode }: {
  parts: Part[]; profile: Profile; overMin?: number; /** from a link (#w=…) */ code?: string | null; onCode?: (code: string) => void;
}) {
  const run = useRun(parts, profile, overMin);
  const inp = useMemo(() => ({ parts, profile, overMin }), [parts, profile, overMin]);
  const curve = run ? mainCurveOf(run.x) : null;
  const levers = useMemo(() => (run ? leversFor(run.x, parts) : []), [run, parts]);
  const [st, setSt] = useState<LeverState>(() => leverState(code, parts));
  const [pair, setPair] = useState<GhostPair<Shot> | null>(null);
  const cb = useRef(onCode); cb.current = onCode;
  // what is on screen = the first "now"; a state from a link is computed right after, so its ghost is the original
  useEffect(() => { if (run && curve) setPair({ now: shotOf(run.x, profile, curve), ghost: null }); }, [run, curve, profile]);
  const first = useRef(true);
  useEffect(() => {
    if (!run || !curve) return;
    cb.current?.(leverCode(st));
    if (first.current) { first.current = false; if (!Object.keys(st).length) return; }
    const id = setTimeout(() => {
      const q = applyLevers(inp, st);
      const next = shotOf(runWhatIf(inp, st), q.profile, curve);
      setPair((g) => (g ? pushGhost(g, next) : { now: next, ghost: null }));
    }, 120);
    return () => clearTimeout(id);
  }, [st, run, curve, inp]);

  if (!run) return <p className="xnote">Working it out…</p>;
  if (!curve || !levers.length || !pair) return <p className="xnote">Nothing to try here: {run.s.name} has no sugar curve, caffeine or alcohol for a slider to move.</p>;
  const unit = curve === 'glucose' ? profile.glucoseUnit : curve === 'caffeine' ? 'mg' : '‰';
  const set = (k: LeverKey, v: number) => setSt((s) => ({ ...s, [k]: v }));
  const val = (k: LeverKey) => st[k] ?? leverNow(k, inp);
  const now = pair.now, ghost = pair.ghost;
  const span = spanOf(curve, [now.y, ...(ghost ? [ghost.y] : [])]);
  const yMax = niceMax(Math.max(...now.y, ...(ghost?.y ?? []), 1e-6) * (curve === 'glucose' ? 1 + GLUCOSE_SPREAD : curve === 'bac' ? 1.5 : 1.1));
  const band = curve === 'glucose' ? { lo: now.y.map((v) => v * (1 - GLUCOSE_SPREAD)), hi: now.y.map((v) => v * (1 + GLUCOSE_SPREAD)) } : curve === 'bac' ? { lo: now.y.map((v) => bacRange(v)[0]), hi: now.y.map((v) => bacRange(v)[1]) } : null;
  const diff = ghost ? diffOf(curve, ghost.nums, now.nums, profile.glucoseUnit) : null;
  const applied = applyLevers(inp, st);
  // your bedtime on the curve (minutes after the first sip); the one before your change stays as a grey mark, since moving
  // the time you have it or your bedtime moves where bedtime cuts the curve, not the curve itself
  const marks = [
    ...(curve !== 'glucose' && now.bed > 0 && now.bed <= span ? [{ min: now.bed, label: `bed ${hhmm(applied.profile.bedtimeMin)}` }] : []),
    ...(curve !== 'glucose' && ghost && ghost.bed !== now.bed && ghost.bed > 0 && ghost.bed <= span ? [{ min: ghost.bed, label: 'bed before', ghost: true }] : []),
  ];
  const step = span <= 360 ? 30 : 60;
  const rows: (string | number)[][] = [];
  for (let m = 0; m <= span; m += step) rows.push([m < 60 ? `${m} min` : `${m / 60} h`, ...(ghost ? [valueText(ghost.y[m / 5] ?? 0, unit)] : []), valueText(now.y[m / 5] ?? 0, unit)]);
  const src = (k: LeverKey) => LEVERS[k].sources.map((id) => tipSource(id)?.cite).filter(Boolean)[0];
  const seg = (k: LeverKey, opts: { v: number; label: string; aria?: string; disabled?: boolean }[]) => (
    <div className="wseg" role="group" aria-label={LEVERS[k].label}>
      {opts.map((o) => <button key={o.v} aria-pressed={val(k) === o.v} disabled={o.disabled} aria-label={o.aria} onClick={() => set(k, o.v)}>{o.label}</button>)}
    </div>
  );
  const range = (k: LeverKey, r: { min: number; max: number; step: number }, text: (v: number) => string) => (
    <input type="range" min={r.min} max={r.max} step={r.step} value={val(k)} aria-label={LEVERS[k].label} aria-valuetext={text(val(k))}
      style={{ ['--p' as string]: `${(100 * (val(k) - r.min)) / (r.max - r.min)}%` }} onChange={(e) => set(k, +e.target.value)} />
  );
  const paceable = canPace(applyLevers(inp, { ...st, pace: 0 }).parts);
  return (
    <div className="whatif">
      <div className="wlevers">
        {levers.map((k) => (
          <div key={k} className="wlever">
            <div className="wlab"><b>{LEVERS[k].label}</b>
              <span className="wval">{k === 'drinkAt' || k === 'bedtime' ? hhmm(val(k)) : k === 'weight' ? `${val(k)} kg` : k === 'metabolism' ? `${METABOLISM[val(k)].word}` : ''}</span></div>
            {k === 'drinkAt' && range(k, DRINK_AT, hhmm)}
            {k === 'bedtime' && range(k, BEDTIME, hhmm)}
            {k === 'weight' && range(k, WEIGHT, (v) => `${v} kg`)}
            {k === 'metabolism' && seg(k, METABOLISM.map((m) => ({ v: m.v, label: m.word, aria: `${m.word}, ${m.note}` })))}
            {k === 'withMeal' && seg(k, [{ v: 0, label: 'Empty stomach' }, { v: 1, label: 'Just ate' }])}
            {k === 'portion' && seg(k, PORTION_STEPS.map((f) => ({ v: f, label: `${f === 0.5 ? '½' : f}×`, aria: `${f === 0.5 ? 'Half' : f} times what you picked` })))}
            {k === 'pace' && seg(k, PACE_OPTIONS.map((m) => ({ v: m, label: paceLabel(m), disabled: !paceable && m > 0 })))}
            {k === 'leaveOut' && seg(k, [{ v: -1, label: 'Keep all' }, ...parts.map((p, i) => ({ v: i, label: `No ${shortName(p.food).toLowerCase()}` }))])}
            <span className="wsrc">{k === 'metabolism' ? `${METABOLISM[val(k)].note} · ` : k === 'pace' && !paceable ? 'needs two or more servings · ' : ''}<span className={`lv lv-${LEVERS[k].grade}`}>{LEVERS[k].grade}</span> {src(k)}</span>
          </div>
        ))}
      </div>
      <Chart scale={{ spanMin: span, yMax }} axis={curve === 'glucose' ? `${AXIS.glucose} (${unit})` : AXIS[curve]} yTop={valueText(yMax, unit).replace(/^\+/, '')} className="wchart"
        title={`${run.s.name}: ${AXIS[curve].toLowerCase()} with your changes`}
        desc={`${ghost ? `Grey: before your last change, peak ${valueText(Math.max(...ghost.y), unit)}. ` : ''}Color: now, peak ${valueText(Math.max(...now.y), unit)}.`}
        band={band} ghost={ghost?.y ?? null} line={now.y} marks={marks}
        table={{ head: ['After', ...(ghost ? ['Before'] : []), 'Now'], rows, caption: `${run.s.name}: ${AXIS[curve]}` }} />
      <p className="wlegend"><i className="lg-model" aria-hidden="true" />Now{ghost && <><i className="lg-ghost" aria-hidden="true" />Before your last change</>}{band && <><i className="lg-band" aria-hidden="true" />People differ</>}</p>
      <div className="wdiff" aria-live="polite">
        <h4>What changed because of you</h4>
        {diff ? <ul>{diff.map((l) => <li key={l.key} className={l.changed ? 'ch' : ''}><span>{l.label}</span> <b>{l.from}{l.changed ? <> → {l.to}</> : ' (same)'}</b> <span className={`lv lv-${l.grade === '?' ? 'q' : l.grade}`}>{l.grade}</span></li>)}</ul>
          : <p className="xnote">Move a slider: the curve before your change stays grey, so you see what it did.</p>}
        {Object.keys(st).length > 0 && <button className="link" onClick={() => { first.current = true; setSt({}); setPair({ now: shotOf(run.x, profile, curve), ghost: null }); }}>Back to what’s on screen</button>}
      </div>
      <p className="xnote">Estimate for {bodyOf(applied.profile).label}, from a fresh model run for every change.{curve === 'bac' ? ' Blood alcohol differs a lot between people; nothing here tells you when you can drive.' : ''}</p>
    </div>
  );
}
