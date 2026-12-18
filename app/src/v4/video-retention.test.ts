// v20 (2026-11-06, owner: "not a boring reel", hold attention from the first second to the last): the retention sweep.
// Every database item (all three cuts) and the audit comparisons, with the speech engine mocked (each clip lasts its
// spoken word count at a fixed-per-line 2.4-3.0 words/s): the voice tells the story (coverage, no long silence except the hush
// before an impact), something changes on screen every few seconds (cues, caption pages, punch-ins), what is said is
// what the card says, and every cut keeps its length.
import { describe, expect, it } from 'vitest';
import { AUDIT_CUTS, AUDIT_PROFILE, auditCompare, auditItems, auditPairs, auditSingle, compareNarrIn, singleNarrIn } from './text-audit';
import { IMPACT_POST_S, IMPACT_PRE_S, cardSpans, narrationFor, placeClips, type NarrIn, type NarrLine } from './video-narration';
import { mockSpoken } from './voice-mock.testutil';
import { captionTrack, punchTimes, type CapLine } from './video-captions';
import { LENGTH, type Cut } from './video-plan';
import { sweep } from './sweep.testutil';

// (mockDur: voice-mock.testutil.ts, each line's speed fixed by its own text)
/** As voice-tts makeVoice: a clip a little long for its slot is said again faster (at most 1.2×); phase P4 close-out: its
 *  slot no longer than what it says stays on screen (voice-mock mockSpoken). */
export const spoken = (l: NarrLine) => mockSpoken(l);

/** The retention numbers of one video: voice coverage, the longest silence (not counting the hush before an impact),
 *  the longest stretch without a visual event, and any line that does not match its card on screen. */
export function retention(nin: NarrIn) {
  const lines = narrationFor(nin), { seconds, cues } = nin.plan;
  const placed = placeClips(lines, lines.map((l) => spoken(l)), seconds);
  const impacts = cues.filter((c) => c.kind === 'peak' || c.kind === 'verdict').map((c) => c.t);
  const outro = cues.find((c) => c.kind === 'outro')?.t ?? seconds;
  let voiced = 0, gap = 0, gapAt = 0, prev = 0;
  const hush = (a: number, b: number) => impacts.some((p) => a < p + IMPACT_POST_S + 0.6 && b > p - IMPACT_PRE_S);
  for (const c of placed) {
    voiced += c.dur;
    if (!hush(prev, c.t) && c.t - prev > gap) { gap = c.t - prev; gapAt = prev; }
    prev = c.t + c.dur;
  }
  // (the last second or so after the loop line is the hand-over to frame 0)
  if (outro - prev > gap && !hush(prev, outro)) { gap = outro - prev; gapAt = prev; }
  const capLines: CapLine[] = placed.map((c) => ({ text: c.line.text, t: c.t, dur: c.dur, card: c.line.card, side: c.line.side, shownTill: c.line.shownTill }));
  const pages = captionTrack(capLines);
  const punches = punchTimes(pages, impacts, seconds).map((p) => p.t);
  const VIS = new Set(['page', 'micro', 'move', 'stop', 'peak', 'verdict', 'next', 'lights', 'riser', 'surge', 'day', 'outro', 'sip', 'rewind', 'guess', 'race', 'heart', 'night', 'teaser']);
  const ev = [0, ...cues.filter((c) => VIS.has(c.kind)).map((c) => c.t), ...pages.map((p) => p.t0), ...punches, outro].filter((t) => t <= outro).sort((a, b) => a - b);
  let still = 0, stillAt = 0;
  for (let i = 1; i < ev.length; i++) if (ev[i] - ev[i - 1] > still) { still = ev[i] - ev[i - 1]; stillAt = ev[i - 1]; }
  // what is said is what the card says, while that card is on screen (phase P4 close-out: from its first word to its last)
  const spans = nin.plan.frames ? cardSpans(nin.plan.frames) : [];
  const on = (x: string, t: number) => spans.find((s) => (s.a === x || s.b === x) && s.t0 <= t + 0.05 && s.t1 >= t);
  const till = (x: string, t: number) => { let s = on(x, t), e = s?.t1 ?? -Infinity; while (s && (s = spans.find((q) => (q.a === x || q.b === x) && Math.abs(q.t0 - s!.t1) < 0.1))) e = s.t1; return e; };
  const mismatch = placed.filter((c) => c.line.card && !c.line.card.split('|').every((x) => c.t + c.dur <= till(x, c.t)))
    .map((c) => `${c.t.toFixed(1)} ${c.line.text}`);
  return { cov: voiced / seconds, gap, gapAt, still, stillAt, mismatch, seconds, lines: placed.length, punches: punches.length };
}

export const MAX_SILENCE_S = 3;
const check = (r: ReturnType<typeof retention>, cut: Cut, where: string, bad: string[]) => {
  if (r.cov < (where.includes(' vs ') ? 0.45 : 0.35)) bad.push(`${where}: voice covers only ${(100 * r.cov).toFixed(0)} %`);
  // v22: no silence over 3 s anywhere (the hush before an impact aside), singles and comparisons alike
  if (r.gap > MAX_SILENCE_S) bad.push(`${where}: ${r.gap.toFixed(1)} s without voice at ${r.gapAt.toFixed(1)} s`);
  if (r.still > 3.2) bad.push(`${where}: ${r.still.toFixed(1)} s without a visual event at ${r.stillAt.toFixed(1)} s`);
  if (r.mismatch.length) bad.push(`${where}: said while its card is not on screen: ${r.mismatch.join(' / ')}`);
  const L = LENGTH[cut];
  if (r.seconds < L.min - 0.05 || r.seconds > L.max + 0.05) bad.push(`${where}: ${r.seconds.toFixed(1)} s is outside ${L.min}-${L.max} s`);
};
const stats = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return { min: s[0], median: s[Math.floor(s.length / 2)], max: s[s.length - 1] }; };

describe('v20 retention sweep (voice coverage, silences, visual events, said = shown, lengths)', () => {
  it('every item, every cut', () => {
    const bad: string[] = [], cov: Record<Cut, number[]> = { long: [], medium: [], short: [] }, gaps: number[] = [];
    for (const it of sweep(auditItems())) for (const cut of AUDIT_CUTS) {
      const o = auditSingle(it.x, cut, 'A', AUDIT_PROFILE, it.vname);
      // (phase P2b, "not video-worthy": no video is made of a flagged plan; a video made in a shorter cut, plan.cut, is
      // held to that cut's length)
      if (o.plan.notVideoWorthy) continue;
      const r = retention(singleNarrIn(it.x, o, /bite/i.test(it.x.built.story.chapters[0]?.title ?? '')));
      check(r, o.plan.cut ?? cut, `${it.id} ${cut}`, bad); cov[cut].push(r.cov); gaps.push(r.gap);
    }
    for (const cut of AUDIT_CUTS) console.log(`[retention] singles ${cut}: voice coverage`, JSON.stringify(stats(cov[cut]), (_k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
    console.log('[retention] singles: longest silence', JSON.stringify(stats(gaps)));
    expect(bad.slice(0, 25)).toEqual([]);
    for (const cut of AUDIT_CUTS) expect(stats(cov[cut]).median).toBeGreaterThan(0.6);
    expect(stats(gaps).max).toBeLessThanOrEqual(MAX_SILENCE_S); // (v22: every video, not just the typical one)
  }, 600_000);

  it('audit comparisons, every cut', () => {
    const bad: string[] = [], cov: number[] = [];
    for (const pr of sweep(auditPairs(auditItems(), 120))) for (const cut of AUDIT_CUTS) {
      const o = auditCompare(pr.a, pr.b, cut);
      const r = retention(compareNarrIn(pr.a, pr.b, o.cp));
      check(r, cut, `${pr.id} ${cut}`, bad); cov.push(r.cov);
    }
    console.log('[retention] comparisons: voice coverage', JSON.stringify(stats(cov), (_k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)));
    expect(bad.slice(0, 25)).toEqual([]);
    expect(stats(cov).median).toBeGreaterThan(0.55);
  }, 600_000);
});
