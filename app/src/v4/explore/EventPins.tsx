// Phase P5 (roadmap 2026-11-24, R-B2.1): the story's events as pins on the 24-hour slider. A pin sits where its minute
// is on the (logarithmic) slider; tapping it jumps the clock there, flies to the organ and opens that ladder rung
// (cause → number → so what), with the number's depth layers. Pins that would overlap share one button.
// The same story.events feed the video's footer ribbon (one list, foodStory.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Part } from '../food/parse';
import type { Profile } from '../../science/profile';
import { uFromMinutes } from '../../time';
import type { FoodStory, StoryEvent } from '../story/types';
import { DepthToggle } from './DepthToggle';
import { useRun } from './idle';
import './explore.css';

export const EVENT_WORD: Record<StoryEvent['key'], string> = {
  peak: 'Blood sugar peak', backToUsual: 'Blood sugar back near usual', halfCaffeine: 'Half the caffeine gone', caffeineAtBed: 'Caffeine at your bedtime',
  alcoholZero: 'Alcohol about zero', stomachEmpty: 'Stomach empty', fiberColon: 'Fiber reaches the colon', bedtime: 'Your bedtime', fatPeak: 'Blood fat peak',
};
const ICON: Record<StoryEvent['key'], string> = { peak: '▲', backToUsual: '↘', halfCaffeine: '½', caffeineAtBed: '☾', alcoholZero: '0', stomachEmpty: '○', fiberColon: '◦', bedtime: '☾', fatPeak: '▲' };
/** The 3D organ each story organ flies to. */
export const ORGAN_3D: Record<string, string> = { blood: 'heart', liver: 'liver', brain: 'brain', stomach: 'stomach' };
const hhmm = (m: number) => `${String(Math.floor((((Math.round(m) % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String(((Math.round(m) % 60) + 60) % 60).padStart(2, '0')}`;

/** The pins of a story: its events inside [0, 1440], grouped when closer than `gap` of the slider's width. */
export function pinsOf(s: FoodStory, gap = 0.06): { u: number; events: StoryEvent[] }[] {
  const out: { u: number; events: StoryEvent[] }[] = [];
  const evs = s.events.filter((e) => e.min >= 0 && e.min <= 1440); // (the story keeps them there: story.test.ts)
  for (const e of evs) {
    const u = uFromMinutes(e.min), last = out[out.length - 1];
    if (last && u - last.u < gap) last.events.push(e); else out.push({ u, events: [e] });
  }
  return out;
}

export function EventPins({ parts, profile, overMin = 0, drinkAt, onPin }: {
  parts: Part[]; profile: Profile; overMin?: number; drinkAt: number;
  /** jump the clock to `min` and fly to the organ (null: the whole body) */ onPin: (min: number, organ: string | null) => void;
}) {
  const run = useRun(parts, profile, overMin);
  // pins closer than a 44 px touch box share one button, so no two boxes overlap (the row's width, measured)
  const [wide, setWide] = useState(0);
  const row = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWide(el.clientWidth));
    ro.observe(el); setWide(el.clientWidth);
    return () => ro.disconnect();
  }, [run]);
  const pins = useMemo(() => (run ? pinsOf(run.s, Math.max(0.06, wide > 0 ? 46 / wide : 0)) : []), [run, wide]);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { setOpen(null); }, [run]);
  useEffect(() => {
    if (open === null) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(null); document.getElementById(`pin-${open}`)?.focus(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  if (!run || !pins.length) return null;
  const s = run.s;
  const label = (e: StoryEvent) => `${EVENT_WORD[e.key]}${e.numberKey && s.numbers[e.numberKey] ? `: ${s.numbers[e.numberKey].text}` : ''}, at ${hhmm(drinkAt + e.min)}`;
  const pin = open !== null ? pins[open] : null;
  return (
    <div ref={row} className="pins" role="group" aria-label="Moments of the day">
      {pins.map((p, i) => (
        <button key={`${p.events[0].key}-${p.events[0].min}`} id={`pin-${i}`} className={`pin ${open === i ? 'on' : ''}`} style={{ ['--u' as string]: p.u }}
          aria-expanded={open === i} aria-controls="pinpop" aria-label={p.events.map(label).join('; ')}
          onClick={() => { const e = p.events[0]; setOpen(open === i ? null : i); if (open !== i) onPin(e.min, e.organ ? ORGAN_3D[e.organ] ?? null : null); }}>
          <span aria-hidden="true">{p.events.length > 1 ? p.events.length : ICON[p.events[0].key]}</span>
        </button>
      ))}
      {pin && (
        <div id="pinpop" className="pinpop" role="region" aria-label={EVENT_WORD[pin.events[0].key]}>
          <button className="x" aria-label="Close" onClick={() => setOpen(null)}>×</button>
          {pin.events.map((e) => {
            const rung = s.ladders.find((l) => l.effectKey === e.numberKey);
            const n = e.numberKey ? s.numbers[e.numberKey] : undefined;
            return (
              <div key={e.key} className="pinev">
                <b><span className="pinclock">{hhmm(drinkAt + e.min)}</span> {EVENT_WORD[e.key]}{n ? <> · <span className="pinnum">{n.text}</span></> : null}</b>
                {rung && <p className="pinrung">{rung.cause} → {n?.text} → {rung.soWhat}</p>}
                {n && pin.events.length === 1 && <DepthToggle story={s} numberKey={n.key} compact />}
              </div>
            );
          })}
          <p className="pinest">Estimate for {s.body.label}</p>
        </div>
      )}
    </div>
  );
}
