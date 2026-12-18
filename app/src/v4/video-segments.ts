// Phase P2 (roadmap 2026-11-24, "Video spine v5 + live curve"): the video's spine, from the Food Story (story/types).
// A v4 video told the food's journey in cards any food could show ("Your stomach churns it into a paste."), asked a
// question at 2.4-3.1 s and never answered it as a game, and gave no tip in 10 of 12 videos (current-format audit
// 2026-11-22). The v5 spine turns "food passes through" into a contract:
//   question (on screen from frame 0) → a 3-option guess, held in a corner → mechanism beats, each the cause with the
//   item's own number (the voice adds the "so what" without new numbers) → the surprising number with an everyday
//   anchor → what it means for you, with the body's label → one action from the cheat sheet → the reveal of the guess,
//   in the last 3 s before the end frame → the end frame: the 5 axes, the 3-line cheat sheet and a sources line.
// Pure (no canvas, no DOM): the content and its budget. Each item-specific number is said in at most PER_NUMBER_MAX
// visuals (the headline, a card, the reveal, the end frame each count once), so "584 kcal" is never said five times.
// The card path of the planner is unchanged (video-plan.ts): the spine rewrites a moment's generic cards into numbered
// ones, adds its own moments (kind 'number', 'forYou', 'action') as stops, and the planner lays them out with every
// 4a-4l rule; the non-text visuals (question, guess, reveal, end frame) are timed by SEG_TIME.
import type { AxisKey, FoodStory, Level, StoryNumber, Surprise } from './story/types';
import type { VideoCurve, VideoTwist } from './story/twists';
import { AXIS_KEYS } from './story/types';
import { RUBRIC } from './story/axes';
import { guessOptions, limitsOf, MIN_VALUE, numbersSeed, TRIVIAL } from './story/surprise';
import { sourceShort } from './story/sourceNames';
import { complianceHits, DRIVE_ANY, videoComplianceHits } from './story/compliance';
import { TIPS } from '../content/tips';
import { hookClassOf, seedOf, type Hook, type HookClass } from './video-hook';
import { genericCard, isCard } from './video-beats';
import { OUTRO_S, SAFETY, type Cut, type StopIn } from './video-plan';
import { holdsAnswer, hookNamesFood, numbersShown, SPINE, teleNumsOf, type TeleNum } from './video-telemetry';
import { DRIVE_WARN, inText, urinePeak, type BuiltLike } from './video-body';
import { nearSame } from './video-names';
import { beatOrgans } from './video-cam';
import { bareName, FAST_Q, speakS } from './video-narration';
import { minutesFromU, uFromMinutes } from '../time';

/** The kinds of segment (roadmap P2). Card-like kinds (ladder, number, forYou, action) are read: the planner times
 *  them by the reading rule; the others are visuals, timed by SEG_TIME. */
export type SegKind = 'question' | 'guess' | 'ladder' | 'number' | 'forYou' | 'action' | 'reveal' | 'score' | 'cheat' | 'sources' | 'twist';
/** Seconds each kind is on screen (minS..maxS). The question is on screen from frame 0 and fully by QUESTION_BY_S; the
 *  options come at GUESS_FROM_S and are held in a corner until the reveal; the reveal starts REVEAL_S before the end
 *  frame (so it lands inside its last SPINE.REVEAL_WINDOW_S); the end frame is the plan's outro (OUTRO_S >= 2.5 s). */
export const SEG_TIME: Record<SegKind, { minS: number; maxS: number }> = {
  question: { minS: 1.0, maxS: 3.0 }, guess: { minS: 1.6, maxS: 2.4 }, ladder: { minS: 2.4, maxS: 5 }, number: { minS: 2.6, maxS: 5 },
  forYou: { minS: 2.4, maxS: 5 }, action: { minS: 2.8, maxS: 5.5 }, reveal: { minS: 2.0, maxS: 2.8 }, score: { minS: 2.5, maxS: 4 }, cheat: { minS: 2.5, maxS: 4 }, sources: { minS: 2.5, maxS: 4 },
  twist: { minS: 2.8, maxS: 5.5 }, // (phase P4: the what-if ghost line or the 3-bodies strip, read as a card)
};
/** The guess options appear here (after the cold open and the rewind), as three chips; at GUESS_CORNER_S they move
 *  to the top corner, where they stay until the reveal. */
export const GUESS_FROM_S = 0.95, GUESS_CORNER_S = 3.0;
/** The reveal begins this long before the end frame (the 24 h beat and the last card's end). */
export const REVEAL_S = SEG_TIME.reveal.maxS;

/** A line the spine put on a card: its kind and the item-specific numbers it says (story keys, or 'act:…'/'live:…'). */
export interface SpineLine { kind: 'ladder' | 'number' | 'forYou' | 'action' | 'reveal' | 'twist'; keys: string[]; grade?: Level; /** number: the big figure and its anchor */ big?: string; anchor?: string;
  /** what it means, said by the voice after the card (the story's ladder for that number: no number of its own) */ soWhat?: string;
  /** a card the spine wrote (a generic card numbered, the number, for you, the action), not one of the model's story */ own?: true }
export interface SpineGuess { key: string; question: string; options: [string, string, string]; answer: 0 | 1 | 2; letter: 'A' | 'B' | 'C'; claim: string; grade: Level }
export interface SpineEnd { axes: { key: AxisKey; label: string; word: string; tier: 0 | 1 | 2 | 3 | null }[]; cheat: { label: string; text: string; keys: string[] }[]; sources: string; body: string;
  /** phase P2b (critique M11): what the end frame shows, in that order, no more than can be read in its time (endFrameOf),
   *  and that time: the plan's end frame lasts `seconds` */
  lines?: EndLine[]; seconds?: number }
/** Phase P2b (M11): one line of the end frame. */
export interface EndLine { kind: 'title' | 'after' | 'warn' | 'score' | 'axis' | 'cheat' | 'sources'; text: string; label?: string; tier?: 0 | 1 | 2 | 3 | null }
/** Phase P2b (M11): the end frame is read at 0.3 s a word + 0.5 s; it is fully on screen its length less END_FADE_S (it
 *  comes in and hands over to the first frame), and a cut's end frame lasts at most END_MAX_S. */
export const END_FADE_S = 0.85;
export const END_MAX_S: Record<Cut, number> = { long: 6.5, medium: 6.5, short: 6.5 }; // (fewer lines, each readable: the voice and its captions still fit around it)
/** Phase P2b (M11): at least this many of the five axes are on every end frame (the most telling first); the rest come
 *  as long as the end frame can still be read in its time. */
export const END_MIN_AXES = 3;
/** Phase P2b (M11): an axis word as the end frame says it, short (the Story card and the method page keep the rubric's
 *  full words): "Not very filling for its kcal" → "Not very filling". */
export const AXIS_SHORT: Record<string, string> = {
  'Not very filling for its kcal': 'Not very filling', 'Somewhat filling for its kcal': 'Somewhat filling', 'Filling for its kcal': 'Filling', 'Very filling for its kcal': 'Very filling',
  'Nothing at 20% DV or more': 'None high', 'No effect expected': 'No effect', 'Little effect expected': 'Little effect', 'Sensitive sleepers may notice': 'Sensitive sleepers',
  'Slower to fall asleep': 'Slower to sleep', 'Much slower to fall asleep': 'Much slower to sleep', 'Slightly lighter sleep': 'Lighter sleep', 'Lighter, more broken sleep': 'More broken sleep',
  'Clearly broken sleep': 'Broken sleep', 'Not estimated': 'Not estimated', 'Almost none': 'Almost none',
};
const endWords = (s: string) => s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
/** Phase P2b (critique 2026-12-06, M11: ~90 words for 2.8 s): the end frame's lines. Always: the drive warning with
 *  alcohol, the sources and the END_MIN_AXES most telling axes (`lead` first, the video's own topic: sleep for alcohol or
 *  caffeine, the sugar curve for a sugary one; then the highest tiers); then, each only while the whole stays readable
 *  within END_MAX_S, the other axes, the title, the best time, the body it is estimated for and the other cheat lines.
 *  Its length is at least `minS` and long enough to read it all (0.3 s a word + 0.5 s, plus its fades). */
export function endFrameOf(end: SpineEnd, title: string, alcohol: boolean, cut: Cut, minS: number, lead: readonly AxisKey[] = [], answer?: string, forYou?: string): { lines: EndLine[]; seconds: number } {
  const need = (ls: EndLine[]) => READ_FLOOR_S(ls.reduce((a, l) => a + endWords(`${l.label ?? ''} ${l.text}`), 0)) + END_FADE_S;
  const rank = (a: SpineEnd['axes'][number]) => (lead.includes(a.key) ? 10 - lead.indexOf(a.key) : 0) + (a.tier ?? -1) / 4;
  const ranked = [...end.axes].sort((p, q) => rank(q) - rank(p) || AXIS_KEYS.indexOf(p.key) - AXIS_KEYS.indexOf(q.key));
  const axis = (a: SpineEnd['axes'][number]): EndLine => ({ kind: 'axis', label: a.label, text: AXIS_SHORT[a.word] ?? a.word, tier: a.tier });
  // (and the line that answers the hook's own question, "378 kcal taken up by your body", when the hook asks it)
  const must: EndLine[] = [...(answer ? [{ kind: 'after', text: answer } as EndLine] : []), ...(forYou ? [{ kind: 'after', text: forYou } as EndLine] : []), ...ranked.slice(0, END_MIN_AXES).map(axis), ...(alcohol ? [{ kind: 'warn', text: DRIVE_WARN } as EndLine] : []), { kind: 'sources', text: end.sources }];
  const cheat = end.cheat.map((c) => ({ kind: 'cheat' as const, label: c.label, text: c.label === 'Best time' ? c.text.replace(/, so .*$/, '.') : c.text }));
  const opt: EndLine[] = [...ranked.slice(END_MIN_AXES).map(axis), { kind: 'title', text: title }, ...cheat.slice(0, 1), { kind: 'score', text: `Estimate for ${end.body}` }, ...cheat.slice(1)];
  let lines = must;
  for (const o of opt) { const next = [...lines, o]; if (need(next) <= END_MAX_S[cut] + 1e-9) lines = next; }
  const order: EndLine['kind'][] = ['title', 'after', 'warn', 'score', 'axis', 'cheat', 'sources'];
  // (the axes in the rubric's own order, whichever are shown)
  lines = [...lines].sort((p, q) => order.indexOf(p.kind) - order.indexOf(q.kind) || (p.kind === 'axis' ? end.axes.findIndex((a) => a.label === p.label) - end.axes.findIndex((a) => a.label === q.label) : 0));
  return { lines, seconds: Math.max(minS, Math.round(need(lines) * 10) / 10) };
}
/** Phase P2b (critique 2026-12-06, M11: a comparison's end frame had ~110 words for 2.7-3.3 s): what it shows, no more
 *  than can be read in its time. Each side's name and the axes on which the two differ, the most different first (a
 *  word each, AXIS_SHORT: the same axis word for both sides is no news); the drive warning with alcohol; the guess's
 *  answer when it fits; the sources. Never a number on it without its own context (the BAC row, a "normal" next to "Big
 *  rise", critique M10): the numbers were the story's. */
export interface CmpEndLine { kind: 'verdict' | 'axis' | 'warn' | 'answer' | 'action' | 'sources'; text: string; label?: string; words?: [string, string]; tiers?: [AxisTier, AxisTier];
  /** phase P4 (roadmap "Versus v2"): the side that comes out ahead on this axis (CMP_AXIS_WIN), none on an axis with no direction */ win?: 0 | 1 }
/** Phase P4: which way an axis is won: the lower tier (lighter, steadier, gentler on sleep) or the higher (more filling for
 *  its kcal). Nutrients has no direction (high in protein and high in sodium are both "high"): no winner there. */
export const CMP_AXIS_WIN: Record<string, 'lower' | 'higher'> = { Energy: 'lower', 'Sugar curve': 'lower', Sleep: 'lower', Fullness: 'higher' };
/** Phase P4: the winner's edge on an axis, in words. */
export const CMP_AXIS_EDGE: Record<string, string> = { Energy: 'Lighter', 'Sugar curve': 'Steadier sugar curve', Sleep: 'Gentler on sleep', Fullness: 'More filling', Nutrients: 'Nutrients' };
/** Phase P4: the end frame's "same" framing when the two differ on no axis that has a winner ("Alike on energy and sleep."). */
export const CMP_SAME_PREFIX = 'Alike on';
type AxisTier = 0 | 1 | 2 | 3 | null;
export const CMP_END_MAX_S: Record<Cut, number> = { long: 10, medium: 9, short: 6 };
/** A comparison's end frame comes in over the 24 h beat and hands over to the loop: it is fully on screen its length
 *  less this. */
export const CMP_END_FADE_S = 1.35;
export function cmpEndOf(axes: [{ label: string; word: string; tier: AxisTier }[], { label: string; word: string; tier: AxisTier }[]], names: [string, string], alcohol: boolean, answer: string | undefined, sources: string, cut: Cut, minS: number, action?: string, verdict?: string, wins?: readonly (0 | 1 | null)[]): { lines: CmpEndLine[]; seconds: number } {
  const w = (l: CmpEndLine) => (l.kind === 'axis' ? 2 * endWords(l.label ?? '') + endWords(l.words![0]) + endWords(l.words![1]) : endWords(l.text));
  const need = (ls: CmpEndLine[]) => READ_FLOOR_S(ls.reduce((a, l) => a + w(l), 0) + (ls.some((l) => l.kind === 'axis') ? endWords(names[0]) + endWords(names[1]) : 0)) + CMP_END_FADE_S;
  const rows = axes[0].map((x, i) => ({ x, y: axes[1][i], i })).filter((r) => r.y && (AXIS_SHORT[r.x.word] ?? r.x.word) !== (AXIS_SHORT[r.y.word] ?? r.y.word))
    .sort((p, q) => Math.abs((q.x.tier ?? -1) - (q.y.tier ?? -1)) - Math.abs((p.x.tier ?? -1) - (p.y.tier ?? -1)))
    // (phase P4: the winner per axis is the site's own, story/versus axisWinner, when the caller passes it; else by the tiers)
    .map((r): CmpEndLine => { const d = CMP_AXIS_WIN[r.x.label], tx = r.x.tier, ty = r.y.tier, win = wins ? wins[r.i] ?? undefined : d && tx !== null && ty !== null && tx !== ty ? ((d === 'lower') === (tx < ty) ? 0 : 1) : undefined;
      return { kind: 'axis', text: '', label: r.x.label, words: [AXIS_SHORT[r.x.word] ?? r.x.word, AXIS_SHORT[r.y.word] ?? r.y.word], tiers: [r.x.tier, r.y.tier], ...(win !== undefined ? { win: win as 0 | 1 } : {}) }; });
  // (always: the verdict, its one action, the warning with alcohol, the sources; then the most different axis, the guess's answer and
  // two more axes, each while it can still be read in CMP_END_MAX_S)
  // (a Short's 30 s: its guess's short answer is the payoff on the end frame, the verdict only when it still fits)
  // (a Short: its answer and verdict were on screen in the story and the 24 h beat; its end frame says them again only
  // when there is time, so the answer still comes in the video's second half, REVEAL_FROM)
  const lead: CmpEndLine[] = cut === 'short' ? [] : verdict ? [{ kind: 'verdict', text: verdict }] : [];
  // (a side's own small number in place of a curve it has none of, "only 7 g of carbs", is always said: phase 4j)
  const own = rows.filter((r) => r.words!.some((w) => /^only \d/.test(w))).slice(0, cut === 'short' ? 0 : 1); // (a Short: when it fits)
  const must: CmpEndLine[] = [...own, ...lead, ...(action ? [{ kind: 'action', text: action } as CmpEndLine] : []), ...(alcohol && cut !== 'short' ? [{ kind: 'warn', text: DRIVE_WARN } as CmpEndLine] : []), { kind: 'sources', text: sources }];
  // (a Short's end frame has no blood alcohol number: its alcohol chips said the warning with every one; it says it again
  // only when there is time)
  const rest = rows.filter((r) => !own.includes(r));
  const opt: CmpEndLine[] = [...(alcohol && cut === 'short' ? [{ kind: 'warn', text: DRIVE_WARN } as CmpEndLine] : []), ...rest.slice(0, 1), ...(answer ? [{ kind: 'answer', text: answer } as CmpEndLine] : []), ...(cut === 'short' && verdict ? [{ kind: 'verdict', text: verdict } as CmpEndLine] : []), ...rest.slice(1, 3)];
  let lines = must;
  for (const o of opt) { const next = [...lines, o]; if (need(next) <= CMP_END_MAX_S[cut] + 1e-9) lines = next; }
  // (phase P4, "Versus v2": the end frame always shows an axis with its winner, the most different one, even past its
  // time; or, when the two differ on no axis with a winner, it says on which they are alike)
  if (!lines.some((l) => l.kind === 'axis' && l.win !== undefined)) {
    const winRow = rows.find((r) => r.win !== undefined);
    const alike = Object.keys(CMP_AXIS_WIN).filter((k) => !rows.some((r) => r.label === k)).map((k) => k.toLowerCase());
    // (as one short line, "✓ Steadier sugar curve: Orange juice.": an axis row with both names would cost a Short its story)
    if (winRow) lines = [...lines, { kind: 'verdict', text: `✓ ${CMP_AXIS_EDGE[winRow.label!]}: ${names[winRow.win!]}.`, label: winRow.label, win: winRow.win }];
    else if (alike.length) lines = [...lines, { kind: 'verdict', text: `${CMP_SAME_PREFIX} ${alike.length > 1 ? `${alike.slice(0, -1).join(', ')} and ${alike[alike.length - 1]}` : alike[0]}.` }];
  }
  const order: CmpEndLine['kind'][] = ['axis', 'answer', 'verdict', 'warn', 'action', 'sources'];
  lines = [...lines].sort((p, q) => order.indexOf(p.kind) - order.indexOf(q.kind));
  return { lines, seconds: Math.max(minS, Math.round(need(lines) * 10) / 10) };
}
/** Phase P2b (critique 2026-12-06, M9 and M10): a comparison's verdict as the video says it: no driving words (the
 *  warning line is the BAC row's and the end frame's), and never "affect your body about the same" when the two differ
 *  on an axis of the Body Score: then it names where they differ. */
export function cmpVerdictOf(verdict: string, axes: [{ label: string; word: string }[], { label: string; word: string }[]]): string {
  let v = verdict.replace(/\s*Both: don[’']t drive\.\s*$/, '').trim();
  const differ = axes[0].filter((x, i) => axes[1][i] && x.word !== axes[1][i].word).map((x) => x.label.toLowerCase());
  const m = /^(Apart from that,|It[’']s close:) .* (?:affect your body about the same|hits your body about the same way)\.$/.exec(v);
  const d = differ.slice(0, 3);
  if (m && d.length) v = `${m[1]} they differ in ${d.length > 1 ? `${d.slice(0, -1).join(', ')} and ${d[d.length - 1]}` : d[0]}.`;
  return v;
}
const READ_FLOOR_S = (words: number) => 0.3 * words + 0.5;
export interface Spine {
  v: 5; hook: Hook; guess: SpineGuess | null; lines: Record<string, SpineLine>; end: SpineEnd; nums: TeleNum[];
  /** the body the numbers are estimated for ("a 70 kg adult") */ body: string;
  /** the numbers already said in the headline and on the end frame (they count in the budget) */ fixed: Record<string, number>;
  /** facts for the wordless stretches (a lull): the item's numbers no card has said (spineStops) */ chips: { title: string; text: string; keys: string[] }[];
  /** the story's moments pinned on the live curve as the clock reaches them ("peak · 45 min"): which curve, where on the
   *  day axis (0..1), the words and their numbers (spineStops, within the budget) */
  pins: { curve: PinCurve; u: number; label: string; keys: string[] }[];
  /** what of it is still in the gut over the day (the route model, 64 samples on the day axis), for the panel when no
   *  blood curve is clear (water, a plain tea): its label and unit */
  gut?: { label: string; unit: string; curve: number[] };
  /** phase P2b (M1): the answer's moment (spineStops): its minute on the story's clock, the option as shown ("33 mg") and
   *  its value and unit, for the reveal and for the timeline's "no spoiler" check */
  answer?: { key: string; min: number; option: string; letter: string; value: number; unit: string };
  /** phase P4: the twist moment (story/twists videoTwistOf, spineStops): its card, and what the panel shows while that card
   *  is on screen: the old run grey and the new one in colour (ghost), or the same drink in three bodies (bodies) */
  twist?: SpineTwist;
}
/** Phase P4: the twist as the video draws it: both runs on the video's day axis (64 samples, as the panel's curve). */
export interface SpineTwist { kind: 'ghost' | 'bodies'; key: string; line: string; title: string; curve: VideoCurve; fromText: string; toText: string;
  /** the model delta in words, on the chart ("the peak about 40% lower") */ plate: string; note: string; grade: Level;
  base: number[]; alt: number[]; bodies?: { label: string; text: string; peak: number; kg: number; sex: string }[] }
/** Phase P4: what a twist means, said by the voice after its card (no number of its own: the card's number may be one
 *  the video said before, which the voice never says twice), by the twist's key. */
export const TWIST_SO_WHAT: Record<string, string> = {
  'twist.portion': 'Less food, a smaller curve.', 'twist.portionGut': 'Less food, less work.',
  'twist.metabolism': 'Bodies clear caffeine differently.', 'twist.withMeal': 'Food slows the alcohol down.',
  'twist.pace': 'Slower sips, a gentler peak.', 'twist.bodies': 'Each body peaks differently.',
};
/** Phase P4: the kicker over the twist's card. */
export const TWIST_TITLE: Record<SpineTwist['kind'], string> = { ghost: 'What if', bodies: 'Three bodies' };
/** Phase P4: the moment a twist takes the place of (its index in `stops`), or -1: a cut is full, so the twist stands in
 *  for the story's least telling moment among those the cut keeps without it (`kept`, the plan's minutes), around 70 % of
 *  them (where exactly, by the food's own seed: two foods of a class are not filmed alike): one with no safety card, no
 *  turn of the story, nothing it must show, no organ's own name for a title ("Kidneys": the camera's own moments stay), on the same side
 *  of the answer's moment as the twist, and first one that takes at least as long to read. */
export function twistSpot(stops: readonly StopIn[], kept: readonly number[], tw: StopIn, seed: number, answerMin?: number): number {
  return twistSpots(stops, kept, tw, seed, answerMin)[0] ?? -1;
}
/** Every moment the twist may take the place of, the best first (twistSpot). */
export function twistSpots(stops: readonly StopIn[], kept: readonly number[], tw: StopIn, seed: number, answerMin?: number): number[] {
  const turn = /peak|dip|drop|crash|sleep|bed|gone|highest|lowest/i, aim = 0.55 + 0.3 * (((seed >>> 5) % 1000) / 1000);
  const ms = kept.filter((m) => m > 0 && m < 1440).sort((p, q) => p - q);
  const side = (m: number) => (answerMin === undefined ? 0 : m < answerMin ? -1 : 1);
  const digits = (l: string) => (l.match(/\d+(?:[.,]\d+)?/g) ?? []).length;
  const c = stops.map((st, i) => ({ st, i, k: ms.indexOf(st.min) / Math.max(1, ms.length - 1) }))
    .filter(({ st, k }) => st !== tw && !st.kind && !st.keep && !st.must && ms.includes(st.min) && stops.filter((x) => x.min === st.min).length === 1 && k >= 0.45 && k <= 0.9
      && side(st.min) === side(tw.min) && !(st.lines ?? []).some((l) => SAFETY.test(l) || turn.test(l)) && !turn.test(st.title) && !(beatOrgans(st.title, null).named && st.title.trim().split(/\s+/).length <= 2))
    .sort((p, q) => Number((p.st.lines ?? []).join(' ').length < tw.text.length) - Number((q.st.lines ?? []).join(' ').length < tw.text.length) || digits(p.st.lines?.[0] ?? '') - digits(q.st.lines?.[0] ?? '') || Math.abs(p.k - aim) - Math.abs(q.k - aim));
  return c.map((x) => x.i);
}
/** The curves the panel draws (video-body mainGauge): blood alcohol, blood sugar, caffeine, blood fat, or the gut. */
export type PinCurve = 'bac' | 'glucose' | 'caffeine' | 'tg' | 'gut';

const ANSWER_LETTERS = ['A', 'B', 'C'] as const;
const r1 = (x: number) => Math.round(x * 10) / 10;
const h12 = (min: number) => { const h = Math.round(min / 30) / 2; return `${h} h`; };
/** The site's address when it is set at build time (VITE_SITE_URL, as scripts/site-meta.mjs SITE_URL), else ''. */
const SITE_URL: string = (() => { try { return String((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL ?? '').trim().replace(/\/+$/, ''); } catch { return ''; } })();
/** Phase P2b (critique 2026-12-06, M5: "Sources: Inside 24h · Cola" cited the app itself): the real sources of what the
 *  video says, by their short names, "Sources: USDA FDC · Gardiner 2023 · Jones 2010" (story/sourceNames: from each
 *  source's own citation), at most `max` of them, in the order given (+ " · inside24h.app/food/cola" once the site has its
 *  address). */
export function sourcesLine(ids: readonly string[], slug: string, site = SITE_URL, max = 3): string {
  const host = site.replace(/^https?:\/\//, '');
  const names = [...new Set(ids.map(sourceShort).filter((x): x is string => !!x))].slice(0, max);
  return `Sources: ${names.length ? names.join(' · ') : 'USDA FDC'}${host ? ` · ${host}/food/${slug}` : ''}`;
}
/** The source ids a video's numbers rest on, the most telling first: the food's data, the guess's number, the numbers
 *  its cards say, then the axes the end frame shows. */
export function videoSources(s: FoodStory, keys: readonly string[]): string[] {
  const out: string[] = [];
  const add = (ids: readonly string[] | undefined) => { for (const id of ids ?? []) if (!out.includes(id)) out.push(id); };
  add(['usdaSR']);
  for (const k of keys) add(s.numbers[k]?.sources.filter((id) => id !== 'fdaDV'));
  for (const k of AXIS_KEYS) if (s.axes[k].tier !== null && s.axes[k].tier! > 0) add(s.axes[k].sources);
  return out;
}

// ---- the guess ----
/** A hook class whose question one story number answers (that number is the guess). */
const CLASS_KEY: Partial<Record<HookClass, string>> = {
  stomach: 'stomachHalfMin', stomachN: 'stomachHalfMin', stomachFat: 'stomachHalfMin',
  alcoholGone: 'alcoholGoneMin', alcoholGoneN: 'alcoholGoneMin', alcoholGoneG: 'alcoholGoneMin',
  bedtimeQ: 'caffeineAtBedMg', sugarHit: 'sugarPct', sugarHigh: 'sugarPct', fatBlood: 'tgPeakH',
  // (phase P2b, critique M2: "1 % / 2 % / 4 %" of a meal "left you tomorrow" was no fair guess and read against "All
  // 378 kcal taken up": the day classes ask the story's surprising number instead, guessOf's second path)
  blood: 'bloodMin', bloodN: 'bloodMin',
};
/** How a guessed number is written, said and claimed (`step`: the options' rounding, as guessOptions). */
interface GForm { value: (n: StoryNumber) => number; fmt: (v: number) => string; decimals?: boolean; max?: number; step?: number; claim: (n: StoryNumber, v: number, bed: string) => string }
const GFORM: Record<string, GForm> = {
  kcal: { value: (n) => n.value, fmt: (v) => `${v} kcal`, claim: (n) => `${n.text} in this serving.` },
  sugarG: { value: (n) => n.value, fmt: (v) => `${v} g`, claim: (n) => `${n.text} of sugar${n.anchor ? ` ${n.anchor}` : ''}.` },
  caffeineMg: { value: (n) => n.value, fmt: (v) => `${v} mg`, claim: (n) => `${n.text} of caffeine${n.anchor ? ` ${n.anchor}` : ''}.` },
  caffeineAtBedMg: { value: (n) => n.value, fmt: (v) => `${v} mg`, claim: (n, _v, bed) => `${n.text} still in you at ${bed}.` },
  alcoholG: { value: (n) => n.value, fmt: (v) => `${v} g`, claim: (n) => `${n.text} of pure alcohol${n.anchor ? ` ${n.anchor}` : ''}.` },
  // (phase P2b, M9: the reveal says no driving words: the one warning line is the BAC row's and the end frame's)
  alcoholGoneMin: { value: (n) => Math.round(n.value / 30) / 2, fmt: (v) => `${v} h`, decimals: true, max: 48, step: 0.5, claim: (_n, v) => `Gone after about ${v} h in a typical body.` },
  proteinG: { value: (n) => n.value, fmt: (v) => `${v} g`, claim: (n) => `${n.text} of protein.` },
  fiberG: { value: (n) => n.value, fmt: (v) => `${v} g`, claim: (n) => `${n.text} of fiber.` },
  satFatG: { value: (n) => n.value, fmt: (v) => `${v} g`, claim: (n) => `${n.text} of saturated fat.` },
  sodiumMg: { value: (n) => n.value, fmt: (v) => `${v} mg`, claim: (n) => `${n.text} of sodium.` },
  energyDensity: { value: (n) => Math.round(n.value * 100), fmt: (v) => `${v} kcal`, max: 900, claim: (_n, v) => `${v} kcal in every 100 g.` },
  stomachHalfMin: { value: (n) => n.value, fmt: (v) => (v >= 120 ? h12(v) : `${v} min`), step: 5, claim: (n) => `Half has left your stomach after about ${n.text}.` },
  waterMl: { value: (n) => n.value, fmt: (v) => `${v} ml`, claim: (n) => `${n.text} of water${n.anchor ? ` ${n.anchor}` : ''}.` },
  tgPeakH: { value: (n) => n.value, fmt: (v) => `${v} h`, decimals: true, max: 24, claim: (n) => `Blood fat is highest ${n.text} after eating.` },
  // (the model's own numbers that answer a hook's question; never a mmol/L on screen: the rise against your usual level)
  sugarPct: { value: (n) => n.value, fmt: (v) => `+${v} %`, max: 400, claim: (_n, v) => `Blood sugar up about ${v} % over usual.` },
  leftPct: { value: (n) => n.value, fmt: (v) => `${v} %`, max: 100, claim: (_n, v) => `${v} % of it has left your body after 24 hours.` },
  bloodMin: { value: (n) => n.value, fmt: (v) => (v >= 120 ? h12(v) : `${v} min`), step: 5, claim: (_n, v) => `In your blood about ${v >= 120 ? h12(v) : `${v} min`} in.` }, // (the rounded answer, said as the options say it; at most a card's words)
};
/** Questions for a hook that asks none (its line was a promise: "Watch where those 9 teaspoons go."), by the number
 *  they ask about; the food's own seed picks the wording, so no question is on more than a few percent of videos. */
export const QUESTION_POOL: Record<string, readonly string[]> = {
  kcal: ['Guess: how many kcal?', 'Guess first: how many kcal is it?', 'How many kcal, do you think?', 'Can you guess its kcal?', 'Guess: how many kcal does it bring?', 'What would you guess: how many kcal?'],
  sugarG: ['Guess: how much sugar?', 'Guess first: how much sugar is in it?', 'How many grams of sugar, do you think?', 'Can you guess its sugar?', 'Guess: how much sugar does it hold?', 'What would you guess: how much sugar?'],
  caffeineMg: ['Guess: how much caffeine?', 'Guess first: how much caffeine is in it?', 'How much caffeine, do you think?', 'Can you guess its caffeine?', 'Guess: how many milligrams of caffeine?', 'What would you guess: how much caffeine?'],
  // (phase P2b, critique M3: a question about bedtime says when it was had and when bedtime is: {at}, {bed})
  // (the cup's own dose first: two coffees ask apart by their own numbers, never by a salt; at most 10 words, text-audit)
  caffeineAtBedMg: ['{mg} at {at}: how much at {bed}?', '{mg} at {at}: how much by {bed}?', '{mg} at {at}: what remains at {bed}?', '{mg} at {at}: what remains by {bed}?', 'Had {mg} at {at}: left at {bed}?'],
  alcoholG: ['Guess: how much pure alcohol?', 'Guess first: how much alcohol is in it?', 'How much pure alcohol, do you think?', 'Can you guess its alcohol?', 'Guess: how many grams of alcohol?'],
  alcoholGoneMin: ['Guess: when is the alcohol gone?', 'Guess first: how long does the alcohol stay?', 'How long until it is gone, do you think?', 'Can you guess when it is gone?'],
  proteinG: ['Guess: how much protein?', 'Guess first: how much protein is in it?', 'How much protein, do you think?', 'Can you guess its protein?', 'Guess: how many grams of protein?', 'What would you guess: how much protein?'],
  fiberG: ['Guess: how much fiber?', 'Guess first: how much fiber is in it?', 'How much fiber, do you think?', 'Can you guess its fiber?', 'Guess: how many grams of fiber?', 'What would you guess: how much fiber?'],
  satFatG: ['Guess: how much saturated fat?', 'Guess first: how much saturated fat?', 'How much saturated fat, do you think?', 'Can you guess its saturated fat?', 'What would you guess: how much saturated fat?'],
  sodiumMg: ['Guess: how much sodium?', 'Guess first: how much sodium is in it?', 'How much sodium, do you think?', 'Can you guess its sodium?', 'Guess: how many milligrams of sodium?', 'What would you guess: how much sodium?'],
  energyDensity: ['Guess: how many kcal in 100 g?', 'Guess first: how many kcal per 100 g?', 'How many kcal in 100 g, do you think?', 'Can you guess its kcal per 100 g?', 'What would you guess: kcal in 100 g?'],
  stomachHalfMin: ['Guess: when has half left your stomach?', 'Guess first: when is your stomach half empty?', 'How soon is half out of your stomach?', 'Can you guess when half leaves your stomach?'],
  waterMl: ['Guess: how much water does it bring?', 'Guess first: how much water is in it?', 'How much water, do you think?', 'Can you guess its water?', 'What would you guess: how much water?'],
};

// ---- the budget: each item-specific number in at most PER_NUMBER_MAX visuals ----
class Budget {
  uses = new Map<string, number>();
  /** a line whose nutrient another card says with another number ("4.7 g of carbs" beside "5 g of carbs"): spineStops */
  clash: (line: string) => boolean = () => false;
  /** the number card's keys: the "for you" line says another number (never "41 kcal: 2% of a day" and "2% of a day" both) */
  numberKeys = new Set<string>();
  /** the story's cards so far: a lull's fact never reads as one of them ("194 kcal" beside "194 kcal in total.") */
  shownLines: string[] = [];
  constructor(readonly nums: TeleNum[], readonly reserved: Set<string>) {
    // (a drink whose water is its serving, "250 ml of decaf filter coffee" with its 248 ml of water: the serving's own
    // name and first card already say that number twice)
    const g = nums.find((n) => n.key === 'grams'), w = nums.find((n) => n.key === 'waterMl');
    if (g && w && Math.abs(g.value - w.value) <= 0.06 * g.value) this.uses.set('waterMl', SPINE.PER_NUMBER_MAX);
  }
  keysOf(text: string, extra: readonly string[] = []) { return [...new Set([...numbersShown(text, this.nums), ...extra])]; }
  /** true when a visual saying these keys fits (and counts it) */
  take(keys: readonly string[]): boolean {
    if (keys.some((k) => this.left(k) < 1)) return false;
    for (const k of keys) this.uses.set(k, (this.uses.get(k) ?? 0) + 1);
    return true;
  }
  count(keys: readonly string[]) { for (const k of keys) this.uses.set(k, (this.uses.get(k) ?? 0) + 1); }
  // (the serving's own size, "115 g", is what the video is about, as its name: never short of room, video-telemetry SERVING)
  left(k: string) { return this.reserved.has(k) ? 0 : k === 'grams' ? SPINE.PER_NUMBER_MAX : SPINE.PER_NUMBER_MAX - (this.uses.get(k) ?? 0); }
}

/** What the spine needs besides the story. */
export interface SpineIn {
  story: FoodStory; hook: Hook; name: string; cut: Cut; seed?: number;
  /** the end card's lines (video-story endCardOf: the 24 h line, the peak): their numbers are said there once */ endLines: string[];
  /** the model run (live values: the urine, the energy taken up, the bedtime) */ built: BuiltLike & { energy?: { total: number; absorbed?: (m: number) => number } };
  /** the day's chapters with their words (the 24 h share that has left the body) */ chapters: { min: number; title: string; text?: string }[];
  alcohol: boolean; caffeineMg: number; /** bedtime on the clock, "11 PM" */ bed: string;
  /** phase P2b (M3): when it was had, on the clock ("4:20 PM"): a question about bedtime says it */ at?: string;
  /** the body's water (L, the profile's: analyze bodyWaterL), for what a drink's water means for you */ bodyWaterL?: number;
  /** phase P4: the item's twist (story/twists videoTwistOf, fresh model runs), said in a medium or long cut */ twist?: VideoTwist | null;
}
const N_ = (s: FoodStory, k: string): StoryNumber | undefined => s.numbers[k];

/** The guess's number: a story number, or one the model gives for a hook's own question. */
function guessNumber(c: SpineIn, key: string): StoryNumber | undefined {
  const s = c.story;
  if (key === 'sugarPct') {
    const p = N_(s, 'sugarPeak');
    if (!p || p.value < 0.5) return undefined;
    const v = Math.round((100 * p.value) / 5.0); // (against a usual 5.0 mmol/L, video-body USUAL_MMOL: the gauge's own words)
    return { key, value: v, unit: '%', text: `+${v} %`, grade: p.grade, sources: p.sources, origin: 'model', itemSpecific: true };
  }
  if (key === 'bloodMin') {
    // (the hook's own answer moment: "Into your blood", when the model's story says it gets there)
    const ch = c.hook.payoffMin !== undefined ? c.chapters.find((x) => Math.abs(x.min - c.hook.payoffMin!) <= 1) : c.chapters.find((x) => x.title === c.hook.payoff);
    const v = ch ? Math.round(ch.min) : NaN;
    // (phase P2b: never "When do 325 kcal hit your blood? About 3.5 h" from the blood fat's peak, beside "Blood sugar
    // peaks 1 h in.": its sugar is in the blood within minutes; such a hook asks another number)
    if (!(v >= 2 && v <= 600) || /\bfat\b/i.test(ch?.title ?? '')) return undefined;
    return { key, value: v, unit: 'min', text: v < 120 ? `${v} min` : `${Math.round(v / 30) / 2} h`, grade: 'B', sources: ['mudie2014'], origin: 'model', itemSpecific: true };
  }
  if (key === 'leftPct') {
    const day = c.chapters.find((ch) => /% has left your body so far/.test(ch.text ?? '')), v = Number(/(\d+)% has left your body so far/.exec(day?.text ?? '')?.[1] ?? NaN);
    if (!(v >= 3 && v <= 100)) return undefined;
    return { key, value: v, unit: '%', text: `${v} %`, grade: 'C', sources: ['camps2016'], origin: 'model', itemSpecific: true };
  }
  return N_(s, key);
}
function guessFor(c: SpineIn, key: string, question: string, seed: number): SpineGuess | null {
  const g0 = guessFor0(c, key, question, seed);
  // (phase P2b, M1: the reveal comes when the answer happens; an answer in the first minutes, "in your blood within 5
  // min", would be revealed seconds after it is asked: no guess there, the story's next number is asked instead)
  if (g0) { const a = answerOf(c, g0); if (!a || a.min < GUESS_ANSWER_MIN) return null; }
  return g0;
}
/** Phase P2b: with alcohol and caffeine (from 10 mg, phase 4k M3) and a guess of when the alcohol is gone, the line that
 *  says the caffeine still in you then, from the model ("Alcohol gone; 38 mg caffeine: still in you."): "alcohol gone,
 *  caffeine stays". A Short says it on its end frame, its "for you"; a longer cut with the answer, a card of its own. */
export function cafGoneLine(c: SpineIn, guessKey?: string): string | undefined {
  const n = c.story.numbers.alcoholGoneMin, body = c.built.caffeine.body;
  if (!c.alcohol || guessKey !== 'alcoholGoneMin' || !n || c.caffeineMg < 10 || !body.length) return undefined;
  const left = Math.round(body[Math.min(body.length - 1, Math.round(n.value))] ?? 0);
  // (a Short's end frame, read in its last seconds, says it short: its 30 s, full tier "outside 24-30 s")
  return left >= 1 ? (c.cut === 'short' ? `${left} mg caffeine: still in you.` : `Alcohol gone; ${left} mg caffeine: still in you.`) : undefined;
}
/** Phase P2b (M1): the earliest minute of the day a guess's answer may happen (so the guess is held for a while). */
export const GUESS_ANSWER_MIN = 40; // (the clock runs on through the early moments: an answer in the first half hour could not be revealed at its own minute)
function guessFor0(c: SpineIn, key: string, question: string, seed: number): SpineGuess | null {
  const n = guessNumber(c, key), f = GFORM[key];
  if (!n || !f) return null;
  // (phase P2b: a value said to its step, "60 min", never "58 min": video-text false precision)
  // (minutes said in half hours from 90 min on, as fmt says them: "1.5 h / 2.5 h / 5.5 h", never a 2 h that was 135 min)
  const step = (key === 'bloodMin' || key === 'stomachHalfMin') && f.value(n) >= 90 ? 30 : key === 'bloodMin' && f.value(n) >= 60 ? 15 : f.step; // (from an hour on, minutes in quarter hours: text-audit falsePrecision)
  const truth = step ? Math.max(step, Math.round(f.value(n) / step) * step) : f.decimals ? r1(f.value(n)) : Math.round(f.value(n));
  // (phase P2b, M2: fair options, physically possible, from the item's own numbers: guessOptions, limitsOf, numbersSeed;
  // `seed` stays in the mix only as the caller's)
  const lim = limitsOf(key, c.story.numbers), seedN = numbersSeed(c.story.numbers, `${c.name}|${key}`) ^ (seed >>> 0);
  let g = guessOptions(truth, seedN, !!f.decimals, Math.min(f.max ?? Infinity, lim.max), lim.min, step ?? 0);
  if (!g) return null;
  // (options said in half hours, as h12 says them past 4 h: the set is made in half hours, so "1.5 h / 2 h" never
  // stands for 90 and 130 min, 1.5x apart only before rounding)
  const toHalfH = (x: { opts: number[] }) => (x.opts.some((v) => f.fmt(v).endsWith(' h')) && x.opts.some((v) => f.fmt(v).endsWith(' min')) && Math.max(...x.opts) > 240);
  let halfH = false;
  if (toHalfH(g) && f.fmt(1).endsWith(' min')) { const g2 = guessOptions(Math.max(30, Math.round(truth / 30) * 30), seedN, false, Math.min(f.max ?? Infinity, lim.max), lim.min, 30); if (!g2) return null; g = g2; halfH = true; }
  // (the three options in one unit: "1 h / 2 h / 3.5 h", never "60 min / 2 h")
  let opts = g.opts.map(f.fmt) as [string, string, string];
  // (phase P2b: never "0.8 h": under 4 h all in minutes, else all in half hours)
  if (halfH) opts = g.opts.map(h12) as [string, string, string];
  else if (opts.some((o) => / h$/.test(o)) && opts.some((o) => / min$/.test(o))) opts = g.opts.map((v) => (Math.max(...g.opts) <= 240 ? `${v} min` : h12(v))) as [string, string, string];
  if (new Set(opts).size < 3) return null;
  // (the reveal says the answer as the option does: "9 g of protein", never "8.7 g" next to a "9 g" option)
  const said = { ...n, text: opts[g.answer] };
  // (and it names the body it is for, "for a 70 kg adult": the liver's time is this body's, M7)
  // (a solid's reveal says its first bite, a drink's its first sip, category matrix "a drink line")
  if (key === 'bloodMin') return { key, question, options: opts, answer: g.answer, letter: ANSWER_LETTERS[g.answer], claim: `In your blood ${opts[g.answer]} after the first ${isDrinkSpine(c) ? 'sip' : 'bite'}.`, grade: n.grade };
  // (phase P2b: with alcohol and caffeine the caffeine still in you then is a line of its own, cafGoneLine: one card is
  // at most BEAT_WORDS + 1 words, text-audit "card too long", so the answer says only the hours)
  // (phase P4 close-out: "How fast does it hit your blood sugar?" is answered by the model's peak time, which the voice
  // says: the reveal shows it, "Peak at +45 min: up about 36 %.", so what is said is on screen while it is said)
  const pkMin = key === 'sugarPct' && FAST_Q.test(question) ? N_(c.story, 'sugarPeakMin') : undefined;
  const claim = key === 'alcoholGoneMin' ? `About ${truth} h for ${c.story.body.label}.` : pkMin ? `Peak at +${pkMin.text}: up about ${truth} %.` : f.claim(said, truth, c.bed);
  // (phase P2b, telemetry "card repeats title": a reveal whose words are nearly all its question's or headline's, "4 g of
  // protein." under "4 g of fat: how much protein?", says what it is per: the answer never reads as the question again)
  const echo = (l: string) => [question, c.hook.line1, c.hook.line2].some((h) => !!h && nearSame(l, h));
  // (and never a card too long: "Per serving: 3 g of sugar ≈ ½ sugar cube." says it without its comparison, text-audit)
  const BEAT_WORDS_MAX = 9; // (text-audit: a card is at most BEAT_WORDS + 1 words)
  const per = (x: string) => `Per serving: ${x}`, bare = claim.replace(/ (?:≈|like|about) [^.]*\.$/, '.');
  const claim1 = echo(claim) && /^\d/.test(claim) && !echo(per(claim)) ? (per(claim).split(/\s+/).length <= BEAT_WORDS_MAX || bare === claim ? per(claim) : per(bare)) : claim;
  return { key, question, options: opts, answer: g.answer, letter: ANSWER_LETTERS[g.answer], claim: claim1, grade: n.grade };
}

/** The hook (its question), the guess and the reveal. A hook that asks a question one number answers keeps it, and that
 *  number is the guess; a hook that only promises ("Watch where those 9 teaspoons go.") asks the story's most surprising
 *  number instead (story.surprises, never one the hook's other line already says). The hook's own answer card is not
 *  said in the story any more: the reveal answers it, in the last seconds. */
/** Which of the food's own numbers a question opens with, by the number it asks about ("40 mg of caffeine: what is left
 *  at bedtime?"): two foods of a class that ask the same never ask it alike (video-sameness.test, phase 4e M5). */
const Q_CONTEXT: Record<string, readonly string[]> = {
  caffeineAtBedMg: ['waterMl'], stomachHalfMin: ['kcal', 'sugarG', 'fatG', 'proteinG', 'waterMl'], kcal: ['proteinG', 'fatG', 'carbsG', 'sugarG'],
  sugarG: ['kcal', 'carbsG', 'fiberG'], proteinG: ['kcal', 'fatG', 'carbsG'], fiberG: ['kcal', 'carbsG'], satFatG: ['fatG', 'kcal'], sodiumMg: ['kcal', 'fatG', 'proteinG'],
  caffeineMg: ['kcal', 'sugarG'], energyDensity: ['proteinG', 'fatG'], waterMl: ['kcal', 'sugarG'], leftPct: ['kcal', 'fatG'], bloodMin: ['kcal', 'sugarG'],
};
const Q_NOUN: Record<string, string> = { caffeineMg: 'of caffeine', alcoholG: 'of alcohol', kcal: '', sugarG: 'of sugar', fatG: 'of fat', carbsG: 'of carbs', proteinG: 'of protein', fiberG: 'of fiber' };
/** A well-mixed integer from a seed (FNV's low bits alone repeat across names of a class). */
// (phase P2b: no salt tuned for the database any more, WORDING_SALT: the wording seeds are the item's own numbers and
// name, wordSeed, so a new item in the database changes no other item's video)
const mix = (x: number) => { let h = x >>> 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
/** Phase P2b: the seed a food's wordings are picked by: its own story numbers and its name (story/surprise numbersSeed),
 *  so two foods of a class part by what they are, not by a salt. */
const wordSeed = (c: SpineIn) => numbersSeed(c.story.numbers, c.name);
/** The most words the food's name and the hook's question may have together: the voice says both in the hook's slot. */
const HOOK_SPEAK_MAX = (cut: Cut) => (cut === 'short' ? 4.2 : 4.5);
/** True when the voice can say the food's short name and this question within the hook's slot (video-narration speakS). */
const spokenName = (name: string) => bareName(name).split(/ with | in /)[0].replace(/ (?:made|cooked|served|topped|filled|mixed|fried|baked)$/i, '');
const sayable = (name: string, q: string, cut: Cut) => speakS(`${spokenName(name)}: ${q}`) <= HOOK_SPEAK_MAX(cut);
/** The question with one of the food's own numbers first, one the headline does not say and that does not give the answer away. */
/** The question said short after a number of the food ("129 kcal: how much protein?"): the voice says it with the name. */
const COMPACT_Q: Record<string, string> = { kcal: 'how many kcal?', sugarG: 'how much sugar?', proteinG: 'how much protein?', fiberG: 'how much fiber?', satFatG: 'how much saturated fat?',
  sodiumMg: 'how much sodium?', caffeineMg: 'how much caffeine?', caffeineAtBedMg: 'what is left at bedtime?', stomachHalfMin: 'when is half out of your stomach?', energyDensity: 'how many kcal per 100 g?',
  waterMl: 'how much water?', leftPct: 'how much is left tomorrow?', bloodMin: 'when is it in your blood?' };
function ownQuestion(c: SpineIn, key: string, q: string, stmt: string): string {
  const qIn = q;
  if (COMPACT_Q[key] && !/\d/.test(q.replace(/\b100 g\b/g, ''))) q = `Guess: ${COMPACT_Q[key].charAt(0).toUpperCase()}${COMPACT_Q[key].slice(1)}`;
  if (/\d/.test(q.replace(/\b100 g\b/g, ''))) return q;
  const shown = new Set(numbersShown(stmt, teleNumsOf(c.story.numbers))), away = new Set([key, ...(GIVES_AWAY[key] ?? [])]);
  // (short enough for the voice to say with the food's name in the hook's slot: the question at most 48 characters)
  const body = q.replace(/^(?:Guess(?: first)?|What would you guess):\s*/i, '').replace(/^Can you guess when half leaves your stomach\?$/i, 'when does half leave your stomach?'), say = (x: string) => `${N_(c.story, x)!.text}${Q_NOUN[x] && !(key === 'caffeineAtBedMg' && x === 'caffeineMg') ? ` ${Q_NOUN[x]}` : ''}: ${body.charAt(0).toLowerCase()}${body.slice(1)}`;
  // (which of them: the food's own seed, among those that fit, so two foods of a class open on different ones)
  // (a number the story's own cards say twice already is not said a third time: each number in two visuals at most)
  const inStory = (x: string) => c.chapters.filter((ch) => (ch.text ?? '').includes(N_(c.story, x)!.text)).length >= 2;
  const ks = (Q_CONTEXT[key] ?? ['kcal', 'fatG']).filter((x) => !away.has(x) && !shown.has(x) && !stmt.includes(N_(c.story, x)?.text ?? '\u0000') && !!N_(c.story, x)?.text && !inStory(x) && !/\d\.\d/.test(N_(c.story, x)!.text) /* (a whole number: said fast) */ && !(c.alcohol && x === 'kcal') && (N_(c.story, x)?.value ?? 0) >= (x === 'kcal' ? 5 : 1) && !!N_(c.story, x)?.text && say(x).length <= 48 && say(x).split(/\s+/).length <= 10 && sayable(c.name, say(x), c.cut));
  // (never with alcohol: its hooks say their grams and its questions are the liver's, and the voice says the grams first)
  if (c.alcohol) return qIn;
  const k = ks.length ? ks[mix(wordSeed(c) ^ 5) % ks.length] : undefined;
  if (k) return say(k);
  // (else a food's serving, the size it is about, never counted as a fact of its own: "150 g: how much saturated fat?")
  const g = N_(c.story, 'grams'), solid = /bite/i.test(c.chapters[0]?.title ?? '');
  const gq = g && solid && !shown.has('grams') && !numbersShown(stmt, [{ key: 'grams', value: g.value, unit: g.unit }]).length ? `${g.text}: ${body.charAt(0).toLowerCase()}${body.slice(1)}` : '';
  if (gq && gq.length <= 52 && gq.split(/\s+/).length <= 10 && sayable(c.name, gq, c.cut)) return gq;
  // (else the question names what the food is, "How much sodium is in this soup?": two foods of a class part there)
  // (its own case, from the name: "this Camembert", "this matcha")
  const noun0 = spokenName(c.name).replace(/\s*\([^)]*\)/g, '').trim().split(/\s+/).pop()?.replace(/[^A-Za-z-]/g, '') ?? '';
  const noun = c.name.split(/[^A-Za-z-]+/).find((w) => w.toLowerCase() === noun0.toLowerCase()) ?? noun0.toLowerCase();
  const how = COMPACT_Q[key] && /^how (?:much|many) [a-z ]+\?$/.test(COMPACT_Q[key]) && noun.length > 2 ? `${COMPACT_Q[key].charAt(0).toUpperCase()}${COMPACT_Q[key].slice(1).replace(/\?$/, '')} ${/^how many/.test(COMPACT_Q[key]) ? 'are' : 'is'} in this ${noun}?` : '';
  const NOUN_Q: Record<string, string> = { stomachHalfMin: `How soon does this ${noun} leave your stomach?`, bloodMin: `When is this ${noun} in your blood?`, caffeineAtBedMg: `How much caffeine of this ${noun} is left at bedtime?`, energyDensity: `Kcal per 100 g of this ${noun}?` }; // (a drink has no bite to weigh: its name parts it from its class, video-sameness)
  const how2 = how || (noun.length > 2 ? NOUN_Q[key] ?? '' : '');
  return how2 && sayable(c.name, how2, c.cut) ? how2 : qIn;
}
export function guessOf(c: SpineIn): { hook: Hook; guess: SpineGuess | null } {
  const r = guessOf0(c);
  // (phase P2b, critique M3: a question about what is left at bedtime says when it was had and when bedtime is, in
  // every wording: "Had at 4:20 PM: how much is left at 11 PM?")
  if (r.guess?.key !== 'caffeineAtBedMg' || !c.at) return r;
  const q = r.guess.question;
  // (one of the number's own wordings, by the food's own seed and its caffeine, so no one wording is on more than a few
  // percent of videos; the ones the voice can say in the hook's slot first)
  const pool = QUESTION_POOL.caffeineAtBedMg.map((x) => x.replace('{bed}', c.bed).replace('{at}', c.at!).replace('{mg}', mgOf(c))), fit = pool.filter((x) => sayable(c.name, x, c.cut));
  // (phase P2b, full tier: a Short's first beat comes early and the voice says the question before it: a wording with
  // room to spare first; else the question names the food itself, so the voice says it alone, "Turkish coffee at 10 PM:
  // left at 11 PM?", both times kept (M3) and the food's own name parting it from its class, video-sameness)
  const room = HOOK_SPEAK_MAX(c.cut) - 0.6, noun0 = spokenName(c.name).replace(/^(?:one|a|an)\s+/i, ''), noun = noun0.charAt(0).toUpperCase() + noun0.slice(1);
  const roomy = c.cut === 'short' ? fit.filter((x) => speakS(`${spokenName(c.name)}: ${x}`) <= room) : [];
  const named = c.cut === 'short' && !roomy.length ? BED_Q_NAMED.map((x) => x.replace('{noun}', noun).replace('{bed}', c.bed).replace('{at}', c.at!)).filter((x) => speakS(x) <= room) : [];
  const from = roomy.length ? roomy : named.length ? named : fit.length ? fit : pool, q2 = from[mix(wordSeed(c) ^ Math.round(c.caffeineMg)) % from.length];
  if (q === q2) return r;
  const hook = { ...r.hook, ...(r.hook.line1 === q ? { line1: q2 } : r.hook.line2 === q ? { line2: q2 } : {}) };
  return { hook, guess: { ...r.guess, question: q2 } };
}
/** Phase P2b: a bedtime question that names the food itself, for a Short's early first beat (guessOf). */
const BED_Q_NAMED = ['{noun} at {at}: left at {bed}?', '{noun} at {at}: still in you at {bed}?'];
/** The cup's caffeine as a question says it first ("63 mg"). */
const mgOf = (c: SpineIn) => c.story.numbers.caffeineMg?.text ?? `${Math.round(c.caffeineMg)} mg`;
/** Phase P2b (M1): the headline (the hook's other line) says the guess's answer, its number or a range that holds it. */
function headlineSpoils(c: SpineIn, g: SpineGuess, stmt: string): boolean {
  const a = answerOf(c, g);
  return !!a && !!stmt && spoilsAnswer(stmt, a, g.key);
}
function guessOf0(c: SpineIn): { hook: Hook; guess: SpineGuess | null } {
  const h = c.hook, seed = c.seed ?? seedOf(c.name), lines = [h.line1, h.line2];
  const qi = lines.findIndex((l) => /\?\s*$/.test(l.trim())), cls = hookClassOf(h);
  // (never a guess the headline already answers by a sum: "4 teaspoons of sugar" says its grams)
  const away = (key: string, stmt: string) => { const sh = numbersShown(stmt, teleNumsOf(c.story.numbers)); return sh.includes(key) || (GIVES_AWAY[key] ?? []).some((k) => sh.includes(k)) || (key === 'sugarG' && /teaspoon|sugar cube/i.test(stmt)); };
  if (qi >= 0 && !(cls && CLASS_KEY[cls] && away(CLASS_KEY[cls]!, lines[1 - qi] ?? ''))) {
    // (a hook pool's question is its whole class's: when it says no number of the food, one of the number's own
    // wordings by the food's name, so two foods of a class do not ask alike, video-sameness.test)
    const key = cls ? CLASS_KEY[cls] : undefined, pool0 = key ? QUESTION_POOL[key] : undefined, hq = lines[qi].trim();
    const nh = wordSeed(c);
    const qp = pool0 && !/\d/.test(hq) ? [hq, ...pool0.map((x) => x.replace('{bed}', c.bed).replace('{at}', c.at ?? 'noon').replace('{mg}', mgOf(c)))].filter((x) => sayable(c.name, x, c.cut)) : [hq];
    const q00 = qp.length ? qp[mix(nh) % qp.length] : hq;
    // (a question the voice cannot say with the food's name in the hook's slot: the number's shortest wording)
    const fitQ = (x: string) => sayable(c.name, x, c.cut), short0 = pool0 ? pool0.map((x) => x.replace('{bed}', c.bed).replace('{at}', c.at ?? 'noon').replace('{mg}', mgOf(c))).filter(fitQ) : [];
    const q0 = fitQ(q00) || !pool0 || /\d/.test(q00) ? q00 : short0.length ? short0[mix(nh ^ 11) % short0.length] : q00; // (a pool question with the food's own number stays: its number parts it from its class)
    let q1 = key ? ownQuestion(c, key, q0, lines[1 - qi] ?? '') : '';
    // (a pool question that says the food's own number: one of the number's own wordings with another of its numbers
    // first, when there is one, so the class's videos do not ask in one template)
    if (key && pool0 && /\d/.test(hq)) { const alt = pool0.map((x) => x.replace('{bed}', c.bed).replace('{at}', c.at ?? 'noon').replace('{mg}', mgOf(c))), a0 = alt[mix(nh ^ 7) % alt.length], a1 = ownQuestion(c, key, a0, lines[1 - qi] ?? ''); if (a1 !== a0 && mix(nh ^ 3) % 3 !== 0) q1 = a1; }
    const q = q1 && sayable(c.name, q1, c.cut) ? q1 : q0, g = key ? guessFor(c, key, q, seed) : null;
    if (g && !headlineSpoils(c, g, lines[1 - qi] ?? '')) return { hook: { ...h, ...(qi === 0 ? { line1: q } : { line2: q }), answer: undefined }, guess: g };
  }
  // the line that names the food stays (the headline says what it is, video-telemetry hookNamesFood); the other one, a
  // promise or a claim ("At bedtime, almost all of its 63 mg remains."), becomes the question
  const names = (l: string) => hookNamesFood(l, c.name);
  // (a question of its own that names the food, "1 decaf espresso: is there still caffeine in it?", stays the one
  // question: the story answers it, and no second question joins it)
  if (qi >= 0 && !names(lines[1 - qi] ?? '')) return { hook: h, guess: null };
  const si = qi >= 0 ? 1 - qi : names(h.line1) || !h.line2 ? 0 : names(h.line2) ? 1 : /\d/.test(h.line1) ? 0 : 1;
  const shown = new Set(numbersShown(lines[si] ?? '', teleNumsOf(c.story.numbers)));
  const obvious = (k: string) => k === 'waterMl' && (N_(c.story, 'waterMl')?.value ?? 0) >= 0.9 * (N_(c.story, 'grams')?.value ?? Infinity); // (a glass of water's water: its name says it)
  // (a sugar-led drink's end card is its blood sugar: no bedtime caffeine question for it, round 18 category matrix)
  const sugarLed = (N_(c.story, 'sugarG')?.value ?? 0) >= 10 && (N_(c.story, 'sugarPeak')?.value ?? 0) >= 0.5 && c.caffeineMg < 100;
  const cands: Surprise[] = c.story.surprises.filter((s) => !shown.has(s.numberKey) && !away(s.numberKey, lines[si] ?? '') && !((sugarLed || c.alcohol || c.caffeineMg < 20) && s.numberKey === 'caffeineAtBedMg') && !(c.caffeineMg >= 20 && s.numberKey === 'caffeineMg') /* (a caffeine drink says its mg on a card, round 18: never kept back as a guess) */ && s.numberKey !== 'sugarPeak' && !obvious(s.numberKey) && GFORM[s.numberKey] && QUESTION_POOL[s.numberKey]);
  // (a fallback for a story with no surprise left: its kcal, else its water, as long as they exist)
  const keys = [...cands.map((s) => s.numberKey), ...['stomachHalfMin', 'kcal', 'waterMl', 'sugarG'].filter((k) => !shown.has(k) && !away(k, lines[si] ?? '') && !obvious(k) && (N_(c.story, k)?.value ?? 0) > 0), ...(obvious('waterMl') && !shown.has('waterMl') ? ['waterMl'] : [])];
  // (first the numbers whose question the voice can say with the name in the hook's slot; then any)
  for (const strict of [true, false]) for (const key of keys) {
    // (short enough that the voice says the food's name and the whole question in the hook's slot, video-variety)
    const pool = QUESTION_POOL[key], k0 = mix(wordSeed(c) ^ key.length) % pool.length, fits = (x: string) => sayable(c.name, x, c.cut);
    const q0 = [...pool.slice(k0), ...pool.slice(0, k0)].map((x) => x.replace('{bed}', c.bed).replace('{at}', c.at ?? 'noon').replace('{mg}', mgOf(c))).find(fits) ?? pool[k0].replace('{bed}', c.bed).replace('{at}', c.at ?? 'noon').replace('{mg}', mgOf(c));
    // (phase P2b, M3: a question about bedtime says two times of day, so it may run a little over the hook's slot)
    if (strict && !fits(q0) && key !== 'caffeineAtBedMg') continue; // (no wording the voice can say in the hook's slot: another number to ask about)
    const q1 = ownQuestion(c, key, q0, lines[si] ?? ''), q = fits(q1) ? q1 : q0;
    const g = guessFor(c, key, q, seed);
    if (!g) continue;
    // (phase P2b, M1: never a guess the headline answers, even rounded: "Chili con carne: 8 g of fiber." with 7.7 g)
    if (headlineSpoils(c, g, lines[si] ?? '')) continue;
    const hook: Hook = si === 0 ? { ...h, line2: q } : { ...h, line1: q };
    // (the moment that answers the new question, as the hook pools name theirs: the end card answers it there too,
    // video-story endCardOf, video-endcard.test)
    const PAY: Record<string, RegExp> = { caffeineAtBedMg: /^Bedtime$/, bloodMin: /blood|^Everywhere in you$/i, alcoholGoneMin: /^Alcohol gone$/, tgPeakH: /blood fat/i, waterMl: /^Kidneys$/ };
    const payCh = PAY[key] ? c.chapters.find((ch) => PAY[key].test(ch.title) && ch.min > 0) : undefined;
    const payMin = key === 'stomachHalfMin' ? N_(c.story, 'stomachHalfMin')?.value : undefined;
    return { hook: { ...hook, answer: undefined, payoff: payCh?.title, payoffMin: payMin }, guess: g };
  }
  return { hook: h, guess: null };
}

// ---- numbered cards: a generic card says the cause with the item's own number ----
type Cand = [string, string[]];
interface RuleCtx { s: FoodStory; N: Record<string, StoryNumber>; c: SpineIn; min: number }
const t = (x: RuleCtx, k: string) => x.N[k]?.text;
/** The share of its energy a macronutrient gives (Atwater: 9 kcal per g of fat, 4 per g of carbs or protein): arithmetic
 *  on the food's own numbers, keyed 'rule:…'. */
const share = (x: RuleCtx, k: 'fatG' | 'carbsG' | 'proteinG') => { const kc = x.N.kcal?.value ?? 0, g = x.N[k]?.value ?? 0; return kc >= 30 && g > 0 ? Math.round((100 * g * (k === 'fatG' ? 9 : 4)) / kc) : 0; };
const shareCand = (x: RuleCtx, k: 'fatG' | 'carbsG' | 'proteinG', say: string): Cand | null => { const v = share(x, k); return v >= 5 && v <= 100 ? [`${say} ${/carbs$/.test(say) ? 'give' : 'gives'} ${v}% of its energy.`, [`rule:${k}Pct`]] : null; };
/** A blood sugar card only for a food whose model has a blood sugar rise (video-4j M3: carrots' 4 g of carbs do not). */
const sugarOk = (x: RuleCtx, line: string) => (x.N.sugarPeak?.value ?? 0) >= 0.5 || !/blood sugar|insulin|glucose/i.test(line);
const pos = (x: RuleCtx, k: string, min = 1) => (x.N[k]?.value ?? 0) >= min;
/** Phase P2b (critique 2026-12-06, M10: "Its 35 g of carbs become blood sugar." for a cola): carbs that are mostly sugar
 *  (story/foodStory sugarLedCarbs): only the glucose half of the sugar becomes blood sugar, the fructose goes to the liver. */
const carbsToBlood = (x: RuleCtx): Cand | null => {
  const sg = x.N.sugarG?.value ?? 0, cb = x.N.carbsG?.value ?? 0;
  if (cb >= 2 && sg >= 2 && sg >= 0.5 * cb) return [`Half its ${t(x, 'sugarG')} of sugar becomes blood sugar.`, ['sugarG']];
  return cb >= 2 ? [`Its ${t(x, 'carbsG')} of carbs become blood sugar.`, ['carbsG']] : null;
};
/** A card for each generic card the beats make (video-beats): the same moment, with a number of this food. */
const NUMBERED: [RegExp, (x: RuleCtx) => (Cand | null)[]][] = [
  // (phase P2, full tier: the last generic cards of the sweep, each with a number of this food)
  [/^Many people feel sleepy after a big meal\.$/, (x) => [!x.c.alcohol && pos(x, 'kcal', 100) && x.N.kcalPct ? [`${t(x, 'kcal')}: ${t(x, 'kcalPct')} of a 2,000 kcal day.`, ['kcal', 'kcalPct']] : null, !x.c.alcohol && pos(x, 'kcal', 300) ? [`${t(x, 'kcal')} in one meal.`, ['kcal']] : null, pos(x, 'fatG', 5) ? [`${t(x, 'fatG')} of fat, the slowest part.`, ['fatG']] : null, pos(x, 'tgPeakH', 0.5) ? [`Blood fat peaks about ${t(x, 'tgPeakH')} in.`, ['tgPeakH']] : null, pos(x, 'satFatG', 1) ? [`${t(x, 'satFatG')} of saturated fat in one meal.`, ['satFatG']] : null]],
  [/^About (half|three quarters|a quarter|a third|two thirds) of the caffeine remains\.$/, (x) => [pos(x, 'caffeineAtBedMg', 1) ? [`Still in you: ${t(x, 'caffeineAtBedMg')}.`, ['caffeineAtBedMg']] : null]],
  [/^The urine collects in your bladder for hours\.$/, (x) => { const up = urinePeak(x.c.built); return [up && up.ml >= 20 ? [`Up to ${Math.round(up.ml)} ml of urine collects there.`, ['live:urinePeak']] : null, pos(x, 'waterMl', 50) ? [`Your kidneys filter its ${t(x, 'waterMl')} of water.`, ['waterMl']] : null]; }],
  [/^Most of the drink has been absorbed now\.$/, (x) => [pos(x, 'sodiumMg', 5) ? [`Its ${t(x, 'sodiumMg')} of sodium are in your blood.`, ['sodiumMg']] : null]],
  [/^Your stomach churns it into a paste\.$/, (x) => [pos(x, 'grams', 30) ? [`Your stomach churns ${t(x, 'grams')} into a paste.`, ['grams']] : null, pos(x, 'stomachHalfMin') ? [`Half of it leaves after about ${t(x, 'stomachHalfMin')}.`, ['stomachHalfMin']] : null, !x.c.alcohol && pos(x, 'kcal', 30) ? [`Its ${t(x, 'kcal')} slow your stomach down.`, ['kcal']] : null]],
  [/^The (?:food|drink) is mostly in your stomach\.$/, (x) => [pos(x, 'stomachHalfMin') ? [`Half of it leaves after about ${t(x, 'stomachHalfMin')}.`, ['stomachHalfMin']] : null, pos(x, 'fatG', 3) ? [`Its ${t(x, 'fatG')} of fat leave last.`, ['fatG']] : null, !x.c.alcohol && pos(x, 'kcal', 30) ? [`Its ${t(x, 'kcal')} slow your stomach down.`, ['kcal']] : null, pos(x, 'grams', 30) ? [`Your stomach holds ${t(x, 'grams')} of it now.`, ['grams']] : null]],
  [/^The fat leaves last\.$/, (x) => [pos(x, 'fatG', 1) ? [`Its ${t(x, 'fatG')} of fat leave last.`, ['fatG']] : null]],
  [/^The drink slows your stomach down\.$/, (x) => [!x.c.alcohol && pos(x, 'kcal', 20) ? [`Its ${t(x, 'kcal')} slow your stomach down.`, ['kcal']] : null, pos(x, 'sugarG', 2) ? [`Its ${t(x, 'sugarG')} of sugar slow your stomach.`, ['sugarG']] : null]],
  [/^Water barely stops here\.$|^About as fast as water\.$/, (x) => [pos(x, 'stomachHalfMin') ? [`Half moves on within ${t(x, 'stomachHalfMin')}.`, ['stomachHalfMin']] : null]],
  [/^In the small intestine it is taken apart\.$/, (x) => [pos(x, 'carbsG', 2) ? [`Its ${t(x, 'carbsG')} of carbs are taken apart.`, ['carbsG']] : null, pos(x, 'proteinG', 2) ? [`Its ${t(x, 'proteinG')} of protein is taken apart.`, ['proteinG']] : null, pos(x, 'fatG', 2) ? [`Its ${t(x, 'fatG')} of fat is taken apart.`, ['fatG']] : null, shareCand(x, 'carbsG', 'Its carbs')]],
  [/^Bile helps break down the fat\.$/, (x) => [pos(x, 'fatG', 1) ? [`Bile breaks down its ${t(x, 'fatG')} of fat.`, ['fatG']] : null, pos(x, 'satFatDv', 5) ? [`${t(x, 'satFatDv')} of a day's saturated fat is here.`, ['satFatDv']] : null]],
  [/^Sugar and protein pieces enter your blood\.$|^The pieces pass into your blood\.$/, (x) => [pos(x, 'sugarG', 2) ? [`Its ${t(x, 'sugarG')} of sugar pass into your blood.`, ['sugarG']] : null, pos(x, 'proteinG', 2) ? [`Its ${t(x, 'proteinG')} of protein pass into your blood.`, ['proteinG']] : null, pos(x, 'carbsG', 2) ? [`Its ${t(x, 'carbsG')} of carbs pass into your blood.`, ['carbsG']] : null, shareCand(x, 'proteinG', 'Its protein'), shareCand(x, 'carbsG', 'Its carbs')]],
  [/^The sugar passes into your blood\.$|^Your small intestine absorbs it within minutes\.$/, (x) => [pos(x, 'sugarG', 1) ? [`Its ${t(x, 'sugarG')} of sugar pass into your blood.`, ['sugarG']] : null, pos(x, 'carbsG', 2) ? [`Its ${t(x, 'carbsG')} of carbs pass into your blood.`, ['carbsG']] : null, shareCand(x, 'carbsG', 'Its carbs'), pos(x, 'waterMl', 50) ? [`Its ${t(x, 'waterMl')} of water pass into your blood.`, ['waterMl']] : null, pos(x, 'grams', 10) ? [`All ${t(x, 'grams')} of it are absorbed fast.`, ['grams']] : null]],
  [/^Fat takes a slower route, via the lymph\.$/, (x) => [pos(x, 'fatG', 1) ? [`Its ${t(x, 'fatG')} of fat take the lymph route.`, ['fatG']] : null, pos(x, 'tgPeakH') ? [`Blood fat peaks about ${t(x, 'tgPeakH')} in.`, ['tgPeakH']] : null, shareCand(x, 'fatG', 'Its fat')]],
  [/^Insulin brings your blood sugar back down\.$/, (x) => [pos(x, 'sugarBackMin') ? [`Back to your usual level after ${t(x, 'sugarBackMin')}.`, ['sugarBackMin']] : null, pos(x, 'carbsG', 2) ? [`Insulin handles its ${t(x, 'carbsG')} of carbs.`, ['carbsG']] : null]],
  [/^A gentle rise\.$|^Your blood sugar climbs to its peak\.$/, (x) => [pos(x, 'sugarPeakMin') ? [`Blood sugar peaks ${inText(x.N.sugarPeakMin.value)}.`, ['sugarPeakMin']] : null, carbsToBlood(x)]],
  [/^The fat joins your blood later\.$|^Blood fat is highest around now\.$/, (x) => [pos(x, 'tgPeakH') ? [`Blood fat peaks about ${t(x, 'tgPeakH')} in.`, ['tgPeakH']] : null, pos(x, 'fatG', 1) ? [`Its ${t(x, 'fatG')} of fat reach your blood.`, ['fatG']] : null, pos(x, 'satFatG', 1) ? [`Its ${t(x, 'satFatG')} of saturated fat arrive too.`, ['satFatG']] : null, shareCand(x, 'fatG', 'Its fat')]],
  [/^Protein keeps arriving for hours\.$/, (x) => [pos(x, 'proteinG', 2) ? [`Its ${t(x, 'proteinG')} of protein arrive for hours.`, ['proteinG']] : null, pos(x, 'proteinDv', 5) ? [`${t(x, 'proteinDv')} of a day's protein keeps arriving.`, ['proteinDv']] : null, shareCand(x, 'proteinG', 'Its protein')]],
  [/^Fiber goes on undigested\.$/, (x) => [pos(x, 'fiberG', 0.5) ? [`Its ${t(x, 'fiberG')} of fiber go on undigested.`, ['fiberG']] : null]],
  [/^The fiber reaches your large intestine\.$/, (x) => [pos(x, 'fiberDv', 2) ? [`${t(x, 'fiberDv')} of a day's fiber arrives here.`, ['fiberDv']] : null, pos(x, 'fiberG', 0.5) ? [`Its ${t(x, 'fiberG')} of fiber arrive here now.`, ['fiberG']] : null]],
  [/^Your gut bacteria start feeding on it\.$/, (x) => [pos(x, 'fiberG', 0.5) ? [`Gut bacteria feed on its ${t(x, 'fiberG')} of fiber.`, ['fiberG']] : null]],
  [/^Most of the fiber is still in you\.$/, (x) => [pos(x, 'fiberG', 0.5) ? [`Its ${t(x, 'fiberG')} of fiber: mostly still in you.`, ['fiberG']] : null, pos(x, 'fiberDv', 2) ? [`${t(x, 'fiberDv')} of a day's fiber: still in you.`, ['fiberDv']] : null]],
  [/^The leftovers creep along your large intestine\.$/, (x) => [pos(x, 'fiberDv', 2) ? [`${t(x, 'fiberDv')} of a day's fiber creeps along.`, ['fiberDv']] : null, pos(x, 'fiberG', 0.5) ? [`Its ${t(x, 'fiberG')} of fiber creep along.`, ['fiberG']] : null]],
  [/^Protein is broken into building blocks\.$/, (x) => [pos(x, 'proteinG', 2) ? [`Its ${t(x, 'proteinG')} of protein become building blocks.`, ['proteinG']] : null, shareCand(x, 'proteinG', 'Its protein')]],
  [/^Caffeine blocks the tiredness signal a little\.$/, (x) => [pos(x, 'caffeineMg', 10) ? [`Its ${t(x, 'caffeineMg')} block the tiredness signal.`, ['caffeineMg']] : null]],
  [/^.+ hydrates like the same amount of water\.$/, (x) => [pos(x, 'waterMl', 50) ? [`Its ${t(x, 'waterMl')} count like water.`, ['waterMl']] : null]],
  [/^Its calories slow your stomach down\.$/, (x) => [!x.c.alcohol && pos(x, 'kcal', 20) ? [`Its ${t(x, 'kcal')} slow your stomach down.`, ['kcal']] : null, pos(x, 'energyDensity', 0.2) ? [`Its ${Math.round(x.N.energyDensity.value * 100)} kcal per 100 g slow your stomach.`, ['energyDensity']] : null]],
  [/^The urine collects in your bladder for hours\.$|^Most of it collects in your bladder\.$/, (x) => { const up = urinePeak(x.c.built); return [up && up.ml >= 5 ? [`Up to ${Math.round(up.ml)} ml of urine collects there.`, ['live:urinePeak']] : null]; }],
  [/^Your kidneys start filtering out the extra water\.$/, (x) => { const up = urinePeak(x.c.built); return [pos(x, 'waterMl', 50) ? [`Your kidneys filter its ${t(x, 'waterMl')} of water.`, ['waterMl']] : null, up && up.ml >= 5 ? [`Up to ${Math.round(up.ml)} ml of urine collects there.`, ['live:urinePeak']] : null]; }],
  [/^The water spreads through your whole body\.$/, (x) => [pos(x, 'waterMl', 50) ? [`Its ${t(x, 'waterMl')} spread through your whole body.`, ['waterMl']] : null]],
  [/^Most of the (?:food|drink) has been absorbed now\.$/, (x) => { const en = x.c.built.energy, up = urinePeak(x.c.built); const p = en?.absorbed && en.total >= 20 ? Math.round((100 * Math.min(en.total, en.absorbed(Math.min(1440, x.min)))) / en.total) : NaN; return [!x.c.alcohol && p >= 50 && p <= 100 ? [`${p}% of its energy is taken up now.`, [`live:absorbed@${Math.round(x.min)}`]] : null, pos(x, 'waterMl', 50) ? [`Its ${t(x, 'waterMl')} of water are in your blood.`, ['waterMl']] : null, up && up.ml >= 5 ? [`Up to ${Math.round(up.ml)} ml of urine collects there.`, ['live:urinePeak']] : null]; }],
  [/^Your blood sugar dips below where it started\.$/, (x) => { const d = dipPct(x.c.built); return [d >= 3 ? [`Blood sugar dips about ${d}% below usual.`, ['live:dip']] : null]; }],
  [/^There is still alcohol in your blood\.$/, (x) => [pos(x, 'alcoholGoneMin') && x.N.alcoholGoneMin.value > minutesToBed(x) ? [`Not gone until about ${t(x, 'alcoholGoneMin')} in.`, ['alcoholGoneMin']] : null]],
  [/^Most of the drink has been absorbed now\.$/, (x) => [pos(x, 'waterMl', 50) ? [`Its ${t(x, 'waterMl')} of water are in your blood.`, ['waterMl']] : null]],
  [/^Blood alcohol is at its highest now\.$/, (x) => [pos(x, 'bacPeakMin') ? [`Blood alcohol peaks ${inText(x.N.bacPeakMin.value)}.`, ['bacPeakMin']] : null]],
  [/^Your gut absorbs all of the caffeine\.$/, (x) => [pos(x, 'caffeineMg', 10) ? [`Your gut absorbs all ${t(x, 'caffeineMg')} of it.`, ['caffeineMg']] : null]],
  [/^Caffeine slips into your brain\.$/, (x) => [pos(x, 'caffeineMg', 10) ? [`Its ${t(x, 'caffeineMg')} of caffeine reach your brain.`, ['caffeineMg']] : null, pos(x, 'caffeinePeakMin') ? [`In your brain, it peaks ${inText(x.N.caffeinePeakMin.value)}.`, ['caffeinePeakMin']] : null]],
  [/^The caffeine reaches your brain\.$/, (x) => [pos(x, 'caffeineMg', 10) ? [`Its ${t(x, 'caffeineMg')} of caffeine reach your brain.`, ['caffeineMg']] : null, pos(x, 'caffeinePeakMin') ? [`Caffeine peaks ${inText(x.N.caffeinePeakMin.value)}.`, ['caffeinePeakMin']] : null]],
  // (phase P2b, full tier "generic text": "54 mg of caffeine still in you." clashed with the dose, "64 mg of caffeine.", as one
  // nutrient with two numbers: "Still in you: 54 mg." under its moment's title, with no third "caffeine" in 15 s; "About half of the caffeine remains." too, above)
  [/^Almost all the caffeine is still in you\.$/, (x) => [pos(x, 'caffeineAtBedMg', 1) ? [`Still in you: ${t(x, 'caffeineAtBedMg')}.`, ['caffeineAtBedMg']] : null]],
  [/^Many people feel sleepy after a big meal\.$/, (x) => [!x.c.alcohol && pos(x, 'kcal', 100) ? [`${t(x, 'kcal')}: ${t(x, 'kcalPct')} of a 2,000 kcal day.`, ['kcal', 'kcalPct']] : null]],
  [/^No sugar, no calories\.$/, (x) => [(x.N.kcal?.value ?? 1) < 1 ? ['0 kcal, 0 g sugar.', ['kcal']] : null]],
  [/^No carbs, fat or protein\.$/, (x) => [(x.N.kcal?.value ?? 1) < 1 ? ['0 g carbs, fat or protein.', ['kcal']] : null]],
];
/** The model's own story cards that say this food's number (its chapters: when half has moved on, when it peaks, when it
 *  is gone): item-specific, as a story number is. (Never a population figure: "14–58 hours", "1 in 3".) */
const MODEL_LINE = /^(?:Half (?:has )?moved on|Half moves on|Half leaves|Half of it moves on|Half is still here|Almost all has moved on|Water reaches your blood within|Blood sugar peaks|Caffeine peaks|Half is gone every|The alcohol is gone after about|Alcohol-free \d|Kidneys filter|Your kidneys filter|A regular cup has about)\b.*\d/;
/** The last resort for a generic card no rule could number (a comparison's side must say something at each moment): one
 *  of the food's own numbers that fits the moment's topic, "It has 9.6 g of fat.", within the budget. */
const FALLBACK: [RegExp, string[]][] = [
  [/fiber|large intestine|colon|leftover|toilet/i, ['fiberG', 'fiberDv']],
  [/kidney|urine|bladder|water/i, ['waterMl', 'sodiumMg']],
  [/stomach|paste|churn/i, ['fatG', 'proteinG', 'carbsG']],
  [/intestine|absorb|blood|sugar|insulin|pieces/i, ['carbsG', 'sugarG', 'proteinG', 'fatG']],
];
const NOUN: Record<string, string> = { fiberG: 'fiber', waterMl: 'water', sodiumMg: 'sodium', fatG: 'fat', proteinG: 'protein', carbsG: 'carbs', sugarG: 'sugar' };
/** A myth-buster about alcohol ("Coffee or water won't speed it up."): a safety card, never swapped for a number. */
export const ALCOHOL_MYTH = /won[’']t speed it up|\bsober/i;
function fallbackCard(x: RuleCtx, l: string, left: (k: string) => number, has: (line: string) => boolean = () => false): Cand | null {
  if (ALCOHOL_MYTH.test(l)) return null;
  for (const [re, keys] of FALLBACK) {
    if (!re.test(l)) continue;
    for (const k of keys) {
      const n = x.N[k];
      if (!n || !(n.value > 0) || left(k) < 1) continue;
      const line = k === 'fiberDv' ? `${n.text} of a day's fiber is in it.` : `${n.text} of ${NOUN[k]} per serving.`;
      if (okCard(line) && !has(line)) return [line, [k]]; // (never the same card twice in one video)
    }
  }
  return null;
}
/** Generic cards that tell nothing a number would: left out when the moment has another card. */
/** The blood sugar dip after the peak, as a share under the usual 5.0 mmol/L (the model's curve), or 0. */
function dipPct(b: SpineIn['built']): number {
  const g = b.effects.glucoseMgDl;
  if (!g) return 0;
  let pk = 0; for (let m = 1; m <= Math.min(240, g.length - 1); m++) if (g[m] > g[pk]) pk = m;
  let lo = 0; for (let m = pk; m <= Math.min(1440, g.length - 1); m++) lo = Math.min(lo, g[m]);
  return Math.round((100 * -lo) / 18.016 / 5.0);
}
const minutesToBed = (x: RuleCtx) => x.s.events.find((e) => e.key === 'bedtime')?.min ?? 1e9;
const QUIET = /^(?:The glass has passed through you|Your body water is back in balance|You may fall asleep faster, but sleep (?:worse|lighter)|Later, your sleep is (?:lighter and more broken|a little lighter)|With one drink the effect is small|More drinks make it bigger|Your kidneys flush out its broken-down pieces|Your liver takes the caffeine apart|Your pulse doesn’t change|Blood pressure rises only a little|Probably too little to affect most people’s sleep|Processing it uses a quarter of its calories|Water is taken back on the way|This is the slowest part of the journey|The leftovers creep along your large intestine|Your gut moves the water in small sips|Into the small intestine|Many people feel hungry again around now|Your blood sugar dips below where it started|Caffeine blocks the tiredness signal a little|Blood pressure goes up by a tiny amount|Your blood barely notices one glass)\.?$/;

/** Generic cards that give the guess's answer away in words ("Almost all the caffeine is still in you." before the
 *  reveal of how much is left at bedtime): never said before the reveal. */
const SPOILS: Record<string, RegExp> = {
  caffeineAtBedMg: /caffeine is still in you|still in you at bedtime|caffeine left|of the caffeine remains/i, alcoholGoneMin: /alcohol is gone|still alcohol in your blood/i,
  stomachHalfMin: /half (?:has )?(?:moved on|left|leaves)|mostly in your stomach/i, bloodMin: /reaches your blood within|in your blood within|absorbs it within minutes/i, leftPct: /still in you|has left your body/i, sugarPct: /blood sugar (?:climbs|peaks|is highest)/i,
};
/** Which numbered card a generic one becomes: one no longer than it first (a moment's reading time, and a stay on one
 *  region of the body, does not grow), and between the first two that fit, the food's own seed, so two foods of a class
 *  do not say the same cards (video-segments.test "segment texts"). */
function pickCand(cs: Cand[], l: string, c: SpineIn): Cand | undefined {
  const sorted = [...cs].sort((p, q) => Number(p[0].length > l.length + 6) - Number(q[0].length > l.length + 6));
  const short = sorted.filter((p) => p[0].length <= l.length + 6), pool = (short.length ? short : sorted).slice(0, 3);
  if (!pool.length) return undefined;
  let h = (c.seed ?? seedOf(c.name)) >>> 0; for (let i = 0; i < l.length; i++) h = Math.imul(h ^ l.charCodeAt(i), 16777619) >>> 0;
  return pool[h % pool.length];
}
/** The card a cut can read: a complete short thought that passes the compliance lexicon. */
const okCard = (l: string) => isCard(l) && videoComplianceHits(l).length === 0; // (phase P2b, M9: the video's lexicon)

// ---- the spine's own cards ----
/** "35 g of sugar ≈ 9 sugar cubes.": the surprising number with its everyday anchor (not the guess's number). */
function numberCard(c: SpineIn, b: Budget, guessKey?: string, skip: ReadonlySet<string> = new Set()): Cand & { 2?: string } | null {
  // (with alcohol, never its kcal: a video about alcohol says no kcal it is not asked for, video-telemetry "filler card")
  // (phase P2b, critique M7: the surprises in their own rank, story/surprise: a Daily Value share counts, a drink's water
  // is no surprise; an anchor no longer jumps the queue, "462 ml of water ≈ 2 glasses" said nothing new about a beer)
  const s = c.story, order = s.surprises.filter((x) => x.numberKey !== guessKey && !skip.has(x.numberKey) && x.numberKey !== 'sugarPeak' && !TRIVIAL.has(x.numberKey) && !(c.alcohol && (x.numberKey === 'kcal' || x.numberKey === 'energyDensity')));
  // (a food with no surprise left, sparkling water: any of its numbers with an everyday anchor or a Daily Value; its
  // water last, for water itself)
  const seen = new Set(order.map((x) => x.numberKey));
  for (const k of ['proteinG', 'fiberG', 'sugarG', 'caffeineMg', 'sodiumMg', 'satFatG', 'waterMl']) if (!seen.has(k) && k !== guessKey && !skip.has(k) && s.numbers[k] && s.numbers[k].value > 0 && !(k === 'waterMl' && (order.length || (s.numbers.kcal?.value ?? 0) >= 20))) order.push({ numberKey: k } as typeof order[number]);
  // (phase P2b, M7: a number that tells nothing, "2.3 g protein: 5% of the Daily Value" for a beer, is no "number": it
  // must be telling, a surprise of its class (score >= NUMBER_MIN_SCORE), an everyday anchor, or 10 % of a day or more)
  const DVK: Record<string, string> = { proteinG: 'proteinDv', fiberG: 'fiberDv', satFatG: 'satFatDv', sodiumMg: 'sodiumDv', kcal: 'kcalPct' };
  // (an anchor only for an amount worth one: "1.5 g ≈ ½ sugar cube" is no news, story/surprise MIN_VALUE)
  const telling = (sp: typeof order[number]) => (sp.score ?? 0) >= NUMBER_MIN_SCORE || (!!s.numbers[sp.numberKey]?.anchor && (s.numbers[sp.numberKey]?.value ?? 0) >= ((MIN_VALUE as Record<string, number>)[sp.numberKey] ?? 0)) || (s.numbers[DVK[sp.numberKey]]?.value ?? 0) >= 10 || (s.numbers.kcal?.value ?? 0) < 20;
  for (const sp of order) {
    const n = s.numbers[sp.numberKey];
    if (!n || !telling(sp)) continue;
    const what: Record<string, string> = { sugarG: 'of sugar', caffeineMg: 'of caffeine', alcoholG: 'of alcohol', waterMl: 'of water', proteinG: 'of protein', fiberG: 'of fiber', satFatG: 'of saturated fat', sodiumMg: 'of sodium' };
    const tries: Cand[] = [];
    if (n.anchor && what[sp.numberKey]) tries.push([`${n.text} ${what[sp.numberKey]} ${n.anchor}.`, [sp.numberKey]]);
    const dv: Record<string, string> = { proteinG: 'proteinDv', fiberG: 'fiberDv', satFatG: 'satFatDv', sodiumMg: 'sodiumDv' };
    if (dv[sp.numberKey] && s.numbers[dv[sp.numberKey]] && s.numbers[dv[sp.numberKey]].value >= 1 && what[sp.numberKey]) tries.push([`${n.text} ${what[sp.numberKey].replace(/^of /, '')}: ${s.numbers[dv[sp.numberKey]].text} of the Daily Value.`, [sp.numberKey, dv[sp.numberKey]]]);
    if (sp.numberKey === 'kcal' && s.numbers.kcalPct) tries.push([`${n.text}: ${s.numbers.kcalPct.text} of a 2,000 kcal day.`, ['kcal', 'kcalPct']]);
    if (sp.numberKey === 'energyDensity') tries.push([`${Math.round(n.value * 100)} kcal in every 100 g.`, ['energyDensity']]);
    for (const [line, keys] of tries) if (okCard(line) && !b.clash(line) && b.left(keys[0]) >= 1 && keys.every((k) => b.left(k) >= 1)) return [line, keys];
  }
  return null;
}
/** Phase P2b (M7): the least surprise score a number card's number has (unless it has an anchor or a Daily Value share). */
export const NUMBER_MIN_SCORE = 0.5;
/** One line with the body's label ("For a 70 kg adult"): what it means for you, with a number of its own. */
function forYouCard(c: SpineIn, b: Budget, guessKey?: string): Cand | null {
  const s = c.story, N = s.numbers, tries: Cand[] = [];
  if (c.alcohol && N.alcoholGoneMin && N.alcoholGoneMin.value <= 1440) tries.push([`Your liver needs about ${N.alcoholGoneMin.text} for it.`, ['alcoholGoneMin']]);
  if (N.sleepDelayMin && N.sleepDelayMin.value >= 1) tries.push([`Falling asleep may take ${N.sleepDelayMin.text} longer.`, ['sleepDelayMin']]);
  if (N.caffeineAtBedMg && N.caffeineAtBedMg.value >= 1) tries.push([`${N.caffeineAtBedMg.text} of caffeine left at bedtime.`, ['caffeineAtBedMg']]);
  // (phase P2b, critique M7: "For a 70 kg adult / 19% of a day of 2,000 kcal" had nothing to do with the body: a "for
  // you" line says only what depends on the body the video is estimated for (its weight, its water, its bedtime);
  // forYouApplies says when one exists, and then every cut shows it)
  if (N.waterMl && c.bodyWaterL && c.bodyWaterL > 5 && isDrinkSpine(c)) { const p = Math.round((1000 * N.waterMl.value) / (c.bodyWaterL * 1000)) / 10; if (p >= 0.1) tries.push([`${N.waterMl.text}: ${p}% of your body's water.`, ['live:bodyWater', ...(Math.abs((N.grams?.value ?? 0) - N.waterMl.value) <= 0.06 * N.waterMl.value ? [] : ['waterMl'])]]);  tries.push([`Your body's water: ${p}% more from it.`, ['live:bodyWater']]); /* (the same without its ml, once they were said twice: PER_NUMBER_MAX) *//* (a water that is its serving says the serving) */ }
  // (a fact no card has said: never the same number twice in a row of cards)
  // (two foods of a class do not say the same "for you": the food's own seed picks among the ones that fit, the more
  // telling first: the alcohol's and the caffeine's before the day's share)
  // (a number said once may be said here a second time: each number in at most PER_NUMBER_MAX visuals)
  // (a number no card has said yet first: "Your usual level is back after 3.5 h." after "Back to your usual level after
  // 3.5 h." says nothing new)
  // (phase P2b: never the guess's own number, its reveal says it)
  const fits = tries.filter(([line, keys]) => !(guessKey && keys.includes(guessKey)) && okCard(line) && !b.clash(line) && !keys.some((k) => b.numberKeys.has(k)) && keys.every((k) => b.left(k) >= 1)), fresh = fits.filter(([, keys]) => keys.every((k) => !b.uses.get(k)));
  const ok = fresh.length ? fresh : fits.filter(([, keys]) => !keys.includes('kcalPct') && !keys.includes('sugarBackMin')); // (never a second card of the day's share)
  // (a Short's 30 s: its shortest line)
  if (c.cut === 'short' && ok.length) return [...ok].sort((p, q) => p[0].length - q[0].length)[0];
  const firstTwo = ok.slice(0, Math.min(4, ok.length));
  return firstTwo.length ? firstTwo[((c.seed ?? seedOf(c.name)) >>> 11) % firstTwo.length] : null;
}
/** Numbers that say the guess's answer by a sum ("6% of a 2,000 kcal day" is 120 kcal): kept back until the reveal too. */
const GIVES_AWAY: Record<string, readonly string[]> = { kcal: ['kcalPct', 'energyDensity'], kcalPct: ['kcal'], sugarG: ['sugarCubes'], sugarCubes: ['sugarG'] };
/** Phase P2b (full tier, retention: 5 s silent after "Half has left your stomach after about 90 min."): what a reveal
 *  means, said by the voice after it where a pause has nothing else to say (video-narration: the spine's "so what"): no
 *  number, nothing beyond the answer's own fact. */
const REVEAL_SO_WHAT: Partial<Record<string, string>> = {
  kcal: 'Your body uses or stores that energy.', energyDensity: 'That is how dense its energy is.',
  sugarG: 'All that sugar, in one serving.', caffeineMg: 'All that caffeine, in one serving.', alcoholG: 'Your liver handles all of it.',
  proteinG: 'Building blocks for your body.', fiberG: 'Fiber moves on slowly.', satFatG: 'All that saturated fat, in one serving.',
  sodiumMg: 'All that sodium, in one serving.', waterMl: 'Your kidneys keep the balance.', caffeineAtBedMg: 'Some of it stays the night.',
  alcoholGoneMin: 'Coffee or a shower won’t speed it up.', stomachHalfMin: 'The rest follows bit by bit.', tgPeakH: 'Then it slowly comes back down.',
  sugarPct: 'Then it comes back down.', leftPct: 'The rest is still on its way.', bloodMin: 'From there it reaches every cell.',
};
/** What a "for you" line means, said by the voice after its card: no number, nothing beyond the card's own fact. */
function forYouSoWhat(line: string): string | undefined {
  if (/^Your liver needs/.test(line)) return 'Coffee or a shower won’t speed it up.';
  if (/^Falling asleep may take/.test(line)) return 'Sleep may come later.';
  if (/of caffeine left at bedtime\.$/.test(line)) return 'Some of it stays the night.';
  if (/^Your usual level is back/.test(line)) return 'Back where it started.';
  if (/of a 2,000 kcal day\.$/.test(line)) return 'Other food does the rest.';
  if (/of a day's protein/.test(line)) return 'Other meals do the rest.';
  if (/of your body's water\.$/.test(line)) return 'Your kidneys keep the balance.';
  if (/count toward your water\.$/.test(line)) return 'It all adds up.';
  return undefined;
}
/** What an action means, said by the voice after its card: no number, no claim beyond the tip's own (owner 2026-11-27:
 *  the walk lowers the sugar rise, never calories or burning). */
function actionSoWhat(line: string): string | undefined {
  if (/^Try half/.test(line)) return 'A smaller portion, the same moment.';
  if (/^Swap for/.test(line)) return 'A smaller rise.';
  if (/before bed\.$/.test(line)) return 'Time for it to fade.';
  if (/^A 10-minute walk/.test(line)) return 'A smaller sugar rise.';
  if (/^Any time/.test(line)) return 'There is no need to time it.';
  if (/^Never drive/.test(line)) return 'Plan your ride home first.';
  if (/with a meal\.$/.test(line)) return 'Food slows the sugar down.';
  if (/vegetables or whole grains/.test(line)) return 'More fiber, a slower rise.';
  return undefined;
}
/** The same fact in other words, numbers and organs kept: one wording per food, by its seed (0: as written). */
const REPHRASE: [RegExp, string[]][] = [
  [/^Blood alcohol peaks (.+) in\.$/, ['Blood alcohol is highest about $1 in.', 'Its blood alcohol tops out $1 in.', 'Peak blood alcohol: $1 in.', 'Blood alcohol reaches its top $1 in.', 'Its alcohol peaks in your blood $1 in.', 'Blood alcohol hits its high $1 in.', 'The blood alcohol high: $1 in.', 'Highest blood alcohol: $1 in.', '$1 in, blood alcohol is at its highest.', 'Blood alcohol is at its peak $1 in.', 'At $1 in: the blood alcohol peak.', 'Its alcohol peaks $1 in.', 'Peak blood alcohol comes $1 in.']],
  [/^Up to (\d+) ml of urine collects there\.$/, ['Your bladder fills with up to $1 ml.', 'Up to $1 ml of urine builds up there.', 'Up to $1 ml of urine wait there.', 'Your bladder holds up to $1 ml.', 'Up to $1 ml end up in your bladder.', 'Bladder: up to $1 ml.']],
  [/^Try half: (.+)\.$/, ['Half a serving: $1.', 'Have half: $1.', 'Halve it: $1.', 'Half the amount: $1.', 'A half serving means $1.', 'Go for half: $1.', 'Just half: $1.', 'Half as much: $1.', 'Try a smaller one: half is $1.', 'Half the serving: $1.', 'Take half: $1.']],
  [/^A 10-minute walk after eating lowers the rise\.$/, ['After eating, a 10-minute walk lowers the rise.', 'A 10-minute walk after it lowers the sugar rise.', 'Walk 10 minutes after eating: a lower rise.', 'A lower rise: walk 10 minutes after eating.', '10 minutes of walking after eating: a lower rise.', 'Tip: a 10-minute walk after eating lowers the rise.', 'A 10-minute walk after: a lower rise.', 'Walking 10 minutes after eating lowers the rise.', 'After it, 10 minutes on foot lower the rise.', 'Walk for 10 minutes after: a smaller rise.']],
  [/^Any time: (?:it has|only) (.+) of caffeine\.$/, ['Any time of day: $1 of caffeine.', 'No bad time for it: $1 of caffeine.', 'Fine at any hour: $1 of caffeine.', 'Any hour works: $1 of caffeine.', 'Morning or night: $1 of caffeine.', 'Day or night: $1 of caffeine.']],
  [/^(\d+)% of a day's (fiber|saturated fat|protein|sodium) (arrives here|is here|still in you|keeps arriving)\.$/, ["Of a day's $2: $1% $3.", "$1% of a day's $2 — $3.", "$3: $1% of a day's $2.", "Of a day's worth of $2, $1% $3.", "A day's $2: $1% $3.", "$1% of a whole day's $2 $3.", "Of the day's $2, $1% $3.", "$1% of your day's $2 $3.", "Your day's $2: $1% $3."]],
  [/^Its (\d+(?:\.\d+)? g) of saturated fat arrive too\.$/, ['Its $1 of saturated fat come along.', '$1 of saturated fat arrive with it.', 'With it: $1 of saturated fat.', 'Along with it: $1 of saturated fat.', '$1 of saturated fat come too.', 'Also on the way: $1 of saturated fat.', 'Saturated fat arriving: $1.', '$1 of saturated fat, here too.']],
  [/^(\d+(?:\.\d+)? mg) sodium: (\d+)% of the Daily Value\.$/, ['$1 of sodium: $2% of the Daily Value.', 'Sodium: $1, $2% of the Daily Value.', '$2% of the Daily Value: $1 of sodium.', '$1 sodium, $2% of a day by the label.', 'Sodium, $1: $2% of the Daily Value.', '$2% of a day of sodium: $1.', 'By the label, $1 of sodium is $2% of a day.', 'Its sodium: $1, $2% of a day.', '$1 of sodium, $2% of a day.', 'Sodium $1: $2% of the Daily Value.', 'The label says $2% of a day: $1 of sodium.', 'Sodium: $1, or $2% of a day.', '$2% of a day by the label: $1 of sodium.']],
  [/^(\d+(?:\.\d+)? g) protein: (\d+)% of the Daily Value\.$/, ['$1 of protein: $2% of the Daily Value.', 'Protein: $1, $2% of the Daily Value.', '$2% of the Daily Value: $1 of protein.', '$1 protein, $2% of a day by the label.', 'Protein, $1: $2% of the Daily Value.']],
  [/^Its (carbs|fat|protein) gives? (\d+)% of its energy\.$/, ['$2% of its energy comes from $1.', 'By energy, it is $2% $1.', 'Of its energy, $2% is $1.', 'Its energy: $2% from $1.']],
  [/^Its (\d+) kcal slow your stomach down\.$/, ['Its $1 kcal keep your stomach busy.', '$1 kcal: your stomach slows down.', 'With $1 kcal, your stomach takes its time.', '$1 kcal make your stomach go slower.', 'Your stomach slows for its $1 kcal.']],
  [/^Half had left your stomach by (.+)\.$/, ['By $1, half had left your stomach.', 'Half was out of your stomach by $1.', 'Your stomach had passed on half by $1.']],
  [/^(\d+ ml) of water ≈ (.+)\.$/, ['Water: $1 ≈ $2.']],
  [/^Blood sugar dips about (\d+)% below usual\.$/, ['Blood sugar falls about $1% below usual.', 'A dip follows: about $1% below usual.', 'A dip after it: about $1% under usual.', 'Blood sugar drops about $1% under usual.']],
  [/^(\d+) kcal in every 100 g\.$/, ['Every 100 g: $1 kcal.', '$1 kcal per 100 g.', 'In 100 g of it: $1 kcal.']],
  [/^(.+) of sugar ≈ (.+) (sugar cubes?)\.$/, ['$1 of sugar, like $2 $3.', 'Sugar: $1 ≈ $2 $3.', '$1 of sugar: about $2 $3.', 'Like $2 $3: $1 of sugar.']],
  // (phase P2b, full tier "two foods of a class share at most half": the spine's own lines that every food of a class
  // says, in more than one wording, by the food's own seed)
  [/^Your body's water: ([\d.]+)% more from it\.$/, ["$1% more body water from it.", "$1% more water in your body from it.", "Body water: up $1% from it.", "$1% added to your body water.", "Up $1%: the water in your body."]],
  [/^(\d+ kcal): (\d+)% of a 2,000 kcal day\.$/, ['$1, $2% of a 2,000 kcal day.', '$2% of a 2,000 kcal day: $1.', '$1 is $2% of a 2,000 kcal day.', 'Of a 2,000 kcal day, $1 is $2%.', '$1 make $2% of a 2,000 kcal day.', 'A 2,000 kcal day: $1 is $2%.', '$2% of 2,000 kcal: $1.']],
  [/^Its (\d+(?:\.\d+)? g) of fiber arrive here now\.$/, ['$1 of fiber arrive here now.', 'Now its $1 of fiber get here.', 'Here now: its $1 of fiber.']],
  [/^(\d+ ml): ([\d.]+)% of your body's water\.$/, ["$1 is $2% of the water in you.", "$1 adds $2% to your body's water."]],
  [/^All (\d+ g) of it are absorbed fast\.$/, ['All $1 are taken up fast.', 'Your gut takes up all $1 fast.', '$1, absorbed fast.', 'Fast: all $1 are taken up.', 'All $1 get absorbed fast.']],
  [/^Your stomach holds (\d+ g) of it now\.$/, ['Right now $1 sit in your stomach.', 'Your stomach has all $1 now.', '$1 in your stomach now.', 'Your stomach: $1 right now.']],
  [/^Your stomach churns (\d+ g) into a paste\.$/, ['$1 get churned into a paste.', 'Your stomach mashes $1 into a paste.', 'Your stomach grinds $1 into a paste.', '$1 turn into a paste in your stomach.', 'A paste: your stomach churns $1.', 'Your stomach makes a paste of $1.']],
  [/^Kidneys filter the (drink|food)’s (\d+ ml) of water\.$/, ['Your kidneys filter $2 of water.', '$2 of water pass your kidneys.']],
  [/^Its (\d+(?:\.\d+)? g) of (carbs|protein|fat) (?:are|is) taken apart\.$/, ['Its $1 of $2 get taken apart.', '$1 of $2 taken apart here.', 'Here its $1 of $2 are split up.', 'Your gut takes apart its $1 of $2.']],
  [/^(\d+) kcal in one meal\.$/, ['One meal: $1 kcal.', '$1 kcal at one sitting.', 'All at once: $1 kcal.', 'In one go: $1 kcal.']],
  [/^(.+) of (fat|carbs|protein|fiber|sugar) per serving\.$/, ['Each serving: $1 of $2.', '$1 of $2 in one serving.', 'Per serving: $1 of $2.', '$2 per serving: $1.']],
  [/^Half of it leaves after about (.+)\.$/, ['Half is on its way after about $1.', 'About $1 in, half has left.']],
  [/^Half moves on within (.+)\.$/, ['Half is gone on within $1.', 'Within $1, half moves on.', 'Half has left within $1.']],
  [/^Back to your usual level after (.+)\.$/, ['Your usual level again after $1.', 'Usual level again after $1.', '$1 later: back to your usual level.', 'Your usual level returns after $1.', 'Back to normal after $1.', 'After $1, back to normal.', 'Normal again after $1.']],
  [/^(\d+)% of a 2,000 kcal day\.$/, ['$1% of a 2,000 kcal day, in one serving.', 'One serving: $1% of a 2,000 kcal day.', '$1% of a day of 2,000 kcal.', 'Of a 2,000 kcal day: $1%.', 'A 2,000 kcal day: $1% of it here.', 'In a 2,000 kcal day, this is $1%.', '$1% of 2,000 kcal.', 'Day share: $1% of 2,000 kcal.']],
  [/^Its (\d+(?:\.\d+)? g) of carbs become blood sugar\.$/, ['Its $1 of carbs turn into blood sugar.', '$1 of carbs end up as blood sugar.']],
  [/^It has (\d+ mg) of sodium\.$/, ['Sodium in it: $1.', '$1 of sodium in it.']],
  [/^(.+) of sodium per serving\.$/, ['Sodium per serving: $1.', '$1 of sodium in one serving.', 'Each serving: $1 of sodium.']],
];
function rephrase(l: string, seed: number, ok: (y: string) => boolean = () => true): string {
  for (const [re, alts] of REPHRASE) {
    if (!re.test(l)) continue;
    let h = seed >>> 0; for (let i = 0; i < re.source.length; i++) h = Math.imul(h ^ re.source.charCodeAt(i), 16777619) >>> 0;
    for (let i = 0; i < l.length; i++) h = Math.imul(h ^ l.charCodeAt(i), 16777619) >>> 0; // (and its own numbers)
    // (the food's own wording, else the next one that fits a card)
    const all = [l, ...alts.map((a) => l.replace(re, a)).map((y) => y.charAt(0).toUpperCase() + y.slice(1))], k = mix(h) % all.length;
    for (let i = 0; i < all.length; i++) { const y = all[(k + i) % all.length]; if (y === l || ok(y)) return y; }
    return l;
  }
  return l;
}
/** One action from the cheat sheet, as a card ("Try half: 32 mg of caffeine."), with its grade. */
function actionCard(c: SpineIn, b: Budget): { line: string; keys: string[]; grade: Level } | null {
  const ch = c.story.cheat, tries: { line: string; keys: string[]; grade: Level }[] = [];
  const sw = ch.swapFor;
  if (sw) {
    const half = /^Half (?:the amount|a serving): (\d+(?:\.\d+)?) (mg of caffeine|g of alcohol|kcal) instead of/.exec(sw.text);
    // (never half of the guess's number before its reveal: "Try half: 58 kcal." gives 116 kcal away)
    const halfOf = half ? ({ 'mg of caffeine': 'caffeineMg', 'g of alcohol': 'alcoholG', kcal: 'kcal' } as Record<string, string>)[half[2]] : '';
    if (half && !b.reserved.has(halfOf)) tries.push({ line: `Try half: ${half[1]} ${half[2]}.`, keys: ['act:swap'], grade: sw.grade });
    const food = /^([^:]+): blood sugar (?:up about ([\d.]+) instead of ([\d.]+)|barely rises)/.exec(sw.text);
    if (food) {
      const pct = food[2] ? Math.round(100 * (1 - Number(food[2]) / Number(food[3]))) : 90;
      if (pct >= 10) tries.push({ line: `Swap for ${food[1].toLowerCase()}: ${pct}% smaller sugar rise.`, keys: ['act:swap'], grade: sw.grade });
    }
  }
  const bt = ch.bestTime;
  // (never a clock time on a card, video-4b: the hours before bed it says instead)
  // (phase P2b, critique B1: the hours before bed ARE the best time's own, story beforeBedMin: "Before 6:30 PM" with an
  // 11 PM bedtime is "at least 4.5 h before bed", never a rounding of its own)
  if (bt && bt.beforeBedMin !== undefined && bt.beforeBedMin >= 60 && bt.beforeBedMin % 30 === 0) tries.push({ line: `Have it at least ${bt.beforeBedMin / 60} h before bed.`, keys: ['act:time'], grade: bt.grade });
  // (owner 2026-11-27: the sourced tip "a 10-minute walk after eating", grade B, as a blood sugar tip only: it lowers
  // the sugar rise; never calories, never burning, never minutes of exercise for kcal)
  if (!c.alcohol && (c.story.numbers.sugarPeak?.value ?? 0) >= 1 && TIPS.sugarSpike) tries.push({ line: 'A 10-minute walk after eating lowers the rise.', keys: [], grade: TIPS.sugarSpike.level });
  // (phase P2b, M9: no driving action: the one warning line is the BAC row's and the end frame's, DRIVE_WARN)
  const pw = ch.pairWith;
  if (c.alcohol && pw && /with a meal/i.test(pw.text)) tries.push({ line: 'With a meal, the alcohol peak is lower.', keys: [], grade: pw.grade });
  if (pw && /with a meal/i.test(pw.text) && !c.alcohol) tries.push({ line: 'Have sugary drinks with a meal.', keys: [], grade: pw.grade });
  if (pw && /vegetables or whole grains/.test(pw.text)) tries.push({ line: 'Add vegetables or whole grains to it.', keys: [], grade: pw.grade });
  // (any time of day: with its own caffeine, so the action still says a number of this food)
  const caf = Math.round(c.caffeineMg);
  // (the caffeine as its card says it: "about 1 mg" for a decaf, never "0 mg" beside it)
  const cafN = c.story.numbers.caffeineMg;
  // (phase P2b: "Any time of day: 0 mg of caffeine." was no action for a chicken breast: a food with no caffeine says
  // "any time" only when nothing else is left)
  // (a plain drink with nothing else to act on, a glass of water, keeps "Any time: it has 0 mg of caffeine.")
  const plain = (c.story.numbers.kcal?.value ?? 0) < 20;
  if (bt && /^Any time/.test(bt.text) && (c.caffeineMg >= 0.3 || plain)) tries.push({ line: cafN && cafN.value > 0 ? `Any time: only ${cafN.text} of caffeine.` : caf >= 1 ? `Any time: only ${caf} mg of caffeine.` : c.caffeineMg >= 0.3 ? 'Any time: only about 1 mg of caffeine.' : 'Any time: it has 0 mg of caffeine.', keys: [cafN && cafN.value > 0 || caf >= 1 ? 'caffeineMg' : 'act:time'], grade: bt.grade });
  if (bt && /^Any time/.test(bt.text)) tries.push({ line: 'Any time of day suits it.', keys: [], grade: bt.grade });
  // (one with a number of its own first; between two such, the food's own seed: same-class videos part)
  const ok = tries.filter((x) => okCard(x.line) && x.keys.every((k) => b.left(k) >= 1)), withNum = ok.filter((x) => /\d/.test(x.line));
  // (phase P2b, full tier "generic text": a food whose every action says no number, "Add vegetables or whole grains to
  // it.", says the fiber it lacks instead, its own number, the reason the cheat sheet pairs it so: foodStory pairWith)
  const fib = c.story.numbers.fiberG, veg = ok.find((x) => /^Add vegetables or whole grains to it\.$/.test(x.line));
  if (!withNum.length && veg && fib && b.left('fiberG') >= 1) { const l = `${fib.text} fiber: add vegetables or whole grains.`; if (okCard(l)) withNum.push({ ...veg, line: l, keys: ['fiberG'] }); }
  // (a longer cut may say an action without a number: its cards have numbers enough; a Short's must count every second)
  // (one with a number when there is one: a card without one is generic text, video-telemetry checkTimeline5)
  const pool = c.alcohol ? (withNum.length ? withNum : ok).slice(0, 1) : withNum.length >= 2 ? withNum.slice(0, 2) : (withNum.length ? withNum : ok).slice(0, 1);
  return pool.length ? pool[((c.seed ?? seedOf(c.name)) >>> 13) % pool.length] : null;
}
/** Phase P2b (M11): the cheat sheet's lines that say a number of their own, as cards ("Best time: before 6:30 PM."), the
 *  one the action already says left out. */
function cheatCards(c: SpineIn, action?: string): { line: string; keys: string[]; grade: Level }[] {
  const ch = c.story.cheat, out: { line: string; keys: string[]; grade: Level }[] = [];
  const bt = ch.bestTime, before = bt ? /^Before (\d{1,2}(?::\d\d)? [AP]M)\b/.exec(bt.text) : null;
  // (never a clock time on a card, video-4b: the hours before bed, the best time's own, story beforeBedMin; with alcohol
  // those hours are the answer's own, said by the reveal)
  if (!c.alcohol && bt && before && bt.beforeBedMin !== undefined && bt.beforeBedMin >= 60 && bt.beforeBedMin % 30 === 0 && !/before bed\.$/.test(action ?? '')) out.push({ line: `Best time: ${bt.beforeBedMin / 60} h or more before bed.`, keys: [], grade: bt.grade });
  const sw = ch.swapFor, food = sw ? /^([^:]+): blood sugar (?:up about ([\d.]+) instead of ([\d.]+)|barely rises)/.exec(sw.text) : null;
  if (sw && food && !/^Swap for/.test(action ?? '')) { const pct = food[2] ? Math.round(100 * (1 - Number(food[2]) / Number(food[3]))) : 90; if (pct >= 10) out.push({ line: `Swap for ${food[1].toLowerCase()}: ${pct}% smaller sugar rise.`, keys: ['act:swap'], grade: sw.grade }); }
  return out.filter((x) => /\d/.test(x.line));
}
/** The end frame's three cheat lines, short ("Best time · Before 15:30, so its caffeine is low by your 23:00 bedtime."):
 *  never a mmol/L (the video says blood sugar against your usual level), never "instead of" a number said elsewhere. */
function cheatLines(c: SpineIn): SpineEnd['cheat'] {
  const ch = c.story.cheat, out: SpineEnd['cheat'] = [];
  // (phase P2b, critique minor: never "Best time: Well before bed: …", "Swap for: Half the amount: …": the label's colon is
  // the line's one colon, the text's own becomes a comma)
  const clean = (s: string) => s.replace(/\s*\((?:about [^)]*mmol\/L[^)]*|[^)]*mg\/dL[^)]*)\)/g, '').replace(/: blood sugar up about [\d.]+ instead of [\d.]+ (?:mmol\/L|mg\/dL)\./, ': a smaller blood sugar rise.').replace(/ instead of \d+(?:\.\d+)? ?(?:mg|g|kcal)?\.$/, '.')
    .replace(/^Half (the amount|a serving): (.+?)\.$/, 'Half $1 ($2).').replace(/: /, '; ');
  if (ch.bestTime) out.push({ label: 'Best time', text: clean(ch.bestTime.text), keys: [] });
  if (ch.pairWith) out.push({ label: 'Pair with', text: clean(ch.pairWith.text), keys: [] });
  if (ch.swapFor) out.push({ label: 'Swap for', text: clean(ch.swapFor.text), keys: [] });
  return out;
}

/** The spine of a single video: its hook and guess, the end frame, and the budget the cards are rewritten with. */
export function spineOf(c: SpineIn): Spine {
  const s = c.story, nums = teleNumsOf(s.numbers), seed = c.seed ?? seedOf(c.name);
  const { hook, guess } = guessOf({ ...c, seed });
  const fixed: Record<string, number> = {};
  const add = (keys: readonly string[]) => { for (const k of keys) fixed[k] = (fixed[k] ?? 0) + 1; };
  // the headline (one visual all through) and each end card line (one visual each)
  add(numbersShown([hook.line1, hook.line2].join(' '), nums)); // (the question's own number too: "40 mg of caffeine: what is left at bedtime?")
  for (const l of c.endLines) add(numbersShown(l, nums));
  const cheat = cheatLines(c);
  for (const ch of cheat) { ch.keys = numbersShown(ch.text, nums); add(ch.keys); }
  const axes = AXIS_KEYS.map((k) => ({ key: k, label: RUBRIC[k].label, word: s.axes[k].word.replace(/\bsat fat\b/g, 'saturated fat'), tier: s.axes[k].tier }));
  // (phase P2b, M5: the real sources of what it says: the food's data, the guess's number, the headline's and the end
  // frame's numbers, the axes)
  const end: SpineEnd = { axes, cheat, sources: sourcesLine(videoSources(s, [...(guess ? [guess.key === 'sugarPct' ? 'sugarPeak' : guess.key] : []), ...Object.keys(fixed)]), s.slug, undefined, 2), body: s.body.label };
  // (phase P2b, M11: what the end frame shows and how long, so it can be read)
  const lead: AxisKey[] = c.alcohol || c.caffeineMg >= 20 ? ['sleep', 'energy'] : (s.numbers.sugarPeak?.value ?? 0) >= 0.5 ? ['sugar', 'energy'] : ['energy', 'nutrients'];
  // (the end card's own answer line, its 24 h value, when the hook asks for that number: "Has that 378 kcal serving …?")
  const hookNums = new Set((`${c.hook.line1} ${c.hook.line2}`.match(/\d+(?:[.,]\d+)?/g) ?? []));
  const ans24 = c.endLines[0] && (c.endLines[0].match(/\d+(?:[.,]\d+)?/g) ?? []).some((x) => hookNums.has(x)) ? c.endLines[0] : undefined;
  // (a Short's 30 s: what it means for you, the water of a drink for this body, is on its end frame, M7; a longer cut
  // says it as a moment of its own, spineStops)
  const water = s.numbers.waterMl, pW = water && c.bodyWaterL && c.bodyWaterL > 5 ? Math.round((1000 * water.value) / (c.bodyWaterL * 1000)) / 10 : 0;
  // (with alcohol and caffeine, its "for you" is the caffeine still in you when the alcohol is gone: cafGoneLine)
  const cafEnd = c.cut === 'short' ? cafGoneLine(c, guess?.key) : undefined;
  const fyEnd = cafEnd ? cafEnd : c.cut === 'short' && !c.alcohol && isDrinkSpine(c) && (water?.value ?? 0) >= 100 && pW >= 0.1 && guess?.key !== 'waterMl' ? `For ${s.body.label}: it adds ${pW}% to your body's water.` : undefined;
  Object.assign(end, endFrameOf(end, c.name, c.alcohol, c.cut, OUTRO_S[c.cut], lead, ans24, fyEnd));
  return { v: 5, hook, guess, lines: {}, end, nums, body: s.body.label, fixed, chips: [], pins: [], gut: gutCurve(c.built) };
}
/** The gut's contents over the day (stomach, duodenum and small intestine, the route model), on the video's day axis. */
function gutCurve(b: SpineIn['built']): Spine['gut'] {
  const r = b.route;
  if (!r) return undefined;
  const at = (m: number) => { const sg = r.segs(Math.max(0, Math.min(1440, m))); return (['stomach', 'duodenum', 'small'] as const).reduce((a, k) => a + Math.max(0, sg[k]?.amount ?? 0), 0); };
  const curve = Array.from({ length: 64 }, (_, i) => at(minutesFromU(i / 63)));
  if (!(Math.max(...curve) >= 5)) return undefined;
  return { label: 'Still in your gut', unit: r.unit, curve };
}

/** The moments as the v5 video says them: a moment's generic cards become numbered ones (the same moment, the item's
 *  own number, within the budget), quiet ones are left out where the moment has another card, the guess's number is
 *  never said before its reveal, and the spine's own moments come in: the surprising number, what it means for you
 *  (not in a Short: its 30 s go to the story) and one action, each kept in every cut it is in. */
export function spineStops(stops: StopIn[], sp: Spine, c: SpineIn): StopIn[] {
  // (the guess's number, and the numbers that give it away by a sum: the day's share of its kcal, its sugar in cubes)
  const s = c.story, reserved = new Set<string>(sp.guess ? [sp.guess.key, ...(GIVES_AWAY[sp.guess.key] ?? [])] : []);
  const gn = sp.guess && !sp.nums.some((n) => n.key === sp.guess!.key) ? guessNumber(c, sp.guess.key) : undefined;
  const b = new Budget(gn ? [{ key: gn.key, value: gn.value, unit: gn.unit, ...(gn.range ? { range: gn.range } : {}) }, ...sp.nums] : sp.nums, reserved);
  for (const [k, n] of Object.entries(sp.fixed)) b.uses.set(k, Math.max(n, b.uses.get(k) ?? 0));
  // (phase P4: the twist's visual, kept in every medium and long cut, is a visual of every story number its words read as,
  // video-telemetry density5: its small print "people differ about ±40%", its legend; one that reads as the day's 40% of
  // fiber leaves that number room for one card only, so no card picked before the twist makes it a third)
  const twVis = c.cut !== 'short' && c.twist ? [c.twist.title, c.twist.fromText, c.twist.toText, c.twist.note, ...(c.twist.bodies ?? []).map((r) => r.label)].join(' ') : '';
  if (twVis) b.count(b.keysOf(twVis));
  // (and so is its card, where every wording of it says that number, "Half the portion: a 40% gentler climb.")
  const twCard = twVis && c.twist ? (c.twist.alts ?? [c.twist.line]).map((l) => b.keysOf(l)).reduce((p, q) => p.filter((k) => q.includes(k))) : [];
  if (twCard.length) b.count(twCard);
  const lines: Spine['lines'] = {};
  const safety = (l: string) => SAFETY.test(l);
  // 1) the stops' own cards, in time order: numbered where generic, within the budget
  const out = stops.map((st) => ({ ...st, lines: [...(st.lines ?? [])] }));
  // (phase P2b, critique 2026-12-06, M9: "Don't drive.", "We can't tell when you're safe to drive." and "Alcohol-free 9+
  // h. Don't drive." in one beer video, 10.8 s: a video says the one approved warning line, DRIVE_WARN, and no driving
  // card at all: the BAC row says it with every blood alcohol number, the full legal block at the peak, the end frame
  // once more; a card of it would only say it a fourth time)
  for (const st of out) {
    const n0 = st.lines.length;
    st.lines = st.lines.filter((l) => !DRIVE_WORDS.test(l));
    if (st.lines.length < n0 && st.must) st.must = Math.min(st.must, st.lines.length) || undefined;
    // (caffeine with alcohol: "Caffeine masks drowsiness, not impairment." is a safety card, first on its moment, and that
    // moment is in every cut, phase 4k M3; with no driving card any more it is what the peak must say)
    const mask = st.lines.findIndex((l) => /masks drowsiness/i.test(l));
    if (mask >= 0) { st.lines = [st.lines[mask], ...st.lines.filter((_l, i) => i !== mask)]; st.must = Math.max(1, st.must ?? 0); st.keep = true; }
  }
  // (the numbers the story's own cards say, wherever they are: a numbered card says another one first)
  const said = new Set(out.flatMap((o) => o.lines.filter((l) => !genericCard(l)).flatMap((l) => b.keysOf(l))));
  const heads = [sp.hook.line1, sp.hook.line2].filter(Boolean);
  // (a story whose own card says the range of bodies, "The alcohol is gone after about 1–4 hours.", hears no single
  // time of this body beside it: one time reference, video-narration lint "inconsistent time reference")
  // (one number per nutrient in one video: a card never says "4.7 g of carbs" where another says "5 g of carbs")
  const NUT = /(\d+(?:\.\d+)?) ?(g|mg)(?: of)? (?:natural (?:fruit |milk )?)?(carbs|fat|protein|sugar|fiber|sodium|caffeine|saturated fat|alcohol)\b/g;
  const nutsOf = (l: string) => Array.from(l.matchAll(NUT)).map((m) => [m[3], m[1]] as const);
  const shownNuts = () => { const m = new Map<string, Set<string>>(); for (const l of [...heads, ...out.flatMap((o) => o.lines)]) for (const [k, v] of nutsOf(l)) { if (!m.has(k)) m.set(k, new Set()); m.get(k)!.add(v); } return m; };
  const asShown = (l: string) => { const m = shownNuts(); return l.replace(NUT, (all, v: string, _u: string, k: string) => { const w = [...(m.get(k) ?? [])]; return w.length === 1 && w[0] !== v && Math.abs(Number(w[0]) - Number(v)) <= 0.5 && String(Math.round(Number(v))) === w[0] ? all.replace(v, w[0]) : all; }); };
  b.clash = (l: string) => { const m = shownNuts(); return nutsOf(l).some(([k, v]) => !!m.get(k) && !m.get(k)!.has(v)); };
  const rangeGone = out.some((o) => o.lines.some((l2) => /gone after about \d+(?:\.\d+)?[–-]/.test(l2)));
  for (const st of out) {
    const x: RuleCtx = { s, N: s.numbers, c, min: st.min };
    const must = st.must ?? 0, keep: string[] = [], gen: string[] = [];
    st.lines.forEach((l, i) => {
      const isMust = i < must || safety(l);
      if (genericCard(l) && !isMust) {
        // (a moment with two cards already says enough: a third would hold the camera on its organ too long)
        if (keep.length >= 2) { gen.push(l); return; }
        const rule = NUMBERED.find(([re]) => re.test(l.trim()));
        // (a numbered card no longer than the card it replaces first, so a moment's reading time, and a stay on one region
        // of the body, does not grow: the planner's caps were met with the old cards)
        // (one "peaks" card per story: two read as the same card, "Blood fat peaks about 3.5 h in." and "Caffeine peaks 3 h in.")
        const peaks = (y: string) => /^Blood fat peaks/.test(y) && out.some((o) => o.lines.some((l2) => l2 !== l && /\bpeaks (?:about )?\d/i.test(l2)));
        // (phase P2b, full tier "generic text": "Its 5.9 g of carbs are taken apart." after "6 g carbs.": the same number in the
        // rounding the video already shows, never a second number for one nutrient)
        const fits = rule ? rule[1](x).filter((y): y is Cand => !!y).map(([line, keys]): Cand => [asShown(line), keys]).filter(([line, keys]) => okCard(line) && !peaks(line) && !heads.some((h) => nearSame(line, h)) && sugarOk(x, line) && !b.clash(line) && !(keys.includes('alcoholGoneMin') && rangeGone) && !keep.includes(line) && !out.some((o) => o !== st && o.lines.includes(line)) && keys.every((k) => b.left(k) >= 1)) : [];
        // (a number no card has said yet first: "Half moves on within 15 min." right after "Half leaves your stomach
        // within 15 minutes." says nothing new)
        const fresh = fits.filter(([, keys]) => keys.every((k) => k === 'grams' || (!b.uses.get(k) && !said.has(k)))), cand = rule ? pickCand(fresh.length ? fresh : fits, l, c) : undefined;
        if (cand) { b.take(cand[1]); keep.push(cand[0]); lines[cand[0]] = { kind: 'ladder', keys: cand[1], grade: gradeOf(s, cand[1]), own: true }; return; }
        // (a generic card that found no number of its own is left out when the moment has another card; a moment with
        // nothing else keeps it: the planner then decides whether it is shown)
        gen.push(l); return;
      }
      // a card that says a number: within the budget, and never the guess's number before the reveal (a card that must
      // be said, a safety card aside, loses its part over the budget: "36 g protein, 211 kcal." → "211 kcal.")
      const keys = b.keysOf(l);
      // (no "fruit sugar" card for a food whose sugar is all added, a cola's: round 17 critic G-9)
      if (!isMust && /fruit sugar/i.test(l) && (s.numbers.sugarG?.value ?? 0) > 0 && (s.numbers.freeSugarG?.value ?? 0) >= 0.9 * s.numbers.sugarG.value) return;
      // (a joined card whose part the headline says keeps its other part: "123 mg of caffeine." under "1 small mocha: 9
      // teaspoons of sugar.", not "9 teaspoons of sugar, 123 mg of caffeine.")
      if (!safety(l) && l.includes(', ')) { const parts = l.replace(/[.!?]$/, '').split(', '), rest = parts.filter((p) => !heads.some((h) => nearSame(p, h))); if (rest.length && rest.length < parts.length) { const y = `${rest.join(', ').replace(/^\w/, (ch) => ch.toUpperCase())}.`; if (okCard(y) && !genericCard(y) && !b.keysOf(y).some((k) => reserved.has(k))) { const ky = b.keysOf(y); b.count(ky); keep.push(y); lines[y] = { kind: 'ladder', keys: ky, grade: gradeOf(s, ky) ?? 'B' }; return; } } }
      // (never a card that says the headline again, "14 g natural sugar." under "Melon: 14 g of natural fruit sugar.")
      if (!safety(l) && heads.some((h) => nearSame(l, h))) {
        if (!isMust) return;
        const fb = fallbackCard(x, `${st.title} ${l}`, (k) => b.left(k), (l2) => !!lines[l2] || b.clash(l2));
        if (fb) { b.take(fb[1]); keep.push(fb[0]); lines[fb[0]] = { kind: 'ladder', keys: fb[1], grade: gradeOf(s, fb[1]), own: true }; }
        return;
      }
      // (a card that must be said but says the guess's number: another of the food's numbers in its place, or none)
      if (isMust && !safety(l) && !l.includes(', ') && keys.some((k) => reserved.has(k))) {
        const fb = fallbackCard(x, `${st.title} ${l}`, (k) => b.left(k), (l2) => !!lines[l2] || b.clash(l2));
        if (fb) { b.take(fb[1]); keep.push(fb[0]); lines[fb[0]] = { kind: 'ladder', keys: fb[1], grade: gradeOf(s, fb[1]), own: true }; }
        return;
      }
      if (keys.some((k) => reserved.has(k) || b.left(k) < 1) && !safety(l) && (!isMust || l.includes(', '))) {
        // (a joined card keeps its other part: "584 kcal, 61 g carbs." → "61 g carbs.")
        const parts = l.replace(/[.!?]$/, '').split(', '), rest = parts.filter((p) => !b.keysOf(p).some((k) => reserved.has(k) || b.left(k) < 1));
        const alt = rest.length && rest.length < parts.length ? `${rest.join(', ').replace(/^\w/, (ch) => ch.toUpperCase())}.` : '';
        if (alt && okCard(alt) && /\d/.test(alt) && !heads.some((h) => nearSame(alt, h))) { b.take(b.keysOf(alt)); keep.push(alt); lines[alt] = { kind: 'ladder', keys: b.keysOf(alt), grade: gradeOf(s, b.keysOf(alt)) }; return; }
        if (!isMust) return;
        // (a card that must be said never keeps the guess's number either: another of the food's numbers, or none)
        if (keys.some((k) => reserved.has(k))) {
          const fb = fallbackCard(x, `${st.title} ${l}`, (k) => b.left(k), (l2) => !!lines[l2] || b.clash(l2));
          if (fb) { b.take(fb[1]); keep.push(fb[0]); lines[fb[0]] = { kind: 'ladder', keys: fb[1], grade: gradeOf(s, fb[1]), own: true }; }
          return;
        }
      }
      // (a card of the model's own story with its number, "Half moves on within 15 minutes.", is this food's too)
      const own = !keys.length && MODEL_LINE.test(l) ? [`ch:${l.replace(/[^\d.]+/g, '-')}`] : keys;
      b.count(own); keep.push(l);
      if (own.length) lines[l] = { kind: 'ladder', keys: own, grade: gradeOf(s, keys) ?? 'B' };
    });
    // (a moment left with no card keeps its first generic one, never a quiet one or one about the guess's number)
    const spoil = (l: string) => b.keysOf(l).some((k) => reserved.has(k)) || (!!sp.guess && SPOILS[sp.guess.key]?.test(l));
    const g0 = gen.filter((l) => !QUIET.test(l.trim()) && !spoil(l))[0], fb = !keep.length && g0 ? fallbackCard(x, g0, (k) => b.left(k), (l2) => !!lines[l2] || b.clash(l2)) : null;
    if (fb) { b.take(fb[1]); lines[fb[0]] = { kind: 'ladder', keys: fb[1], grade: gradeOf(s, fb[1]), own: true }; }
    st.lines = keep.length ? keep : fb ? [fb[0]] : g0 ? [g0] : [];
    // (the first moment never left with no card: the planner would read its text again, the very words just left out)
    if (!st.lines.length && st.min === 0) { const f0 = fallbackCard(x, 'stomach intestine fiber kidney', (k) => b.left(k), (l2) => !!lines[l2] || b.clash(l2) || heads.some((h) => nearSame(l2, h))); if (f0) { b.take(f0[1]); st.lines = [f0[0]]; lines[f0[0]] = { kind: 'ladder', keys: f0[1], grade: gradeOf(s, f0[1]), own: true }; } }
    if (!st.lines.length && st.min === 0) { const k0 = ['kcal', 'grams'].find((k) => (s.numbers[k]?.value ?? 0) > 0 && b.left(k) >= 1 && !heads.some((h) => h.includes(s.numbers[k].text))); if (k0) { const l0 = k0 === 'kcal' ? `${s.numbers.kcal.text} in total.` : `${s.numbers.grams.text} in one serving.`; b.take([k0]); st.lines = [l0]; lines[l0] = { kind: 'ladder', keys: [k0], grade: gradeOf(s, [k0]), own: true }; } }
    if (st.must) st.must = Math.min(st.must, st.lines.length) || undefined;
  }
  // (never two cards of one moment with the same numbers: "Each serving: 36 g of carbs." and "36 g carbs.")
  for (const st of out) { const ls = st.lines.filter((l, i) => { const a = b.keysOf(l).filter((k) => k !== 'grams'); return !(a.length && st.lines.slice(0, i).some((p) => { const q = b.keysOf(p); return a.every((k) => q.includes(k)); })); }); if (ls.length < st.lines.length) { st.lines = ls; if (st.must) st.must = Math.min(st.must, ls.length) || undefined; } }
  let res = out.filter((st) => st.lines.length || st.min === 0);
  const at = (m: number) => { const taken = new Set(res.map((x) => Math.round(x.min * 10))); let k = Math.round(m * 10); while (taken.has(k)) k++; return k / 10; };
  // 1b) phase P2b (critique 2026-12-06, M1): the reveal comes at the moment the answer happens, on the story's own clock
  // (the caffeine left at bedtime at bedtime, the alcohol gone when it is gone, the sugar's rise at its peak), as a moment
  // of its own ("THE ANSWER: A / 33 mg of caffeine still in you at 11 PM."), never at +24:00; and nothing says the answer
  // before it: a card that says the answer's number, or a range that holds it ("gone after about 1–4 h"), or the words
  // that give it away (SPOILS), at or before that minute, is left out
  const g = sp.guess, ans = g ? answerOf(c, g) : null;
  if (g && ans) {
    for (const st of res) {
      if (st.min > ans.min + 1e-9) continue;
      const ls = (st.lines ?? []).filter((l) => !spoilsAnswer(l, ans, g.key));
      if (ls.length < (st.lines ?? []).length) { st.lines = ls; if (st.must) st.must = Math.min(st.must, ls.length) || undefined; }
    }
    res = res.filter((st) => (st.lines ?? []).length || st.min === 0);
    lines[g.claim] = { kind: 'reveal', keys: [g.key, ...(g.key === 'sugarPct' && /^Peak at /.test(g.claim) ? ['sugarPeakMin'] : [])], grade: g.grade, ...(REVEAL_SO_WHAT[g.key] ? { soWhat: REVEAL_SO_WHAT[g.key] } : {}) };
    // (M11: read at 0.3 s a word + 0.5 s: its kicker, the big option on the curve panel and the claim, plus the fades)
    const words = `${REVEAL_TITLE}: ${g.letter} ${g.options[g.answer]} ${g.claim}`.split(/\s+/).filter(Boolean).length;
    // (just before a moment of the story at the answer's own minute, never after its cards: the clock moves through them)
    const atBefore = (m: number) => { const taken = new Set(res.map((x) => Math.round(x.min * 10))); let k = Math.round(m * 10); if (taken.has(k)) { k--; while (taken.has(k) && k > 1) k--; } return k / 10; };
    const rv: StopIn = { min: atBefore(ans.min), title: `${REVEAL_TITLE}: ${g.letter}`, text: g.claim, lines: [g.claim], keep: true, must: 1, kind: 'reveal', minS: REVEAL_READ(words) + 0.3 };
    // (a Short: a moment of the story at the answer's own minute, within a few minutes, IS the answer's moment: the reveal
    // takes its place, so the camera does not hold one organ for both, past the Short's region cap)
    const same = res.findIndex((st) => st.min > 0 && Math.abs(st.min - ans.min) <= (c.cut === 'short' ? 12 : 2) && !(st.lines ?? []).some((l) => SAFETY.test(l)));
    // (a longer cut: with alcohol and caffeine the answer's moment says the caffeine still in you too, its second card;
    // a Short says it on its end frame, spineOf)
    const cg = c.cut !== 'short' ? cafGoneLine(c, g.key) : undefined;
    if (cg) lines[cg] = { kind: 'forYou', keys: [], grade: g.grade, own: true };
    const rvLines = cg ? [g.claim, cg] : [g.claim], rvMust = cg ? 2 : 1;
    if (same >= 0) res[same] = { ...rv, lines: rvLines, must: rvMust, min: res[same].min };
    else res.push({ ...rv, lines: rvLines, must: rvMust });
    sp.answer = { key: g.key, min: ans.min, option: g.options[g.answer], letter: g.letter, value: ans.value, unit: ans.unit };
  }
  // 2) the spine's own moments: the number (near the peak, else the middle of the day), for you, one action (late)
  const mins = res.map((x) => x.min).filter((m) => m > 0 && m < 1440);
  // (phase P2b, M1: the spine's own moments never sit just before the answer's: the clock keeps moving through a card, and
  // the reveal would come later than the answer happens; one that would is said just after the reveal)
  const atS = (m: number) => at(ans && m >= ans.min - 30 && m < ans.min + 6 ? Math.min(1439, ans.min + 6) : m);
  const mid = mins.length ? mins[Math.floor(mins.length / 2)] : 60;
  // (the spine's moments sit in the second half of the day's moments, each after the moment at its share of them, so
  // the story's own first half, from the first bite to its peak, runs as the planner laid it out)
  // (where in that half: the food's own seed, so two foods of a class are not filmed alike, video-camera "sameness")
  const sd = ((c.seed ?? seedOf(c.name)) >>> 7) % 1000 / 1000, q1 = 0.4 + 0.25 * sd, q2 = Math.min(0.92, q1 + 0.2 + 0.1 * (1 - sd));
  const after = (q: number) => { const m = mins.length ? mins[Math.min(mins.length - 1, Math.floor(q * mins.length))] : 60; const nx = mins.find((x) => x > m) ?? Math.min(1439, m + 60); return Math.min(1439, m + Math.max(0.5, Math.min(20, (nx - m) / 3))); };
  // (phase P2b: a Short with alcohol and caffeine says "Caffeine masks drowsiness, not impairment." with its first sip,
  // where its 30 s always have room, in place of a number card there; its peak moment may then be left out)
  let maskFirst = false;
  if (c.cut === 'short' && res[0]) {
    const st = res.find((x) => x.min > 0 && (x.lines ?? []).some((l) => /masks drowsiness/i.test(l)));
    if (st) {
      const l = st.lines!.find((y) => /masks drowsiness/i.test(y))!;
      st.lines = st.lines!.filter((y) => y !== l); st.keep = undefined; st.must = st.lines.length ? Math.min(st.must ?? 0, st.lines.length) || undefined : undefined;
      // (its dose card first, "50 mg of caffeine.", phase 4l; the warning right after it)
      res[0] = { ...res[0], lines: [...(res[0].lines ?? []).slice(0, 1), l, ...(res[0].lines ?? []).slice(1)], must: 2 };
      res = res.filter((x) => (x.lines ?? []).length || x.min === 0);
      maskFirst = true;
    }
  }
  const nc = maskFirst ? null : numberCard(c, b, sp.guess?.key);
  if (nc) {
    b.take(nc[1]); for (const k of nc[1]) b.numberKeys.add(k); const n = s.numbers[nc[1][0]];
    lines[nc[0]] = { kind: 'number', keys: nc[1], grade: n?.grade, big: n?.text, anchor: n?.anchor, own: true };
    // (a Short keeps its 30 s for its story and the action: there the number is the first moment's last card, said
    // where the planner has room, never a moment of its own that would lengthen a stay on one region)
    if (c.cut === 'short' && res[0]) res[0] = { ...res[0], lines: [...(res[0].lines ?? []), nc[0]] };
    else res.push({ min: atS(after(q1)), title: NUMBER_TITLE, text: nc[0], lines: [nc[0]], keep: true, must: 1, kind: 'number' });
  }
  // (phase P2b, critique M7: what it means for you is in every cut whenever a line of it depends on the body the video is
  // estimated for; a Short says it where it has room, and its reveal names that body: guessFor)
  {
    // (a Short with alcohol: its reveal names the body, "About 3 h for a 70 kg adult", M7)
    const fy = c.cut === 'short' && c.alcohol && !!sp.guess?.claim.includes(`for ${s.body.label}`) ? null : c.cut === 'short' && sp.end.lines?.some((l) => l.kind === 'after' && /^For an? \d+ kg /.test(l.text)) ? null : forYouCard(c, b, sp.guess?.key);
    // (a Short: what it means for you comes just before the answer when a moment on one organ stands right before it, so
    // the camera does not hold that organ through both, phase P2b; else where the food's own seed puts it, before or after)
    // (and so does an answer about the stomach, where a Short films its first bite or sip: full tier "region cap", the
    // first moment and the answer on one region past a Short's cap)
    const fyMin = () => {
      if (ans && c.cut === 'short') { const prev = res.filter((x) => x.kind !== 'reveal' && x.min > 0 && x.min < ans.min).sort((p, q) => q.min - p.min)[0]; if ((prev && ans.min - prev.min <= 25) || sp.guess?.key === 'stomachHalfMin') return at(Math.max((prev?.min ?? 0) + 1, ans.min - 6)); }
      { const k = wordSeed(c) % 3; return ans && k === 1 ? at(Math.min(1390, ans.min + 25)) : ans && k === 2 ? at(Math.min(1390, ans.min + 150)) : atS(after(q2)); }
    };
    if (fy) { b.take(fy[1]); lines[fy[0]] = { kind: 'forYou', keys: fy[1], grade: gradeOf(s, fy[1]), own: true, ...(forYouSoWhat(fy[0]) ? { soWhat: forYouSoWhat(fy[0]) } : {}) }; res.push({ min: fyMin(), title: `For ${s.body.label}`, text: fy[0], lines: [fy[0]], keep: true, must: 1, kind: 'forYou' }); }
  }
  const ac = actionCard(c, b);
  if (ac) {
    b.take(ac.keys); lines[ac.line] = { kind: 'action', keys: ac.keys, grade: ac.grade, own: true, ...(actionSoWhat(ac.line) ? { soWhat: actionSoWhat(ac.line) } : {}) };
    const last = mins.filter((m) => m <= 1200), m = last.length ? last[last.length - 1] : mid;
    // (a Short with alcohol and caffeine: its answer says the caffeine still in you, the one action said with it keeps
    // the answer at its moment in 30 s; both are about the whole person, video-cam quietFrame)
    const rvAt = c.cut === 'short' && c.alcohol && c.caffeineMg >= 1 ? res.findIndex((x) => x.kind === 'reveal') : -1;
    if (rvAt >= 0) res[rvAt] = { ...res[rvAt], lines: [...(res[rvAt].lines ?? []), ac.line], must: 2 };
    else res.push({ min: at(Math.min(1390, m + Math.max(5, (1440 - m) * 0.25))), title: ACTION_TITLE, text: ac.line, lines: [ac.line], keep: true, must: 1, kind: 'action' });
  }
  // (phase P4, roadmap "Video twists": the twist at about 70 % of the story, a moment of its own kept in every medium and
  // long cut: one lever changed, both runs fresh model runs, or the same drink in three bodies; never before the answer
  // when any of its words would say it, then just after the reveal)
  // (its wording: of the card's wordings, the one whose words the video's other moments say least, so no word comes a third
  // time, "rise" after "lowers the rise", "8 h" after "every 6 hours"; the seed's own first on a tie)
  const tw0 = c.cut !== 'short' ? c.twist : null;
  const wordsIn = (l: string) => (l.toLowerCase().replace(/\b\d+(?:\.\d+)? ?h\b/g, ' hour ').replace(/\b\d+ ?min\b/g, ' minute ').match(/[a-z]{4,}/g) ?? []).map((w) => w.replace(/s$/, ''));
  const countWords = (ls: string[]) => { const m = new Map<string, number>(); for (const w of ls.flatMap(wordsIn)) m.set(w, (m.get(w) ?? 0) + 1); return m; };
  const saidElse = countWords([...res.flatMap((x) => [x.title, ...(x.lines ?? [])]), ...Object.values(lines).map((li) => li.soWhat ?? '')]);
  const twLines = tw0 ? (tw0.alts ?? [tw0.line]).filter((l) => okCard(l) && !lines[l] && !heads.some((h) => nearSame(l, h))) : [];
  // (a word every wording has cannot be avoided: only the words a wording can leave out count)
  const twAll = twLines.length ? twLines.map((l) => new Set(wordsIn(l))).reduce((p, q) => new Set([...p].filter((w) => q.has(w)))) : new Set<string>();
  // (a word said twice elsewhere would come a third time)
  const twScore = (l: string, said: Map<string, number> = saidElse) => wordsIn(l).filter((w) => !twAll.has(w)).filter((w) => (said.get(w) ?? 0) >= 2).length; // (only a word said twice already counts: else the seed's own wording, so two foods of a class are worded apart)
  // (a number on the twist's card that reads as one of the story's, "a 40% gentler climb" beside the day's 40% of fiber,
  // is a visual of that number: a wording whose numbers have room goes first, as the budget has it)
  const twFits = (l: string) => b.keysOf(l).every((k) => b.left(k) >= 1), twFit = twLines.filter(twFits);
  const twPick = twFit.length ? twFit : twLines;
  const tw = tw0 && twPick.length ? { ...tw0, line: twPick.reduce((p, l) => (twScore(l) < twScore(p) ? l : p)) } : tw0;
  if (tw && okCard(tw.line) && !lines[tw.line] && !heads.some((h) => nearSame(tw.line, h))) {
    // (its card is a visual of every story number its words read as, video-telemetry density5: counted, so no later card
    // makes one of them a third; its visual is counted from the start, twVis)
    b.count(b.keysOf(tw.line).filter((k) => !twCard.includes(k)));
    const texts = [tw.line, tw.delta.text, ...(tw.bodies ?? []).map((r) => r.text)];
    const spoils = !!(g && ans) && texts.some((l) => spoilsAnswer(l, ans!, g!.key));
    // (at about 70 % of the story's moments as they stand now, the spine's own among them; a minute after that moment)
    const ms = res.map((x) => x.min).filter((m) => m > 0 && m < 1440).sort((p, q) => p - q), m7 = ms.length ? ms[Math.min(ms.length - 1, Math.floor(0.7 * ms.length))] : 60, nx7 = ms.find((x) => x > m7) ?? Math.min(1439, m7 + 60);
    const min = spoils ? at(Math.min(1439, ans!.min + 6)) : atS(Math.min(1439, m7 + Math.max(0.5, Math.min(20, (nx7 - m7) / 3))));
    lines[tw.line] = { kind: 'twist', keys: [], grade: tw.grade, own: true, ...(TWIST_SO_WHAT[tw.delta.key] ? { soWhat: TWIST_SO_WHAT[tw.delta.key] } : {}) };
    // (added as a moment of its own; video-story singlePlan then puts it in the place of a weak moment the cut keeps, twistSpot)
    res.push({ min, title: TWIST_TITLE[tw.kind], text: tw.line, lines: [tw.line], keep: true, must: 1, kind: 'twist' });
    const day = (y: readonly number[]) => (y.length ? Array.from({ length: 64 }, (_, i) => y[Math.max(0, Math.min(y.length - 1, Math.round(minutesFromU(i / 63) / 5)))]) : []);
    sp.twist = { kind: tw.kind, key: tw.delta.key, line: tw.line, title: tw.title, curve: tw.curve, fromText: tw.fromText, toText: tw.toText, plate: tw.delta.text, note: tw.note, grade: tw.grade,
      base: day(tw.base), alt: day(tw.alt), ...(tw.bodies ? { bodies: tw.bodies.map((r) => ({ label: r.label, text: r.text, peak: r.peak, kg: r.kg, sex: r.sex })) } : {}) };
  }
  // (phase P2b, critique M11: the honest count of what a viewer learns is the measure now, not every gauge reading; a
  // longer cut fills its time with more of the food's own telling numbers and the cheat sheet the end frame no longer
  // has room for, never by holding a card longer. Each is a moment the planner keeps only where the cut has room)
  if (c.cut !== 'short') {
    const used = new Set<string>(Object.values(lines).flatMap((li) => li.keys));
    const extra: [string, string[], 'number' | 'action', Level | undefined][] = [];
    for (let k = 0; k < (c.cut === 'long' ? 3 : 1); k++) {
      const nx = numberCard(c, b, sp.guess?.key, used);
      if (!nx || lines[nx[0]]) break;
      b.take(nx[1]); for (const kk of nx[1]) used.add(kk);
      extra.push([nx[0], nx[1], 'number', gradeOf(s, nx[1])]);
    }
    for (const ln of cheatCards(c, ac?.line)) if (okCard(ln.line) && !lines[ln.line] && ln.keys.every((k) => b.left(k) >= 1)) { b.take(ln.keys); extra.push([ln.line, ln.keys, 'action', ln.grade]); }
    extra.forEach(([line, keys, kind, grade], i) => {
      lines[line] = { kind, keys, grade, own: true, ...(kind === 'number' ? { big: s.numbers[keys[0]]?.text, anchor: s.numbers[keys[0]]?.anchor } : {}) };
      res.push({ min: atS(after(Math.min(0.95, 0.15 + 0.3 * ((wordSeed(c) >>> 9) % 1000) / 1000 + (0.5 * (i + 1)) / (extra.length + 1)))), title: kind === 'number' ? NUMBER_TITLE : GOOD_TITLE, text: line, lines: [line], kind }); // (left out first when the cut is full: the story's own moments go before them)
    });
  }
  // (phase P2b, M1: nor do the spine's own cards say the answer before its moment: "250 ml adds 0.6% to your body's
  // water." before "How much water is in this water?" is answered)
  if (g && ans) {
    for (const st of res) {
      if (st.kind === 'reveal' || st.min >= ans.min - 1e-9) continue;
      const ls = (st.lines ?? []).filter((l) => !spoilsAnswer(l, ans, g.key));
      if (ls.length < (st.lines ?? []).length) { st.lines = ls; if (st.must) st.must = Math.min(st.must, ls.length) || undefined; }
    }
    res = res.filter((st) => (st.lines ?? []).length || st.min === 0);
  }
  res = res.sort((p, q) => p.min - q.min);
  // (the voice's "so what" for a card: the story's ladder rung whose number the card says)
  const RUNG: Record<string, string> = { sugarPeakMin: 'sugarPeak', sugarBackMin: 'sugarPeak', bacPeakMin: 'bacPeak', caffeinePeakMin: 'caffeineMg', kcalPct: 'kcal', proteinDv: 'proteinG', fiberDv: 'fiberG', sodiumDv: 'sodiumMg', satFatDv: 'satFatG', 'live:bodyWater': 'waterMl', 'rule:fatGPct': 'fatG', 'rule:carbsGPct': 'carbsG', 'rule:proteinGPct': 'proteinG', energyDensity: 'kcal', 'live:urinePeak': 'waterMl', stomachHalfMin: 'fatG' };
  for (const li of Object.values(lines)) if (!li.soWhat) { const r = s.ladders.find((x) => li.keys.some((k) => x.effectKey === k || x.effectKey === RUNG[k])); if (r && !/\d/.test(r.soWhat)) li.soWhat = r.soWhat; }
  // (two foods of a class word their own cards differently: the food's own seed picks one of the same fact's wordings,
  // its numbers and organs kept; video-segments.test "segment texts")
  const seed0 = (c.seed ?? seedOf(c.name)) >>> 0;
  // (a second "peaks" card says it another way: "Caffeine is highest 2 h 45 min in." after "Blood sugar peaks 1 h
  // 15 min in.", never two cards that read alike)
  let peakSeen = false;
  for (const st of res) st.lines = (st.lines ?? []).map((l) => {
    const m = /^(Caffeine|Blood sugar|Blood alcohol) peaks (.+) in\.$/.exec(l);
    if (!m) return l;
    if (!peakSeen) { peakSeen = true; return l; }
    const y = `${m[1]} is highest ${m[2]} in.`;
    if (!okCard(y) || lines[y]) return l;
    if (lines[l]) { lines[y] = lines[l]; delete lines[l]; }
    if (st.text === l) st.text = y;
    return y;
  });
  for (const st of res) st.lines = (st.lines ?? []).map((l, i) => {
    const li = lines[l];
    // (its own cards, and the story's numbered cards after a moment's first: the first card of a moment stays the model's)
    if (!li || li.kind === 'reveal' || (!li.own && (li.kind !== 'ladder' || (i < (st.must ?? 1) && st.min <= 60) || SAFETY.test(l)))) return l;
    const y = rephrase(l, seed0, (z) => okCard(z) && !genericCard(z) && !lines[z] && !heads.some((h) => nearSame(z, h)) && !/\bits \d+ ml\b/i.test(z) && z.length <= l.length + (c.cut === 'short' ? 2 : 8)); // (its numbers are the card's own: no new clash; never longer to read, the planner's stays were met with it)
    if (y === l) return l;
    lines[y] = li; delete lines[l];
    if (st.text === l) st.text = y;
    return y;
  });
  // (phase P2b, telemetry "card repeats title": a first moment left with no card would have the planner read its text
  // again, "1 medium sweet potato." under the headline "1 medium sweet potato: 115 kcal.": it says the serving's grams)
  for (const st of res) if (st.min === 0 && !st.lines?.length && (s.numbers.grams?.value ?? 0) > 0) {
    const l0 = `${s.numbers.grams.text} in one serving.`;
    if (![sp.hook.line1, sp.hook.line2].some((h) => !!h && (nearSame(l0, h) || h.includes(s.numbers.grams.text)))) { st.lines = [l0]; lines[l0] = { kind: 'ladder', keys: ['grams'], grade: gradeOf(s, ['grams']), own: true }; }
  }
  // (phase P4: the twist's wording again once every moment is in, the cards added for a longer cut and what the voice says
  // after a card among them: the one whose words they repeat least; on a tie the one chosen above stays)
  const twSt = res.find((x) => x.kind === 'twist');
  if (twSt && sp.twist && twLines.length > 1) {
    const cur = sp.twist.line, said = countWords([...res.filter((x) => x !== twSt).flatMap((x) => [x.title, ...(x.lines ?? [])]), ...Object.entries(lines).filter(([l]) => l !== cur).map(([, li]) => li.soWhat ?? '')]);
    const best = twLines.filter((l) => l === cur || !lines[l]).reduce((p, l) => (twScore(l, said) < twScore(p, said) ? l : p), cur);
    if (best !== cur) { const li = lines[cur]; delete lines[cur]; lines[best] = li; twSt.text = best; twSt.lines = [best]; sp.twist.line = best; }
  }
  sp.lines = lines;
  sp.pins = pinsOf(c, b);
  b.shownLines = res.flatMap((st) => st.lines ?? []);
  sp.chips = chipsOf(c, b);
  return res;
}
/** The story's moments as pins on the live curve (roadmap R: event pins): the sugar peak and its way back, the caffeine
 *  peak and its half, the blood fat peak, each with its own number, within the budget (never the guess's number). */
function pinsOf(c: SpineIn, b: Budget): Spine['pins'] {
  const N = c.story.numbers, out: Spine['pins'] = [];
  const add = (curve: PinCurve, min: number | undefined, label: string, keys: string[]) => {
    if (min === undefined || !(min > 0 && min < 1440) || !keys.every((k) => b.left(k) >= 1)) return;
    b.take(keys); out.push({ curve, u: uFromMinutes(min), label, keys });
  };
  if (N.sugarPeakMin && (N.sugarPeak?.value ?? 0) >= 0.5) add('glucose', N.sugarPeakMin.value, `peak · ${N.sugarPeakMin.text}`, ['sugarPeakMin']);
  if (N.sugarBackMin && (N.sugarPeak?.value ?? 0) >= 0.5) add('glucose', N.sugarBackMin.value, `usual · ${N.sugarBackMin.text}`, ['sugarBackMin']);
  if (N.caffeinePeakMin && (N.caffeineMg?.value ?? 0) >= 1) add('caffeine', N.caffeinePeakMin.value, `peak · ${N.caffeinePeakMin.text}`, ['caffeinePeakMin']);
  const half = c.story.events.find((e) => e.key === 'halfCaffeine');
  if (half && (N.caffeineMg?.value ?? 0) >= 1) add('caffeine', half.min, `half gone · ${half.min < 120 ? `${Math.round(half.min / 5) * 5} min` : `${Math.round(half.min / 30) / 2} h`}`, ['live:cafHalf']);
  if (N.bacPeakMin) add('bac', N.bacPeakMin.value, `peak · ${N.bacPeakMin.text}`, ['bacPeakMin']);
  if (N.tgPeakH) add('tg', N.tgPeakH.value * 60, `peak · ${N.tgPeakH.text}`, ['tgPeakH']);
  if (N.stomachHalfMin) add('gut', N.stomachHalfMin.value, `half out of your stomach · ${N.stomachHalfMin.text}`, ['stomachHalfMin']);
  // (the gut curve's own moments: half of it gone on, and nearly all, from the route model)
  const gut = gutCurve(c.built);
  if (gut) {
    const mx = Math.max(...gut.curve), at = (f: number) => { const k = gut.curve.findIndex((v, i) => i > gut.curve.indexOf(mx) && v <= f * mx); return k > 0 ? minutesFromU(k / 63) : undefined; };
    const say = (m: number) => (m < 120 ? `${Math.max(5, Math.round(m / 5) * 5)} min` : `${Math.round(m / 30) / 2} h`);
    const h = at(0.5), n = at(0.1);
    // (phase P2b, critique minor: "half gone on" read as a typo: it has moved on)
    if (h !== undefined && !N.stomachHalfMin) add('gut', h, `half moved on · ${say(h)}`, ['live:gutHalf']);
    if (n !== undefined && (h === undefined || n - h > 30)) add('gut', n, `nearly all moved on · ${say(n)}`, ['live:gut90']);
  }
  return out;
}
/** Phase P2, the comparison: one side of it. Its generic cards become numbered ones within its own budget (each number
 *  in at most PER_NUMBER_MAX visuals: the servings and the answer are said once, the end card's lines once), the
 *  same way a single video's are; and its own numbers for the lulls. */
export class CmpSide {
  private b: Budget; private memo = new Map<string, string>(); readonly lines: Record<string, string[]> = {};
  constructor(readonly c: SpineIn, endLines: string[], reserved: string[] = []) {
    this.b = new Budget(teleNumsOf(c.story.numbers), new Set(reserved));
    for (const l of endLines) this.b.count(this.b.keysOf(l));
  }
  /** a side's card as the comparison says it (numbered where generic, within the budget) */
  card(l: string, min: number): string {
    const k = `${Math.round(min)}|${l}`, hit = this.memo.get(k);
    if (hit !== undefined) return hit;
    let out = l;
    // (a quiet card, one that tells nothing a number would, leaves the side quiet at that moment; phase P2b, M9: so does a
    // driving card, the BAC row and the end frame say the one warning line)
    if (QUIET.test(l.trim()) || DRIVE_WORDS.test(l)) { this.memo.set(k, ''); return ''; }
    if (genericCard(l) && !SAFETY.test(l)) {
      const rule = NUMBERED.find(([re]) => re.test(l.trim())), x: RuleCtx = { s: this.c.story, N: this.c.story.numbers, c: this.c, min };
      // (never a number a gauge beside it shows otherwise: the caffeine left at bedtime, the urine's peak, video-beats numberConflict)
      const cand = rule ? pickCand(rule[1](x).filter((y): y is Cand => !!y).filter(([line, keys]) => okCard(line) && sugarOk(x, line) && !this.lines[line] && !keys.some((kk) => kk === 'caffeineAtBedMg' || kk === 'live:urinePeak' || kk === 'alcoholGoneMin') && keys.every((kk) => this.b.left(kk) >= 1)), l, this.c) : undefined;
      const fb = cand ? null : fallbackCard(x, l, (kk) => this.b.left(kk), (y) => !!this.lines[y]); // (never one this side said)
      const got = cand ?? fb;
      if (got) { this.b.take(got[1]); out = got[0]; this.lines[out] = got[1]; }
      // (a generic card no number of this side can replace leaves the side quiet: the other side's card, or the body,
      // says something; what the alcohol does to you is kept)
      else if (!/attention|reaction|impair|driv|sober|speed it up/i.test(l)) out = '';
    } else {
      const keys = this.b.keysOf(l);
      if (keys.length) { this.b.count(keys); this.lines[l] = keys; }
    }
    this.memo.set(k, out);
    return out;
  }
  chips(): Spine['chips'] { return chipsOf(this.c, this.b); }
  /** one action from this side's cheat sheet (as a single video's), within its budget */
  action(): { line: string; keys: string[]; grade: Level } | null { const a = actionCard(this.c, this.b); if (a) this.b.take(a.keys); return a; }
}
/** Facts for a lull (the wordless whole-body stretch that breaks a long stay on one region, video-plan withSpine): in
 *  place of the v4 "TAKEN UP SO FAR / 28 of 584 kcal" counter, one of the item's own numbers a card has not said,
 *  each on one lull only. */
function chipsOf(c: SpineIn, b: Budget): Spine['chips'] {
  const N = c.story.numbers, out: Spine['chips'] = [];
  // (never a chip whose number the headline says: "13 g" under "250 ml of skim milk: 13 g of natural milk sugar.")
  const head = `${c.hook.line1} ${c.hook.line2}`;
  const add = (title: string, text: string | undefined, keys: string[]) => { if (text && !b.clash(text) && ![c.hook.line1, c.hook.line2, ...b.shownLines].some((h) => !!h && nearSame(text, h)) && keys.every((k) => N[k] && (N[k].value > 0 || k === 'kcal') && b.left(k) >= SPINE.PER_NUMBER_MAX) && !keys.some((k) => ` ${head.replace(/[:(.,?!]/g, ' ')} `.includes(` ${N[k].text} `))) { b.take(keys); out.push({ title, text, keys }); } };
  // (its noun said, and at least 2 % of a day: "0.1 g · 1% of the Daily Value" twice is two cards alike and says little)
  const dv = (k: string, d: string, label: string) => add(label, N[k] && N[d] && N[d].value >= 2 ? `${N[k].text} ${label.toLowerCase()} · ${N[d].text} of the Daily Value` : undefined, [k, d]);
  dv('sodiumMg', 'sodiumDv', 'Sodium'); dv('satFatG', 'satFatDv', 'Saturated fat'); dv('fiberG', 'fiberDv', 'Fiber'); dv('proteinG', 'proteinDv', 'Protein');
  if ((N.sugarG?.value ?? 0) >= 0.5) add('Sugar', N.sugarCubes ? `${N.sugarG.text} of sugar · ≈ ${N.sugarCubes.text}` : `${N.sugarG.text} of sugar`, N.sugarCubes ? ['sugarG', 'sugarCubes'] : ['sugarG']);
  if (!c.alcohol && (N.kcal?.value ?? 0) >= 1) add('Energy', N.kcalPct ? `${N.kcal.text} · ${N.kcalPct.text} of a 2,000 kcal day` : N.kcal.text, N.kcalPct ? ['kcal', 'kcalPct'] : ['kcal']);
  if ((N.carbsG?.value ?? 0) >= 0.5) add('Carbs', `${N.carbsG.text} of carbs`, ['carbsG']);
  if ((N.fatG?.value ?? 0) >= 0.5) add('Fat', `${N.fatG.text} of fat`, ['fatG']);
  if ((N.proteinG?.value ?? 0) >= 0.5 && !out.some((x) => x.keys.includes('proteinG'))) add('Protein', `${N.proteinG.text} of protein`, ['proteinG']);
  if ((N.sodiumMg?.value ?? 0) >= 1 && !out.some((x) => x.keys.includes('sodiumMg'))) add('Sodium', `${N.sodiumMg.text} of sodium`, ['sodiumMg']);
  if (N.energyDensity && !c.alcohol) add('Per 100 g', `${Math.round(N.energyDensity.value * 100)} kcal`, ['energyDensity']);
  if (N.waterMl) add('Water', `${N.waterMl.text} of water`, ['waterMl']);
  if (N.caffeineMg && N.caffeineMg.value >= 10) add('Caffeine', `${N.caffeineMg.text} of caffeine`, ['caffeineMg']);
  if (N.alcoholG) add('Alcohol', N.stdDrinks && N.stdDrinks.value >= 0.5 ? `${N.alcoholG.text} · ${N.stdDrinks.text}` : N.alcoholG.text, N.stdDrinks && N.stdDrinks.value >= 0.5 ? ['alcoholG', 'stdDrinks'] : ['alcoholG']);
  if (N.stomachHalfMin) add('Half out of your stomach', `after about ${N.stomachHalfMin.text}`, ['stomachHalfMin']);
  if (N.tgPeakH) add('Blood fat peak', `about ${N.tgPeakH.text} in`, ['tgPeakH']);
  return out.filter((x) => !complianceHits(`${x.title} ${x.text}`).length);
}
/** The kickers of the spine's own moments. */
export const NUMBER_TITLE = 'The number', ACTION_TITLE = 'Try this', REVEAL_TITLE = 'The answer', GOOD_TITLE = 'Good to know';
/** Phase P2b (critique 2026-12-06, M11): what a plan teaches, counted as video-telemetry honestFacts counts a timeline
 *  (an estimate before it is filmed): each text that brings a number with its unit not said before, or a non-generic
 *  statement not alike to one before, once; plus `fixed` (the reveal, the gauges' kinds, the headline's number). */
export function estimateFacts(texts: readonly string[], fixed: number, skip: readonly string[] = [], known: readonly string[] = []): number {
  const seen = new Set<string>(), words: string[] = [];
  // ("75 minutes" and "75 min", "3 hours" and "3 h" are one number)
  const toks = (t: string) => Array.from(t.replace(/(\d+)\s*h\s+(\d+)\s*min/g, (_a, h: string, m: string) => `${Number(h) * 60 + Number(m)} min`).matchAll(/(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*(\d+(?:[.,]\d+)?))?\s*(kcal|mg|ml|g|%|‰|min(?:utes?)?|h(?:ours?)?|cubes?|teaspoons?|drinks?)(?![a-z])/g))
    .map((m) => `${m[1]}-${m[2] ?? ''}${m[3].replace(/^min.*/, 'min').replace(/^h.*/, 'h').replace(/s$/, '')}`);
  // (the numbers of `known` texts, the headline, are seen before the story starts)
  for (const t of known) for (const k of toks(t)) seen.add(k);
  let n = fixed;
  for (const t of texts) {
    // (a text counted in `fixed`, the reveal's claim, is not counted again)
    if (!t || /^(?:Coming up|Still to come):/i.test(t) || skip.includes(t)) continue;
    const tok = toks(t);
    if (tok.length ? tok.some((k) => !seen.has(k)) : !genericCard(t) && !words.some((w) => nearSame(w, t))) n++;
    for (const k of tok) seen.add(k);
    words.push(t);
  }
  return n;
}
/** Phase P2b (critique 2026-12-06, M11): the least time words are on screen to be read: 0.3 s a word + 0.5 s. */
export const REVEAL_READ = (words: number) => 0.3 * words + 0.5;
/** Phase P2b (M9): any driving wording (the only one a video may show is DRIVE_WARN). */
export const DRIVE_WORDS = DRIVE_ANY; // (story/compliance: the one definition)
const isDrinkSpine = (c: SpineIn) => !/bite/i.test(c.chapters[0]?.title ?? '');
/** Phase P2b (M1): the answer's moment on the story's clock and the number as its option says it ("3 h", "33 mg"). */
export interface AnswerAt { min: number; value: number; unit: string }
export function answerOf(c: SpineIn, g: SpineGuess): AnswerAt | null {
  const N = c.story.numbers, ev = (k: string) => c.story.events.find((e) => e.key === k)?.min;
  const opt = /^\+?(\d+(?:\.\d+)?)\s*(.+)$/.exec(g.options[g.answer]);
  if (!opt) return null;
  const value = Number(opt[1]), unit = opt[2].trim();
  const en = c.built.energy, absorbed90 = (() => { if (!en?.absorbed || !(en.total > 0)) return undefined; for (let m = 5; m <= 1380; m += 5) if (en.absorbed(m) >= 0.9 * en.total) return m; return undefined; })();
  const n = (k: string) => N[k]?.value;
  const byKey: Record<string, number | undefined> = {
    caffeineAtBedMg: ev('bedtime') ?? ev('caffeineAtBed'), alcoholGoneMin: n('alcoholGoneMin'), stomachHalfMin: n('stomachHalfMin'), sugarPct: n('sugarPeakMin'),
    tgPeakH: n('tgPeakH') !== undefined ? n('tgPeakH')! * 60 : undefined, bloodMin: guessNumber(c, 'bloodMin')?.value, caffeineMg: n('caffeinePeakMin'), alcoholG: n('bacPeakMin'),
    sugarG: n('sugarPeakMin') ?? absorbed90, fiberG: ev('fiberColon') ?? absorbed90,
  };
  // (a number that is in the food from the first bite, its kcal or its protein, is all "in you" once the body has taken it
  // up; its reveal waits for the story's last moment before the action, so the guess stays open while the story runs)
  const lastStory = Math.max(0, ...c.chapters.map((x) => x.min).filter((m) => m > 0 && m <= 1200));
  const min = byKey[g.key] ?? Math.min(1380, Math.max(absorbed90 ?? 60, lastStory) + 90); // (after the story's last moment, when the food is in the body: never on the same organ as it)
  if (!(min >= 1 && min <= 1440)) return null;
  return { min: Math.min(1380, min), value, unit };
}
/** Phase P2b (M1): a line that gives the answer away: its number, a range that holds it ("1–4 h" for 3 h, in minutes or
 *  hours), or the words that say it (SPOILS). */
export function spoilsAnswer(l: string, a: { value: number; unit: string }, key: string): boolean {
  return !!SPOILS[key]?.test(l) || holdsAnswer(l, a);
}
const gradeOf = (s: FoodStory, keys: readonly string[]): Level | undefined => {
  const gs = keys.map((k) => s.numbers[k]?.grade).filter((g): g is Level => !!g);
  return gs.length ? (gs.includes('C') ? 'C' : gs.includes('B') ? 'B' : gs[0]) : undefined;
};
