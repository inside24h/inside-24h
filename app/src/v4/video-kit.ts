// Audit C3 (2026-11-12): everything the app needs only to MAKE a video or a share picture (plan, story, hooks,
// narration, facts, captions, sound, the recorder, the share card), gathered in one module so the hosted build
// loads it as its own chunk after the first screen (AppV4.tsx loadVideoKit: when the page is idle, or at once when
// Share is tapped) instead of in the first download. Re-exports only: no logic lives here.
export { narrationFor, questionImpactS } from './video-narration';
export { arcFor, compareDiffs, compareExtras, compareFacts, factInOf, factLines } from './video-facts';
export { canEncode, captionOf, composeCmpFrame, composeCover, composeFrame, recordCompare, stampFor, record, recordFrames, saveFile, SIZE, VIDEO_COPY, videoSupportHere } from './share';
export { planVideo } from './video-plan';
export { teleScene, teleStart, teleStop, sceneOf } from './video-telemetry';
export { servingCard, after24Of, bacPeakText, endCardOf, beatCtx, CMP_SHORT, CMP_STOPS, cmpName, applyHook, climaxFx, heroOf, servingAmount, comparePlan, decafOf, gaugesAt, cafGuessRevealT, payoffMinOf, plainLatin, shortName, singlePlan, singleStops, spineFor, surgeOf, surpriseOf } from './video-story';
export { spineStops } from './video-segments'; // (phase P2: the v5 spine)
export { compareHookB, hookB, hookFor, hookForCompare, seedOf } from './video-hook';
export { captionFlags, captionsFor, PLATFORM_CUT, PLATFORM_LABEL, PLATFORM_LENGTH, PLATFORMS } from './video-caption';
export { beatChapter, beatOrgans, camPlanOf, camSeedOf, camStyle, classOf, idleDrift, ORGAN_AT, project, quietFrame, shotOf, SIDE_X, splitPlanOf, splitPose, splitShot } from './video-cam';
export { bodyGlowAt, cardNamed, riseOf, inText, isLightDrink, paletteAt, plainNote, plainSugar, SEG_FOCUS_V, whereCard } from './video-body';
export { drawMomentCard } from './shareCard';
export { srtOf } from './srt';
export { filmSingle, worthyCut } from './video-film'; // (phase P2b: "not video-worthy", decided on the headless timeline)
