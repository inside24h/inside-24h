// Test helper (not part of the app), phase 4h: films a video's TIMELINE headless, through the very drawing functions
// the exporter uses (share.ts drawFrame / drawCmpFrame, which record what they draw: video-telemetry teleFrame) and the
// scene the exporter sets for each frame (AppV4 startShare: shotOf / splitShot, the lead, video-telemetry sceneOf),
// with a canvas stand-in instead of WebGL. The result is judged by the same checkTimeline as a rendered video's
// <video>.timeline.json (npm run qc:render).
import { AUDIT_PROFILE, auditCompare, auditSingle, singleFilmIn, type AuditItem } from './text-audit';
import { captioner, drawCmpFrame, type CmpOverlay, type Light } from './share';
import type { CapLine } from './video-captions';
import { bacPeakText, cmpName, gaugesAt, servingAmount } from './video-story';
import { beatChapter, beatOrgans, splitPlanOf, splitShot } from './video-cam';
import { plainSugar } from './video-body';
import { FPS, type Cut, type Plan } from './video-plan';
import { sceneOf, teleScene, teleStart, teleStop, type Timeline } from './video-telemetry';
import type { Analysis } from './analyze';
import type { Profile } from '../science/profile';
import { numbersOf } from './story/foodStory';
import { teleNumsOf } from './video-telemetry';
import { fakeCtx, filmSingle } from './video-film';

// (phase P2b: fakeCtx and the single video's film live in the app's video kit, video-film.ts: the generator decides a
// cut on the same headless timeline these tests judge)
export { fakeCtx };
const SRC = { width: 1080, height: 1920 } as unknown as HTMLCanvasElement;
const LIGHTS: Light[] = [{ icon: '⚡', label: 'Blood sugar', level: 0 }, { icon: '❤', label: 'Heart', level: 0 }, { icon: '💧', label: 'Water', level: 0 }, { icon: '🧠', label: 'Brain', level: 0 }];

/** A single video's timeline, filmed as AppV4 films it (startShare: camPlanOf, cue → shotOf, the lead). */
/** (phase 4l: `p`, the profile the item was analyzed with: a first sip just before bedtime, as a render at 22:50 has it)
 *  (phase P2b: the video the generator makes for `cut`: maybe a shorter cut, video-film worthyCut; its plan says which) */
export function filmSingleTimeline(it: AuditItem, cut: Cut, p: Profile = AUDIT_PROFILE): Timeline {
  const o = auditSingle(it.x, cut, 'A', p, it.vname);
  return filmSingle(singleFilmIn(it.x, o, o.plan.cut ?? cut, p));
}

/** A comparison's timeline, filmed as AppV4 films it (startCompare: splitPlanOf, cue → splitShot). */
/** (phase P4 close-out: with `voice`, the voiceover as placed, its captions drawn over the frames as the exporter does) */
export function filmCompareTimeline(a: Analysis, b: Analysis, cut: Cut, voice?: { lines: CapLine[]; pauses?: number[][] }): Timeline {
  const c = auditCompare(a, b, cut), plan = c.cp.plan, g = c.cp.guess, ctx = fakeCtx();
  const sides = (fr: Plan['frames'][number]) => ([[a, fr.title], [b, fr.titleB]] as const).map(([x, title]) => beatOrgans(title, beatChapter(x.built.story.chapters, { ...fr, title }).focus).organs) as [string[], string[]];
  const split = splitPlanOf(plan.frames, sides);
  teleStart({ kind: 'compare', cut, seconds: plan.seconds, fps: FPS, hook: c.hook, name: `${c.an} vs ${c.bn}`, nums: [...teleNumsOf(numbersOf(a, AUDIT_PROFILE)), ...teleNumsOf(numbersOf(b, AUDIT_PROFILE), 'b:')],
    // (phase P2b, M11: the axes its end frame chose, cmpEndOf)
    ...(plan.cmp5?.end ? { story: { guess: !!c.cp.guess, cheat: 0, alcohol: [a, b].some((x) => (x.built.alcoholG ?? 0) > 1), endAxes: plan.cmp5.end.lines.filter((l) => l.kind === 'axis').length } } : {}) });
  const caps = captioner(voice ?? null, 1080, 1920);
  for (const [i, fr] of plan.frames.entries()) {
    const m = Math.min(1440, fr.m), card = fr.beat === 'hold' || fr.beat === 'hook';
    const shot = splitShot(fr, card ? sides(fr).flat() : [], split);
    const sa = sceneOf(fr, a.built.story.chapters, shot, null), sb = sceneOf({ ...fr, title: fr.titleB, cap: fr.capB }, b.built.story.chapters, shot, null);
    teleScene({ ...sa, shotB: sb.shot, litB: sb.lit, topicB: sb.topic });
    const side = (x: Analysis, cap: string | undefined): CmpOverlay['a'] => {
      const gs = gaugesAt(x.built, m, 'mmol/L', x.glucose !== undefined), gg = gs.find((z) => z.curve) ?? gs[0];
      // (phase 4j: the end card's blood sugar line and the serving as AppV4 startCompare says them)
      return { name: cmpName(x.label), color: x.color, step: x.built.story.chapters[0].title, caption: cap ?? '', sugar: '', sugarLevel: 0, lights: LIGHTS, serving: servingAmount(x),
        gauge: gg ? { ...gg, at: null } : null, alcohol: (x.built.alcoholG ?? 0) > 1, summary: { kcal: x.kcal, sugarPeak: plainSugar(x.sugarPeak, '', x.macros.availCarbs), bac: bacPeakText(x.built), worst: LIGHTS.map((l) => ({ ...l, note: 'fine all day' })) } } as CmpOverlay['a'];
    };
    const ov = { hook: c.hook, guess: !!g, clock: '22:00', progress: fr.u ?? 0, handle: '@inside24h', verdict: c.cp.verdict, answer: g ? { a1: g.answer1, a2: g.answer2, recap: g.recap, kind: g.kind, winner: g.winner } : undefined,
      a: side(a, fr.cap), b: side(b, fr.capB) } as CmpOverlay;
    caps(ctx, i, () => drawCmpFrame(ctx, 1080, 1920, SRC, ov, fr, plan, null));
  }
  return teleStop()!;
}
