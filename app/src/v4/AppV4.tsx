// Build 0.4 layout: one screen. Left: what is happening now. Centre: the body. Right: your readings.
// Bottom: the 24 h timeline. Evidence and the profile open in side panels on demand.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { RootState } from '@react-three/fiber';
import { flushSync } from 'react-dom';
// three.js / r3f / drei and the scene load lazily (hosted build: a separate chunk), see ./lazy3d
import { advance, Body, CameraRig, CompareScene, ExposeState, Flow, FlowPaths, LiquidRoute, OrbitControls, SafeCanvas, VideoCam } from './lazy3d';
import type { Glow } from '../scene/Body';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { Body2D, type NoGlReason } from './Body2D';
import { ClaimRow } from '../ui/ClaimRow';
import { SOURCES } from '../content/sources';
import { LEVEL_LABEL, type Claim, type Stage } from '../content/types';
import { DEFAULT_PROFILE, formatGlucose, healthyTwin, totalBodyWaterL, type Profile } from '../science/profile';
import { at, type Timeline } from '../science/espressoSim';
import { buildVitals, caffeineLatencyMin, sleepConc, sleepRiskOf, type Vitals } from '../science/daily';
import { sleepAnchors } from '../science/anchors';
import { MAX_MIN, minutesFromU, uFromMinutes } from '../time';
import { Drawer } from './Drawer';
import { CATALOG, type CatalogItem } from './catalog';
import { PRODUCTS, type WhereRow } from './products';
import { partsOf } from './current-parts';
import { BodyStart } from './BodyStart';
import { chapterText } from './stories';
import { useModal, prefersReducedMotion } from './a11y';
import { SEG_LABEL, type SegId, type SegState } from '../scene/segments';
import { presenceAt, presenceGlow, presenceLiquid, presentOrgans } from '../scene/presence';
import type { Bounds } from '../scene/Body';
import { RULES, type Habits } from './healthBars';
import { bodyStatus } from './status';
import { StatusLights, StatusStrips } from './StatusBar';
import type { NarrIn } from './video-narration';
import type { FactIn } from './video-facts';
import type { CmpOverlay, CmpSide, Format, Overlay } from './share';
import type { Plan, VFrame } from './video-plan';
import type { Hook, HookIn } from './video-hook';
import type { Captions, Platform } from './video-caption';
import type { CapLine } from './video-captions';
import { captionOf } from './caption-text'; // (the calm bar needs it on the first screen)
// Audit C3 (2026-11-12): the video engine (video-kit.ts) is its own chunk, loaded when the page is idle or when Share
// is tapped (loadVideoKit below), not in the first download. These bindings keep their old names, so the code below
// reads as before; whatever renders before the kit is there checks `kitReady` first.
type VideoKit = typeof import('./video-kit');
let narrationFor!: VideoKit['narrationFor'], arcFor!: VideoKit['arcFor'], compareDiffs!: VideoKit['compareDiffs'], compareExtras!: VideoKit['compareExtras'], compareFacts!: VideoKit['compareFacts'], factInOf!: VideoKit['factInOf'], factLines!: VideoKit['factLines'];
let canEncode!: VideoKit['canEncode'], composeCmpFrame!: VideoKit['composeCmpFrame'], composeCover!: VideoKit['composeCover'], composeFrame!: VideoKit['composeFrame'], recordCompare!: VideoKit['recordCompare'], stampFor!: VideoKit['stampFor'], record!: VideoKit['record'], recordFrames!: VideoKit['recordFrames'], saveFile!: VideoKit['saveFile'], SIZE!: VideoKit['SIZE'], VIDEO_COPY!: VideoKit['VIDEO_COPY'], videoSupportHere!: VideoKit['videoSupportHere'];
// (phase 4e: the single video is planned with singlePlan, the same call as the audit)
let cafGuessRevealT!: VideoKit['cafGuessRevealT'], endCardOf!: VideoKit['endCardOf'], bacPeakText!: VideoKit['bacPeakText'], beatCtx!: VideoKit['beatCtx'], CMP_SHORT!: VideoKit['CMP_SHORT'], CMP_STOPS!: VideoKit['CMP_STOPS'], cmpName!: VideoKit['cmpName'], applyHook!: VideoKit['applyHook'], climaxFx!: VideoKit['climaxFx'], servingAmount!: VideoKit['servingAmount'], comparePlan!: VideoKit['comparePlan'], decafOf!: VideoKit['decafOf'], gaugesAt!: VideoKit['gaugesAt'], payoffMinOf!: VideoKit['payoffMinOf'], plainLatin!: VideoKit['plainLatin'], shortName!: VideoKit['shortName'], singlePlan!: VideoKit['singlePlan'], singleStops!: VideoKit['singleStops'], surgeOf!: VideoKit['surgeOf'], surpriseOf!: VideoKit['surpriseOf'];
let compareHookB!: VideoKit['compareHookB'], hookB!: VideoKit['hookB'], hookFor!: VideoKit['hookFor'], hookForCompare!: VideoKit['hookForCompare'], seedOf!: VideoKit['seedOf'];
let captionFlags!: VideoKit['captionFlags'], captionsFor!: VideoKit['captionsFor'], PLATFORM_CUT!: VideoKit['PLATFORM_CUT'], PLATFORM_LABEL!: VideoKit['PLATFORM_LABEL'], PLATFORM_LENGTH!: VideoKit['PLATFORM_LENGTH'], PLATFORMS!: VideoKit['PLATFORMS'];
let ORGAN_AT!: VideoKit['ORGAN_AT'], project!: VideoKit['project'], SIDE_X!: VideoKit['SIDE_X'], splitPose!: VideoKit['splitPose'];
let quietFrame!: VideoKit['quietFrame'], camSeedOf!: VideoKit['camSeedOf'], beatChapter!: VideoKit['beatChapter'], beatOrgans!: VideoKit['beatOrgans'], camPlanOf!: VideoKit['camPlanOf'], camStyle!: VideoKit['camStyle'], classOf!: VideoKit['classOf'], shotOf!: VideoKit['shotOf'], splitShot!: VideoKit['splitShot'], splitPlanOf!: VideoKit['splitPlanOf'];
let bodyGlowAt!: VideoKit['bodyGlowAt'], cardNamed!: VideoKit['cardNamed'], riseOf!: VideoKit['riseOf'], inText!: VideoKit['inText'], isLightDrink!: VideoKit['isLightDrink'], paletteAt!: VideoKit['paletteAt'], plainNote!: VideoKit['plainNote'], plainSugar!: VideoKit['plainSugar'], SEG_FOCUS_V!: VideoKit['SEG_FOCUS_V'], whereCard!: VideoKit['whereCard'];
let drawMomentCard!: VideoKit['drawMomentCard'], srtOf!: VideoKit['srtOf'], questionImpactS!: VideoKit['questionImpactS'];
// (phase 4h: the video's timeline, recorded only for the QA render harness, #render=; and the serving card)
let spineFor!: VideoKit['spineFor'], spineStops!: VideoKit['spineStops'], filmSingle!: VideoKit['filmSingle'], worthyCut!: VideoKit['worthyCut']; // (phase P2b: "not video-worthy")
let teleScene!: VideoKit['teleScene'], teleStart!: VideoKit['teleStart'], teleStop!: VideoKit['teleStop'], sceneOf!: VideoKit['sceneOf'], servingCard!: VideoKit['servingCard'];
let SPLIT_OPENING!: Shot; // (needs splitPose: set when the kit arrives)
let kitP: Promise<void> | null = null;
/** Loads the video engine once (later calls share the same promise; a failed load is tried again next time). */
const loadVideoKit = (): Promise<void> => (kitP ??= import('./video-kit').then((k) => {
  ({ narrationFor, arcFor, compareDiffs, compareExtras, compareFacts, factInOf, factLines, canEncode, composeCmpFrame, composeCover, composeFrame, recordCompare, stampFor, record, recordFrames, saveFile, SIZE, VIDEO_COPY, videoSupportHere,
    endCardOf, bacPeakText, beatCtx, CMP_SHORT, CMP_STOPS, cmpName, applyHook, climaxFx, servingAmount, comparePlan, decafOf, gaugesAt, cafGuessRevealT, payoffMinOf, plainLatin, shortName, singlePlan, singleStops, surgeOf, surpriseOf,
    compareHookB, hookB, hookFor, hookForCompare, seedOf, captionFlags, captionsFor, PLATFORM_CUT, PLATFORM_LABEL, PLATFORM_LENGTH, PLATFORMS, ORGAN_AT, project, SIDE_X, splitPose, quietFrame, camSeedOf, beatChapter, beatOrgans, camPlanOf, camStyle, classOf, shotOf, splitShot, splitPlanOf,
    bodyGlowAt, cardNamed, riseOf, inText, isLightDrink, paletteAt, plainNote, plainSugar, SEG_FOCUS_V, whereCard, drawMomentCard, srtOf, teleScene, teleStart, teleStop, sceneOf, servingCard, questionImpactS, spineFor, spineStops, filmSingle, worthyCut } = k);
  SPLIT_OPENING = { focus: [], zoom: 'wide', pose: splitPose(1.62) };
}, (e) => { kitP = null; throw e; }));
const NO_HOOK: Hook = { line1: '', line2: '' };
/** Round 11 (research R2, R5): the two hooks of a video; which formula comes first rotates per food (its seed). */
const hookPairOf = (h: HookIn, seed: number) => { const a = hookFor(h), b = hookB(h, a); return seed % 2 ? [b, a] : [a, b]; };
import type { Guess } from './video-guess';
import type { Cut, PlanFx } from './video-plan';
type V5 = ReturnType<VideoKit['spineFor']>;
// 2026-10-23 body-first video: the camera's shots, organ glow and the gauges pinned to the body
import type { Shot, V3 } from './video-cam';
import type { BuiltLike } from './video-body';
import type { ShotCue } from './VideoCam';
import type { CmpCams } from './CompareVideo';
import type { PinnedGauge } from './share';
import { verdict, worstMoment } from './status';

const ICON_OF = { energy: '⚡', heart: '❤', water: '💧', brain: '🧠' } as const;
const SHORT_OF = { energy: 'Blood sugar', heart: 'Heart', water: 'Water', brain: 'Brain' } as const; // fits the video chips; never "Sugar" alone (status.ts SHORT_LABEL)
import { cityLabel, climateNow, findCity } from './climate/cities';
import { simulateHydration } from '../science/hydration';
import { SUPPORT } from './support';
// (phase P5: You Draw It replaced the Tour as the onboarding; Tour.tsx stays on disk)
import { CalmBar } from './CalmBar';
import { Answers, mealLinesFor, quickAnswers } from './Answers';
import { personalNotes } from '../science/personal';
import { Disclaimer, HowWeKnow } from './HowWeKnow';
import { bacRangeText, glucoseRangeTextIn } from '../science/ranges';
import { Compare, EveryDay, Passport, Pro, StoryCard, StoryPanel, VideoFallback, YourBody } from './lazyUi'; // loaded on first use (phase P3: StoryPanel and Passport too, out of the first download)
import { CurveTable, EventPins, Explore, YouDrawIt } from './lazyUi'; // phase P5: the explorables, each its own chunk
import { isTouch } from './perf/device';
import { analyze, sugarDeltaText, sugarPeakText, verdictOf, type Analysis } from './analyze';
import { SwapCard, useSwap } from './Swap';
import { formatTime, isCuratedServing, linkFor, mealText, own, PORTIONS, resolveLink, writeLink } from './deeplink';
import { MealBar } from './MealBar';
import type { Moment } from './MomentShare';
import { MomentShare } from './lazyUi'; // (audit C3: it saves through share.ts, so it waits for the video kit too)


import { SmartSearch } from './SmartSearch';
import { isPlain, leftOutNote, macros, parseMeal, readPace, servingPart, sizesOf, suggest, type Food, type Part } from './food/parse';
import { amountPhrase, capFirst, partsPhrase } from './food/naming';
import { canPace, paceLabel, paceMatters, setFood } from './food/meal';
import { makeFoodProduct } from './food/foodProduct';
import { CANCELLED, etaSeconds, etaText, perfTime } from './video-perf';
import { afterText, VideoSteps, type VideoPreview } from './VideoSteps';

// Water each drink brings (ml): espresso 30 ml shot, cola 330 ml can (≈ 89% water), water 250 ml glass.
const WATER_ML: Record<string, number> = { espresso: 29, cola: 295, water: 250 };
const PROFILE_KEY = 'i24-profile';
// UX calm 2026-10-19: the first visit no longer starts with two full screens (about you, then choose). The body is
// visible at once with one question under it; "about you" became a small "Personalize" prompt a few seconds into the
// first simulation (and a link in the start sheet). Set to true to bring back the old two-step start screens.
const LEGACY_START = false;
const PERSONAL_KEY = 'i24-personalized'; // '1' once the person personalized or said "not now"
const FLOW_KEY = 'i24-start-v2'; // '1' once this browser ran the calm first screen (2026-10-19+): see `personalized`
const NUDGE_AFTER_MS = 9000;
const START_TILES = [
  { q: 'cola', name: 'Cola', sub: '330 ml can', color: '#2a120a' },
  { q: 'espresso', name: 'Espresso', sub: '1 shot', color: '#2b1608' },
  { q: 'beer', name: 'Beer', sub: '0.5 l', color: '#e5a823' },
  { q: 'pizza', name: 'Pizza', sub: '1 slice', color: '#e8b04a', solid: true },
  { q: '1 banana', name: 'Banana', sub: '1 medium', color: '#f1de8c', solid: true },
  { q: 'water', name: 'Water', sub: '250 ml glass', color: '#cfe8ff' },
  { q: '1 apple', name: 'Apple', sub: '1 medium', color: '#c8e06a', solid: true },
  { q: 'glass of milk', name: 'Milk', sub: '250 ml glass', color: '#f4f1ea' },
];
// (round 9: CMP_STOPS / CMP_SHORT moved to video-story.ts)
const T50_OF: Record<string, number> = { espresso: 13, cola: 32, water: 13 }; // gastric half-times of the curated models
// Database foods that match a health-bar item (healthBars.ts ITEM_FX)
const HABIT_OF: Record<string, string> = { banana: 'banana', 'bread-white': 'bread', pizza: 'pizza', 'orange-juice': 'juice', 'green-tea': 'tea', beer: 'beer', 'red-wine': 'wine', 'white-wine': 'wine', 'chocolate-milk-bar': 'chocolate' };
// Default servings of these have their own, more detailed models (level A/B) instead of the generic one
const CURATED = new Set(['espresso', 'cola', 'water']);
// 2026-10-18: links are written by deeplink.linkFor (exact text, or v/add/on for another kind); the old text form was:
// const canonical = (parts: Part[]) => parts.map((p) => `${Math.round(p.grams)} g ${p.food.name.replace(/\s*\(.*\)$/, '')}`).join(' + ');

const PLAY_SECONDS = 45;
const REC_SECONDS = 15; // length of the shared video's 24 h run
// The log timeline returns values like 89.99999 for 90 min; nudge by 1e-6 so floors land on the right minute.
const whole = (min: number) => Math.floor(min + 1e-6);
const hhmm = (min: number) => `${String(Math.floor(whole(min) / 60) % 24).padStart(2, '0')}:${String(whole(min) % 60).padStart(2, '0')}`;
const sinceText = (m: number, name: string) => {
  const r = whole(m); // same rounding as the clock, so both always agree
  if (r < 1) return 'Just now';
  if (r < 60) return `${r} min after your ${name}`;
  const h = Math.floor(r / 60), mm = r % 60;
  return `${h} h${mm ? ` ${mm} min` : ''} after your ${name}`;
};

// Deep link for every moment (deeplink.ts): #q=<food>&n=<½·1·2·3>&t=<45m>&view=<full|detailed>&vs=<partner>,
// plus older keys (#p=<product>, #t=<minutes>, #compare=, organ, dose, city). A given t opens paused at that minute.
// Any link must open something sensible: unknown foods/partners are reported (LINK_MISS / VS_MISS), never a crash.
const HASH = (() => { try { return new URLSearchParams(window.location.hash.slice(1)); } catch { return new URLSearchParams(); } })();
const RESOLVED = resolveLink(window.location.hash, (id) => !!own(PRODUCTS, id));
const LINK = RESOLVED.link;
const HASH_T = LINK.t;
const HASH_DOSE = Math.max(20, Math.min(330, Number(HASH.get('dose')) || 63));
// a named size ("0.3 l", "Whole") reads as itself; other multiples as "2 × 1 slice"
const scaleParts = (base: Part[], f: number) => (f === 1 ? base : base.map((p) => {
  const z = base.length === 1 ? sizesOf(p.food)?.find((x) => Math.abs(x.mult - f) < 1e-6) : undefined;
  const label = z ? (/\b(ml|l|dl|cl)$/.test(z.label) ? z.label : `${z.label} · ${Math.round(p.grams * f)} g`) : `${f === 0.5 ? '½ ×' : `${f} ×`} ${p.amountLabel}`;
  return { ...p, grams: p.grams * f, amountLabel: label };
}));
const LINK_MULT = RESOLVED.mult; // n, or the named size (#s=whole)
// curated products (#q=cola) reopen in their own detailed model, like picking them in the app
const LINK_BASE: Part[] = RESOLVED.base;
const LINK_MISS = RESOLVED.miss; // "#q=zzzz": we say we don't have it and open the search, instead of showing espresso
const LINK_FOOD = LINK_BASE.length > 0 || !!(LINK.p && own(PRODUCTS, LINK.p)); // the link names a food: open it, skip the start screen
const HASH_Q = LINK_BASE.length && !(LINK_MULT === 1 && isCuratedServing(LINK_BASE)) ? scaleParts(LINK_BASE, LINK_MULT) : [];
// A link whose text carries its own amount ("#q=2 piva kroz 3 sata", "#q=3 beers"): "How much?" counts from ONE serving,
// as after a pick in the search (pickFood), so the sizes mean what they say and the amount shows (QA 2026-10-19).
const LINK_SOLO = LINK_BASE.length === 1 && LINK_MULT === 1 ? LINK_BASE[0] : null;
const LINK_TYPED = LINK_SOLO ? Math.round((LINK_SOLO.grams / LINK_SOLO.food.serving.grams) * 1e4) / 1e4 : 1;
const LINK_TYPED_ON = LINK_SOLO !== null && Number.isFinite(LINK_TYPED) && LINK_TYPED > 0 && Math.abs(LINK_TYPED - 1) > 1e-3;
const HASH_P = HASH_Q.length ? 'food' : LINK_BASE.length && isCuratedServing(LINK_BASE) ? LINK_BASE[0].food.id : own(PRODUCTS, LINK.p) ? LINK.p! : 'espresso';
const HASH_ORGAN = (() => { const o = HASH.get('organ'); return o && /^[a-z_]{2,24}$/.test(o) ? o : null; })();

interface Evidence { title: string; claims: string[] }

/** Latest clock time (5-min steps, from 06:00) to have this caffeine and still fall asleep on time; null if none needed. */
function latestForSleep(sim: Timeline, p: Profile): number | null {
  if (sim.doseMg < 10) return null;
  const anchors = sleepAnchors();
  let best: number | null = null;
  // "best" = below the cautious level of the meta-analysis (VS1), not merely below a 5-min delay: the same scale as
  // the sleep answer, so "Any time today" never sits next to "sensitive people may sleep less"
  for (let t = 6 * 60; t < p.bedtimeMin; t += 5) {
    const toBed = p.bedtimeMin - t;
    const c = sleepConc(sim.conc, toBed);
    if (sleepRiskOf(caffeineLatencyMin(c, anchors), c, anchors) !== 'none') break; // later is never better
    best = t;
  }
  return best;
}

// Organs each part of the liquid route runs through (stay bright in focus mode), and where the camera looks.
const SEG_ORGANS: Record<SegId, string[]> = {
  swallow: ['tongue', 'esophagus'], stomach: ['stomach'], duodenum: ['duodenum', 'pancreas', 'gallbladder'], small: ['jejunum', 'ileum'],
  portal: ['portal_vein', 'liver'], blood: ['heart', 'aorta', 'vena_cava'], kidney: ['kidney_l', 'kidney_r'], bladder: ['bladder'],
  colon: ['cecum', 'colon_asc', 'colon_trans', 'colon_desc', 'rectum'],
};
const SEG_FOCUS: Record<SegId, string> = {
  swallow: 'esophagus', stomach: 'stomach', duodenum: 'duodenum', small: 'jejunum', portal: 'liver', blood: 'heart', kidney: 'kidney_l', bladder: 'bladder', colon: 'colon_trans',
};

// With the liquid route drawn, organs the route runs through get only a faint wash of the drink's colour,
// so the stream itself shows where the liquid is; containers (stomach, bladder) keep their fill level.
const TUBES = new Set(['tongue', 'esophagus', 'duodenum', 'jejunum', 'ileum', 'portal_vein', 'heart', 'aorta', 'vena_cava', 'cecum', 'colon_asc', 'colon_trans', 'colon_desc', 'rectum', 'kidney_l', 'kidney_r']);
function softenTubes(l: Record<string, { fill?: number; tint?: number }>, on: boolean) {
  if (!on) return l;
  const out: Record<string, { fill?: number; tint?: number }> = {};
  for (const [k, v] of Object.entries(l)) out[k] = TUBES.has(k) ? { ...v, tint: Math.min(0.18, (v.tint ?? 0) * 0.25) } : v;
  return out;
}

// ---- body-first video (2026-10-23): what the video camera films and what is pinned to the body ----
// (round 9: shortName and beatCtx moved to video-story.ts, so tests build the same video for every food)
// (phase 4, 2026-11-13: shotOf moved to video-cam.ts, with the organ the card names, the class's camera style and an
// orientation shot; the tests film every video with it)
const OPENING: Shot = { focus: [], zoom: 'wide' }; // the first frame: the whole body
// (phase 4: splitShot moved to video-cam.ts; it pans down when a card is about a low organ)
// (audit C3: SPLIT_OPENING is set when the video kit loads, see loadVideoKit)
// (round 9: gaugesAt moved to video-story.ts)
/** A pixel of a canvas of cw×ch drawn cover-cropped into a fw×fh frame (share.ts drawCover). */
function coverMap(p: { x: number; y: number } | null, cw: number, ch: number, fw: number, fh: number) {
  if (!p || !cw || !ch) return null;
  const s = Math.max(fw / cw, fh / ch);
  return { x: (p.x - (cw - fw / s) / 2) * s, y: (p.y - (ch - fh / s) / 2) * s };
}
type CamLike = { matrixWorldInverse: { elements: ArrayLike<number> }; projectionMatrix: { elements: ArrayLike<number> }; updateMatrixWorld: () => void };
/** Organ centre (shifted by dx, for the comparison's bodies) in pixels of a w×h viewport. */
const pinTo = (organ: string, cam: CamLike, w: number, h: number, dx = 0) => {
  const p = ORGAN_AT[organ];
  if (!p) return null;
  const q: V3 = [p[0] + dx, p[1], p[2]];
  return project(q, cam.matrixWorldInverse.elements, cam.projectionMatrix.elements, w, h);
};
// (round 9: peakOf and cmpName moved to video-story.ts)
/** Fizzy drinks get the can opening and the fizz in the sound (cosmetic only). */
const isFizzy = (name: string) => /\b(cola|beer|lager|soda|sparkling|tonic|energy drink|cider|prosecco|champagne|radler)\b/i.test(name);
// (the comparison race moved to video-guess.ts, round 4)
/** Round 4 body life: a fizzy drink still in the stomach (0..1), beer foam in the first minutes, and the level of the
 *  main substance in the blood now against its peak of the day (0..1, from the main gauge's own curve). */
function lifeOf(name: string, b: BuiltLike, m: number, gauges: PinnedGauge[]) {
  const mi = Math.max(0, Math.min(1440, m)), fizzy = isFizzy(name);
  const st = b.route?.segs(mi).stomach?.frac ?? 0;
  const main = gauges.find((g) => g.curve);
  let flow = 0;
  if (main?.curve) { const mx = Math.max(...main.curve), k = Math.round((main.u ?? 0) * (main.curve.length - 1)); flow = mx > 0 ? Math.max(0, main.curve[k] / mx) : 0; }
  return { fizz: fizzy ? Math.min(1, st * 1.4) : 0, foam: /\b(beer|lager|radler)\b/i.test(name) && mi < 4, flow };
}

const voiceCachedHere = () => { try { return localStorage.getItem('i24-voice-ready') === '1'; } catch { return false; } };
/** Resolves once the 3D canvas has the video's size (or after 3 s: the frame is then cover-cropped as before). */
const canvasSized = (W: number, H: number) => new Promise<void>((res) => {
  const t0 = performance.now();
  const chk = () => {
    const c = document.querySelector<HTMLCanvasElement>('.stage canvas');
    if ((c && c.width === W && c.height === H) || performance.now() - t0 > 3000) res(); else setTimeout(chk, 30);
  };
  chk();
});

export default function AppV4() {
  const [u, setU] = useState(HASH_T === null ? 0 : uFromMinutes(HASH_T));
  const [playing, setPlaying] = useState(HASH_T === null && LINK_FOOD && !prefersReducedMotion()); // a link with a minute opens paused there; reduced motion: no autoplay, Play starts it
  // false = show the "what did you have?" start screen (also when the link names a food we don't have)
  const [started, setStarted] = useState(!LINK_MISS && (HASH_T !== null || LINK_FOOD));
  const [missText, setMissText] = useState<string | null>(LINK_MISS ?? null);
  // a short note at the top when a link asked for something we could not open (e.g. an unknown comparison partner)
  const [linkNote, setLinkNote] = useState<string | null>(RESOLVED.vsMiss ? `We don’t have “${RESOLVED.vsMiss.slice(0, 40)}” yet, so there’s nothing to compare it with. Showing the first food on its own.` : null);
  useEffect(() => { if (!linkNote) return; const id = setTimeout(() => setLinkNote(null), 9000); return () => clearTimeout(id); }, [linkNote]);
  const [notice, setNotice] = useState<CatalogItem | null>(null);
  // typed words we left out or did not count ("with lemon", "šlag"): said out loud until the next pick (QA 2026-10-23)
  const [leftNote, setLeftNote] = useState<string | null>(() => (LINK.q && LINK_BASE.length ? leftOutNote(LINK.q) : null));
  const [dose, setDose] = useState(HASH_DOSE);
  const [profile, setProfile] = useState<Profile>(() => {
    // daily use: your body and city are remembered in this browser; the meal time defaults to right now
    let base = DEFAULT_PROFILE;
    try { const raw = localStorage.getItem(PROFILE_KEY); if (raw) base = { ...DEFAULT_PROFILE, ...JSON.parse(raw) }; } catch { /* storage blocked */ }
    // (phase 4l, QA only: the render harness may set the first sip's time of day, #render=…&at=22:45, so a sample is
    // made at the time it is about, whatever the clock of the machine that renders it says)
    const qaAt = HASH.get('render') ? /^(\d{1,2}):(\d{2})$/.exec(HASH.get('at') ?? '') : null;
    if (qaAt && Number(qaAt[1]) < 24 && Number(qaAt[2]) < 60) base = { ...base, drinkAtMin: Number(qaAt[1]) * 60 + Number(qaAt[2]) };
    else if (HASH_T === null) { const d = new Date(); base = { ...base, drinkAtMin: Math.floor((d.getHours() * 60 + d.getMinutes()) / 5) * 5 }; }
    const c = HASH.get('city') ? findCity(HASH.get('city')!) : undefined;
    return c ? { ...base, city: cityLabel(c) } : base;
  });
  useEffect(() => { try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch { /* fine */ } }, [profile]);
  const [selected, setSelected] = useState<string | null>(HASH_ORGAN);
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [panel, setPanel] = useState<'body' | 'you' | 'about' | 'every' | 'rules' | 'colours' | 'support' | 'pro' | 'method' | 'explore' | null>(
    LINK.w !== undefined && LINK_FOOD ? 'explore' : (['body', 'about', 'every', 'rules', 'colours', 'support', 'pro'] as const).find((x) => x === HASH.get('panel')) ?? null);
  // phase P5: You Draw It (the onboarding, once, on the first food with a curve to guess; #g=… opens a guess revealed)
  // and the what-if state of "Try it yourself" (#w=…); both go into the link while they are open
  const [ydi, setYdi] = useState<{ shared?: string; onboard?: boolean } | null>(() => (LINK.g && LINK_FOOD ? { shared: LINK.g } : null));
  const [ydiCode, setYdiCode] = useState<string | null>(null);
  const [whatIf, setWhatIf] = useState<string>(LINK.w ?? '');
  const [sceneError, setSceneError] = useState<unknown>(null);
  const [touched, setTouched] = useState(false);
  const [productId, setProductId] = useState(HASH_P);
  const [mode, setMode] = useState<'simple' | 'detailed'>(HASH.get('view') === 'detailed' ? 'detailed' : 'simple');
  const [bodyAsked, setBodyAsked] = useState(() => { if (!LEGACY_START || LINK_MISS || HASH_T !== null || LINK_FOOD) return true; try { return !!localStorage.getItem(PROFILE_KEY); } catch { return false; } });
  // "Personalize": offered once, unobtrusively, a few seconds into the first simulation (never a blocking screen)
  // Polish 2026-10-20: a returning visitor whose profile was saved before this prompt existed (the old step 1, "Tell
  // us about you") already answered it: no prompt. FLOW_KEY marks browsers that have run the new flow, so a profile
  // saved by the new flow itself (it saves the typical body on the first visit) does not count as an answer.
  const [personalized, setPersonalized] = useState(() => {
    try {
      if (localStorage.getItem(PERSONAL_KEY) === '1') return true;
      const legacy = !!localStorage.getItem(PROFILE_KEY) && !localStorage.getItem(FLOW_KEY);
      localStorage.setItem(FLOW_KEY, '1');
      if (legacy) localStorage.setItem(PERSONAL_KEY, '1');
      return legacy;
    } catch { return false; }
  });
  const markPersonal = useCallback(() => { setPersonalized(true); try { localStorage.setItem(PERSONAL_KEY, '1'); } catch { /* storage blocked */ } }, []);
  const [nudge, setNudge] = useState(false);
  const [habits, setHabits] = useState<Habits>({});
  const [foodParts, setFoodParts] = useState<Part[]>(HASH_Q);
  // "Over how long?" (PACING, 2026-10-19): minutes the servings are spread over; 0 = all at once (every older link).
  // Only for two or more servings (or a meal with two or more drinks); a new food starts at all at once again.
  const [over, setOver] = useState(LINK.over ?? 0);
  const [paceTouched, setPaceTouched] = useState(LINK.over !== undefined); // highlighted until picked (several drinks)
  const paceable = productId === 'food' && canPace(foodParts);
  const overEff = paceable ? over : 0;
  const def = useMemo(() => (productId === 'food' && foodParts.length ? makeFoodProduct(foodParts, 'food', overEff) : own(PRODUCTS, productId) ?? PRODUCTS.espresso), [productId, foodParts, overEff]);
  const habitId = productId === 'food' ? (foodParts.length === 1 ? HABIT_OF[foodParts[0].food.id] ?? 'food' : 'food') : productId;
  const PRODUCT = def.content;
  const lower = PRODUCT.name.toLowerCase();

  const [wholeBody, setWholeBody] = useState(false);
  const [ansOpen, setAnsOpen] = useState(false); // quick-answers bottom sheet (phones, tablets)
  const [menuOpen, setMenuOpen] = useState(false); // header "⋯" menu (phones)
  const [videoOpen, setVideoOpen] = useState(false); // "Make a video" part of the share dialog
  // The 3D body is the heaviest thing on the page (model decode, shaders). Behind the opaque start screen nobody
  // sees it, so it mounts once the browser is idle (or at once when a link opens a food) and does not animate
  // until something is chosen: the start screen stays smooth on slow phones.
  const [show3d, setShow3d] = useState(() => !LINK_MISS && (HASH_T !== null || LINK_FOOD));
  useEffect(() => {
    if (show3d) return;
    if (started) { setShow3d(true); return; }
    // step 1 (about you) takes a while to fill in: wait a little; step 2 (choose a food): as soon as the browser is idle
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    let idle = 0;
    const go = () => { if (w.requestIdleCallback) idle = w.requestIdleCallback(() => setShow3d(true), { timeout: 2000 }); else setShow3d(true); };
    const id = setTimeout(go, LEGACY_START && !bodyAsked ? 2500 : 0); // the body is visible on the first screen now
    return () => { clearTimeout(id); if (idle) w.cancelIdleCallback?.(idle); };
  }, [show3d, started, bodyAsked]);
  // Calm = the default for everyone: body, one sentence, play. 'Full' adds the lights, the trip and the steps.
  const [calm, setCalm] = useState(HASH.get('view') !== 'full');
  const calmNow = mode === 'simple' && calm;
  // the "Personalize" prompt: a few seconds after the first simulation starts; gone for good once used or dismissed
  useEffect(() => {
    if (!started || personalized || nudge) return;
    const id = setTimeout(() => setNudge(true), NUDGE_AFTER_MS);
    return () => clearTimeout(id);
  }, [started, personalized, nudge]);
  useEffect(() => { if (panel === 'body') markPersonal(); }, [panel, markPersonal]); // found "Your body" on their own
  const [share, setShare] = useState<{ state: 'choose' | 'rec' | 'ready' | 'error' | 'nosupport'; format?: Format; url?: string; blob?: Blob; ext?: string; msg?: string; caption?: string; pin?: string; captions?: Captions; srt?: string } | null>(null);
  // audit C3: the video engine arrives after the first screen (loadVideoKit); until then nothing video-only renders
  const [kitReady, setKitReady] = useState(false);
  useEffect(() => {
    let on = true;
    const go = () => { loadVideoKit().then(() => { if (on) setKitReady(true); }, () => { /* tried again when Share is tapped */ }); };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(go, { timeout: 5000 }); else setTimeout(go, 2500);
    return () => { on = false; };
  }, []);
  const [handle, setHandle] = useState(() => { try { return localStorage.getItem('i24-handle') || '@inside24h'; } catch { return '@inside24h'; } });
  const recRef = useRef(false);
  const r3f = useRef<RootState | null>(null);
  const [recPct, setRecPct] = useState(0);
  // phase 2A (audit C6): Cancel, the ETA (from the first frame's time), and the 3-step video dialog (1 choose, 2 preview)
  const recAbort = useRef<AbortController>(new AbortController());
  const recT0 = useRef<{ t: number; f: number } | null>(null);
  const recTick = (f: number) => { if (recT0.current === null) recT0.current = { t: performance.now(), f }; setRecPct(f); };
  const [vStep, setVStep] = useState<1 | 2>(1);
  const [vFormat, setVFormat] = useState<Format>('reel');
  const [vPreview, setVPreview] = useState<VideoPreview | null>(null);
  const uRef = useRef(u); uRef.current = u;

  // a pasted deep link (#q=…, #p=…) opens that scenario
  useEffect(() => {
    const onHash = () => window.location.reload();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // playback
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      setU((v) => Math.min(1, v + dt / (recRef.current ? REC_SECONDS : PLAY_SECONDS)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  useEffect(() => { if (u >= 1) setPlaying(false); }, [u]);

  const minute = minutesFromU(u);
  const built = useMemo(() => def.build(profile, dose), [def, profile, dose]);
  const twinBuilt = useMemo(() => def.build(healthyTwin(profile), dose), [def, profile, dose]);
  const you = built.caffeine;
  const vYou = useMemo(() => buildVitals(profile, built.caffeine, sleepAnchors(), true, built.effects), [profile, built]);
  const vTwin = useMemo(() => buildVitals(healthyTwin(profile), twinBuilt.caffeine, sleepAnchors(), true, twinBuilt.effects), [profile, twinBuilt]);
  const city = useMemo(() => findCity(profile.city), [profile.city]);
  const weather = useMemo(() => (city ? climateNow(city) : null), [city]);
  const hyd = useMemo(() => {
    if (!city || !weather) return undefined;
    const ml = built.waterMl ?? WATER_ML[productId] ?? 0;
    const h = simulateHydration(profile, weather, ml, built.t50 ?? T50_OF[productId] ?? 13, vYou.asleep, !!profile.airCon);
    return { ...h, city: cityLabel(city) };
  }, [city, weather, built, productId, profile, vYou]);
  const systems = useMemo(() => bodyStatus(built.caffeine, vYou, built.waterMl ?? WATER_ML[productId] ?? 0, built.bac, hyd,
    productId === 'food' && (() => { const m = macros(foodParts); return m.gl === null && m.availCarbs >= 3; })()), [built, vYou, productId, hyd, foodParts]);
  const answers = useMemo(() => {
    const m = productId === 'food' ? macros(foodParts) : null;
    const unknownSugar = !!m && m.gl === null && m.availCarbs >= 3;
    const g = built.effects.glucoseMgDl ?? (unknownSugar ? undefined : new Float64Array(1441));
    return quickAnswers({ systems, drinkAt: profile.drinkAtMin, bedtimeMin: profile.bedtimeMin, weightKg: profile.weightKg, kcal: built.energy.total,
      glucoseDeltaMgDl: unknownSugar ? undefined : g, extraSleepMin: vYou.extraLatencyMin, caffeineAtBedMg: vYou.mgAtBed, caffeineDoseMg: built.caffeine.doseMg, sleepRisk: vYou.sleepRisk, bac: built.bac, alcoholG: built.alcoholG, alcoholFed: built.alcoholFed, wakeMin: profile.wakeMin, waterMl: built.waterMl ?? WATER_ML[productId] ?? 0,
      latestForSleep: latestForSleep(built.caffeine, profile), personal: personalNotes(profile, built.caffeine.halfLifeH),
      mealLines: productId === 'food' ? mealLinesFor(foodParts, profile, overEff) : undefined, glucoseUnit: profile.glucoseUnit,
      pace: built.pace, canPace: paceable });
  }, [systems, profile, built, vYou, productId, foodParts, overEff, paceable]);
  // the current item as database parts (curated products too), its sugar peak, and a checked better swap
  const currentParts = useMemo(() => partsOf(productId, foodParts), [productId, foodParts]);
  const peakNow = useMemo(() => {
    const m = productId === 'food' ? macros(foodParts) : null;
    if (m && m.gl === null && m.availCarbs >= 3) return null;
    const g = built.effects.glucoseMgDl;
    return g ? Math.max(0, ...Array.from(g.subarray(0, 600))) / 18.016 : 0;
  }, [built, productId, foodParts]);
  const swap = useSwap(currentParts, profile, peakNow);
  // portion: ½ · 1 · 2 · 3 of what was chosen (scales the parts; 1 returns to the original, incl. curated models)
  const [portion, setPortion] = useState(LINK_TYPED_ON ? LINK_TYPED : LINK_BASE.length ? LINK_MULT : 1);
  const [portionBase, setPortionBase] = useState<Part[] | null>(LINK_TYPED_ON && LINK_SOLO ? [servingPart(LINK_SOLO.food, 1)] : LINK_BASE.length && LINK_MULT !== 1 ? LINK_BASE : null);
  const applyPortion = (f: number) => {
    const base = portionBase ?? currentParts;
    setPortionBase(base); setPortion(f);
    const one = base.length === 1 ? base[0] : null;
    if (f === 1 && one && isPlain(one.food) && CURATED.has(one.food.id) && Math.abs(one.grams - one.food.serving.grams) < 1) { setProductId(one.food.id); return; }
    setFoodParts(scaleParts(base, f));
    setProductId('food');
  };
  // "Which tea?" stays highlighted until the person picks (the text named several foods)
  const [asking, setAsking] = useState(LINK_BASE.length === 1 && !!LINK_BASE[0].ask);
  const [linkChosen, setLinkChosen] = useState(!!(LINK.v || LINK.on || LINK.add)); // a link that names the kind opens with the pill
  // the 1-serving parts and the named sizes of a single food ("How much?" shows Slice · Half · Whole)
  const baseParts = portionBase ?? currentParts;
  const sizes = baseParts.length === 1 ? sizesOf(baseParts[0].food) : null;
  /** Another kind of item i (Which …? chips, toppings, add-ins): the minute, play state and size stay. */
  const switchFood = (i: number, food: Food) => {
    setAsking(false);
    const nb = setFood(baseParts, i, food);
    // A named size of the old kind ("Double" espresso) stays only if the new kind has that same size (beer 0.3 l →
    // light beer 0.3 l, whole pizza → whole pepperoni); else back to 1 (a double espresso is not 2 mugs of filter
    // coffee). A count ("3 beers" → Light) stays: 3 light beers, not 1 (QA 2026-10-19).
    const newSizes = nb.length === 1 ? sizesOf(nb[0].food) : null;
    const wasSize = sizes?.find((x) => Math.abs(x.mult - portion) < 1e-6 && x.mult !== 1);
    const f = !wasSize || newSizes?.some((x) => x.k === wasSize.k && Math.abs(x.mult - portion) < 1e-6) ? portion : 1;
    setPortion(f); setPortionBase(f === 1 ? null : nb);
    if (f === 1 && isCuratedServing(nb)) { setProductId(nb[0].food.id); return; }
    setFoodParts(scaleParts(nb, f)); setProductId('food');
  };
  const [compare, setCompare] = useState<{ with?: Part[] } | null>(() => (RESOLVED.vs ? { with: RESOLVED.vs } : null));
  const [vsParts, setVsParts] = useState<Part[] | null>(null); // the partner currently chosen inside Compare
  const answersBlock = (<>
    <Answers list={answers} onHow={() => setPanel('method')} onBody={() => setPanel('body')} />
    {swap && peakNow !== null && <SwapCard swap={swap} peakNow={peakNow} unit={profile.glucoseUnit} onCompare={() => setCompare({ with: swap.parts })} />}
  </>);
  const stageIndex = PRODUCT.stages.reduce((acc, s, i) => (minute >= s.min ? i : acc), 0);
  const stage = PRODUCT.stages[stageIndex];
  const head = def.headline(stage.min, built, profile, vYou.extraLatencyMin);
  // story view: the current chapter follows the clock; arrows and chapter buttons jump to a chapter
  const story = built.story;
  const chapterIdx = story.chapters.reduce((acc, c, i) => (minute + 1e-6 >= c.min ? i : acc), 0);
  const chapter = story.chapters[chapterIdx];
  // Full view: keep the current step visible in the scrolling row of steps at the bottom (phones show only 2–3)
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('nav.moments');
    const on = nav?.querySelector<HTMLElement>('.moment.on');
    if (!nav || !on || nav.scrollWidth <= nav.clientWidth) return;
    const left = on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
    try { nav.scrollTo({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); } catch { nav.scrollLeft = left; }
  }, [chapterIdx, mode, calm, productId]);
  const habit = habits[habitId] ?? { often: 'daily' as const, howLong: 'years' as const };
  const toBed = (profile.bedtimeMin - profile.drinkAtMin + 1440) % 1440;

  const [bounds, setBounds] = useState<Bounds>({});
  const [flightKey, setFlightKey] = useState(0);
  const goChapter = (i: number) => {
    const c = story.chapters[Math.max(0, Math.min(story.chapters.length - 1, i))];
    setSelected(null); setWholeBody(false); setU(uFromMinutes(c.min + 0.001)); setPlaying(false); setFlightKey((k) => k + 1);
  };
  const jump = useCallback((min: number) => { setU(uFromMinutes(Math.min(MAX_MIN, min + 0.01))); setPlaying(false); }, []);
  const togglePlay = useCallback(() => { setU((v) => (v >= 1 ? 0 : v)); setPlaying((p) => !p); }, []);

  // keyboard: space = play/pause, ←/→ = previous/next stage
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (!started || notice || panel || evidence || ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(t.tagName)) return;
      if (e.key === ' ') { e.preventDefault(); togglePlay(); }
      if (e.key === 'ArrowRight') jump(PRODUCT.stages[Math.min(PRODUCT.stages.length - 1, stageIndex + 1)].min);
      if (e.key === 'ArrowLeft') jump(PRODUCT.stages[Math.max(0, stageIndex - (minute - stage.min < 1 ? 1 : 0))].min);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, notice, panel, evidence, togglePlay, jump, stageIndex, minute, stage.min, PRODUCT.stages]);

  // Where the liquid is now: its organs stay lit, the rest of the body dims, and the camera follows the main place.
  const segNow = built.route && mode === 'simple' ? built.route.segs(minute) : null;
  const present = segNow ? (Object.entries(segNow) as [SegId, SegState][]).filter(([, v]) => v.frac >= 0.04).sort((a, b) => b[1].frac - a[1].frac) : [];
  // Phase 3 (C5): what the body shows comes from one map of where the food is and what organs hold (scene/presence.ts)
  const pNow = presenceAt(segNow ? built.route : null, minute);
  const keepOrgans = [...new Set([...present.flatMap(([id]) => SEG_ORGANS[id]), ...presentOrgans(pNow)])];
  const leadRef = useRef<SegId | null>(null);
  if (present.length) {
    const cur = leadRef.current, best = present[0];
    const curFrac = cur ? segNow?.[cur]?.frac ?? 0 : 0;
    if (!cur || best[1].frac > 1.4 * curFrac || curFrac < 0.04) leadRef.current = best[0]; // hysteresis: no camera ping-pong
  }
  const liquidFocus = leadRef.current && present.length ? SEG_FOCUS[leadRef.current] : null;

  const glow: Glow = {};
  for (const o of stage.organs) glow[o] = 0.45;
  const info = selected ? def.organ(selected, built, minute) : null;

  const choose = (item: CatalogItem) => {
    if (item.status !== 'ready' || !PRODUCTS[item.id]) { setNotice(item); return; }
    setPortion(1); setPortionBase(null); setOver(0);
    setProductId(item.id); setMissText(null);
    setNotice(null); setStarted(true); setSelected(null); setWholeBody(false); setU(0); setPlaying(!prefersReducedMotion());
  };
  /** `keepPace`: the meal itself changed (an amount, an item added or removed), so "Over how long?" stays */
  // typed "… kroz 2 sata" / "… over 2 hours" sets "Over how long?" too (QA 2026-10-19)
  const chooseFood = (parts: Part[], text?: string) => { if (parts.length) setLeftNote(text ? leftOutNote(text) : null); pickFood(parts, false, text ? readPace(text) : 0); };
  const changeMeal = (parts: Part[]) => pickFood(parts, true);
  const pickFood = (parts: Part[], keepPace: boolean, said = 0) => {
    if (!parts.length) return;
    setLinkChosen(false);
    // One food at another amount ("3 piva", "2 slices of pizza", "200 g riže"): "How much?" counts from ONE serving,
    // as for a link (#q=beer&n=3). Before, the typed amount became the base, so "3 beers" showed "0.5 l" as pressed and
    // "0.3 l" gave 0.6 × 3 beers; "Whole" on 2 slices gave 16 slices (QA 2026-10-19).
    const solo = parts.length === 1 ? parts[0] : null;
    const mult = solo ? Math.round((solo.grams / solo.food.serving.grams) * 1e4) / 1e4 : 1;
    if (solo && Number.isFinite(mult) && mult > 0 && Math.abs(mult - 1) > 1e-3) { setPortion(mult); setPortionBase([servingPart(solo.food, 1)]); }
    else { setPortion(1); setPortionBase(null); }
    const saidPace = said && canPace(parts) ? said : 0;
    if (!keepPace) { setOver(saidPace); setPaceTouched(saidPace > 0); }
    const one = parts.length === 1 ? parts[0] : null;
    setAsking(parts.length === 1 && !!parts[0].ask);
    if (one && isPlain(one.food) && CURATED.has(one.food.id) && Math.abs(one.grams - one.food.serving.grams) < 1) { choose(CATALOG.find((c) => c.id === one.food.id)!); return; }
    setFoodParts(parts); setProductId('food'); setMissText(null);
    setNotice(null); setStarted(true); setSelected(null); setWholeBody(false); setU(0); setPlaying(!prefersReducedMotion());
    try { history.replaceState(null, '', writeLink({ ...linkFor(parts), over: keepPace && canPace(parts) ? over : saidPace })); } catch { /* sandboxed: fine */ }
  };

  // ---- Share: hook → the whole day following the liquid → summary card, recorded into a Reel or a feed video ----
  const HOOK_OF: Record<string, string> = { cola: 'one can of cola', espresso: 'one espresso', water: 'one glass of water' };
  // in words (food/naming.ts, QA 2026-10-23): "1 hamburger, a small portion of french fries and 330 ml of cola"
  const hookWhat = productId === 'food' ? `${partsPhrase(foodParts)}${overEff ? ` over ${paceLabel(overEff)}` : ''}` : HOOK_OF[productId] ?? lower;
  // the video's name for what was eaten: "One can of cola", "1 kebab", "A whole pizza Capricciosa (1104 g)", "3 × 500 ml of beer over 2 h",
  // a meal by its title "Hamburger + French fries + Cola" (amount labels in a row read like a receipt)
  const videoName = (() => {
    const pace = overEff ? ` over ${paceLabel(overEff)}` : '';
    if (productId !== 'food') { const s = HOOK_OF[productId] ?? lower; return s.charAt(0).toUpperCase() + s.slice(1); }
    if (foodParts.length !== 1) return `${PRODUCT.name}${pace}`;
    return capFirst(`${amountPhrase(foodParts[0])}${pace}`);
  })();
  const overlayRef = useRef<Overlay | null>(null);
  const reelStops = useRef<number[] | null>(null);
  // round 11 (research R3): the platform picks the cut: TikTok / Facebook 62-75 s, Instagram Reels 45-55 s, Shorts 23-30 s
  const [platform, setPlatform] = useState<Platform>('tiktok');
  const vidCut = kitReady ? PLATFORM_CUT[platform] : 'long', shortVid = vidCut === 'short';
  const setShortVid = (v: boolean) => setPlatform(v ? 'shorts' : 'tiktok'); // (the comparison's own length switch)
  // round 11 (research R2): two hooks per video, A and B (which formula is A rotates per food: research R5)
  const [hookVar, setHookVar] = useState<'A' | 'B'>('A');
  const [copied, setCopied] = useState<string | null>(null);
  // our own soundtrack (video-audio.ts): music + effects, effects only (2026-10-24: add a trending song in the app), or none
  const [vidSound, setVidSound] = useState<'music' | 'sfx' | 'none'>('music');
  // 2026-11-05: the voiceover (video-narration.ts script, voice-tts.ts in-browser speech), on by default; it rides on
  // our soundtrack ("None" has no voice either); its progress while it is made, before the frames
  // (phase 2A, audit C6: with no choice made yet, on only when the voice model is already on this device, so nobody
  // downloads ~90 MB without asking for it)
  const [vidVoice, setVidVoiceS] = useState(() => { try { const s = localStorage.getItem('i24-voice'); return s === null ? localStorage.getItem('i24-voice-ready') === '1' : s !== '0'; } catch { return false; } });
  const setVidVoice = (v: boolean) => { setVidVoiceS(v); try { localStorage.setItem('i24-voice', v ? '1' : '0'); } catch { /* private mode */ } };
  const [voiceRec, setVoiceRec] = useState<{ stage: 'load' | 'speak'; frac: number } | null>(null);
  const voiceLines = useRef<CapLine[] | null>(null); // audit C16: the spoken lines as placed, for the .srt next to the video
  const voiceFor = (nin: NarrIn) => async () => {
    voiceLines.current = null;
    try {
      const { makeVoice } = await import('./voice-tts');
      const t0 = performance.now(), v = await makeVoice(narrationFor(nin), nin.plan.seconds, (frac, stage) => setVoiceRec({ stage, frac }));
      voiceLines.current = v?.lines ?? null;
      if (HASH.get('vqa')) console.log('[vqa] voice', JSON.stringify({ ms: Math.round(performance.now() - t0), device: v?.device, said: v?.said, spans: v?.spans.map((s) => s.map((x) => Math.round(x * 100) / 100)) }));
      return v;
    } catch { return null; } finally { setVoiceRec(null); }
  };
  const voiceMsg = 'The voiceover couldn’t be made on this device, so the video has our soundtrack without it.';
  // 2026-10-23 body-first video: the camera's cue, the video frame being made, the comparison's cameras, and the
  // 3D canvas sized to the video (1080×1920) while recording (.stage.recbox in v4.css)
  const vcue = useRef<ShotCue | null>(null);
  const recFr = useRef<VFrame | null>(null);
  const recCafT = useRef(-Infinity); // (phase P2b, M1: until this time of the video the caffeine gauge says no number)
  const cmpCams = useRef<CmpCams | null>(null);
  const cmpOn = useRef(false); // the comparison video is being made
  const cmpRace = useRef<{ a: Float32Array; b: Float32Array } | null>(null); // the race out of the stomach (per minute)
  const cmpGuess = useRef<Guess | null>(null); // round 4: the guess this pair can answer clearly, and its answer
  const cmpVerdict = useRef<string | null>(null); // (phase P2b: the comparison video's verdict, comparePlan: no driving words, no "about the same" where an axis differs)
  const [recBox, setRecBox] = useState<Format | null>(null);
  // a still of this moment (fallback when the browser cannot make video)
  const stillImage = async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
    if (!canvas || !overlayRef.current) return null;
    if (r3f.current) r3f.current.gl.render(r3f.current.scene, r3f.current.camera);
    const c = composeFrame(canvas, 'reel', overlayRef.current, 'main');
    return new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  };
  const saveCover = async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
    if (!canvas || !overlayRef.current) return;
    if (r3f.current) r3f.current.gl.render(r3f.current.scene, r3f.current.camera);
    const c = composeCover(canvas, overlayRef.current.hook); // (round 11: the hook in the grid-safe centre band, with the series tag)
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (blob) await saveFile(`${fileName}-cover${hookVar === 'B' ? '-hookB' : ''}.png`, blob);
  };
  // while recording, text belongs to the moment the video is heading to (no flicker during the glide)
  // (2026-10-23: the frame says which moment it belongs to; the day drifts on while a moment is read)
  const recStop = share?.state === 'rec' && recFr.current?.stop !== undefined ? recFr.current.stop
    : share?.state === 'rec' && reelStops.current ? reelStops.current.find((x) => x >= minute - 0.01) ?? 1440 : minute;
  const recChapter = story.chapters.reduce((acc, c) => (recStop + 1e-6 >= c.min ? c : acc), story.chapters[0]);
  // while the video is made: the organs at work light up, the rest dims (video-body.ts)
  const vGlow = share?.state === 'rec' && !cmpOn.current ? bodyGlowAt(built, Math.min(1440, minute), quietFrame(recFr.current) ? null : recChapter.focus, peakNow !== null, cardNamed(recFr.current)) : null; // (phase 4b, B2: the organ the card names is lit)
  const hookIn = !kitReady ? null : { name: shortName(videoName), chapters: story.chapters.map((c) => ({ min: c.min, title: c.title, text: chapterText(c, c.min) })),
    alcohol: (built.alcoholG ?? 0) > 1, caffeine: built.caffeine.doseMg >= 10, solid: /bite/i.test(story.chapters[0]?.title ?? ''), kcal: built.energy.total,
    pace: built.pace ? { doses: built.pace.doses, round: 'drink' } : undefined,
    grams: productId === 'food' && foodParts.length ? foodParts.reduce((a, p) => a + p.grams, 0) : undefined, caffeineMg: built.caffeine.doseMg,
    surprise: productId === 'food' && foodParts.length === 1 ? surpriseOf(videoName, peakNow, profile) : undefined,
    decaf: productId === 'food' && foodParts.length === 1 ? decafOf(videoName, built, profile) : undefined, sugarRise: peakNow !== null ? riseOf(built.effects.glucoseMgDl) : undefined, alcoholG: built.alcoholG };
  const vSeed = hookIn ? seedOf(shortName(videoName)) : 0, hookPair = hookIn ? hookPairOf(hookIn, vSeed) : [NO_HOOK, NO_HOOK];
  const hook4 = hookVar === 'A' ? hookPair[0] : hookPair[1];
  // phase P2: the v5 spine (video-story spineFor, the same call as the text audit): the hook asks its question, the guess
  // and its reveal, the cards' budget and the end frame. Made once per item, body, hook and cut.
  const chaptersNow = useMemo(() => story.chapters.map((c) => ({ min: c.min, title: c.title, text: chapterText(c, c.min) })), [story]);
  const x5 = useMemo(() => (kitReady && currentParts.length ? analyze(currentParts, profile, overEff) : null), [kitReady, currentParts, profile, overEff]);
  // phase P2b, "not video-worthy" (owner decision 2026-12-13, the same rule as the text audit, video-film worthyCut): the
  // requested cut is made only when its honest facts, measured on its headless timeline, reach the floor; else the next
  // shorter cut that does; when even the Short does not, the plan is flagged notVideoWorthy and the dialog makes no video.
  // Decided only while the video dialog is open (or a QA render runs): filming costs up to about a second.
  const wantVideo = videoOpen || share?.state === 'rec' || !!HASH.get('render');
  const worthy = useMemo((): { v: V5; plan: Plan } | null => {
    if (!x5 || !kitReady || !wantVideo) return null;
    const name = shortName(videoName);
    return worthyCut(vidCut, (c) => { const v = spineFor(x5, hook4, name, profile, c, chaptersNow); return { v, plan: planOfCut(c, v, v.sp.hook) }; },
      (o, c) => filmSingle({ x: x5, plan: o.plan, cut: c, hook: o.v.sp.hook, name, nums: o.v.sp.nums, story: { guess: !!o.v.sp.guess, twist: !!o.plan.spine?.twist, cheat: o.v.sp.end.cheat.length, alcohol: o.v.base.alcohol } }));
  }, [x5, kitReady, wantVideo, hook4.line1, hook4.line2, videoName, profile, vidCut, chaptersNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const v5 = useMemo((): V5 | null => (worthy ? worthy.v : x5 && kitReady ? spineFor(x5, hook4, shortName(videoName), profile, vidCut, chaptersNow) : null), [worthy, x5, kitReady, hook4.line1, hook4.line2, videoName, profile, vidCut, chaptersNow]); // eslint-disable-line react-hooks/exhaustive-deps
  const madeCut: Cut = worthy?.plan.cut ?? vidCut;
  const hookNow = v5 ? v5.sp.hook : hook4;
  // (round 12: the story's own signal: espresso is #caffeine; round 18: a pljeskavica is #protein, not #bloodsugar)
  const captionsNow = (): Captions => captionsFor({ name: shortName(videoName), hook: hookNow, question: [hookNow.line1, hookNow.line2].find((l) => /\?\s*$/.test(l)), sources: v5?.sp.end.sources, ...captionFlags({ alcoholG: built.alcoholG, caffeineMg: built.caffeine.doseMg, decaf: /\bdecaf/i.test(videoName), sugarPeak: peakNow, solid: /bite/i.test(story.chapters[0]?.title ?? ''), macros: currentParts.length ? macros(currentParts) : undefined }) });
  overlayRef.current = !kitReady ? null : {
    // short (2026-10-23): the body is the hook. No grams in brackets; a long name keeps its first part ("A whole
    // pizza with extra cheese, ham and mushrooms" → "A whole pizza"); the end card has the full name
    // 2026-10-24: two lines, the surprise first and the promise second, from the model of this export (video-hook.ts)
    hook: `${hookNow.line1}\n${hookNow.line2}`,
    alcohol: (built.alcoholG ?? 0) > 1, focus: recChapter.focus,
    // (round 5: the end card names it as the hook does, "A whole pizza with extra cheese, …")
    // (round 9, critic P2: the pizza's end card had a longer name than its hook: now the same short name as the hook)
    title: productId === 'food' && foodParts.length === 1 ? shortName(videoName) : plainLatin(PRODUCT.name),
    sub: `${profile.sex === 'female' ? 'Woman' : 'Man'}, ${profile.ageY} · ${profile.heightCm} cm · ${profile.weightKg} kg${city ? ` · ${city.name}` : ''}`,
    clock: hhmm(profile.drinkAtMin + recStop), step: recChapter.title, caption: captionOf(chapterText(recChapter, recStop)), color: story.color, progress: u, handle, stamp: stampFor(recStop, /bite/i.test(story.chapters[0]?.title ?? '')),
    pop: (() => {
      const mi = Math.min(1440, minute);
      const bac = built.bac ? at(built.bac, mi) : 0; // same minute and formatter as the body label and the chapter
      // a range, never one number (Widmark ±20–40%, alcohol.md W6)
      if (bac >= 0.1) return { big: bacRangeText(bac).replace(' ‰', ''), small: '‰ blood alcohol', level: (bac >= 0.5 ? 2 : 1) as 0 | 1 | 2 };
      const g = built.effects.glucoseMgDl ? at(built.effects.glucoseMgDl, mi) / 18.016 : 0;
      if (Math.abs(g) >= 0.5 && peakNow !== null) return { big: g > 0 ? glucoseRangeTextIn(g, profile.glucoseUnit).replace(/ .*$/, '') : profile.glucoseUnit === 'mg/dL' ? `${Math.round(g * 18.016)}` : g.toFixed(1), small: `${profile.glucoseUnit} ${g > 0 ? 'blood sugar rise right now (typical)' : 'blood sugar dip right now'}`, level: (g >= 3 || g <= -1 ? 2 : 1) as 0 | 1 | 2 };
      const caf = built.caffeine.doseMg >= 10 ? at(built.caffeine.body, mi) : 0;
      if (caf >= 20) return { big: `${Math.round(caf)} mg`, small: 'caffeine in you', level: (caf >= 200 ? 1 : 0) as 0 | 1 | 2 };
      return undefined;
    })(),
    where: (() => {
      const top = present[0];
      if (!top || !built.route) return undefined;
      const v = top[1].frac > 1 && ['stomach', 'duodenum', 'small'].includes(top[0]) ? top[1].amount / top[1].frac : top[1].amount; // (phase 4b, M1: never more than the serving)
      return `${SEG_LABEL[top[0]]} · ${top[1].text ?? `${v >= 10 ? Math.round(v) : v.toFixed(1)} ${top[1].unit ?? built.route.unit}`}`;
    })(),
    lights: systems.map((s) => ({ icon: ICON_OF[s.key], label: SHORT_OF[s.key], level: s.levels[Math.round(Math.min(1440, minute))] as 0 | 1 | 2 })),
    gauges: gaugesAt(built, Math.min(1440, minute), profile.glucoseUnit, peakNow !== null, /caffeine/i.test(recChapter.title), // (round 16: the caffeine moment shows caffeine)
      // (phase 4c: while a card is read, the where-callout only in the card's region of the body)
      share?.state === 'rec' && recFr.current?.beat === 'hold' && (recFr.current.stop ?? 0) > 0 ? beatOrgans(recFr.current.title, beatChapter(story.chapters, recFr.current).focus).organs : undefined,
      share?.state === 'rec' && (recFr.current?.t ?? Infinity) < recCafT.current),
    ...lifeOf(PRODUCT.name, built, minute, gaugesAt(built, Math.min(1440, minute), profile.glucoseUnit, peakNow !== null)),
    solid: /bite/i.test(story.chapters[0]?.title ?? ''),
    // round 14 (critic G-3): the end card's hero number, the main gauge at the video's climax (the same numbers)
    // (round 17: one source, video-story heroOf; phase 4b, M2: the value at 24 h under "AFTER 24 HOURS"; phase 4e: both
    // answer the hook's own question, video-story endCardOf)
    ...(() => { const e = endCardOf(built, peakNow !== null, story.chapters.map((c) => ({ min: c.min, title: c.title, text: chapterText(c, c.min) })), profile.glucoseUnit, hookNow); return { hero: e.hero, after24: e.after24 }; })(),
    summary: systems.map((s) => {
      const at0 = worstMoment(s), lvl = s.levels[at0] as 0 | 1 | 2;
      // plain words (round 4); round 5: the time as on the video's clock ("at +0:20"), never a bare "13:13"; not tracked = grey
      return { icon: ICON_OF[s.key], label: s.label, level: lvl, unknown: !!s.unknown, note: plainNote(s.key, lvl, at0, built, inText(at0), !!s.unknown) };
    }),
  };
  // the voiceover's script input for this single video (also used by the preview, which makes the voice ahead)
  const singleNarr = (plan: Plan): NarrIn => ({ plan, kind: 'single', seed: vSeed, alcohol: (built.alcoholG ?? 0) > 1, caffeine: built.caffeine.doseMg >= 10,
    solid: /bite/i.test(story.chapters[0]?.title ?? ''), hero: overlayRef.current?.hero, hook: hookNow, name: shortName(videoName),
    ...(() => { const fm = currentParts.length ? macros(currentParts) : null; const fi: FactIn = { kcal: built.energy.total, macros: fm, alcoholG: built.alcoholG, caffeineMg: built.caffeine.doseMg, waterMl: built.waterMl ?? WATER_ML[productId], t50: built.t50, drink: !/bite/i.test(story.chapters[0]?.title ?? ''),
      bac: built.bac, glucose: productId === 'food' && fm && fm.gl === null && fm.availCarbs >= 3 ? undefined : built.effects.glucoseMgDl, tg: built.effects.tgMmol, cafTmaxMin: built.caffeine.tmaxMin, cafHalfLifeH: built.caffeine.halfLifeH, cafAtBedMg: vYou.mgAtBed, toBedMin: vYou.toBedMin, bodyWaterL: totalBodyWaterL(profile), weightKg: profile.weightKg }; return { facts: factLines(fi, vSeed), arc: arcFor(fi, vSeed) }; })() });
  // step 2 of the video dialog (phase 2A, audit C6): the outline and the opening frame in milliseconds, without
  // rendering the video; with the voiceover on, its lines are made in the background meanwhile (voice-tts.ts keeps
  // them, so the render and "Try another opening" reuse them)
  const [voicePrep, setVoicePrep] = useState<'busy' | 'ready' | null>(null);
  useEffect(() => {
    if (share?.state !== 'choose' || !videoOpen || vStep !== 2 || !kitReady) return;
    let live = true;
    const id = setTimeout(() => {
      const plan = reelPlan(); reelStops.current = null;
      const chapAt = (m: number) => story.chapters.reduce((acc, c) => (m + 1e-6 >= c.min ? c : acc), story.chapters[0]);
      const moments: VideoPreview['moments'] = [];
      for (const m of plan.stops) { const title = chapAt(m).title; if (moments[moments.length - 1]?.title !== title) moments.push({ at: afterText(m), title }); }
      let img: string | null = null;
      try {
        const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
        if (canvas && overlayRef.current) {
          if (r3f.current) r3f.current.gl.render(r3f.current.scene, r3f.current.camera); // draw now, read in the same task
          const c = composeFrame(canvas, vFormat, overlayRef.current, 'intro');
          const s = document.createElement('canvas'); s.width = 224; s.height = Math.round((224 * c.height) / c.width);
          s.getContext('2d')!.drawImage(c, 0, 0, s.width, s.height); img = s.toDataURL('image/jpeg', 0.85);
        }
      } catch { img = null; }
      // (phase P2b, "not video-worthy": a shorter cut, or no video, said in one line)
      const shorter = plan.cut && plan.cut !== vidCut ? `Not much changes in 24 hours here, so this video is a shorter cut (about ${Math.round(plan.seconds)} s) with no filler.` : undefined;
      const notWorthy = plan.notVideoWorthy ? 'Too little changes in 24 hours for a video of this one: even a Short would be mostly filler. Share a moment or compare it with another food instead.' : undefined;
      setVPreview({ img, seconds: plan.seconds, moments, ...(shorter ? { shorter } : {}), ...(notWorthy ? { notWorthy } : {}) });
      if (vidVoice && vidSound !== 'none') {
        setVoicePrep('busy');
        void import('./voice-tts').then(({ makeVoice }) => makeVoice(narrationFor(singleNarr(plan)), plan.seconds))
          .then((v) => { if (live) setVoicePrep(v ? 'ready' : null); }, () => { if (live) setVoicePrep(null); });
      } else setVoicePrep(null);
    }, 60);
    return () => { live = false; clearTimeout(id); };
  }, [share?.state, videoOpen, vStep, hookVar, platform, vFormat, vidVoice, vidSound, kitReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const startShare = (format: Format) => {
    // (phase P2b: no video of an item that is not video-worthy, never padded; the dialog offers none, this guards the rest)
    if (worthy?.plan.notVideoWorthy) { setShare({ state: 'error', msg: 'Too little changes in 24 hours for a video of this one: even a Short would be mostly filler.' }); return; }
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
    if (!canvas || videoSupportHere() === 'none') { setShare({ state: 'nosupport' }); return; }
    if (share?.url) URL.revokeObjectURL(share.url);
    recAbort.current = new AbortController(); recT0.current = null;
    setMode('simple'); setSelected(null); setWholeBody(false); setFlightKey((k) => k + 1); setEvidence(null); setPanel(null);
    recRef.current = true; setU(0); setPlaying(false); setShare({ state: 'rec', format }); setRecPct(0);
    // body-first (2026-10-23): the 3D canvas takes the video's size and the video camera films the plan's shots
    setRecBox(format); recFr.current = null;
    const [FW, FH] = SIZE[format];
    // frame-exact encoder where available (smooth on any computer), screen recording as a fallback; both follow the
    // same plan (video-plan.ts: reading-speed captions, 62-75 s or ≤ 30 s)
    const plan = reelPlan(); recCafT.current = cafGuessRevealT(plan);
    // phase 4: the camera's plan (its class's style and the whole-body orientation shot), the same the tests film
    const camPlan = camPlanOf(plan.frames, camStyle(classOf(built), camSeedOf(vSeed, built.energy.total)), story.chapters); // (phase 4b, M5: no organ held over SHOT_MAX_S)
    vcue.current = { shot: OPENING, start: OPENING, seed: vSeed, style: camPlan.style };
    // (phase 4h: QA renders record what every frame draws, scripts/render-sample.mjs writes it next to the video)
    const tele = !!HASH.get('render');
    if (tele) teleStart({ kind: 'single', cut: madeCut, seconds: plan.seconds, fps: 30, hook: `${hookNow.line1}\n${hookNow.line2}`, name: shortName(videoName),
      ...(v5 ? { nums: v5.sp.nums, story: { guess: !!v5.sp.guess, twist: !!plan.spine?.twist, cheat: v5.sp.end.cheat.length, alcohol: v5.base.alcohol, ...(plan.spine?.answer ? { answer: plan.spine.answer } : {}), ...(plan.spine?.end.lines ? { endCheat: plan.spine.end.lines.filter((l) => l.kind === 'cheat').length, endAxes: plan.spine.end.lines.filter((l) => l.kind === 'axis').length } : {}) } } : {}) }); // (phase P2: the story's numbers, for the density checks)
    const opts = { sound: vidSound !== 'none', soundMode: vidSound === 'sfx' ? 'sfx' as const : 'music' as const,
      soundFx: { fizzy: isFizzy(PRODUCT.name), solid: /bite/i.test(story.chapters[0]?.title ?? ''), seed: vSeed }, onTick: recTick,
      // the camera starts on the cold open's shot (the peak's organ), already set by the warm-up frames
      prepare: () => canvasSized(FW, FH), onSettled: () => { if (vcue.current) vcue.current.start = vcue.current.shot; },
      voice: vidVoice && vidSound !== 'none' ? voiceFor(singleNarr(plan)) : undefined, signal: recAbort.current.signal };
    const cue = (fr?: VFrame) => {
      if (!fr || !vcue.current) return;
      // (phase 4: the organs the card names, "Kidneys" → the kidneys, else its chapter's organ; where the drink is joins
      // when close by)
      const bo = beatOrgans(fr.title, beatChapter(story.chapters, fr).focus);
      vcue.current.shot = shotOf(fr, bo.organs, leadRef.current ? SEG_FOCUS_V[leadRef.current] : null, false, camPlan);
      if (tele) teleScene(sceneOf(fr, story.chapters, vcue.current.shot, leadRef.current));
    };
    // the gauges' organs, in pixels of the video frame (after the 3D frame is drawn)
    const pinned = (): Overlay => {
      const o = overlayRef.current!, cam = r3f.current?.camera as unknown as CamLike | undefined, cv = r3f.current?.gl.domElement;
      if (!cam || !cv) return o;
      cam.updateMatrixWorld();
      const pins: Record<string, { x: number; y: number } | null> = {};
      for (const k of Object.keys(ORGAN_AT)) pins[k] = coverMap(pinTo(k, cam, cv.width, cv.height), cv.width, cv.height, FW, FH);
      return { ...o, pins, gauges: (o.gauges ?? []).map((g) => ({ ...g, at: pins[g.organ] ?? null })) };
    };
    const job = canEncode()
      ? recordFrames(canvas, format, pinned, (m, fr) => {
          // render one exact 1/30 s frame ourselves (works even when the browser throttles a background tab)
          recFr.current = fr ?? null;
          perfTime('react', () => flushSync(() => setU(uFromMinutes(m))));
          cue(fr);
          const st = r3f.current;
          if (st) perfTime('gl', () => advance(st.clock.elapsedTime + 1 / 30, true, st));
        }, plan, opts)
      : record(canvas, format, pinned, (m, fr) => { recFr.current = fr ?? null; setU(uFromMinutes(m)); cue(fr); }, plan, opts);
    job
      .then((r) => { if (tele) (window as unknown as { __i24timeline?: unknown }).__i24timeline = teleStop(); return r; }, (e) => { if (tele) teleStop(); throw e; })
      .then(({ blob, ext, audio, voice }) => setShare({ state: 'ready', format, blob, ext, url: URL.createObjectURL(blob),
        caption: `${hookNow.line1} ${hookNow.line2} What happens in your body after ${hookWhat}, hour by hour 👀 ${(built.alcoholG ?? 0) > 1 ? VIDEO_COPY.ctaDrink : VIDEO_COPY.ctaSingle} #Inside24h #health #nutrition`, captions: captionsNow(), srt: voice && voiceLines.current?.length ? srtOf(voiceLines.current) : undefined,
        pin: pinnedIdea(),
        msg: vidSound !== 'none' && !audio ? 'This browser couldn’t add our soundtrack, so the video is silent. Add a sound when you post it.' : vidVoice && audio && !voice ? voiceMsg : undefined }))
      .catch((e: Error) => { if (e.message === CANCELLED) { setVideoOpen(true); setVStep(2); setShare({ state: 'choose', msg: 'Video cancelled. Nothing was saved.' }); } else setShare({ state: 'error', msg: e.message }); })
      .finally(() => { recRef.current = false; reelStops.current = null; recFr.current = null; vcue.current = null; setRecBox(null); });
  };
  // QA only (phase 4b, render harness scripts/render-sample.mjs): #render=<tiktok|reels|shorts|facebook> picks that cut;
  // without #vs= it then makes this food's video by itself once the 3D body is up (a comparison is started by the
  // harness from its own panel). The finished file stays in the page (window.__i24render, a blob: URL), nothing leaves it.
  const qaRender = useRef(false);
  useEffect(() => {
    const pf = HASH.get('render');
    if (!pf || !kitReady || !(PLATFORMS as string[]).includes(pf)) return;
    if (platform !== pf) { setPlatform(pf as Platform); return; }
    if (qaRender.current || RESOLVED.vs) return;
    qaRender.current = true;
    const id = setInterval(() => { if (document.querySelector('.stage canvas') && r3f.current) { clearInterval(id); setTimeout(() => startShare('reel'), 6000); } }, 500);
    return () => clearInterval(id);
  }, [kitReady, platform]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (HASH.get('render') && share?.state === 'ready' && share.url) (window as unknown as { __i24render?: string }).__i24render = share.url; }, [share?.state, share?.url]);
  // QA only: #frame=<reel|feed>-<intro|main|outro> paints one composed video frame over the page after 6 s
  useEffect(() => {
    const spec = HASH.get('frame');
    if (!spec) return;
    const [fmt, phase] = spec.split('-') as [Format, 'intro' | 'main' | 'outro'];
    const id = setTimeout(async () => {
      await loadVideoKit();
      const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
      if (!canvas || !overlayRef.current) return;
      const c = composeFrame(canvas, fmt, overlayRef.current, phase);
      c.style.cssText = 'position:fixed;inset:0;margin:auto;height:100vh;z-index:9999;background:#000';
      document.body.appendChild(c);
    }, 6000);
    return () => clearTimeout(id);
  }, []);
  // ---- comparison Reel: two bodies off-screen, stepped frame by frame ----
  const [cmpRec, setCmpRec] = useState<{ a: Analysis; b: Analysis; u: number } | null>(null);
  const [cmpNever, setCmpNever] = useState(false);
  const cmpOverlayRef = useRef<CmpOverlay | null>(null);
  const cmpStops = useRef<number[] | null>(null); // the moments the comparison video stops at (video-plan.ts planCompare)
  if (cmpRec && kitReady) {
    const m = minutesFromU(cmpRec.u), mi = Math.round(Math.min(1440, m));
    const mStop = recFr.current?.stop ?? (cmpStops.current ?? (shortVid ? CMP_SHORT : CMP_STOPS)).find((x) => x >= m - 0.01) ?? 1440; // text belongs to the moment we are heading to
    const side = (x: Analysis): CmpSide => {
      const segs = x.built.route?.segs(m);
      const top = segs ? (Object.entries(segs) as [SegId, SegState][]).filter(([, v]) => v.frac >= 0.04).sort((p, q) => q[1].frac - p[1].frac)[0] : undefined;
      const ch = x.built.story.chapters.reduce((acc, c) => (mStop + 1e-6 >= c.min ? c : acc), x.built.story.chapters[0]);
      const dg = x.glucose ? x.glucose[mi] / 18.016 : 0;
      const en = x.systems.find((s) => s.key === 'energy')!;
      return {
        name: cmpName(x.label), color: x.color, step: ch.title, caption: captionOf(chapterText(ch, mStop), 95),
        where: top ? `${SEG_LABEL[top[0]]} · ${top[1].text ?? `${((v) => (v >= 10 ? String(Math.round(v)) : v.toFixed(1)))(top[1].frac > 1 && ['stomach', 'duodenum', 'small'].includes(top[0]) ? top[1].amount / top[1].frac : top[1].amount)} ${top[1].unit ?? x.built.route!.unit}`}` : undefined,
        sugar: x.sugarPeak === null ? 'Blood sugar ?' : Math.abs(dg) < 0.15 ? 'Blood sugar steady' : `Blood sugar ${sugarDeltaText(dg, profile.glucoseUnit)}`, sugarLevel: en.levels[mi] as 0 | 1 | 2,
        lights: x.systems.map((s) => ({ icon: ICON_OF[s.key], label: SHORT_OF[s.key], level: s.levels[mi] as 0 | 1 | 2 })),
        // split screen (2026-10-23): this body's number (else where its drink is), pinned to the organ
        gauge: (() => { const g = gaugesAt(x.built, Math.min(1440, m), profile.glucoseUnit, x.glucose !== undefined); return g.find((y) => y.curve) ?? g[0] ?? null; })(),
        alcohol: (x.built.alcoholG ?? 0) > 1,
        ...lifeOf(x.label, x.built, m, gaugesAt(x.built, Math.min(1440, m), profile.glucoseUnit, x.glucose !== undefined)),
        summary: { kcal: x.kcal, sugarPeak: plainSugar(x.sugarPeak, sugarPeakText(x.sugarPeak, profile.glucoseUnit), x.macros.availCarbs), bac: bacPeakText(x.built), // (phase 4e, M-A)
          worst: x.systems.map((s) => { const w = worstMoment(s), l = s.levels[w] as 0 | 1 | 2; return { icon: ICON_OF[s.key], label: SHORT_OF[s.key], level: l, unknown: !!s.unknown, note: plainNote(s.key, l, w, x.built, inText(w), !!s.unknown) }; }) },
        serving: servingAmount(x), // (round 18, critic V-3: "28 g 23 whole ker…" was cut off: the amount only)
      };
    };
    const race = cmpRace.current;
    const gq = cmpGuess.current;
    cmpOverlayRef.current = { hook: gq ? (hookVar === 'B' ? compareHookB(gq.question, cmpName(cmpRec.a.label), cmpName(cmpRec.b.label)) : gq.question) : hookForCompare(cmpName(cmpRec.a.label), cmpName(cmpRec.b.label), false).line1, guess: !!gq, race: race ? { a: race.a[mi], b: race.b[mi] } : undefined,
      answer: gq ? { a1: gq.answer1, a2: gq.answer2, recap: gq.recap, kind: gq.kind, winner: gq.winner } : undefined, clock: hhmm(profile.drinkAtMin + mStop), progress: cmpRec.u, handle, stamp: stampFor(mStop), verdict: cmpVerdict.current ?? verdictOf(cmpRec.a, cmpRec.b, profile.glucoseUnit, gq && { tie: /^Almost the same/.test(gq.answer1) }) /* (phase P2b: the video says its own verdict, comparePlan cmpVerdictOf) */, a: side(cmpRec.a), b: side(cmpRec.b),
      ...(() => { const bite = [cmpRec.a, cmpRec.b].map((x) => /bite/i.test(x.built.story.chapters[0]?.title ?? '')); return { solid: bite[0] && bite[1], mixed: bite[0] !== bite[1] }; })() }; // (phase 4b: "first bite" / "first sip" / "the start")
  }
  // the organ each body's current moment is about (the split-screen cameras frame both, the organs light up)
  const cmpFocus: [string | null, string | null] | undefined = cmpRec ? (() => {
    const st = recFr.current?.stop ?? minutesFromU(cmpRec.u);
    const f = (x: Analysis) => x.built.story.chapters.reduce((acc, c) => (st + 1e-6 >= c.min ? c : acc), x.built.story.chapters[0]).focus;
    return [f(cmpRec.a), f(cmpRec.b)];
  })() : undefined;
  const makeCompareVideo = (a: Analysis, b: Analysis) => {
    setCompare(null); setCmpRec({ a, b, u: 0 }); setShare({ state: 'rec', format: 'reel' }); setRecPct(0); recAbort.current = new AbortController(); recT0.current = null;
    setRecBox('reel'); recFr.current = null; vcue.current = { shot: SPLIT_OPENING, start: SPLIT_OPENING }; cmpOn.current = true;
    setTimeout(async () => {
      const ca = document.querySelector<HTMLCanvasElement>('.stage canvas');
      if (!ca) { setShare({ state: 'error', msg: 'We couldn’t prepare the two bodies. Please try again.' }); setCmpRec(null); setRecBox(null); vcue.current = null; cmpOn.current = false; return; }
      try {
        flushSync(() => setCmpNever(true)); // bodies are loaded: from now on only the recorder draws frames
        // each side's words at each moment (as on screen); planCompare sets the reading times and the length
        // (round 9: the comparison's plan is built in video-story.ts, the same code the all-foods test runs)
        const cp = comparePlan(a, b, profile, vidCut), gq = cp.guess, plan = cp.plan;
        cmpGuess.current = gq; cmpRace.current = cp.race; cmpVerdict.current = cp.verdict;
        cmpStops.current = plan.stops;
        if (HASH.get('vqa')) console.log('[vqa] plan', JSON.stringify({ seconds: plan.seconds, stops: plan.stops, guess: gq && { kind: gq.kind, q: gq.question, a: `${gq.answer1} ${gq.answer2}`, at: gq.decidedMin }, pages: plan.pages.map((p) => [p.stop, Math.round(p.s * 10) / 10, `${p.text} | ${p.textB ?? ''}`]), cues: plan.cues.map((c) => [Math.round(c.t * 1000) / 1000, c.kind, c.data?.label ?? c.data?.v ?? '']) }));
        const [FW, FH] = SIZE.reel;
        // (phase 4: the organs both cards are about stay in the safe frame: the split camera pans down for a low one)
        const sideOrgans = (fr: VFrame) => ([[a, fr.title], [b, fr.titleB]] as const).map(([x, title]) => beatOrgans(title, beatChapter(x.built.story.chapters, { ...fr, title }).focus).organs) as [string[], string[]];
        const cardOrgans = (fr: VFrame) => (fr.beat === 'hold' || fr.beat === 'hook' ? sideOrgans(fr).flat() : []);
        // (phase 4d: paired close-ups, both halves on one region of the body, each stay under the region cap)
        const split = splitPlanOf(plan.frames, sideOrgans);
        const tele = !!HASH.get('render'); // (phase 4h: the QA render's timeline)
        if (tele) teleStart({ kind: 'compare', cut: vidCut, seconds: plan.seconds, fps: 30, hook: gq ? (hookVar === 'B' ? compareHookB(gq.question, cmpName(a.label), cmpName(b.label)) : gq.question) : hookForCompare(cmpName(a.label), cmpName(b.label), false).line1, name: `${cmpName(a.label)} vs ${cmpName(b.label)}`, nums: plan.cmp5?.nums,
          ...(plan.cmp5?.end ? { story: { guess: !!gq, cheat: 0, alcohol: [a, b].some((x) => (x.built.alcoholG ?? 0) > 1), endAxes: plan.cmp5.end.lines.filter((l) => l.kind === 'axis').length } } : {}) }); // (phase P2: both sides' numbers; P2b: the axes its end frame chose)
        // each body's gauge, pinned to its organ in its own half (the cameras of CompareScene)
        const pinned = (): CmpOverlay => {
          const o = cmpOverlayRef.current!, cc = cmpCams.current;
          if (!cc) return o;
          const pin = (sd: CmpOverlay['a'], k: number) => {
            // (phase 4d: in a paired close-up an organ can be out of its half: no pin there, never one drawn on the other half)
            const at = (organ: string) => { const p = pinTo(organ, cc.cams[k] as unknown as CamLike, FW / 2, FH, SIDE_X[k]); return p && p.x >= 0 && p.x <= FW / 2 && p.y >= 0 && p.y <= FH ? { x: p.x + k * FW / 2, y: p.y } : null; };
            const pins: Record<string, { x: number; y: number } | null> = {};
            for (const o2 of ['tongue', 'stomach', 'pancreas', 'jejunum', 'portal_vein', 'liver', 'heart', 'brain']) pins[o2] = at(o2);
            return { ...sd, pins, gauge: sd.gauge ? { ...sd.gauge, at: at(sd.gauge.organ) } : sd.gauge };
          };
          return { ...o, a: pin(o.a, 0), b: pin(o.b, 1) };
        };
        const { blob, ext, audio, voice } = await recordCompare(ca, pinned, (m, fr) => {
          recFr.current = fr ?? null;
          perfTime('react', () => flushSync(() => setCmpRec((r) => (r ? { ...r, u: uFromMinutes(m) } : r))));
          if (vcue.current && fr) vcue.current.shot = splitShot(fr, cardOrgans(fr), split);
          if (tele && fr && vcue.current) { const sa = sceneOf(fr, a.built.story.chapters, vcue.current.shot, null), sb = sceneOf({ ...fr, title: fr.titleB, cap: fr.capB }, b.built.story.chapters, vcue.current.shot, null); teleScene({ ...sa, shotB: sb.shot, litB: sb.lit, topicB: sb.topic }); }
          const st = r3f.current; if (st) perfTime('gl', () => advance(st.clock.elapsedTime + 1 / 30, true, st));
        }, plan, { sound: vidSound !== 'none', soundMode: vidSound === 'sfx' ? 'sfx' : 'music', soundFx: { fizzy: isFizzy(a.label) || isFizzy(b.label), seed: seedOf(`${a.label} vs ${b.label}`) },
          onTick: recTick, signal: recAbort.current.signal, prepare: () => canvasSized(FW, FH), onSettled: () => { if (vcue.current) vcue.current.start = SPLIT_OPENING; },
          voice: vidVoice && vidSound !== 'none' ? voiceFor({ plan, kind: 'compare', seed: seedOf(`${a.label} vs ${b.label}`), alcohol: [a, b].some((x) => (x.built.alcoholG ?? 0) > 1), guess: !!gq,
            // (v20: the hook as the video shows it, from this export's own guess; the overlay ref can still hold the last one)
            hook: { line1: gq ? (hookVar === 'B' ? compareHookB(gq.question, cmpName(a.label), cmpName(b.label)) : gq.question) : hookForCompare(cmpName(a.label), cmpName(b.label), false).line1, line2: '' }, names: [cmpName(a.label), cmpName(b.label)], answer: gq?.answer1,
            facts: compareFacts(factInOf(a), factInOf(b), [cmpName(a.label), cmpName(b.label)], seedOf(`${a.label} vs ${b.label}`)),
            lateFacts: compareDiffs(factInOf(a), factInOf(b), [cmpName(a.label), cmpName(b.label)], seedOf(`${a.label} vs ${b.label}`)),
            extras: compareExtras(factInOf(a), factInOf(b), [cmpName(a.label), cmpName(b.label)], seedOf(`${a.label} vs ${b.label}`)), verdict: cp.verdict }) : undefined });
        if (tele) (window as unknown as { __i24timeline?: unknown }).__i24timeline = teleStop();
        setShare({ state: 'ready', format: 'reel', blob, ext, url: URL.createObjectURL(blob), caption: `${cmpName(a.label)} vs ${cmpName(b.label)}: what happens inside you in 24 hours. ${VIDEO_COPY.ctaCompare} #Inside24h #health #nutrition`,
          captions: captionsFor({ name: `${cmpName(a.label)} vs ${cmpName(b.label)}`, hook: { line1: cmpOverlayRef.current?.hook ?? '', line2: '' }, alcohol: [a, b].some((x) => (x.built.alcoholG ?? 0) > 1), sugar: /sugar/i.test(cmpOverlayRef.current?.hook ?? ''), /* (round 16: "which has more sugar?" too) */ caffeine: [a, b].some((x) => x.built.caffeine.doseMg >= 20), compare: { a: cmpName(a.label), b: cmpName(b.label) } }),
          srt: voice && voiceLines.current?.length ? srtOf(voiceLines.current) : undefined,
          pin: 'Did the answer surprise you? The verdict can change with the time of day: try your own time in the app.',
          msg: vidSound !== 'none' && !audio ? 'This browser couldn’t add our soundtrack, so the video is silent. Add a sound when you post it.' : vidVoice && audio && !voice ? voiceMsg : undefined });
      } catch (e) { if ((e as Error).message === CANCELLED) { setShare(null); setCompare({ with: vsParts ?? undefined }); } else setShare({ state: 'error', msg: (e as Error).message }); }
      cmpStops.current = null; setCmpRec(null); setCmpNever(false); recFr.current = null; vcue.current = null; setRecBox(null); cmpOn.current = false; cmpRace.current = null; cmpGuess.current = null; cmpVerdict.current = null;
    }, 1500); // let both bodies load (runs once, before the tab can be left)
  };
  // QA only: #cmpframe=<food>&phase=… mounts the two bodies at minute t and paints one comparison frame
  useEffect(() => {
    const other = HASH.get('cmpframe');
    if (!other) return;
    const bp = parseMeal(other);
    if (!bp.length || !currentParts.length) return; // unknown food in a QA link: nothing to draw
    const b = analyze(bp, profile), a = analyze(currentParts, profile);
    setCmpRec({ a, b, u: uFromMinutes(HASH_T ?? 0) });
    const id = setTimeout(async () => {
      await loadVideoKit();
      const ca = document.querySelector<HTMLCanvasElement>('.stage canvas');
      if (!ca || !cmpOverlayRef.current) return;
      const st = r3f.current; if (st) advance(st.clock.elapsedTime + 1 / 30, true, st); // draw now (two viewports), read in the same task
      const c = composeCmpFrame(ca, cmpOverlayRef.current, (HASH.get('phase') as 'intro' | 'main' | 'outro') ?? 'main');
      c.style.cssText = 'position:fixed;inset:0;margin:auto;height:100vh;z-index:9999;background:#000';
      document.body.appendChild(c);
    }, 5000);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // key moments for the single Reel: the story's chapters (the swallow is part of 'first sip'), at most 10 stops
  // every chapter's words at its own minute (as on screen); video-plan.ts picks the moments and the caption times
  // (phase P2b: a cut's plan, for the "not video-worthy" rule; reelPlan is the cut it chose, worthy)
  function planOfCut(cut: Cut, v: V5 | null, hk: Hook): Plan {
    // 2026-10-24: each moment's caption cards are short complete thoughts (video-beats.ts)
    const ctx = beatCtx(shortName(videoName), built, profile.drinkAtMin, servingCard(currentParts)); // (phase 4h, M1: a drink with alcohol says its amount and strength)
    const stops0 = applyHook(singleStops(story, ctx, (m, u) => whereCard(built, m, u)), hk, built.caffeine.doseMg, built.alcoholG ?? 0), stops = v ? spineStops(stops0, v.sp, v.base) : stops0; // (phase P2: the v5 spine's cards) // (phase 4k: with alcohol too, M3) (round 9: video-story.ts, the same code the all-foods test runs; round 14: the hook's answer)
    // round 5: the moment that pays the hook off is in every cut (and ends the short's story)
    const payoff = payoffMinOf(stops, hk);
    const fx: PlanFx = { ...climaxFx(built, peakNow !== null, story.chapters.map((c) => ({ min: c.min, title: c.title, text: chapterText(c, c.min) })), hk), payoffMin: payoff, kcalHook: /kcal/.test(`${hk.line1} ${hk.line2}`), seed: vSeed, drinkAtMin: profile.drinkAtMin, wakeMin: profile.wakeMin, questionByS: questionImpactS(hk, shortName(videoName)),
      lights: systems.map((s) => s.levels[worstMoment(s)] as 0 | 1 | 2), heart: systems.find((s) => s.key === 'heart')?.levels, surge: surgeOf(built, peakNow !== null), calmDay: (built.alcoholG ?? 0) > 1 };
    const plan = singlePlan(stops, cut, fx, story.chapters, built, v?.sp); // (phase 4e: the same planner call as the audit, perceived stays capped; phase P2: with the spine)
    if (HASH.get('vqa')) console.log('[vqa] plan', JSON.stringify({ cut, chapters: stops.map((s) => [s.min, s.title, s.text]), seconds: plan.seconds, stops: plan.stops, pages: plan.pages.map((p) => [p.stop, Math.round(p.s * 10) / 10, p.text]), cues: plan.cues.map((c) => [Math.round(c.t * 1000) / 1000, c.kind, c.data?.label ?? c.data?.v ?? '']) }));
    return plan;
  }
  // key moments for the single Reel: the story's chapters (the swallow is part of 'first sip'), at most 10 stops
  // every chapter's words at its own minute (as on screen); video-plan.ts picks the moments and the caption times
  // (phase P2b: in the cut the "not video-worthy" rule chose, a fresh plan each time, as before)
  const reelPlan = (): Plan => {
    const plan = planOfCut(madeCut, v5, hookNow);
    if (worthy) Object.assign(plan, { cut: worthy.plan.cut, honestPer10: worthy.plan.honestPer10, ...(worthy.plan.notVideoWorthy ? { notVideoWorthy: true } : {}) });
    reelStops.current = plan.stops;
    return plan;
  };
  /** A pinned-comment idea for the post (spec §7): an honest question, from what the video says. */
  const pinnedIdea = () => {
    const txt = story.chapters.map((c) => c.text).join(' ');
    if ((built.alcoholG ?? 0) > 1) return 'Myth check: does coffee, water or fresh air sober you up? No, only time does. Simulation for a typical body, not medical advice.';
    if (/teaspoons/.test(story.chapters[0]?.text ?? '')) return 'How many teaspoons did you guess before the video? 🥄 Try it with your own body in the app.';
    if (built.caffeine.doseMg >= 10) return 'What time is your last coffee? ☕ Try your own time in the app.';
    if (/29 hours from mouth to toilet/.test(txt)) return 'Guess how long food takes from mouth to toilet? Typically about 29 hours (14 to 58 is normal).';
    return 'What should we put inside next? 👇 Simulation for a typical body, not medical advice.';
  };
  const fileName = `inside24h-${PRODUCT.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

  // ---- phase P5: You Draw It as the onboarding (it replaces the Tour): on the first food with a curve to guess, once in
  // this browser, never over a shared moment (#t=…), a QA render, the share dialog or an open panel
  const ydiAsked = useRef(false);
  useEffect(() => {
    if (ydiAsked.current || ydi || !started || !calmNow || !currentParts.length || HASH_T !== null || HASH.get('render') || share || panel) return;
    let seen = false;
    try { seen = localStorage.getItem(YDI_SEEN) === '1'; } catch { /* storage blocked: ask */ }
    if (seen) { ydiAsked.current = true; return; }
    const id = setTimeout(() => { ydiAsked.current = true; setPlaying(false); setYdi({ onboard: true }); }, 900);
    return () => clearTimeout(id);
  }, [started, calmNow, currentParts, share, panel, ydi]);
  useEffect(() => {
    const open = () => { setPanel(null); setYdi({}); };
    window.addEventListener('i24-guess', open);
    return () => window.removeEventListener('i24-guess', open);
  }, []);
  const closeYdi = useCallback(() => {
    try { localStorage.setItem(YDI_SEEN, '1'); } catch { /* fine */ }
    setYdi((y) => { if (y?.onboard && !prefersReducedMotion()) setPlaying(true); return null; });
  }, []);
  const noYdi = useCallback(() => { ydiAsked.current = false; setYdi(null); }, []); // nothing to guess here: ask on the next food
  const onPin = useCallback((m: number, organ: string | null) => { jump(m); if (organ) { setSelected(organ); setWholeBody(false); setFlightKey((k) => k + 1); } }, [jump]);
  const pins = currentParts.length ? <EventPins parts={currentParts} profile={profile} overMin={overEff} drinkAt={profile.drinkAtMin} onPin={onPin} /> : undefined;

  // ---- deep link: the address bar always describes what is on screen (replaceState, so no history spam).
  // The minute goes in only while paused / after scrubbing, never every frame.
  const sizeNow = productId === 'food' && currentParts.length === 1 ? sizes?.find((x) => Math.abs(x.mult - portion) < 1e-6 && x.mult !== 1) : undefined;
  // an amount a link can say (a size, or ½ · 1 · 2 · 3); anything else (5 beers, 200 g of rice) goes as the exact meal code
  const portionLinkable = !!sizeNow || (PORTIONS as readonly number[]).some((x) => Math.abs(x - portion) < 1e-6);
  const linkHash = (t: number | null) => writeLink({
    ...linkFor(portion !== 1 && portionBase && portionLinkable ? portionBase : currentParts), t, over: overEff,
    ...(sizeNow ? { s: sizeNow.k } : portionLinkable ? { n: portion } : {}),
    view: mode === 'detailed' ? 'detailed' : calm ? 'simple' : 'full',
    vs: compare && vsParts?.length ? mealText(vsParts) : undefined,
    g: ydi && ydiCode ? ydiCode : undefined, w: panel === 'explore' ? whatIf : undefined,
  }, window.location.hash);
  const hashNow = started && share?.state !== 'rec' && !cmpRec ? linkHash(playing ? null : minute) : null;
  useEffect(() => {
    if (hashNow === null || hashNow === window.location.hash) return;
    const id = setTimeout(() => { try { history.replaceState(null, '', hashNow || window.location.pathname + window.location.search); } catch { /* sandboxed */ } }, 700);
    return () => clearTimeout(id);
  }, [hashNow]);
  // ---- "Share this moment": a 4:5 picture of this minute + the link that reopens it ----
  const makeMoment = async (): Promise<Moment | null> => {
    const o = overlayRef.current;
    if (!o) return null;
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
    if (canvas && r3f.current) r3f.current.gl.render(r3f.current.scene, r3f.current.camera); // draw now, read in the same task
    const h = linkHash(minute);
    try { history.replaceState(null, '', h); } catch { /* sandboxed */ }
    const link = `${window.location.origin}${window.location.pathname}${window.location.search}${h}`;
    const stamp = stampFor(minute);
    const card = drawMomentCard(canvas, {
      name: PRODUCT.name, amount: productId === 'food' && foodParts.length === 1 ? foodParts[0].amountLabel : hookWhat,
      stamp, clock: hhmm(profile.drinkAtMin + minute), step: chapter.title, caption: captionOf(chapterText(chapter, minute), 150),
      pop: o.pop, where: o.where, color: story.color, link,
      lights: systems.map((x) => ({ label: SHORT_OF[x.key], level: x.levels[Math.round(Math.min(1440, minute))] as 0 | 1 | 2, unknown: x.unknown })),
    });
    const blob = await new Promise<Blob | null>((r) => card.toBlob(r, 'image/png'));
    return blob && { blob, link, fileName: `${fileName}-${formatTime(minute)}.png`, title: `${PRODUCT.name} · ${stamp.toLowerCase()}`,
      text: `What ${hookWhat} is doing inside you, ${stamp.toLowerCase()} 👀 #Inside24h` };
  };

  // A drag on the canvas must not count as "clicked empty space".
  const down = useRef<[number, number] | null>(null);

  // ---- accessibility: dialogs, sheets and the menu trap focus, close on Esc and give focus back (a11y.ts) ----
  const shareBox = useRef<HTMLDivElement>(null), noticeBox = useRef<HTMLDivElement>(null);
  const menuBox = useRef<HTMLElement>(null), ansBox = useRef<HTMLDivElement>(null);
  // the two start screens are modal too: Tab stays inside them (not in the app behind); Esc does nothing (no way back yet)
  const startBox = useRef<HTMLDivElement>(null);
  useModal(startBox, LEGACY_START && !started, () => {}); // the new start sheet is part of the page, not a modal
  useModal(shareBox, !!share && share.state !== 'rec', () => setShare(null));
  useModal(noticeBox, !!notice, () => setNotice(null));
  useModal(menuBox, menuOpen, () => setMenuOpen(false));
  useModal(ansBox, ansOpen && calmNow, () => setAnsOpen(false));
  useEffect(() => { // the organ card closes on Esc too
    if (!info) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !panel && !evidence && !share && !compare) setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [info, panel, evidence, share, compare]);
  // A text version of the 3D body for screen readers ("20 min after your cola: Stomach 214 ml. Blood sugar peak."),
  // spoken when paused or scrubbed, not on every frame while playing.
  const stageWhere = overlayRef.current?.where;
  const stageText = `${sinceText(minute, lower)}${stageWhere ? `: ${stageWhere.replace(' · ', ' ')}` : ''}. ${chapter.title}.`;
  // audit C11: no WebGL, a lost context or a 3D part that failed: the 2D body with the same numbers as the 3D one
  const body2d = (reason: NoGlReason, error?: unknown, action?: ReactNode) => {
    const segs = started && built.route ? (Object.entries(built.route.segs(minute)) as [SegId, SegState][]).filter(([, v]) => v.frac >= 0.04).sort((a, b) => b[1].frac - a[1].frac) : [];
    return <Body2D reason={reason === 'error' && /webgl/i.test(errorText(error)) ? 'nogl' : reason} details={error === undefined ? undefined : errorText(error)}
      color={story.color} liquid={started ? (built.route ? presenceLiquid(presenceAt(built.route, minute), false) : story.liquid(minute)) : {}} present={segs} unit={built.route?.unit}
      selected={selected} onSelect={(o) => { setSelected(o); setTouched(true); }} action={action} />;
  };

  return (
    <div className={`v4 ${calmNow || !started ? 'calmlay' : ''} ${!started ? 'cold' : ''} ${ansOpen && calmNow ? 'ansopen' : ''}`}>
      <header className="top">
        {/* keyboard: the first Tab stop jumps straight to the one question (shown only while focused) */}
        {!started && <button className="skipq" onClick={() => document.querySelector<HTMLInputElement>('.startsheet input')?.focus()}>Skip to the search</button>}
        <button className="brand" title="Home" aria-label="Inside 24h, go to the start page" onClick={() => {
          // home = the "what did you have?" screen (your body stays remembered; "← Back to you" edits it)
          setStarted(false); setPlaying(false); setPanel(null); setEvidence(null); setCompare(null); setShare(null); setSelected(null);
          try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* sandboxed */ }
        }}>Inside <em>24h</em></button>
        <div className="topsearch">{started && <MealBar parts={currentParts} current={PRODUCT.name} onPick={chooseFood} onChange={changeMeal} asking={asking} onSwitch={switchFood} chosen={linkChosen}
          pace={paceable ? { over: overEff, set: (v) => { setOver(v); setPaceTouched(true); }, hot: paceMatters(currentParts) && !overEff && !paceTouched } : undefined} />}</div>
        <div className="topactions">
          <div className="seg2 mode" role="group" aria-label="View">
            <button aria-pressed={mode === 'simple' && calm} onClick={() => { setMode('simple'); setCalm(true); }}>Simple</button>
            <button aria-pressed={mode === 'simple' && !calm} onClick={() => { setMode('simple'); setCalm(false); }}>Full</button>
            <button aria-pressed={mode === 'detailed'} onClick={() => setMode('detailed')}>Detailed</button>
          </div>
          {started && <button className="ghost hdr" onClick={() => setCompare({})}><span aria-hidden="true">⇄ </span>Compare</button>}
          {started && <button className="ghost sharebtn" onClick={() => { setPlaying(false); setVideoOpen(false); setVStep(1); void loadVideoKit().then(() => { setKitReady(true); setShare({ state: videoSupportHere() === 'none' ? 'nosupport' : 'choose' }); }, () => setShare({ state: 'error', msg: 'We couldn’t load the video maker. Check your connection and try again.' })); }} disabled={share?.state === 'rec'}>{share?.state === 'rec' ? '● Recording…' : 'Share'}</button>}
          <button className="ghost hdr" onClick={() => setPanel('about')}>About</button>
          <button className="ghost hdr pro" onClick={() => setPanel('pro')}>Pro <small>data export</small></button>
          <button className="ghost hdr support" onClick={() => setPanel('support')}><span aria-hidden="true">♥ </span>Support</button>
          {/* first screen: one obvious action (the start sheet), so "Your body" steps back (phones: "Personalize" in the sheet) */}
          <button className={started ? 'primary' : 'ghost hdr yourbody'} onClick={() => setPanel('body')}>Your body</button>
          {/* phones: everything that doesn't fit the header, in one menu */}
          <button className="menubtn" aria-label="Menu" aria-expanded={menuOpen} aria-controls="topmenu" onClick={() => setMenuOpen(!menuOpen)}>⋯</button>
        </div>
        {menuOpen && <>
          <div className="sheetback menuback" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <nav id="topmenu" ref={menuBox} className="topmenu" aria-label="Menu" onClick={(e) => { if ((e.target as HTMLElement).closest('button')) setMenuOpen(false); }}>
            <div className="seg2 mode" role="group" aria-label="View">
              <button aria-pressed={mode === 'simple' && calm} onClick={() => { setMode('simple'); setCalm(true); }}>Simple</button>
              <button aria-pressed={mode === 'simple' && !calm} onClick={() => { setMode('simple'); setCalm(false); }}>Full</button>
              <button aria-pressed={mode === 'detailed'} onClick={() => setMode('detailed')}>Detailed</button>
            </div>
            {started && <button onClick={() => setCompare({})}><span aria-hidden="true">⇄ </span>Compare two foods</button>}
            {started && <button onClick={() => setPanel('explore')}><span aria-hidden="true">✎ </span>Try it yourself: what if…?</button>}
            <button onClick={() => setPanel('method')}>How we know</button>
            <button onClick={() => setPanel('about')}>About · not medical advice</button>
            <button onClick={() => setPanel('support')}><span aria-hidden="true">♥ </span>Support</button>
            <button onClick={() => setPanel('pro')}>Pro <small>data export</small></button>
          </nav>
        </>}
      </header>

      <main className={`grid ${started ? mode : 'simple'} ${calmNow || !started ? 'calm' : ''}`}>
        {started && mode === 'simple' && !calmNow && (
          <StoryPanel story={story} chapterIdx={chapterIdx} minute={minute} vitals={vYou} profile={profile} name={PRODUCT.name}
            productId={habitId} habit={habit} setHabit={(h) => setHabits({ ...habits, [habitId]: h })}
            clock={hhmm(profile.drinkAtMin + minute)} since={sinceText(minute, lower)}
            onBody={() => setPanel('body')} onEvery={() => setPanel('every')}
            onWhy={(c) => setEvidence({ title: c.title, claims: c.claims })}
            onPrev={() => goChapter(chapterIdx - 1)} onNext={() => goChapter(chapterIdx + 1)}
            verdict={verdict(systems, profile.drinkAtMin)} passport={answersBlock} />
        )}
        {started && mode === 'detailed' && <section className="now" aria-label="What is happening now">
          <div className="clock">{hhmm(profile.drinkAtMin + minute)}</div>
          <div className="since">{sinceText(minute, lower)}</div>
          <div className="stagelabel" aria-live="polite">{head.label}</div>
          <p className="headline">{head.text}</p>
          <button className="evlink" onClick={() => setEvidence({ title: head.label, claims: head.claims })}>
            <Levels ids={head.claims} claims={PRODUCT.claims} /> How do we know?
          </button>
          <button className="everybtn" onClick={() => setPanel('every')}>
            <b>If you have this every day</b><span>Cholesterol, diabetes, weight and more →</span>
          </button>
          <Where rows={built.where} title={({ cola: 'Where the sugar is', water: 'Where the water is', espresso: 'Where the caffeine is' } as Record<string, string>)[productId] ?? `Where the ${lower} is`} minute={minute} selected={selected} onPick={setSelected} />
          <Disclaimer onHow={() => setPanel('method')} />
        </section>}

        <section className={`stage${recBox ? ` recbox ${recBox}` : ''}`} aria-label="3D body" aria-describedby="stage-now"
          onPointerDown={(e) => { down.current = [e.clientX, e.clientY]; setTouched(true); }}>
          <ErrorBoundary fallback={(e) => body2d('error', e)}>
            {sceneError ? body2d('error', sceneError) : !show3d ? null : (
              <Suspense fallback={null}><SafeCanvas rec={!!recBox} noGl={(r, action) => body2d(r, undefined, action)} camera={{ position: [0.05, 1.22, 2.05], fov: 33 }} frameloop={share?.state === 'rec' && canEncode() && (!cmpRec || cmpNever) ? 'never' : compare && !cmpRec ? 'never' /* (C17: the comparison draws its own two bodies; this body waits behind it) */ : !started ? 'demand' : 'always'}
                onPointerMissed={(e) => {
                  const d = down.current;
                  if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 5) setSelected(null);
                }}>
                <ExposeState into={r3f} />
                <Suspense fallback={null}>
                  {cmpRec ? <CompareScene a={cmpRec.a} b={cmpRec.b} minute={minutesFromU(cmpRec.u)} cue={vcue} cams={cmpCams} focus={cmpFocus} named={cmpRec ? [cardNamed(recFr.current, 0), cardNamed(recFr.current, 1)] : undefined} /> : <>
                  <Body glow={vGlow ? vGlow.glow as Glow : mode === 'simple' && started && built.route ? presenceGlow(pNow) as Glow : mode === 'simple' || !started ? {} : glow} selected={selected} onSelect={setSelected} onError={setSceneError}
                    liquid={mode === 'simple' && started ? (built.route ? presenceLiquid(pNow, true) : softenTubes(story.liquid(minute), false)) : {}} liquidColor={story.color} onBounds={setBounds}
                    dim={vGlow ? 0.42 : keepOrgans.length && started ? 0.32 : 1} keep={vGlow ? [...new Set([...keepOrgans, ...vGlow.keep])].filter((k) => !vGlow.hide.includes(k)) : keepOrgans} hide={vGlow?.hide} palette={vGlow ? paletteAt(built, Math.min(1440, minute)) : undefined} />
                  {/* first screen (nothing chosen yet): the body on its own, no liquid */}
                  {started && mode === 'detailed' && <Flow layers={built.layers} minute={minute} />}
                  {started && mode === 'simple' && (built.route
                    ? <LiquidRoute route={built.route} color={story.color} minute={minute} labels={share?.state !== 'rec'} maxLabels={calmNow ? 1 : 3} subtle={!!vGlow && isLightDrink(story.color)} vivid={!!vGlow} />
                    : <FlowPaths bounds={bounds} color={story.color} flows={story.flows(minute)} toKidneys={story.toKidneys} />)}
                  </>}
                </Suspense>
                <OrbitControls makeDefault target={[0, 1.15, 0]} enablePan={false} minDistance={0.3} maxDistance={3.2} />
                {share?.state === 'rec' && !cmpRec && recBox && <VideoCam cue={vcue} />}
                {mode === 'simple' && !cmpRec && !(share?.state === 'rec' && recBox) && <CameraRig focus={share?.state === 'rec' ? liquidFocus ?? 'torso' : selected ?? (wholeBody || !started ? null : liquidFocus ?? chapter.focus)} bounds={bounds} minDist={share?.state === 'rec' ? 1.05 : !selected && liquidFocus ? 0.95 : 0.5} flightKey={`${productId}-${chapterIdx}-${selected}-${flightKey}`} />}
              </SafeCanvas></Suspense>
            )}
          </ErrorBoundary>
          {/* after the canvas on purpose: CSS places the canvas wrapper as the stage's first child (.stage > div:first-child) */}
          <p id="stage-now" className="sr" aria-live={playing ? 'off' : 'polite'}>{started ? stageText : ''}</p>
          {started && nudge && !personalized && !share && !compare && (
            <div className="pnudge" aria-live="polite">
              <button className="pngo" onClick={() => { setNudge(false); setPanel('you'); }}>
                <span>For a typical {profile.sex === 'female' ? 'woman' : 'man'}, {profile.ageY}</span><b>Personalize<span aria-hidden="true"> →</span></b>
              </button>
              <button className="pnx" aria-label="Not now: keep the typical body" onClick={() => { setNudge(false); markPersonal(); }}>×</button>
            </div>
          )}
          {started && calmNow && <>
            {/* phones/tablets: the answers wait in a bottom sheet so the body stays visible; desktop: a column on the right */}
            <button className="anstoggle" aria-expanded={ansOpen} aria-controls="stageanswers" onClick={() => setAnsOpen(!ansOpen)}>
              <span aria-hidden="true">💬</span> Quick answers <b>{answers.length}</b><span className="chev" aria-hidden="true">▴</span>
            </button>
            {ansOpen && <div className="sheetback" onClick={() => setAnsOpen(false)} aria-hidden="true" />}
            <div id="stageanswers" ref={ansBox} className={`stageanswers ${ansOpen ? 'open' : ''}`} role="region" aria-label="Quick answers">
              <div className="sheethead"><b>Quick answers</b><button className="x" aria-label="Close quick answers" onClick={() => setAnsOpen(false)}>×</button></div>
              {answersBlock}
            </div>
          </>}
          {started && mode === 'simple' && !calmNow && <StatusLights systems={systems} minute={minute} onRules={() => setPanel('colours')}
            weather={city && weather && hyd ? {
              city: city.name, range: `${Math.round(weather.tmin)}–${Math.round(weather.tmax)} °C`, month: weather.month,
              extra: profile.airCon ? 0 : Math.round(hyd.extraPerDayMl / 50) * 50, onChange: () => setPanel('body'),
            } : undefined}
            onJump={(m, organ) => { jump(m); setSelected(organ); setFlightKey((k) => k + 1); }} />}
          {started && mode === 'simple' && !calmNow && built.route && built.traits && (
            <div className="stagetrip">
              <Passport compact route={built.route} minute={minute} drinkAt={profile.drinkAtMin} kind={built.traits}
                onJump={(m, organ) => { jump(m); setSelected(organ); setWholeBody(false); setFlightKey((k) => k + 1); }} />
            </div>
          )}
          {started && (mode === 'detailed' || !built.route) && <Journey steps={built.journey} unit={built.journeyUnit} minute={minute} selected={selected} onPick={setSelected} />}
          {!touched && <div className="hint">{isTouch() ? 'Swipe to turn · pinch to zoom · tap an organ' : 'Drag to turn · scroll to zoom · tap an organ'}</div>}
          {!started ? null : mode === 'detailed' ? (
            <div className="legend">
              {built.legend.map((l) => <span key={l.label}><i style={{ background: l.color }} />{l.label}</span>)}
              <span className="dim">{built.dotNote}</span>
            </div>
          ) : (
            <div className="legend"><span><i style={{ background: story.color }} />{PRODUCT.name} in your body</span>
              {(selected || (chapter.focus && !wholeBody)) && <button className="wholebody" aria-label="Show the whole body" onClick={() => { setSelected(null); setWholeBody(true); setFlightKey((k) => k + 1); }}><span className="wbl">Show the whole body</span><span className="wbs" aria-hidden="true"><i>⤢</i> Whole body</span></button>}
            </div>
          )}
          <div className="credit">Anatomy: BodyParts3D © DBCLS · CC BY 4.0</div>
          {info && started && (
            <div className="organ" role="dialog" aria-label={info.name}>
              <div className="ohead"><b>{info.name}</b><button className="x" aria-label="Close" onClick={() => setSelected(null)}>×</button></div>
              {info.lines.map((l) => <div key={l.label} className="oline"><span>{l.label}</span><b>{l.value}</b></div>)}
              <p>{info.text}</p>
              <button className="evlink" onClick={() => setEvidence({ title: info.name, claims: info.claims })}><Levels ids={info.claims} claims={PRODUCT.claims} /> How do we know?</button>
            </div>
          )}
        </section>

        {started && mode === 'detailed' && <Readings you={vYou} sim={you} twin={vTwin} profile={profile} minute={minute} vitalClaims={def.vitalClaims} name={lower}
          insulin={built.insulin} energy={built.energy} onOpen={(title, claims) => setEvidence({ title, claims })} />}
      </main>

      {!started && !LEGACY_START && (
        // The first screen: the body above, ONE question here. One tap on a tile (or a search) starts the simulation.
        <section className="startsheet" aria-labelledby="start-h">
          {missText && <MissNote text={missText} onPick={chooseFood} />}
          <h1 id="start-h">What should we follow through your body?</h1>
          <SmartSearch onPick={chooseFood} big /* no autofocus: focusing opens the suggestion list over the tiles */ />
          <div className="tiles quick" role="group" aria-label="Or pick one">
            {START_TILES.map((t) => (
              <button key={t.q} className={`tile ${t.solid ? 'solid' : ''}`} style={{ ['--tc' as string]: t.color }} onClick={() => chooseFood(parseMeal(t.q))}
                aria-label={`${t.name}, ${t.sub}`}>
                <i aria-hidden="true" /><b>{t.name}</b><span>{t.sub}</span>
              </button>
            ))}
          </div>
          <p className="then">Simulated for: {profile.sex === 'female' ? 'woman' : 'man'}, age {profile.ageY} · {profile.heightCm} cm · {profile.weightKg} kg. <button className="link" onClick={() => setPanel('you')}>Personalize</button></p>
          <p className="fine">Free · Not medical advice · Nothing leaves your device</p>
        </section>
      )}
      {started && calmNow && (
        <CalmBar title={chapter.title} text={captionOf(chapterText(chapter, minute), 170)} clock={hhmm(profile.drinkAtMin + minute)} since={sinceText(minute, lower)}
          playing={playing} onPlay={togglePlay} u={u} setU={(v) => { setU(v); setPlaying(false); }} systems={systems} minute={minute}
          where={overlayRef.current?.where} onMore={() => setCalm(false)}
          eatenAt={profile.drinkAtMin} setEatenAt={(m) => setProfile({ ...profile, drinkAtMin: m })} noun={lower}
          portion={portion} onPortion={applyPortion} sizes={sizes} onRules={() => setPanel('colours')}
          story={currentParts.length ? (part, open, toggle) => <StoryCard part={part} parts={currentParts} profile={profile} overMin={overEff} open={open} onToggle={toggle} onPersonalize={() => setPanel('you')}
            onExplore={() => setPanel('explore')} onGuess={() => setYdi({})} /> : undefined} pins={pins} />
      )}
      {started && mode === 'simple' && !calmNow && <StatusStrips systems={systems} minute={minute} onSeek={jump} clock={(m) => hhmm(profile.drinkAtMin + m)} />}
      {started && mode === 'simple' && !calmNow && (
        <nav className="moments" aria-label="Steps of the journey">
          <button className="play" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
          {story.chapters.map((c, i) => (
            <button key={`${c.min}-${c.title}`} className={`moment ${i === chapterIdx ? 'on' : i < chapterIdx ? 'past' : ''}`} onClick={() => goChapter(i)}>
              {c.title}<small>{hhmm(profile.drinkAtMin + c.min)}</small>
            </button>
          ))}
        </nav>
      )}
      {LEGACY_START && !started && !bodyAsked && (
        <div className="start" role="dialog" aria-modal="true" aria-label="Tell us about you" ref={startBox} tabIndex={-1} data-autofocus>
          <BodyStart profile={profile} setProfile={setProfile} onNext={() => setBodyAsked(true)} />
        </div>
      )}

      {started && mode === 'detailed' && <TimelineBar u={u} minute={minute} playing={playing} togglePlay={togglePlay} setU={(v) => { setU(v); setPlaying(false); }}
        stages={PRODUCT.stages} stageIndex={stageIndex} jump={jump} toBed={toBed} bedLabel={hhmm(profile.bedtimeMin)} drinkAt={profile.drinkAtMin} pins={pins} />}

      {LEGACY_START && !started && bodyAsked && (
        <div className="start" role="dialog" aria-modal="true" aria-label="Choose what you ate or drank" ref={startBox} tabIndex={-1} data-autofocus>
          <div className="startbox">
            <div className="step">Step 2 of 2 · Choose</div>
            {missText && <MissNote text={missText} onPick={chooseFood} />}
            <h1>What should we follow through your body?</h1>
            <SmartSearch onPick={chooseFood} big />
            <div className="orpick">or pick one</div>
            <div className="tiles">
              {[
                { q: 'cola', name: 'Cola', sub: '1 can · 330 ml', color: '#2a120a' },
                { q: 'espresso', name: 'Espresso', sub: '1 shot', color: '#2b1608' },
                { q: 'water', name: 'Water', sub: '1 glass · 250 ml', color: '#cfe8ff' },
                { q: '1 banana', name: 'Banana', sub: '1 medium', color: '#f1de8c' },
                { q: 'beer', name: 'Beer', sub: '0.5 l', color: '#e5a823' },
                { q: 'pizza', name: 'Pizza', sub: '1 slice', color: '#e8b04a' },
                { q: '1 apple', name: 'Apple', sub: '1 medium', color: '#c8e06a' },
                { q: 'glass of milk', name: 'Milk', sub: '1 glass · 250 ml', color: '#f4f1ea' },
              ].map((t) => (
                <button key={t.q} className={`tile ${['1 banana', 'pizza', '1 apple'].includes(t.q) ? 'solid' : ''}`} style={{ ['--tc' as string]: t.color }} onClick={() => chooseFood(parseMeal(t.q))}>
                  <i aria-hidden="true" /><b>{t.name}</b><span>{t.sub}</span>
                </button>
              ))}
            </div>
            <p className="then">Then watch it move through your body, minute by minute. <button className="link" onClick={() => setBodyAsked(false)}>← Back to you</button></p>
          </div>
        </div>
      )}
      {notice && (
        <div className="drawer-wrap center" onMouseDown={(e) => { if (e.target === e.currentTarget) setNotice(null); }}>
          <div ref={noticeBox} className="noticebox" role="alertdialog" aria-modal="true" aria-label={`${notice.name} is not ready yet`}>
            <h2>{notice.name} is still in research</h2>
            <p>We only show numbers we can back with scientific studies, so this one isn’t ready yet. The closest foods we do have:</p>
            {/* phase P5 (AU-B6): no dead end, the three closest foods of the database (the same search as the search box) */}
            <div className="nbtns">
              {closestFoods(notice.name).map((x, i) => <button key={x.text} className={i ? 'ghost' : 'primary'} autoFocus={!i} onClick={() => { setNotice(null); chooseFood(x.parts); }}>{x.text}</button>)}
              {!closestFoods(notice.name).length && <button className="primary" autoFocus onClick={() => choose(CATALOG[0])}>Show espresso</button>}
              <button className="ghost" onClick={() => setNotice(null)}>Back</button>
            </div>
          </div>
        </div>
      )}

      {leftNote && !linkNote && <div className="linknote leftout" role="status">{leftNote}<button className="x" aria-label="Close" onClick={() => setLeftNote(null)}>×</button></div>}
      {linkNote && <div className="linknote" role="status">{linkNote}<button className="x" aria-label="Close" onClick={() => setLinkNote(null)}>×</button></div>}
      {compare && <Compare current={currentParts} overMin={overEff} profile={profile} initial={compare.with} onClose={() => setCompare(null)} onVideo={kitReady && canEncode() ? makeCompareVideo : undefined} voice={vidVoice} setVoice={setVidVoice} short={shortVid} setShort={setShortVid} platform={platform} setPlatform={setPlatform} onRight={setVsParts} />}
      {ydi && started && currentParts.length > 0 && !share && <YouDrawIt parts={currentParts} profile={profile} overMin={overEff} shared={ydi.shared} onClose={closeYdi} onNone={noYdi}
        onExplore={() => { closeYdi(); setPanel('explore'); }} onReveal={setYdiCode} />}
      {share?.state === 'rec' && <div className="recbadge" role="status">{voiceRec
        ? <>● {voiceRec.stage === 'load' ? (voiceCachedHere() ? 'Getting the voice ready…' : 'Downloading the voice (once)…') : 'Making the voiceover…'} {Math.round(voiceRec.frac * 100)}% · keep this tab open</>
        : <>● Making your video… {Math.round((canEncode() ? recPct : u) * 100)}%{(() => { const e = recT0.current && canEncode() ? etaText(etaSeconds(Math.round((recPct - recT0.current.f) * 1000), Math.round((1 - recT0.current.f) * 1000), performance.now() - recT0.current.t)) : ''; return e ? ` · ${e}` : ''; })()} · keep this tab open</>}
        {canEncode() && <button className="reccancel" onClick={() => recAbort.current.abort()}>Cancel</button>}</div>}
      {share && share.state !== 'rec' && (
        <div className="drawer-wrap center" onMouseDown={(e) => { if (e.target === e.currentTarget) setShare(null); }}>
          <div ref={shareBox} className="noticebox sharebox" role="dialog" aria-modal="true" aria-label="Share">
            {share.state === 'choose' && !videoOpen && <h2 className="sharetitle">Share</h2>}
            {share.state !== 'ready' && !(share.state === 'choose' && videoOpen) && <MomentShare make={makeMoment} label="Share this moment" />}
            {share.state === 'choose' && !videoOpen && (
              <button className="ghost videoopen" aria-expanded={false} onClick={() => { setVStep(1); setVideoOpen(true); }}><span aria-hidden="true">🎬 </span>Or make a 24-hour video (Reel / TikTok)<span aria-hidden="true"> ▾</span></button>
            )}
            {share.state === 'choose' && videoOpen && <VideoSteps step={vStep} setStep={(s) => { setShare({ state: 'choose' }); setVStep(s); }}
              platforms={PLATFORMS.map((p) => ({ id: p, label: PLATFORM_LABEL[p], length: PLATFORM_LENGTH[p] }))} platform={platform} setPlatform={(p) => setPlatform(p as Platform)}
              voice={vidVoice} setVoice={setVidVoice} sound={vidSound} setSound={setVidSound} format={vFormat} setFormat={setVFormat}
              handle={handle} setHandle={(h) => { setHandle(h); try { localStorage.setItem('i24-handle', h); } catch { /* private mode */ } }}
              hooks={[`${hookPair[0].line1} ${hookPair[0].line2}`, `${hookPair[1].line1} ${hookPair[1].line2}`]} hookVar={hookVar} setHookVar={setHookVar}
              preview={vPreview} voiceNote={vStep === 2 && vidVoice && vidSound !== 'none' ? (voicePrep === 'ready' ? 'The voiceover is ready.' : voicePrep === 'busy' ? 'Making the voiceover in the background while you look…' : null) : null} msg={share.msg}
              onCompare={() => { setShare(null); setCompare({}); }} onCover={saveCover} onMake={() => startShare(vFormat)} onClose={() => setShare(null)} />}
            {share.state === 'error' && (<><h2>We couldn’t make the video</h2><p>{share.msg}</p></>)}
            {share.state === 'nosupport' && <VideoFallback makeImage={stillImage}
              onSave={async (b) => { const r = await saveFile(`${fileName}-moment.png`, b); return r === 'saved' ? 'Saved. If nothing downloaded, press and hold the picture to save it.' : r === 'declined' ? 'Not saved.' : 'Press and hold the picture to save it.'; }} />}
            {share.state === 'ready' && (<>
              <h2>Your 24-hour video</h2>
              <video src={share.url} autoPlay loop muted playsInline controls className={share.format === 'reel' ? 'v916' : 'v45'} />
              <p className="note">Suggested caption: “{share.caption ?? `${videoName}: what happens inside your body in 24 hours 👀 Which food should we test next? 👇 #Inside24h #health #nutrition`}”</p>
              {share.pin && <p className="note">Pinned comment idea: “{share.pin}”</p>}
              {share.captions && <div className="captions">
                {([['tiktok', 'TikTok caption', share.captions.tiktok], ['reels', 'Instagram caption', share.captions.reels], ['facebook', 'Facebook caption', share.captions.facebook],
                  ['shorts-title', 'YouTube Shorts title', share.captions.shorts.title], ['shorts', 'YouTube Shorts description', share.captions.shorts.description]] as const).map(([k, label, txt]) => (
                  <div key={k} className="captionrow"><b>{label}</b><pre>{txt}</pre>
                    <button className="ghost" onClick={async () => { try { await navigator.clipboard.writeText(txt); setCopied(k); } catch { setCopied(null); } }}>{copied === k ? 'Copied ✓' : 'Copy'}</button></div>))}
              </div>}
              {share.msg && <p className="note">{share.msg}</p>}
            </>)}
            {!(share.state === 'choose' && videoOpen) && <div className="nbtns">
              {share.state === 'ready' && <button className="primary" onClick={async () => {
                const r = await saveFile(`${fileName}-${share.format === 'reel' ? platform : 'feed'}${hookVar === 'B' ? '-hookB' : ''}.${share.ext}`, share.blob!);
                setShare({ ...share, msg: r === 'saved' ? 'Saved. Post it as a Reel, Story or TikTok.' : r === 'declined' ? 'Not saved.' : 'Saving files isn’t available here. Right-click the video and choose “Save video as…”.' });
              }}>Save video ({share.ext?.toUpperCase()}, {((share.blob?.size ?? 0) / 1e6).toFixed(1)} MB)</button>}
              {share.state === 'ready' && share.srt && <button className="ghost" onClick={async () => {
                // audit C16: the voiceover's words as subtitles, for YouTube / Facebook (upload it with the video)
                const r = await saveFile(`${fileName}-${share.format === 'reel' ? platform : 'feed'}${hookVar === 'B' ? '-hookB' : ''}.srt`, new Blob([share.srt!], { type: 'application/x-subrip' }));
                setShare({ ...share, msg: r === 'saved' ? 'Subtitles saved (.srt). Upload them with the video on YouTube or Facebook.' : r === 'declined' ? 'Not saved.' : 'Saving files isn’t available here.' });
              }}>Save subtitles (.srt)</button>}
              {share.state === 'ready' && <button className="ghost" onClick={() => { setVStep(1); setVideoOpen(true); setShare({ state: 'choose' }); }}>Make another</button>}
              <button className="ghost" onClick={() => setShare(null)}>Close</button>
            </div>}
          </div>
        </div>
      )}

      <Drawer open={!!evidence} title={evidence?.title ?? ''} onClose={() => setEvidence(null)}>
        <ul className="claims">{evidence?.claims.map((id) => PRODUCT.claims[id] && <ClaimRow key={id} claim={PRODUCT.claims[id]} />)}</ul>
        <LevelKey />
      </Drawer>
      <Drawer open={panel === 'body'} title="Your body" onClose={() => setPanel(null)}>
        <YourBody profile={profile} setProfile={setProfile} dose={dose} setDose={setDose} showDose={def.hasDose} />
      </Drawer>
      <Drawer open={panel === 'you'} title="Make it you" onClose={() => { setPanel(null); markPersonal(); }}>
        <BodyStart inline profile={profile} setProfile={setProfile} onNext={() => { setPanel(null); markPersonal(); }} />
      </Drawer>
      <Drawer open={panel === 'every'} title={`${PRODUCT.name} every day`} onClose={() => setPanel(null)}>
        <EveryDay productId={productId} />
      </Drawer>
      <Drawer open={panel === 'rules'} title="How the bars work" onClose={() => setPanel(null)}>
        <p className="note">The bars are our own simplified 0–100 scale, made so you can compare choices at a glance. Each rule below is tied to a study or an official guideline.</p>
        <ul className="rules">{RULES.map((r) => <li key={r.rule}><b>{r.bar}</b><span>{r.rule}</span><small>{r.source}</small></li>)}</ul>
      </Drawer>
      <Drawer open={panel === 'colours'} title="How the colors work" onClose={() => setPanel(null)}>
        <p className="note"><b className="g">Green:</b> fine, your body is working normally. <b className="y">Yellow:</b> mild stress that your body handles easily. <b className="r">Red:</b> high stress, a bigger swing that your body works harder to even out. These cut-offs are our own simple scale (level C), built on the official categories named below.</p>
        <ul className="rules">{systems.map((s) => <li key={s.key}><b>{s.label}</b><span>{s.rule}</span></li>)}</ul>
      </Drawer>
      <Drawer open={panel === 'pro'} title="Pro: your data" onClose={() => setPanel(null)}>
        <Pro parts={currentParts} profile={profile} overMin={overEff} />
      </Drawer>
      <Drawer open={panel === 'explore'} title="Try it yourself" onClose={() => setPanel(null)}>
        <Explore parts={started ? currentParts : []} profile={profile} overMin={overEff} code={whatIf} onCode={setWhatIf} onGuess={() => { setPanel(null); setYdi({}); }} />
      </Drawer>
      <Drawer open={panel === 'support'} title="Support Inside 24h" onClose={() => setPanel(null)}>
        <Support />
      </Drawer>
      <Drawer open={panel === 'about'} title="About Inside 24h" onClose={() => setPanel(null)}>
        <About onMethod={() => setPanel('method')} />
      </Drawer>
      <Drawer open={panel === 'method'} title="How we know" onClose={() => setPanel(null)}>
        <HowWeKnow />
      </Drawer>
    </div>
  );
}

function Levels({ ids, claims }: { ids: string[]; claims: Record<string, Claim> }) {
  const levels = [...new Set(ids.map((id) => claims[id]?.level).filter(Boolean))];
  return <span className="lvls">{levels.map((l) => <i key={l} className={`lv lv-${l === '?' ? 'q' : l}`}>{l}</i>)}</span>;
}

// Each row also selects the organ where that substance sits, so nobody has to aim at the 3D model.
function Where({ rows, title, minute, selected, onPick }: { rows: WhereRow[]; title: string; minute: number; selected: string | null; onPick: (organ: string | null) => void }) {
  return (
    <div className="where">
      <div className="wtitle">{title} <span>tap to show</span></div>
      {rows.map((w) => {
        const v = w.value(minute);
        const on = selected === w.organ;
        return (
          <button key={w.label} className={`wrow ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onPick(on ? null : w.organ)}>
            <span className="wl">{w.label}</span>
            <span className="wv">{v < 0.05 ? '0' : v < 10 ? v.toFixed(1) : v.toFixed(0)} <small>{w.unit}</small></span>
            <span className="wbar"><i className={w.cls} style={{ width: `${Math.min(100, (100 * v) / w.max)}%` }} /></span>
          </button>
        );
      })}
    </div>
  );
}

// Healthy zones for the range bars [R1 AHA; R2 ADA; vitals-circadian O1]. Values outside the scale are clamped.
const ZONES = {
  hr: { lo: 40, hi: 120, okLo: 60, okHi: 100 },
  bp: { lo: 80, hi: 160, okLo: 90, okHi: 120 },
  glucose: { lo: 54, hi: 200, okLo: 70, okHi: 140 }, // mg/dL; 70–140 = healthy range over a day incl. after meals (Shah 2019, 96% of time)
  spo2: { lo: 88, hi: 100, okLo: 95, okHi: 100 },
};

function RangeBar({ zone, value }: { zone: { lo: number; hi: number; okLo: number; okHi: number }; value: number }) {
  const p = (v: number) => `${Math.max(0, Math.min(100, ((v - zone.lo) / (zone.hi - zone.lo)) * 100))}%`;
  return (
    <span className="range" aria-hidden="true">
      <i className="ok" style={{ left: p(zone.okLo), width: `calc(${p(zone.okHi)} - ${p(zone.okLo)})` }} />
      <b style={{ left: p(value) }} />
    </span>
  );
}

// Where the drink is right now, as a row of circles: bigger and brighter = more of it there.
function Journey({ steps, unit, minute, selected, onPick }: {
  steps: { label: string; organ: string; amount: (m: number) => number }[]; unit: string; minute: number;
  selected: string | null; onPick: (o: string | null) => void;
}) {
  const vals = steps.map((s) => s.amount(minute));
  const max = Math.max(1e-9, ...vals);
  const lead = vals.indexOf(Math.max(...vals));
  return (
    <div className="journey" aria-label={`Where it is now, in ${unit}`}>
      {steps.map((s, i) => {
        const f = vals[i] / max;
        return (
          <span key={s.label} className="jstep">
            {i > 0 && <i className="jarrow" aria-hidden="true">→</i>}
            <button className={`jdot ${i === lead && vals[i] > 0.001 ? 'lead' : ''} ${selected === s.organ ? 'on' : ''}`} onClick={() => onPick(selected === s.organ ? null : s.organ)}
              aria-label={`${s.label}: ${vals[i].toFixed(1)} ${unit}`}>
              <span className="jc" style={{ transform: `scale(${0.35 + 0.65 * Math.sqrt(f)})`, opacity: 0.25 + 0.75 * f }} />
              <span className="jl">{s.label}</span>
            </button>
          </span>
        );
      })}
    </div>
  );
}

function Readings({ you, sim, twin, profile, minute, onOpen, vitalClaims, name, insulin, energy }: {
  you: Vitals; sim: Timeline; twin: Vitals; profile: Profile; minute: number; onOpen: (t: string, c: string[]) => void;
  vitalClaims: Record<'caffeine' | 'hr' | 'bp' | 'glucose' | 'spo2', string[]>; name: string; insulin?: Float64Array;
  energy: { total: number; absorbed: (m: number) => number };
}) {
  const g = (v: number) => formatGlucose(v, profile.glucoseUnit);
  const whole = (v: number) => v.toFixed(0);
  const rows = [
    { key: 'hr', label: 'Pulse', unit: 'bpm', y: you.hr, t: twin.hr, eff: you.effect.hr, f: whole },
    { key: 'bp', label: 'Blood pressure', unit: 'mmHg', y: you.sbp, t: twin.sbp, y2: you.dbp, t2: twin.dbp, eff: you.effect.sbp, f: whole },
    { key: 'glucose', label: 'Blood sugar', unit: profile.glucoseUnit, y: you.glucose, t: twin.glucose, eff: you.effect.glucose, f: g },
    { key: 'spo2', label: 'Oxygen', unit: '%', y: you.spo2, t: twin.spo2, eff: you.effect.spo2, f: (v: number) => v.toFixed(1) },
  ] as const;
  const asleep = at(you.asleep, minute) > 0.5;
  const caf = at(sim.conc, minute);
  return (
    <section className="readings" aria-label="Your readings">
      <div className="rtitle">Your readings <span><i className="you" />you <i className="tw" />a healthy person your size</span></div>
      <div className={`state ${asleep ? 'sleep' : ''}`}>{asleep ? 'Asleep · your body’s night rhythm' : 'Awake · resting'}</div>
      <div className="reading energy">
        <span className="rl">Energy from this {name}</span>
        <span className="rv">{Math.round(energy.absorbed(minute))}<small>/ {energy.total} kcal</small></span>
        <span className="rd">{energy.total === 0 ? 'no calories' : energy.total < 10 ? 'almost none' : 'has reached your blood so far'}</span>
        <span className="rt" />
        <span className="ebar2"><i style={{ width: `${energy.total ? (100 * energy.absorbed(minute)) / energy.total : 0}%` }} /></span>
      </div>
      {sim.doseMg >= 1 && (
        <button className="reading caf" onClick={() => onOpen('Caffeine in blood', vitalClaims.caffeine)}>
          <span className="rl">Caffeine in blood</span>
          <span className="rv">{caf.toFixed(2)}<small>mg/L</small></span>
          <span className="rd">{Math.round(at(sim.body, minute))} mg in your body</span>
          <span className="rt" />
          <Spark y={sim.conc} minute={minute} asleep={you.asleep} label="Caffeine in blood over 24 hours" unit="mg/L" />
        </button>
      )}
      {insulin && (
        <button className="reading" onClick={() => onOpen('Insulin', ['KB2', 'KK3'])}>
          <span className="rl">Insulin (above your baseline)</span>
          <span className="rv">+{at(insulin, minute).toFixed(0)}<small>mU/L</small></span>
          <span className={`rd ${at(insulin, minute) >= 1 ? 'up' : ''}`}>{at(insulin, minute) >= 1 ? 'pancreas responding to sugar' : 'back to normal'}</span>
          <span className="rt" />
          <Spark y={insulin} minute={minute} asleep={you.asleep} label="Insulin over 24 hours" unit="mU/L" />
        </button>
      )}
      {rows.map((r) => {
        const now = at(r.y, minute);
        const v2 = 'y2' in r ? at(r.y2, minute) : null;
        const tw = at(r.t, minute), tw2 = 't2' in r ? at(r.t2, minute) : null;
        const raw = at(r.eff, minute);
        const e = r.key === 'glucose' && profile.glucoseUnit === 'mmol/L' ? raw / 18.016 : raw;
        const shown = Math.abs(e) < (r.key === 'glucose' ? 0.05 : 0.5) ? 'no effect' : `${e > 0 ? '+' : ''}${e.toFixed(1)} ${r.unit}`;
        return (
          <button key={r.key} className="reading" onClick={() => onOpen(r.label, vitalClaims[r.key])}>
            <span className="rl">{r.label}</span>
            <span className="rv">{r.f(now)}{v2 !== null && `/${r.f(v2)}`}<small>{r.unit}</small></span>
            <span className={`rd ${shown === 'no effect' ? '' : 'up'}`}>{name}: {shown}</span>
            <span className="rt">healthy {r.f(tw)}{tw2 !== null && `/${r.f(tw2)}`}</span>
            {/* vitals are stored in mg/dL whatever the display unit */}
            <RangeBar zone={ZONES[r.key]} value={now} />
            <Spark y={r.y} t={r.t} minute={minute} asleep={you.asleep} warnAbove={r.key === 'glucose' ? 140 : undefined} label={`${r.label} over 24 hours`} unit={r.key === 'glucose' ? 'mg/dL' : r.unit} />
          </button>
        );
      })}
      <p className="rnote">Lines follow your body’s natural day and night. Blood sugar is a typical response, not personalized. Tap a reading to see why.</p>
      {/* phase P5 (AU-B5): the same curves as a table (lazy) */}
      <CurveTable clock={(m) => hhmm(profile.drinkAtMin + m)} series={[
        ...(sim.doseMg >= 1 ? [{ label: 'Caffeine in blood', unit: 'mg/L', y: sim.conc, f: (v: number) => v.toFixed(2) }] : []),
        ...(insulin ? [{ label: 'Insulin above baseline', unit: 'mU/L', y: insulin, f: (v: number) => v.toFixed(0) }] : []),
        ...rows.map((r) => ({ label: r.key === 'bp' ? 'Systolic blood pressure' : r.label, unit: r.unit, y: r.y, f: r.f })),
      ]} />
    </section>
  );
}

const SW = 240, SH = 34, SN = 120;
const SPARK_XS = Array.from({ length: SN + 1 }, (_, i) => minutesFromU(i / SN));

// The curve only depends on the data, so it is computed once per data change; each frame moves just the dot.
let sparkId = 0;
function Spark({ y, t, minute, asleep, warnAbove, label, unit }: { y: Float64Array; t?: Float64Array; minute: number; asleep: Float64Array; warnAbove?: number; /** phase P5: its SVG title */ label: string; unit: string }) {
  const [clip] = useState(() => `spk${sparkId++}`);
  const g = useMemo(() => {
    const ys = SPARK_XS.map((m) => at(y, m));
    const ts = t ? SPARK_XS.map((m) => at(t, m)) : null;
    let lo = Math.min(...ys, ...(ts ?? [])), hi = Math.max(...ys, ...(ts ?? []));
    if (warnAbove !== undefined && hi < warnAbove * 1.02) hi = Math.max(hi, Math.min(warnAbove, hi + (hi - lo))); // keep scale honest near the line
    if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
    const Y = (v: number) => SH - 3 - ((v - lo) / (hi - lo)) * (SH - 6);
    const p = (s: number[]) => s.map((v, i) => `${i ? 'L' : 'M'}${((i / SN) * SW).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    const same = !ts || ys.every((v, i) => Math.abs(v - ts[i]) < 1e-9);
    const night: [number, number][] = []; // where the person is asleep
    let start = -1;
    SPARK_XS.forEach((m, i) => { const s = at(asleep, m) > 0.5; if (s && start < 0) start = i; if ((!s || i === SN) && start >= 0) { night.push([start, i]); start = -1; } });
    const warnY = warnAbove !== undefined && warnAbove < hi ? Y(warnAbove) : null;
    return { Y, you: p(ys), twin: !same && ts ? p(ts) : null, night, warnY, lo: Math.min(...ys), hi: Math.max(...ys) };
  }, [y, t, asleep, warnAbove]);
  return (
    // (phase P5, AU-B5: a title and a description; the button around it reads the value, the table below has every hour)
    <svg className="spark" viewBox={`0 0 ${SW} ${SH}`} preserveAspectRatio="none" aria-hidden="true">
      <title>{label}</title>
      <desc>{`From ${g.lo.toFixed(1)} to ${g.hi.toFixed(1)} ${unit} over the day; shaded: asleep; the dot is now.`}</desc>
      {g.night.map(([a, b]) => <rect key={a} x={(a / SN) * SW} width={((b - a) / SN) * SW} y={0} height={SH} className="night" />)}
      {g.twin && <path d={g.twin} className="tw" />}
      <path d={g.you} className="you ok" />
      {g.warnY !== null && <>
        <defs><clipPath id={clip}><rect x={0} y={0} width={SW} height={g.warnY} /></clipPath></defs>
        <line x1={0} x2={SW} y1={g.warnY} y2={g.warnY} className="warnline" />
        <path d={g.you} className="you warn" clipPath={`url(#${clip})`} />
      </>}
      <circle cx={uFromMinutes(minute) * SW} cy={g.Y(at(y, minute))} r="2.5" className="dot" />
    </svg>
  );
}

const TICKS: [number, string][] = [[0, '0'], [10, '10 min'], [60, '1 h'], [360, '6 h'], [1440, '24 h']];

function TimelineBar({ u, minute, playing, togglePlay, setU, stages, stageIndex, jump, toBed, bedLabel, drinkAt, pins }: {
  stages: Stage[]; /** phase P5: the story's event pins */ pins?: ReactNode;
  u: number; minute: number; playing: boolean; togglePlay: () => void; setU: (v: number) => void;
  stageIndex: number; jump: (m: number) => void; toBed: number; bedLabel: string; drinkAt: number;
}) {
  return (
    <footer className="timeline">
      <button className="play" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
      <div className="track">
        {pins}
        <div className="rail"><i style={{ width: `${u * 100}%` }} /></div>
        {stages.map((s, i) => (
          <button key={s.min} className={`mark ${i === stageIndex ? 'on' : ''} ${i < stageIndex ? 'past' : ''}`} style={{ left: `${uFromMinutes(s.min) * 100}%` }}
            onClick={() => jump(s.min)} aria-label={`${s.title} at ${hhmm(drinkAt + s.min)}`}>
            <span className="tip">{s.title}</span>
          </button>
        ))}
        {toBed > 0 && toBed <= MAX_MIN && (
          <button className="mark bed" style={{ left: `${uFromMinutes(toBed) * 100}%` }} onClick={() => jump(toBed)} aria-label={`Bedtime ${bedLabel}`}>
            <span className="tip">Bedtime {bedLabel}</span>
          </button>
        )}
        <input type="range" min={0} max={1000} value={Math.round(u * 1000)} aria-label="Time since you had it" aria-valuetext={sinceText(minute, 'drink')}
          onChange={(e) => setU(+e.target.value / 1000)} />
        <div className="ticks">{TICKS.map(([m, l]) => <span key={l} style={{ left: `${uFromMinutes(m) * 100}%` }}>{l}</span>)}</div>
      </div>
    </footer>
  );
}

function LevelKey() {
  return (
    <div className="levelkey">
      {(['A', 'B', 'C', '?'] as const).map((l) => <div key={l}><i className={`lv lv-${l === '?' ? 'q' : l}`}>{l}</i>{LEVEL_LABEL[l]}</div>)}
    </div>
  );
}

function About({ onMethod }: { onMethod: () => void }) {
  return (
    <div className="about">
      <p><button className="link" onClick={() => window.dispatchEvent(new Event('i24-guess'))}>Guess a curve again</button> · <button className="link" onClick={onMethod}>How we know: models, evidence levels, sources →</button></p>
      <p><b>Inside 24h</b> shows what one food or drink does inside a body like yours, minute by minute for a whole day: where it goes, how much is where, and what it changes. It is free.</p>
      <h3>Not medical advice</h3>
      <p>This is an educational simulation of a typical healthy adult of your sex, age, height and weight, in your city. Real people differ a lot (the same meal can raise blood sugar twice as much in one person as in another). Do not use it to diagnose, treat, dose medicine, or decide whether you can drive. If you have diabetes, a heart, kidney or liver condition, are pregnant or take medication, ask your doctor.</p>
      <h3>Your privacy</h3>
      <p>Everything is calculated in your browser. What you type (your body, your city, your food) is not sent anywhere and is not stored by us.</p>
      <h3>How sure are we?</h3>
      <p>Every statement carries a level of evidence and its sources (tap “How do we know?”). Our estimates show how we calculated them, and anything not yet studied says so.</p>
      <LevelKey />
      <p><b>A</b> rests on consistent human studies or official bodies such as EFSA. <b>B</b> rests on human studies that are small or vary a lot. <b>C</b> is our own calculation from published numbers. <b>?</b> means nobody has measured it yet.</p>
      <h3>Data</h3>
      <p>Food values: USDA FoodData Central (SR Legacy). Glycemic index: international GI tables (Atkinson 2008). Weather: ERA5 reanalysis via Open-Meteo and NASA POWER (typical day for the month, not a live forecast).</p>
      <p>Anatomy: <a href={SOURCES.bodyparts3d.url} target="_blank" rel="noreferrer">BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International</a>.</p>
    </div>
  );
}

function Support() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); setCopied(text); } catch { setCopied(null); } };
  return (
    <div className="about support">
      <p>Inside 24h is free and has no ads. If it helped you, you can support new foods, better science and the daily videos.</p>
      <h3>PayPal</h3>
      {SUPPORT.paypalUrl
        ? <a className="primary supportbtn" href={SUPPORT.paypalUrl} target="_blank" rel="noreferrer">Donate with PayPal</a>
        : <p className="note">Coming soon.</p>}
      <h3>Crypto</h3>
      {SUPPORT.crypto.length ? SUPPORT.crypto.map((c) => (
        <div key={c.coin} className="wallet"><b>{c.coin}</b><code>{c.address}</code>
          <button className="ghost" onClick={() => copy(c.address)}>{copied === c.address ? 'Copied' : 'Copy'}</button></div>
      )) : <p className="note">Coming soon.</p>}
      <p className="note">Thank you. Every donation goes into research and the app.</p>
    </div>
  );
}

/** Phase P5 (AU-B6): the three closest foods of the database to a name (the search box's own ranking). */
function closestFoods(name: string) { try { return suggest(name, 3).filter((x) => x.parts.length); } catch { return []; } }
const YDI_SEEN = 'i24-ydi-seen'; // You Draw It shown once as the onboarding (this browser only)

/** A link asked for a food we don't have: say so plainly and offer the closest foods we do have. */
function MissNote({ text, onPick }: { text: string; onPick: (parts: Part[]) => void }) {
  const shown = text.length > 40 ? `${text.slice(0, 40)}…` : text;
  const closest = useMemo(() => { try { return suggest(text, 3).filter((x) => x.parts.length); } catch { return []; } }, [text]);
  return (
    <div className="missnote" role="status">
      <b>We don’t have “{shown}” yet.</b>
      {closest.length ? <span>Closest we have:</span> : <span>Search for something similar, or pick one below.</span>}
      {closest.length > 0 && <div className="misspicks">{closest.map((x) => <button key={x.text} onClick={() => onPick(x.parts)}>{x.text}</button>)}</div>}
    </div>
  );
}

// (audit C11, 2026-11-12: the stage no longer shows a bare error here; it shows the 2D body, Body2D.tsx, with the
// technical detail behind "Details")
function errorText(error: unknown) { return error instanceof Error ? error.message : String(error); }
