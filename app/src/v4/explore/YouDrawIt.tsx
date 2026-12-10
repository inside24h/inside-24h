// Phase P5 (roadmap 2026-11-24, R-B9#1): You Draw It. Before seeing the curve, draw your guess of it (blood sugar,
// caffeine or blood alcohol: the story's main curve), then the model's line and its range band are revealed with how far
// off you were ("You were 1 h 40 min off on when it's half gone"). It is the onboarding now (it replaces the Tour):
// shown once on the first food, and "Show me" reveals in one tap. Guesses stay in this browser (localStorage), never sent.
// Drawing has its own box (touch-action: none) so it never fights the page's scroll; the keyboard draws too (the box is a
// slider: ← → pick a time, ↑ ↓ set the level).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Part } from '../food/parse';
import type { Profile } from '../../science/profile';
import { COLS, drawableOf, guessCode, guessFromCode, keyStep, scoreGuess, atText, type Drawable } from '../story/drawable';
import { runWhatIf } from '../story/twists';
import { Chart } from './Chart';
import { valueText } from './ghost';
import { readLocal, useRun, whenIdle, writeLocal } from './idle';
import './explore.css';

const KEY = 'i24-guesses';
type Saved = Record<string, { c: string; g: string; peakOff: number; goneOff: number | null }>;

export function YouDrawIt({ parts, profile, overMin = 0, shared, onClose, onNone, onExplore, onReveal }: {
  parts: Part[]; profile: Profile; overMin?: number;
  /** a guess from a link (#g=…): opens revealed, as the sender saw it */ shared?: string | null;
  onClose: () => void; /** this food has no curve to guess */ onNone?: () => void; onExplore?: () => void;
  /** the guess as a link code once revealed (null when closed) */ onReveal?: (code: string | null) => void;
}) {
  const run = useRun(parts, profile, overMin);
  // (the callbacks through refs: the app passes new arrows on every render, and these must not re-run the effects)
  const cb = useRef({ onNone, onReveal }); cb.current = { onNone, onReveal };
  // the drawable at once (the model run is shared); caffeine's band comes a moment later: the same food in a fast and a
  // slow body (the metabolism lever, two fresh runs), when the page is idle (the axis does not depend on it)
  const base = useMemo(() => (run ? drawableOf(run.x, profile) : undefined), [run, profile]);
  const [banded, setBanded] = useState<Drawable | null>(null);
  useEffect(() => {
    setBanded(null);
    if (!run || !base || base.curve !== 'caffeine') return;
    const inp = { parts, profile, overMin };
    return whenIdle(() => setBanded(drawableOf(run.x, profile, { fast: runWhatIf(inp, { metabolism: 0 }), slow: runWhatIf(inp, { metabolism: 2 }) })));
  }, [run, base, parts, profile, overMin]);
  const d = banded ?? base;
  useEffect(() => { if (d === null) cb.current.onNone?.(); }, [d]);
  const id = run?.s.id ?? '';
  const [drawnGuess, setGuess] = useState<number[] | null>(null);
  const [shown, setShown] = useState(() => !!guessFromCode(shared, 1));
  const [col, setCol] = useState(6);
  // the first line: the guess in the link, else your last guess for this food (this browser), else empty
  const start = useMemo(() => {
    if (!d) return null;
    const fromLink = guessFromCode(shared, d.yMax);
    if (fromLink) return fromLink;
    const old = readLocal<Saved>(KEY, {})[id];
    return (old && old.c === d.curve ? guessFromCode(old.g, d.yMax) : null) ?? new Array<number>(COLS).fill(0);
  }, [d, id, shared]);
  const guess = drawnGuess ?? start;
  const score = useMemo(() => (d && guess && shown ? scoreGuess(d, guess) : null), [d, guess, shown]);
  useEffect(() => {
    if (!d || !guess || !shown || !score) return;
    const code = guessCode(guess, d.yMax);
    cb.current.onReveal?.(code);
    if (shared) return; // a guess from someone else's link is not stored as yours
    const all = readLocal<Saved>(KEY, {});
    all[id] = { c: d.curve, g: code, peakOff: Math.round(score.peakOff), goneOff: score.goneOff === null ? null : Math.round(score.goneOff) };
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 50))) delete all[k]; // the last 50 foods
    writeLocal(KEY, all);
  }, [d, guess, shown, score, id, shared]);
  useEffect(() => () => cb.current.onReveal?.(null), []);

  const box = useRef<HTMLDivElement>(null);
  const lastCol = useRef<number | null>(null);
  const setAt = (c: number, v: number, from: number | null) => {
    if (!d) return;
    setGuess((g0) => {
      const g = [...(g0 ?? start ?? new Array(COLS).fill(0))];
      // a fast drag skips columns: fill them on the straight line from the last one
      if (from !== null && from !== c) { const a = g[from], st = c > from ? 1 : -1; for (let i = from + st; i !== c; i += st) g[i] = a + ((v - a) * (i - from)) / (c - from); }
      g[c] = v; g[0] = 0;
      return g.map((x) => Math.max(0, Math.min(d.yMax, x)));
    });
  };
  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = box.current!.getBoundingClientRect();
    const c = Math.max(1, Math.min(COLS - 1, Math.round(((e.clientX - r.left) / r.width) * (COLS - 1))));
    const v = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)) * (d?.yMax ?? 1);
    setAt(c, v, lastCol.current); lastCol.current = c; setCol(c);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!d || !guess) return;
    const k = keyStep(e.key, col, guess[col], d.yMax);
    if (!k) return;
    e.preventDefault();
    if (k.col !== col) setCol(k.col); else setAt(k.col, k.value, null);
  };
  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  if (!run || d === undefined || d === null || !guess) return null;
  const s = run.s, scale = { spanMin: d.spanMin, yMax: d.yMax };
  const drawn = guess.some((v) => v > 0);
  const rows = d.xs.map((m, i) => [atText(m), shown ? valueText(d.truth[i], d.unit) : '—', drawn ? valueText(guess[i], d.unit) : '—']);
  return (
    <div className="ydi" role="dialog" aria-label={`Guess first: ${s.name}`}>
      <div className="yhead">
        <b>{shown ? 'How close were you?' : 'Guess first'}</b>
        <button className="x" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <p className="yq">{d.question}</p>
      <p className="ysub">{s.name} · Estimate for {s.body.label}</p>
      <Chart scale={scale} axis={d.axis} yTop={valueText(d.yMax, d.unit).replace(/^\+/, '')}
        title={shown ? `${s.name}: your guess and the model's ${d.axis.toLowerCase()}` : `Draw your guess: ${d.axis.toLowerCase()}`}
        desc={shown ? `The model peaks at ${valueText(d.peak.value, d.unit)} after ${atText(d.peak.min)}${d.gone.min !== null ? ` and is ${d.gone.word} after ${atText(d.gone.min)}` : ''}. ${d.band}` : `An empty chart from 0 to ${atText(d.spanMin)}. Draw a line, or use the arrow keys.`}
        band={shown ? { lo: d.lo, hi: d.hi } : null} line={shown ? d.line : null} guess={drawn ? { xs: d.xs, ys: guess } : null}
        table={{ head: ['After', 'Model', 'Your guess'], rows, caption: `${s.name}: ${d.axis}` }}>
        {!shown && (
          <div ref={box} className="ydraw" style={{ touchAction: 'none' }} tabIndex={0} role="slider" aria-label="Your guess. Drag across the box, or use the arrow keys: left and right pick a time, up and down set the level."
            aria-valuemin={0} aria-valuemax={d.yMax} aria-valuenow={Math.round(guess[col] * 100) / 100} aria-valuetext={`After ${atText(d.xs[col])}: ${valueText(guess[col], d.unit)}`}
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); lastCol.current = null; fromPointer(e); }}
            onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') fromPointer(e); }} onPointerUp={() => { lastCol.current = null; }} onKeyDown={onKey}>
            {!drawn && <span className="yhint" aria-hidden="true">Drag here to draw ✎</span>}
            <i className="ycol" aria-hidden="true" style={{ left: `${(100 * (col)) / (COLS - 1)}%` }} />
          </div>
        )}
      </Chart>
      {shown && score ? (
        <div className="yresult" role="status">
          <p className="ylegend"><i className="lg-model" aria-hidden="true" />Model <i className="lg-band" aria-hidden="true" />People differ <i className="lg-guess" aria-hidden="true" />{shared ? 'The guess in the link' : 'Your guess'}</p>
          {drawn ? <ul>{score.lines.map((l) => <li key={l}>{l}</li>)}</ul> : <p>The model peaks at {valueText(d.peak.value, d.unit)} after {atText(d.peak.min)}{d.gone.min !== null ? `, and it’s ${d.gone.word} after ${atText(d.gone.min)}` : ''}.</p>}
          <p className="ynote">{d.band} <span className={`lv lv-${d.grade}`}>{d.grade}</span></p>
          <div className="ybtns">
            {onExplore && <button className="primary" onClick={onExplore}>What if…? Try it</button>}
            <button className="ghost" onClick={() => { setShown(false); setGuess(new Array<number>(COLS).fill(0)); }}>Draw again</button>
            <button className="link" onClick={onClose}>Close</button>
          </div>
        </div>
      ) : (
        <div className="ybtns">
          <button className="primary" onClick={() => setShown(true)}>{drawn ? 'Show me the real curve' : 'Just show me'}</button>
          <button className="link" onClick={onClose}>Skip</button>
        </div>
      )}
    </div>
  );
}
