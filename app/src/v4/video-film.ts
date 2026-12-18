// Phase P2b ("not video-worthy", owner decision 2026-12-13): a single video's TIMELINE, filmed headless from its finished
// plan through the very drawing functions the exporter uses (share.ts drawFrame, which records what it draws:
// video-telemetry teleFrame) and the scene the exporter sets for each frame (AppV4 startShare: camPlanOf, shotOf, the
// lead, video-telemetry sceneOf), with a canvas stand-in instead of WebGL. No GPU, no DOM. The generator (text-audit
// makeSingle, AppV4 reelPlan) uses it to decide a cut on the REAL honest density, not the plan's estimate; the tests
// (telemetry.testutil) film every video with it. Part of the video kit (lazy), never of the first download.
import { captioner, drawFrame, type Light, type Overlay } from './share';
import type { CapLine } from './video-captions';
import { after24Of, cafGuessRevealT, gaugesAt } from './video-story';
import { beatChapter, beatOrgans, camPlanOf, camSeedOf, camStyle, classOf, nextLead, shotOf } from './video-cam';
import { inText, plainNote, presentAt, SEG_FOCUS_V } from './video-body';
import { worstMoment } from './status';
import { seedOf } from './video-hook';
import { FPS, type Cut, type Plan } from './video-plan';
import { density5, sceneOf, SPINE, teleScene, teleStart, teleStop, type TeleNum, type Timeline } from './video-telemetry';
import type { Analysis } from './analyze';
import type { SegId } from '../scene/segments';

/** A 2D canvas stand-in: text widths at `w` × the font size per character (Geist averages ~0.56). */
// (phase 4i: the same widths; the font size parsed once per font, and a drawing call makes no new function each time)
export function fakeCtx(w = 0.56): CanvasRenderingContext2D {
  const st: Record<string, unknown> = { font: '10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1 };
  const stack: Record<string, unknown>[] = [];
  let pxFont = '', pxV = 10;
  const px = () => { const f = String(st.font); if (f !== pxFont) { pxFont = f; pxV = Number(/(\d+(?:\.\d+)?)px/.exec(f)?.[1] ?? 10); } return pxV; };
  const chars = (s: string) => (/[\uD800-\uDFFF]/.test(s) ? [...s].length : s.length);
  const grad = { addColorStop() {} }, noop = () => {};
  const fns: Record<string, unknown> = { measureText: (s: string) => ({ width: chars(s) * px() * w }), save: () => { stack.push({ ...st }); }, restore: () => { Object.assign(st, stack.pop()); },
    createLinearGradient: () => grad, createRadialGradient: () => grad };
  return new Proxy(st, { get: (t, k: string) => (k in fns ? fns[k] : k in t ? t[k] : noop), set: (t, k: string, v) => { t[k] = v; return true; } }) as unknown as CanvasRenderingContext2D;
}
const SRC = { width: 1080, height: 1920 } as unknown as HTMLCanvasElement;
const LIGHTS: Light[] = [{ icon: '⚡', label: 'Blood sugar', level: 0 }, { icon: '❤', label: 'Heart', level: 0 }, { icon: '💧', label: 'Water', level: 0 }, { icon: '🧠', label: 'Brain', level: 0 }];

/** What a single video's film needs besides its plan: the model run, the hook, the name, the end card, the story's
 *  numbers and what the story holds (video-telemetry teleStart). */
export interface FilmSingleIn {
  x: Analysis; plan: Plan; cut: Cut; hook: { line1: string; line2: string }; name: string; hero?: Overlay['hero']; after24?: Overlay['after24'];
  nums: TeleNum[]; story?: NonNullable<Parameters<typeof teleStart>[0]['story']>;
  /** phase P4 close-out: the voiceover as placed (video-narration placeClips): its word-by-word captions are drawn over
   *  the frames as the exporter draws them (share.ts captioner), so the timeline holds what is said, and when */
  voice?: { lines: CapLine[]; pauses?: number[][] };
}

/** A single video's timeline, filmed as AppV4 films it (startShare: camPlanOf, cue → shotOf, the lead). */
// (the last film is kept: the generator films the cut it chooses last, and a test films that same plan next)
let lastFilm: { plan: Plan; cut: Cut; nums: TeleNum[]; tl: Timeline } | null = null;
export function filmSingle(f: FilmSingleIn): Timeline {
  if (f.voice) return filmOnce(f); // (a voiced film is never kept: the generator films without a voice)
  if (lastFilm && lastFilm.plan === f.plan && lastFilm.cut === f.cut && lastFilm.nums.length === f.nums.length) return lastFilm.tl;
  const tl = filmOnce(f);
  lastFilm = { plan: f.plan, cut: f.cut, nums: f.nums, tl };
  return tl;
}
function filmOnce(f: FilmSingleIn): Timeline {
  const { x, plan } = f, b = x.built, chapters = b.story.chapters;
  const cam = camPlanOf(plan.frames, camStyle(classOf(b), camSeedOf(seedOf(f.name), b.energy.total)), chapters);
  const hook = `${f.hook.line1}\n${f.hook.line2}`, ctx = fakeCtx();
  let lead: SegId | null = null, leadM = -1;
  teleStart({ kind: 'single', cut: f.cut, seconds: plan.seconds, fps: FPS, hook, name: f.name, nums: f.nums, ...(f.story ? { story: f.story } : {}) });
  const cafT = cafGuessRevealT(plan); // (as AppV4 recCafT)
  const summary = x.systems.map((s) => { const w = worstMoment(s), l = s.levels[w] as 0 | 1 | 2; return { icon: '•', label: s.label, level: l, unknown: !!s.unknown, note: plainNote(s.key as Parameters<typeof plainNote>[0], l, w, b, inText(w), !!s.unknown) }; }); /* (phase 4l: the end card's lines as AppV4 says them, video-body plainNote) */
  const caps = captioner(f.voice ?? null, 1080, 1920);
  try {
    for (const [i, fr] of plan.frames.entries()) {
      const m = Math.min(1440, fr.m);
      if (fr.m !== leadM) { const segs = b.route?.segs(fr.m); lead = nextLead(lead, presentAt(b, fr.m), (k) => segs?.[k]?.frac ?? 0); leadM = fr.m; }
      const ch = beatChapter(chapters, fr), bo = beatOrgans(fr.title, ch.focus);
      const shot = shotOf(fr, bo.organs, lead ? SEG_FOCUS_V[lead] : null, false, cam);
      teleScene(sceneOf(fr, chapters, shot, lead));
      const recChapter = chapters.reduce((acc, c) => ((fr.stop ?? fr.m) + 1e-6 >= c.min ? c : acc), chapters[0]);
      const gs = gaugesAt(b, m, 'mmol/L', x.glucose !== undefined, /caffeine/i.test(recChapter.title), fr.beat === 'hold' && (fr.stop ?? 0) > 0 ? bo.organs : undefined, fr.t < cafT);
      const ov = { hook, title: f.name, sub: 'Man, 35 · 175 cm · 70 kg', clock: '22:00', step: recChapter.title, caption: fr.cap ?? '', progress: fr.u ?? 0, focus: recChapter.focus,
        lights: LIGHTS, summary, handle: '@inside24h', hero: f.hero, after24: f.after24 ?? after24Of(b, x.glucose !== undefined),
        gauges: gs.map((g) => ({ ...g, at: null })), alcohol: (b.alcoholG ?? 0) > 1, solid: /bite/i.test(chapters[0]?.title ?? '') } as Overlay;
      caps(ctx, i, () => drawFrame(ctx, 1080, 1920, SRC, ov, 'reel', fr, plan, null));
    }
  } catch (e) { teleStop(); throw e; }
  return teleStop()!;
}

/** The cuts a single video may fall back to, longest first: the requested one, then each shorter one. */
export const CUT_FALLBACK: Record<Cut, readonly Cut[]> = { long: ['long', 'medium', 'short'], medium: ['medium', 'short'], short: ['short'] };

/** Phase P2b, the class-level rule "not video-worthy" (owner decision 2026-12-13): a single video is made in the
 *  requested cut only when its honest facts, measured on its headless timeline (density5), reach SPINE.FACTS_PER_10S;
 *  else in the next shorter cut that does (long → medium → short); when even the Short does not, its plan is flagged
 *  `notVideoWorthy` and no video is made (it is never padded). `make` lays a cut out, `film` films it. The chosen
 *  output's plan carries `cut`, `honestPer10` and, when flagged, `notVideoWorthy`. */
export function worthyCut<T extends { plan: Plan }>(cut: Cut, make: (c: Cut) => T, film: (o: T, c: Cut) => Timeline): T {
  let last: T | undefined;
  for (const c of CUT_FALLBACK[cut]) {
    const o = make(c), per10 = density5(film(o, c)).factsPer10;
    o.plan.cut = c; o.plan.honestPer10 = per10;
    if (per10 >= SPINE.FACTS_PER_10S - 1e-9) return o;
    last = o;
  }
  last!.plan.notVideoWorthy = true;
  return last!;
}
