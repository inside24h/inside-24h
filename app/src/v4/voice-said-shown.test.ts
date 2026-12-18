// Phase P4 close-out (real-GPU samples, 2026-12-17: cola vs orange juice and cappuccino Reels, both with the voice on,
// failed qc:render's "said = shown": the voice said "64 mg of caffeine." after its card had faded out for the glide, and
// a comparison's fact "129 kcal in total." with no card showing it). CI never renders with a voice, so no test saw it.
// These tests speak every video with a PESSIMISTIC voice, slower than the slowest the planner assumes (video-narration
// SLOW_WPS) and slower than Kokoro measured on the P4 samples (~2.4-3.4 words/s), place its clips as voice-tts makeVoice
// does (too long: said faster, at most MAX_SPEEDUP; else left out), film the video's timeline headless with its
// word-by-word captions drawn as the exporter draws them (share.ts captioner), and judge it with the very check
// qc:render runs (video-telemetry checkTimelineP2b, "said = shown": every number the caption says is on screen then).
// Every item × hook variant × cut and the audit comparisons × cut (the fast tier: every 24th, sweep.testutil).
import { describe, expect, it } from 'vitest';
import { AUDIT_CUTS, AUDIT_PROFILE, auditCompare, auditItems, auditPairs, auditSingle, compareNarrIn, singleFilmIn, singleNarrIn, type AuditItem } from './text-audit';
import { analyze } from './analyze';
import { parseMeal } from './food/parse';
import { SLOW_WPS, VOICE_LEAD_S, narrationFor, placeClips, shownSpans, wordsOf, type NarrIn, type NarrLine } from './video-narration';
import { mockSpoken } from './voice-mock.testutil';
import type { CapLine } from './video-captions';
import { filmSingle } from './video-film';
import { filmCompareTimeline } from './telemetry.testutil';
import { checkTimelineP2b, type Timeline } from './video-telemetry';
import { sweep } from './sweep.testutil';
import type { Cut } from './video-plan';

/** Slower than SLOW_WPS, and than any line Kokoro said on the P4 samples. */
export const PESSIMISTIC_WPS = 2.0;
const slowDur = (say: string) => wordsOf(say) / PESSIMISTIC_WPS + VOICE_LEAD_S;
/** As voice-tts makeVoice: a clip too long is said again faster (at most MAX_SPEEDUP), placeClips leaves out what still is. */
const spoken = (l: NarrLine) => mockSpoken(l, slowDur(l.say));
function voiceOf(nin: NarrIn): { lines: CapLine[]; said: number; planned: number } {
  const lines = narrationFor(nin), placed = placeClips(lines, lines.map(spoken), nin.plan.seconds);
  return { lines: placed.map((c) => ({ text: c.line.text, t: c.t, dur: c.dur, ...(c.line.card ? { card: c.line.card, side: c.line.side } : {}), ...(c.line.shownTill !== undefined ? { shownTill: c.line.shownTill } : {}) })), said: placed.length, planned: lines.length };
}
const saidIssues = (tl: Timeline) => checkTimelineP2b(tl).filter((i) => i.check === 'said = shown').map((i) => `${tl.name} ${tl.cut}: ${i.text}`);
const solidOf = (it: AuditItem) => /bite/i.test(it.x.built.story.chapters[0]?.title ?? '');
const item = (q: string): AuditItem => { const parts = parseMeal(q), x = analyze(parts, AUDIT_PROFILE); return { id: q, x, parts, vname: x.label }; };
function filmVoiced(it: AuditItem, cut: Cut, v: 'A' | 'B') {
  const o = auditSingle(it.x, cut, v, AUDIT_PROFILE, it.vname);
  if (o.plan.notVideoWorthy) return null;
  const voice = voiceOf(singleNarrIn(it.x, o, solidOf(it)));
  return { tl: filmSingle({ ...singleFilmIn(it.x, o, o.plan.cut ?? cut), voice }), voice };
}

describe('phase P4 close-out: with a slow voice, what is said is on screen while it is said', () => {
  it('the planner sees a card as the frames draw it (a card fades out as its glide starts)', () => {
    // (cardAlpha / shownSpans against the timeline the exporter's own drawing records, no voice: every frame inside a
    // shown span carries that card; the cappuccino Reels of the P4 samples, its first card gone 0.07 s into the glide)
    const it = item('cappuccino'), o = auditSingle(it.x, 'medium', 'A', AUDIT_PROFILE, it.vname);
    const tl = filmSingle(singleFilmIn(it.x, o, o.plan.cut ?? 'medium')), sp = shownSpans(o.plan.frames, false);
    expect(sp.length).toBeGreaterThan(2);
    const bad = tl.frames.filter((f) => sp.some((s) => f.t >= s.t0 + 0.05 && f.t <= s.t1 - 0.05 && !(f.card ?? '').includes(s.a))).map((f) => `${f.t.toFixed(2)} ${f.card ?? ''}`);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('a card is held while its words are said, and the check catches a line said once the next card is up', () => {
    // (the P4 cappuccino sample, made by hand: its card read as the card's plate fades out for the glide)
    const it = item('cappuccino'), o = auditSingle(it.x, 'medium', 'A', AUDIT_PROFILE, it.vname), cut = o.plan.cut ?? 'medium';
    const sp = shownSpans(o.plan.frames, false).find((s) => /\d/.test(s.a))!;
    const next = o.plan.frames.find((f) => f.t > sp.t1 && f.phase === 'main' && !!f.cap && f.cap !== sp.a)!;
    expect(next.t - sp.t1).toBeGreaterThan(0.6);
    const held: CapLine = { text: sp.a, t: sp.t1 - 0.5, dur: next.t - 0.4 - (sp.t1 - 0.5), card: sp.a, side: 0 };
    const tl = filmSingle({ ...singleFilmIn(it.x, o, cut), voice: { lines: [held] } });
    expect(tl.frames.filter((f) => f.said && f.t > sp.t1 + 0.1).length).toBeGreaterThan(0);
    expect(saidIssues(tl)).toEqual([]);
    const late: CapLine = { text: sp.a, t: next.t - 0.3, dur: 2, card: sp.a, side: 0 };
    expect(saidIssues(filmSingle({ ...singleFilmIn(it.x, o, cut), voice: { lines: [late] } })).length).toBeGreaterThan(0);
  });

  it('the P4 samples: cappuccino Reels and cola vs orange juice, every cut', () => {
    const bad: string[] = [];
    const capp = item('cappuccino');
    for (const cut of AUDIT_CUTS) for (const v of ['A', 'B'] as const) { const r = filmVoiced(capp, cut, v); if (r) bad.push(...saidIssues(r.tl)); }
    const a = item('cola'), b = item('orange juice');
    for (const cut of AUDIT_CUTS) { const voice = voiceOf(compareNarrIn(a.x, b.x, auditCompare(a.x, b.x, cut).cp)); bad.push(...saidIssues(filmCompareTimeline(a.x, b.x, cut, voice))); }
    expect(bad).toEqual([]);
  });

  it('every item × hook variant × cut', () => {
    const bad: string[] = []; let said = 0, planned = 0, n = 0;
    for (const it of sweep(auditItems())) for (const cut of AUDIT_CUTS) for (const v of ['A', 'B'] as const) {
      const r = filmVoiced(it, cut, v);
      if (!r) continue;
      n++; said += r.voice.said; planned += r.voice.planned;
      bad.push(...saidIssues(r.tl).map((x) => `${it.id} ${v}: ${x}`));
    }
    console.log(`[said = shown] singles: ${n} videos, ${said} of ${planned} lines said at ${PESSIMISTIC_WPS} words/s (planner: ${SLOW_WPS})`);
    expect(bad.slice(0, 25)).toEqual([]);
  }, 1_200_000);

  it('audit comparisons × cut', () => {
    const bad: string[] = []; let said = 0, planned = 0, n = 0;
    for (const pr of sweep(auditPairs(auditItems(), 120))) for (const cut of AUDIT_CUTS) {
      const voice = voiceOf(compareNarrIn(pr.a, pr.b, auditCompare(pr.a, pr.b, cut).cp));
      n++; said += voice.said; planned += voice.planned;
      bad.push(...saidIssues(filmCompareTimeline(pr.a, pr.b, cut, voice)).map((x) => `${pr.id}: ${x}`));
    }
    console.log(`[said = shown] comparisons: ${n} videos, ${said} of ${planned} lines said at ${PESSIMISTIC_WPS} words/s`);
    expect(bad.slice(0, 25)).toEqual([]);
  }, 1_200_000);
});
