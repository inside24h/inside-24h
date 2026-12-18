// "Share video": records the 3D body while the whole 24 h plays and draws a social-ready frame around it:
// a hook title, burned-in captions (most people watch muted), where the drink is and how much, the traffic lights,
// a day progress bar, and an end card with the day's summary and a call to comment. MP4 where the browser can,
// otherwise WebM. The WebGL canvas needs preserveDrawingBuffer.
// 2026-10-22 video polish: timing comes from video-plan.ts (reading-speed rule, 62-75 s long cut, ≤ 30 s short cut),
// every word stays inside the platform safe zone (SAFE below), our own soundtrack (video-audio.ts), brand fonts,
// a hook frame as the first frame (= thumbnail) and an end card that loops back to it.
import { holdsAnswer, teleFrame, teleOn, teleSaid } from './video-telemetry';
import { FPS, INTRO_S, OUTRO_S, type Plan, type VFrame } from './video-plan';
import { captionTrack, pageAt, placeCaption, duplicateOnScreen, punchTimes, CAP_FS, CAP_LH, CAP_PAD, PIN_R, type CapLine, type CapPage, type Pt } from './video-captions';
import { aacConfig, encodeSoundtrack, lastVoiceMix, playSoundtrack, renderSoundtrack2, SAMPLE_RATE, type SoundMode } from './video-audio';
import { DRIVE_WARN, SHOWS_BAC, type Gauge } from './video-body';
import { numberConflict } from './video-beats';
import { CARD_DELAY_S } from './video-narration';
import { bodyMotion, drawBloodFlow, drawBreath, drawBubbles, drawGlowPulse, drawNight, drawOrganHit, drawRewindLines, drawShockwave, drawSparks, drawSpeedLines, drawSplash, drawSunrise, drawVignette, since, speedAlpha, surgeLevel, vignetteAlpha } from './video-fx';
import { CMP_OUTRO_EXTRA_S, readChars, REWIND_S, TEASER_S } from './video-plan';
import { GUESS_CORNER_S, GUESS_FROM_S } from './video-segments';
import { uFromMinutes } from '../time';
import { CANCELLED, glRenderer, perfAdd, perfAwait, perfLog, perfNow, perfReset, perfTime } from './video-perf';

/** ALL wording of the end cards and calls to action, in one place, so the owner can change it (2026-10-24). Honest:
 *  no promise of new foods on a schedule. */
export const VIDEO_COPY = {
  ctaSingle: 'Which food should we test next? 👇',
  ctaDrink: 'Which drink should we test next? 👇', // alcohol: never "tag your drinking buddy"
  ctaCompare: 'Did you guess right? 👇',
  ctaComparePick: 'Which one would you pick? 👇', // when the video asked no guess (no clear answer for this pair)
  follow: (handle: string) => (handle ? `Follow ${handle} for the next one` : 'Follow for the next one'),
  guess2: 'Comment A or B before the end.', // (round 11: not in the video any more, Meta counts it as comment bait)
  guessChip: 'Guess before the answer.', // round 11 (research R7): the question, without a command to comment
  // round 11 (research R1): the end card's last line hands over to frame 0 (the loop)
  // (phase 4b, critique minor: a food comparison said "from the first sip"): bite, sip, or the start for a food vs a drink
  loop: (solid?: boolean, compare?: boolean, mixed?: boolean) => (compare ? (mixed ? '↻ Watch both again from the start.' : solid ? '↻ Watch both again from the first bite.' : '↻ Watch both again from the first sip.') : solid ? '↻ Now watch the first bite again.' : '↻ Now watch the first sip again.'),
  answerAt: 'Answer at 24 h.',
  fasterOut: 'Faster out ≠ better for you.', // the race with alcohol on one side (spec §4.1)
  raceLabel: { stomach: 'Out of the stomach', blood: 'Out of the blood', sugar: 'Blood sugar rise', bedtime: 'Still in you at bedtime', alcohol: 'Blood alcohol', sugarG: 'Sugar in it', kcal: 'Calories', nutrient: 'Nutrients in it' },
  smallPrint: 'Simulation for a typical body · not medical advice · anatomy: BodyParts3D, CC BY 4.0',
} as const;
/** The plan as the drawing needs it (the cues place every effect). */
export type PlanView = Pick<Plan, 'stopsU' | 'introS' | 'outroS'> & { cues?: Plan['cues']; /** phase P2: the v5 spine (video-plan withSpine) */ spine?: Plan['spine']; /** phase P2: a comparison's */ cmp5?: Plan['cmp5'] };

export type Format = 'reel' | 'feed';
export interface Light { icon: string; label: string; level: 0 | 1 | 2; /** round 5: not tracked (grey, never a green "fine") */ unknown?: boolean }
const lightCol = (l: Pick<Light, 'level' | 'unknown'>) => (l.unknown ? '#8292a7' : LIGHT[l.level]);
export interface Overlay {
  hook: string; title: string; sub: string; clock: string; step: string; caption: string;
  where?: string; color?: string; progress: number; lights: Light[];
  summary: (Light & { note: string })[]; handle: string;
  /** round 14 (critic G-3): the end card's one big number: the main gauge at the climax, its words and its range */ hero?: { big: string; small: string; /** phase 4j: a series' highest value (said "Peak: …") */ peak?: boolean };
  /** phase 4b (critique M2): the value AT 24 h, the line under "AFTER 24 HOURS" (the hero is then labelled as the peak) */ after24?: { big: string; small: string };
  stamp?: string; // big 'X MIN LATER' line
  pop?: { big: string; small: string; level: 0 | 1 | 2 }; // headline number of this moment
  // 2026-10-23 body-first video
  gauges?: PinnedGauge[]; // where the drink is + the number that matters, pinned to their organs
  solid?: boolean;        // food (the clock says "since the first bite")
  // 2026-10-24 effects: organ positions on the frame, the organ of this moment, alcohol (wording of the end card)
  pins?: Record<string, { x: number; y: number } | null>; focus?: string | null; alcohol?: boolean;
  /** round 4: fizzy drink still in the stomach (0..1), beer foam, the main substance in the blood (0..1) */ fizz?: number; foam?: boolean; flow?: number;
}
const LIGHT = ['#3ddc84', '#ffc83d', '#ff5a5a'];
const WORD = ['Fine', 'Mild stress', 'High stress'];
// the app's own fonts (self-hosted, assets/fonts), with system fallbacks
const SANS = '"Geist", system-ui, "Segoe UI", Roboto, sans-serif';
const SERIF = '"I24 Figures", "Instrument Serif", Georgia, "Times New Roman", serif'; // (phase 4c: figures from Geist, fonts.css: the serif "1" read as "l")
const EMOJI = `"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", ${SANS}`;
export const SIZE: Record<Format, [number, number]> = { reel: [1080, 1920], feed: [1080, 1350] };
/** Video bitrate: high enough that the platforms' own re-encode starts from a clean picture, small enough to upload
 *  quickly (≈ 70 MB for 70 s). */
export const VIDEO_BITRATE = 8_000_000;

/** SAFE ZONES on the 1080×1920 frame: where TikTok, Instagram/Facebook Reels and YouTube Shorts draw their own
 *  buttons and text. Every word we draw stays inside (tested in share.test.ts). Union of the platforms' published
 *  templates (Shorts: top 288 / bottom 672 / right 192 are ad numbers; organic UI is smaller) with organic
 *  screenshots: top bar (tabs, search) above 280; name, caption, sound and progress below 1320; the like / comment
 *  / share column right of 888 from y = 840 down. The body itself may run under them; only words may not.
 *  Feed (4:5) has no overlays on the picture: plain margins. */
export const SAFE: Record<Format, { top: number; bottom: number; left: number; right: number; lowFrom: number; rightLow: number }> = {
  reel: { top: 280, bottom: 1320, left: 80, right: 1000, lowFrom: 840, rightLow: 888 },
  feed: { top: 50, bottom: 1290, left: 60, right: 1020, lowFrom: 1350, rightLow: 1020 },
};

/** Waits for the brand fonts, so the first frame is never drawn in a fallback font. */
export async function loadFonts() {
  try {
    if (typeof document === 'undefined' || !document.fonts) return;
    await Promise.race([
      Promise.all([`700 40px ${SANS}`, `600 40px ${SANS}`, `400 40px ${SERIF}`].map((f) => document.fonts.load(f, 'Aa 0–9 ‰'))),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch { /* draw with the fallback fonts */ }
}

export function pickMime(): { mime: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const [mime, ext] of [['video/mp4;codecs=avc1', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm;codecs=vp8', 'webm'], ['video/webm', 'webm']] as const) {
    if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  }
  return null;
}

/**
 * Screen recording for browsers without WebCodecs: plays the same plan in real time (same captions, same reading
 * times, same soundtrack), so only the smoothness depends on the computer. `seek(minute)` moves the day; the 3D view
 * keeps drawing itself.
 */
/** Recording options: sound on/off, progress, and (2026-10-23) `prepare` (resolves once the 3D view has the video's
 *  size) and `onSettled` (called after the warm-up frames, right before the first real frame). */
export interface RecOpts { sound: boolean; onTick?: (f: number) => void; prepare?: () => Promise<void>; onSettled?: () => void;
  /** 2026-10-24: our music + effects, or effects only (the owner adds a trending song); and what the drink is like */
  soundMode?: SoundMode; soundFx?: { fizzy?: boolean; solid?: boolean; seed?: number };
  /** 2026-11-05: the voiceover, made before the soundtrack (voice-tts.ts makeVoice); null or a failure: no voice */
  voice?: () => Promise<VoiceIn | null>;
  /** Phase 2A: "Cancel" (the export stops before the next frame and rejects with CANCELLED) */ signal?: AbortSignal }
export { CANCELLED };
const checkCancel = (signal?: AbortSignal) => { if (signal?.aborted) throw new Error(CANCELLED); };
/** A wait that Cancel ends at once (the work itself may finish in the background; the voice keeps its clips). */
const orCancel = <T,>(p: Promise<T>, signal?: AbortSignal): Promise<T> => (!signal ? p : new Promise<T>((res, rej) => {
  if (signal.aborted) { rej(new Error(CANCELLED)); return; }
  const stop = () => rej(new Error(CANCELLED));
  signal.addEventListener('abort', stop, { once: true });
  p.then((v) => { signal.removeEventListener('abort', stop); res(v); }, (e) => { signal.removeEventListener('abort', stop); rej(e); });
}));
/** The voiceover track (and, v19, its placed lines and pauses for the word-by-word captions). */
type VoiceIn = { data: Float32Array; spans: [number, number][]; lines?: CapLine[]; pauses?: number[][] };
type SoundIn = { seconds: number; cues: Plan['cues']; beatFrom: number; music: boolean; fizzy?: boolean; solid?: boolean; voice?: () => Promise<VoiceIn | null> };
const soundOf = (plan: Plan, opts: RecOpts): SoundIn | null => (opts.sound ? { seconds: plan.seconds, cues: plan.cues, beatFrom: plan.introS, music: opts.soundMode !== 'sfx', ...opts.soundFx, voice: opts.voice } : null);
/** The voiceover, or null on any failure (the video is then made exactly as without it). */
const voiceOf = async (so: SoundIn): Promise<VoiceIn | null> => {
  let v: VoiceIn | null = null;
  if (so.voice) { try { v = await so.voice(); } catch { v = null; } }
  addPunches(so.cues, v, so.seconds);
  return v;
};
/** v20: the spoken key words as 'punch' cues on the video's own timeline (picture: bodyMotion; sound: video-audio),
 *  made again for every export (an earlier export's are taken out first). */
export function addPunches(cues: Plan['cues'], v: { lines?: CapLine[]; pauses?: number[][] } | null, seconds: number) {
  for (let i = cues.length - 1; i >= 0; i--) if (cues[i].kind === 'punch') cues.splice(i, 1);
  if (!v?.lines?.length) return;
  const impacts = cues.filter((c) => c.kind === 'peak' || c.kind === 'verdict').map((c) => c.t);
  for (const p of punchTimes(captionTrack(v.lines, v.pauses), impacts, seconds)) cues.push({ t: p.t, kind: 'punch', data: { v: p.v, ...(p.side !== undefined ? { side: p.side } : {}) } });
}
/** v20: the cards being read out right now (each steps aside while its line is said: the caption takes its place). */
let hushed: CapLine[] = [];
/** Sets the cards hushed at time t (the captioner, every frame; the caption tests the same way). */
export const hushCards = (lines: readonly CapLine[], t: number) => { hushed = lines.filter((l) => l.card && t >= l.t - CARD_DELAY_S - 0.2 && t < l.t + l.dur + 6); };
const isHushed = (text: string | undefined, side: 0 | 1) => !!text && hushed.some((l) => (l.side === side || l.side === 2) && l.card!.split('|').includes(text.trim()));
/** Phase P4 close-out (real-GPU samples: "64 mg of caffeine." was still being said as its card faded out for the glide):
 *  the card whose words the caption on screen is saying right now. That card stays on screen, as its caption, for as
 *  long as its words are said (until the next card comes up: the line ends by then, video-narration shownTill), even
 *  while its plate fades out for the glide. */
let reading: { card: string; side?: 0 | 1 | 2 } | null = null;
const isRead = (text: string | undefined, side: 0 | 1) => !!text && !!reading && (reading.side === undefined || reading.side === side || reading.side === 2) && reading.card.split('|').includes(text.trim());
export async function record(source: HTMLCanvasElement, format: Format, overlay: () => Overlay, seek: (minute: number, fr?: VFrame) => void,
  plan: Plan, opts: RecOpts = { sound: true }): Promise<{ blob: Blob; ext: string; audio: boolean; voice?: boolean }> {
  const fmt = pickMime();
  if (!fmt) throw new Error('This browser can’t record video.');
  await loadFonts();
  await opts.prepare?.();
  seek(0, plan.frames[0]); opts.onSettled?.();
  const [W, H] = SIZE[format];
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d')!;
  const stream = out.captureStream(FPS);
  let sound: ReturnType<typeof playSoundtrack> = null, voiced: VoiceIn | null = null;
  if (opts.sound && typeof OfflineAudioContext !== 'undefined') {
    try { const so = soundOf(plan, opts)!; voiced = await voiceOf(so); sound = playSoundtrack(await renderSoundtrack2(so.seconds, so.cues, { ...so, voice: voiced })); } catch { sound = null; }
    if (sound) stream.addTrack(sound.track);
  }
  // with a sound track, name only the container: a codecs list naming just the video codec can refuse the audio
  const withAudio = fmt.ext === 'mp4'
    ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4']
    : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mime = sound ? withAudio.find((m) => MediaRecorder.isTypeSupported(m)) ?? fmt.mime.split(';')[0] : fmt.mime;
  let rec: MediaRecorder;
  try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: VIDEO_BITRATE }); }
  catch { if (sound) { stream.removeTrack(sound.track); sound.stop(); sound = null; } rec = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: VIDEO_BITRATE }); }
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  let first: HTMLCanvasElement | null = null;
  const caps = captioner(voiced, W, H);
  return new Promise((resolve, reject) => {
    rec.onstop = () => resolve({ blob: new Blob(chunks, { type: fmt.mime.split(';')[0] }), ext: fmt.ext, audio: !!sound, voice: !!sound && !!voiced });
    rec.onerror = () => { sound?.stop(); reject(new Error('The recording failed. Please try again.')); };
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const i = Math.max(0, Math.floor(((now - t0) / 1000) * FPS)); // the first rAF time can be a little before t0
      if (i >= plan.frames.length) { cancelAnimationFrame(raf); rec.stop(); sound?.stop(); stream.getTracks().forEach((s) => s.stop()); return; }
      const fr = plan.frames[i];
      seek(fr.m, fr);
      caps(ctx, i, () => { drawFrame(ctx, W, H, source, overlay(), format, fr, plan, first); if (!first) first = snapshot(out); });
      opts.onTick?.(i / plan.frames.length);
      raf = requestAnimationFrame(frame);
    };
    rec.start(250); sound?.start();
    raf = requestAnimationFrame(frame);
  });
}
/** v19b: the cold open and the first minutes follow the bite or sip from the mouth down the food pipe: captions keep
 *  clear of that whole path (mouth → esophagus → stomach), as points every ~60 px with SWALLOW_R clearance. */
export const SWALLOW_R = 70, SWALLOW_MIN = 5;
export const swallowing = (fr: { phase?: string; m: number; stop?: number }) => fr.phase === 'intro' || (fr.stop ?? fr.m) < SWALLOW_MIN;
export function swallowPath(...pts: (Pt | null)[]): Pt[] {
  const ps = pts.filter((p): p is Pt => !!p), out: Pt[] = [];
  ps.forEach((p, i) => {
    out.push({ x: p.x, y: p.y, r: SWALLOW_R });
    const q = ps[i + 1]; if (!q) return;
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 60);
    for (let k = 1; k < n; k++) out.push({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n, r: SWALLOW_R });
  });
  return out;
}
/** v19: the body's focal organ(s) on the last frame drawn (the spoken-word captions keep clear of them). */
let frameFocus: Pt[] = [];
export const lastFrameFocus = () => frameFocus;
/** v19: draws a frame, then the spoken-word caption of that moment over it (video-captions.ts): placed clear of every
 *  word on the frame and of the focal organ, left out where the screen already says the same thing. */
// (phase P4 close-out: exported for the headless film with a voice, video-film.ts, as a test speaks it)
export function captioner(v: Pick<VoiceIn, 'lines' | 'pauses'> | null, W: number, H: number) {
  const pages = v?.lines?.length ? captionTrack(v.lines, v.pauses) : [];
  const cardLines = (v?.lines ?? []).filter((l) => l.card);
  const st: CapState = {};
  return (ctx: CanvasRenderingContext2D, i: number, draw: () => void) => {
    const t = i / FPS;
    // (from just before the line, as its card comes up, until the card is gone: never the card and its caption at once)
    hushCards(cardLines, t);
    const pg = pages.length ? pageAt(pages, t) : null;
    if (!pg) { draw(); hushed = []; return; }
    reading = pg.card ? { card: pg.card, side: pg.side } : null;
    let boxes: TextBox[];
    try { boxes = logText(draw); } finally { reading = null; }
    hushed = [];
    const at = drawCaption(ctx, W, H, pg, i / FPS, boxes, frameFocus, st);
    // (phase P2b, critique M8: what is said, and where its caption went, is in the video's timeline too)
    if (at && teleOn()) teleSaid(pg.lines.map((l) => l.join(' ')).join(' '), at);
  };
}
export interface CapState { prefer?: number }
const CAP_FONT = (px: number) => `700 ${px}px ${SANS}`;
const CAP_HI = '#ffe14d';
/** One caption page at time t (TikTok style: bold white words with a black edge, the word being said in yellow).
 *  Returns where it went, or null when it was left out (no clear place, or the screen already says it). */
export function drawCaption(ctx: CanvasRenderingContext2D, W: number, H: number, pg: CapPage, t: number, boxes: TextBox[], focus: Pt[], st: CapState = {}): { x: number; y: number; w: number; h: number } | null {
  if (pg.line && !pg.card && duplicateOnScreen(pg.line, boxes)) return null;
  const S = SAFE.reel;
  ctx.save();
  // the widest line fits the narrower column (clear of the platforms' buttons, whatever height it lands at)
  let px = CAP_FS; ctx.font = CAP_FONT(px);
  const maxW = 2 * (S.rightLow - W / 2) - 2 * CAP_PAD - 8;
  const widest = Math.max(...pg.lines.map((l) => ctx.measureText(l.join(' ')).width));
  if (widest > maxW) { px = Math.max(40, Math.floor((px * maxW) / widest)); ctx.font = CAP_FONT(px); }
  const lh = (CAP_LH * px) / CAP_FS, widths = pg.lines.map((l) => ctx.measureText(l.join(' ')).width);
  const at = placeCaption(widths, boxes, focus, W, H, S, st.prefer);
  if (!at) { ctx.restore(); return null; }
  st.prefer = at.f;
  // a quick pop as the page comes in
  const age = t - pg.t0, k = age < 0.09 ? 0.9 + 0.1 * (age / 0.09) : 1;
  const cx = W / 2, cy = at.y + at.h / 2;
  ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  const sp = ctx.measureText(' ').width;
  let wi = 0;
  pg.lines.forEach((ln, r) => {
    const lw = ctx.measureText(ln.join(' ')).width;
    let x = cx - lw / 2;
    const y = at.y + CAP_PAD / 2 + r * lh + px * 0.92;
    for (const word of ln) {
      const cw = pg.words[wi++], on = !!cw && t >= cw.t0 && t < cw.t1, ww = ctx.measureText(word).width;
      ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 3;
      ctx.lineWidth = Math.max(6, px * 0.16); ctx.strokeStyle = '#000'; ctx.strokeText(word, x, y);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = on ? CAP_HI : '#ffffff';
      text(ctx, word, x, y);
      x += ww + sp;
    }
  });
  ctx.restore();
  return at;
}
const snapshot = (c: HTMLCanvasElement) => { const s = document.createElement('canvas'); s.width = c.width; s.height = c.height; s.getContext('2d')!.drawImage(c, 0, 0); return s; };

// ---------- frame-exact recording (WebCodecs + MP4 muxer) ----------
// Each video frame is rendered on purpose and stamped at exactly 1/30 s, so the result is smooth and the right
// length on any computer, even a slow one (MediaRecorder above just films the screen in real time).
// Yield to the browser without setTimeout: timers are throttled to ~1/min in background tabs, message events are not.
const yieldNow = () => new Promise<void>((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
export const canEncode = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

/** In-app browsers of social apps (Instagram, Facebook, TikTok, Snapchat, LINE…). They usually lack WebCodecs and
 *  their screen recording is unreliable, so we send people to their real browser instead. */
export const isInAppBrowser = (ua: string) => /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Bytedance|BytedanceWebview|Snapchat|\bLine\/|Twitter/i.test(ua);

/** How this browser can make the video: frame by frame (WebCodecs), by filming the screen (MediaRecorder), or not at all. */
export function videoSupport(env: { encode: boolean; mime: boolean; ua: string }): 'frames' | 'screen' | 'none' {
  if (env.encode) return 'frames';
  if (env.mime && !isInAppBrowser(env.ua)) return 'screen';
  return 'none';
}
export const videoSupportHere = () => videoSupport({ encode: canEncode(), mime: !!pickMime(), ua: typeof navigator === 'undefined' ? '' : navigator.userAgent });

/** H.264 config this browser can encode at W×H: High, then Main, then Baseline (all level 4.0+, enough for 1080×1920 @ 30). */
async function h264Config(W: number, H: number): Promise<VideoEncoderConfig> {
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42003e']) {
    for (const hw of ['no-preference', 'prefer-software'] as const) {
      const c: VideoEncoderConfig = { codec, width: W, height: H, bitrate: VIDEO_BITRATE, bitrateMode: 'variable', framerate: FPS, avc: { format: 'avc' }, hardwareAcceleration: hw };
      try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch { /* try the next one */ }
    }
  }
  throw new Error('This browser cannot encode H.264 video. Please try Chrome, Edge or Safari.');
}

/** Encodes frames drawn by `draw(i)` into an MP4 (plus our soundtrack when `sound` is given). Shared by the single
 *  video and the comparison video. Throttled by the encoder's queue; the encoded chunks (~8 Mbit/s) are kept until
 *  the end, as the in-memory muxer kept them before. */
async function encodeMp4(out: HTMLCanvasElement, count: number, draw: (i: number) => void, sound: SoundIn | null,
  onTick?: (frac: number) => void, signal?: AbortSignal): Promise<{ blob: Blob; ext: string; audio: boolean; voice?: boolean }> {
  checkCancel(signal);
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
  const W = out.width, H = out.height;
  const config = await h264Config(W, H);
  const acfg = sound ? await aacConfig() : null;
  let voiced: VoiceIn | null = null;
  if (acfg && sound) { voiced = await perfAwait('voice', orCancel(voiceOf(sound), signal)); }
  // Phase 2A: the soundtrack (it needs only the plan's cues and the voice) is rendered and encoded WHILE the frames
  // are drawn (OfflineAudioContext renders on the audio thread), not before them; the picture's chunks are kept and
  // everything is muxed at the end. Any sound failure: the same video, silent (as before).
  const audioJob: Promise<[EncodedAudioChunk, EncodedAudioChunkMetadata | undefined][] | null> = acfg && sound ? (async () => {
    try {
      const abuf = await perfAwait('soundtrack', renderSoundtrack2(sound.seconds, sound.cues, { ...sound, voice: voiced }));
      if (voiced && /vqa/.test(location.hash)) console.log('[vqa] mix', JSON.stringify(lastVoiceMix));
      const ach: [EncodedAudioChunk, EncodedAudioChunkMetadata | undefined][] = [];
      await perfAwait('audioEncode', encodeSoundtrack(abuf, acfg, (c, m) => { ach.push([c, m]); }));
      return ach;
    } catch { return null; }
  })() : Promise.resolve(null);
  const vch: [EncodedVideoChunk, EncodedVideoChunkMetadata | undefined][] = [];
  let failed: Error | null = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => { vch.push([chunk, meta]); }, error: (e) => { failed = e as Error; } });
  enc.configure(config);
  const caps = captioner(voiced, W, H), cctx = out.getContext('2d')!;
  // Phase 2A: wait for the encoder to take one frame off its queue ('dequeue'), not for the whole queue to drain
  // (flush() stalled the drawing until the encoder was idle), so drawing and encoding overlap
  const hasDequeue = 'ondequeue' in enc && !/[#&]perf=flush/.test(location.hash); // (#perf=flush: the old way, to compare)
  let dequeued: (() => void) | null = null;
  if (hasDequeue) enc.addEventListener('dequeue', () => { const r = dequeued; dequeued = null; r?.(); });
  const roomInQueue = () => new Promise<void>((r) => { dequeued = r; setTimeout(r, 250); }); // (a timer as a safety net)
  const loopT0 = performance.now();
  try {
    for (let i = 0; i < count; i++) {
      checkCancel(signal);
      perfTime('draw', () => caps(cctx, i, () => draw(i)));
      const frame = perfTime('videoFrame', () => new VideoFrame(out, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) }));
      perfTime('encodeCall', () => enc.encode(frame, { keyFrame: i % (FPS * 2) === 0 }));
      frame.close();
      perfNow().frames = i + 1;
      onTick?.((i + 1) / count);
      const tq = performance.now();
      if (hasDequeue) { while (enc.encodeQueueSize > 4 && !failed) await roomInQueue(); }
      else { while (enc.encodeQueueSize > 6 && !failed) await enc.flush(); }
      perfAdd('encoderWait', performance.now() - tq);
      if ((i + 1) % 10 === 0) await perfAwait('yield', yieldNow()); // let the progress badge repaint
      if (failed) throw failed;
    }
    await perfAwait('encoderDrain', enc.flush());
  } catch (e) { try { enc.close(); } catch { /* already closed */ } throw e; }
  enc.close();
  if (failed) throw failed;
  perfAdd('frameLoop', performance.now() - loopT0);
  const ach = await perfAwait('audioWait', audioJob);
  checkCancel(signal);
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: 'avc', width: W, height: H, frameRate: FPS },
    ...(ach ? { audio: { codec: 'aac' as const, numberOfChannels: 2, sampleRate: SAMPLE_RATE } } : {}),
    fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  if (ach) for (const [c, m] of ach) muxer.addAudioChunk(c, m);
  for (const [c, m] of vch) muxer.addVideoChunk(c, m);
  muxer.finalize();
  perfLog(`${W}x${H} ${config.codec} ${config.hardwareAcceleration} audio=${!!ach} voice=${!!voiced}`);
  return { blob: new Blob([target.buffer], { type: 'video/mp4' }), ext: 'mp4', audio: !!ach, voice: !!ach && !!voiced };
}

/** step(minute) must set the day position and render one 1/30 s frame of the 3D scene synchronously.
 *  plan = every frame of the video (video-plan.ts). With sound on and an AAC encoder available, our own
 *  soundtrack goes in as a second track; otherwise the video is silent (still valid everywhere). */
export async function recordFrames(source: HTMLCanvasElement, format: Format, overlay: () => Overlay,
  step: (minute: number, fr?: VFrame) => void, plan: Plan, opts: RecOpts = { sound: true }): Promise<{ blob: Blob; ext: string; audio: boolean; voice?: boolean }> {
  await loadFonts();
  const [W, H] = SIZE[format];
  // WebCodecs without an H.264 encoder (some Firefox / Linux builds): film the same plan in real time instead;
  // `step` renders each frame itself, so this works while the 3D view is paused for recording
  try { await h264Config(W, H); } catch (e) { if (pickMime()) return record(source, format, overlay, step, plan, opts); throw e; }
  perfReset().renderer = glRenderer(source.getContext('webgl2'));
  await perfAwait('prepare', opts.prepare?.() ?? Promise.resolve());
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const ctx = out.getContext('2d')!;
  let first: HTMLCanvasElement | null = null;
  return encodeMp4(out, plan.frames.length, (i) => {
    // settle (after the encoder setup, when the 3D view has its recording size): the liquid fades in; then the
    // camera is put at its opening shot
    if (i === 0) { perfTime('warmup', () => { for (let f = 0; f < 60; f++) step(0, plan.frames[0]); }); opts.onSettled?.(); }
    const fr = plan.frames[i];
    perfTime('step', () => step(fr.m, fr));
    perfTime('compose', () => drawFrame(ctx, W, H, source, overlay(), format, fr, plan, first));
    if (!first) first = snapshot(out); // the hook frame, for the loop back at the very end
  }, soundOf(plan, opts), opts.onTick, opts.signal);
}

/** One video frame of the plan: the main picture, plus the hook card (intro) or the end card (outro). */
export function drawFrame(ctx: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number },
  o: Overlay, format: Format, fr: VFrame, plan: PlanView | null, first: HTMLCanvasElement | null) {
  // 2026-10-23: the body-first frame (below). The 2026-10-22 layout (body in a band under panels) stays as
  // drawFrameLegacy for reference.
  drawBodyFrame(ctx, W, H, src, o, format, fr, plan, first);
}
/** The 2026-10-22 frame: hook card, headline, stamp, traffic lights and a caption plate over a band of the body. */
export function drawFrameLegacy(ctx: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number },
  o: Overlay, format: Format, fr: VFrame, plan: PlanView | null, first: HTMLCanvasElement | null) {
  // the hook card leaves first, then the headline and the panels come in (no two layers of words at once)
  const introS = plan?.introS ?? INTRO_S.long, ti = fr.k * introS;
  const hookA = fr.phase === 'intro' ? 1 - smooth((ti - (introS - 0.7)) / 0.35) : 0;
  const uiA = fr.phase === 'intro' ? smooth((ti - (introS - 0.35)) / 0.35) : 1;
  drawMain(ctx, W, H, src, o, format, { cap: fr.cap, capA: fr.capA, uiA, stopsU: plan?.stopsU, title: fr.title, plateA: fr.plateA });
  if (fr.phase === 'intro') drawIntro(ctx, W, H, o, hookA, format);
  if (fr.phase === 'outro') {
    const outS = plan?.outroS ?? OUTRO_S.long, t = fr.k * outS;
    drawOutro(ctx, W, H, o, smooth(t / 0.45), format);
    // loop: the last half second dissolves into the first frame, so a replay starts seamlessly
    if (first && t > outS - 0.5) { ctx.save(); ctx.globalAlpha = smooth((t - (outS - 0.5)) / 0.5); ctx.drawImage(first, 0, 0); ctx.restore(); }
  }
}
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// ---------- pacing: stop at the moments that matter ----------
// A day in 15 s is unreadable. Instead the video glides to each key moment (0.9 s, eased) and then lingers there
// (2.4 s, drifting slowly towards the next moment so the liquid keeps moving), like "5 minutes later…" clips.
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export function storyFrames(stops: number[], toU: (m: number) => number, fromU: (u: number) => number, holdS = 2.4, moveS = 0.9, driftFrac = 0.12): number[] {
  const s = [...new Set(stops.map((m) => Math.max(0, Math.min(1440, m))))].sort((a, b) => a - b);
  const out: number[] = [];
  let prev = s[0] ?? 0;
  s.forEach((stop, k) => {
    const next = s[k + 1] ?? stop;
    if (k > 0) { const mf = Math.round(moveS * FPS); for (let i = 1; i <= mf; i++) out.push(fromU(toU(prev) + (toU(stop) - toU(prev)) * ease(i / mf))); }
    const hf = Math.round(holdS * FPS), drift = driftFrac * (toU(next) - toU(stop));
    for (let i = 0; i < hf; i++) out.push(fromU(toU(stop) + drift * (i / hf)));
    prev = fromU(toU(stop) + drift);
  });
  return out;
}
/** "5 MIN LATER", "2 HOURS LATER" for the big stamp. */
export function stampFor(minute: number, solid = false): string {
  if (minute < 1) return solid ? 'FIRST BITE' : 'FIRST SIP';
  if (minute < 59.5) return `${Math.round(minute)} MIN LATER`;
  // under 6 h to the half hour ("1½ HOURS LATER", not a rounded-up "2 HOURS"), later to the hour
  const h = minute < 360 ? Math.round(minute / 30) / 2 : Math.round(minute / 60);
  const whole = Math.floor(h), half = h - whole >= 0.5;
  return `${whole}${half ? '½' : ''} ${h === 1 ? 'HOUR' : 'HOURS'} LATER`;
}

/** The time stamp chip ("20 MIN LATER"), left edge at x, top at y, h tall. Returns its width. */
function drawStamp(ctx: CanvasRenderingContext2D, x: number, y: number, s: string, h: number): number {
  ctx.save(); ctx.textAlign = 'left'; ctx.font = `700 ${Math.round(h * 0.62)}px ${SANS}`;
  const w = ctx.measureText(s).width + h * 0.7;
  ctx.fillStyle = 'rgba(92,211,255,.96)'; roundRect(ctx, x, y, w, h, h * 0.28); ctx.fill();
  ctx.fillStyle = '#04070c'; text(ctx, s, x + h * 0.35, y + h * 0.71);
  ctx.restore();
  return w;
}

// ---------- side-by-side comparison Reel ----------
export interface CmpSide { name: string; color: string; step: string; caption: string; where?: string; sugar: string; sugarLevel: 0 | 1 | 2; lights: Light[];
  summary: { kcal: number; sugarPeak: string; worst: (Light & { note: string })[]; /** phase 4e (critique M-A): its blood alcohol peak, as the gauge says it (video-story bacPeakText: range, body, both limits) */ bac?: string };
  gauge?: PinnedGauge | null; // 2026-10-23 split screen: this body's number, pinned to its organ
  pins?: Record<string, { x: number; y: number } | null>; alcohol?: boolean; fizz?: number; foam?: boolean; flow?: number;
  /** round 5: how much ("330 ml", "1 shot · 30 ml"), shown under the name */ serving?: string }
export interface CmpOverlay { hook: string; clock: string; progress: number; handle: string; a: CmpSide; b: CmpSide; stamp?: string; verdict?: string; solid?: boolean; /** phase 4b: a food vs a drink */ mixed?: boolean;
  /** 2026-10-24 game: the guess line, the race (0..1 per side); round 4: the answer, shown when it is decided */ guess?: boolean; race?: { a: number; b: number };
  answer?: { a1: string; a2: string; recap: string; kind: 'stomach' | 'blood' | 'sugar' | 'bedtime' | 'alcohol' | 'sugarG' | 'kcal' | 'nutrient'; winner: 0 | 1 } }

/** Comparison Reel (9:16): both bodies side by side at the top, where the whole width is free of platform buttons;
 *  the two captions stacked below, inside the safe column. Timing from planCompare (video-plan.ts). */
export async function recordCompare(canvA: HTMLCanvasElement, overlay: () => CmpOverlay,
  step: (minute: number, fr?: VFrame) => void, plan: Plan, opts: RecOpts = { sound: true }): Promise<{ blob: Blob; ext: string; audio: boolean; voice?: boolean }> {
  await loadFonts();
  perfReset().renderer = glRenderer(canvA.getContext('webgl2'));
  await perfAwait('prepare', opts.prepare?.() ?? Promise.resolve());
  const W = 1080, H = 1920;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const ctx = out.getContext('2d')!;
  let first: HTMLCanvasElement | null = null;
  return encodeMp4(out, plan.frames.length, (i) => {
    if (i === 0) { perfTime('warmup', () => { for (let f = 0; f < 60; f++) step(0, plan.frames[0]); }); opts.onSettled?.(); }
    const fr = plan.frames[i];
    perfTime('step', () => step(fr.m, fr));
    perfTime('compose', () => drawCmpFrame(ctx, W, H, canvA, overlay(), fr, plan, first));
    if (!first) first = snapshot(out);
  }, soundOf(plan, opts), opts.onTick, opts.signal);
}

/** One comparison frame: main picture + hook card (intro) or end card (outro), as drawFrame for the single video. */
export function drawCmpFrame(ctx: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number },
  o: CmpOverlay, fr: VFrame, plan: PlanView | null, first: HTMLCanvasElement | null) {
  drawSplitFrame(ctx, W, H, src, o, fr, plan, first); // 2026-10-23 split screen; the earlier layout: drawCmpFrameLegacy
}
/** The 2026-10-22 comparison frame (two small bodies at the top, two caption blocks below). */
export function drawCmpFrameLegacy(ctx: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number },
  o: CmpOverlay, fr: VFrame, plan: PlanView | null, first: HTMLCanvasElement | null) {
  const introS = plan?.introS ?? INTRO_S.long, ti = fr.k * introS;
  const hookA = fr.phase === 'intro' ? 1 - smooth((ti - (introS - 0.7)) / 0.35) : 0;
  const uiA = fr.phase === 'intro' ? smooth((ti - (introS - 0.35)) / 0.35) : 1;
  drawCmp(ctx, W, H, src, o, { cap: fr.cap ?? o.a.caption, capB: fr.capB ?? o.b.caption, capA: fr.phase === 'main' ? fr.capA : 0, uiA, stopsU: plan?.stopsU, title: fr.title, titleB: fr.titleB, plateA: fr.plateA });
  if (fr.phase === 'intro') drawCmpIntro(ctx, W, H, o, hookA);
  if (fr.phase === 'outro') {
    const outS = plan?.outroS ?? OUTRO_S.long, t = fr.k * outS;
    drawCmpOutro(ctx, W, H, o, smooth(t / 0.45));
    if (first && t > outS - 0.5) { ctx.save(); ctx.globalAlpha = smooth((t - (outS - 0.5)) / 0.5); ctx.drawImage(first, 0, 0); ctx.restore(); }
  }
}

/** Panel positions of the comparison frame (shared by drawing and tests). */
function layoutCmp(ctx: CanvasRenderingContext2D, o: CmpOverlay) {
  const S = SAFE.reel, kickY = S.top + 34;
  const head = fitWrap(ctx, o.hook, S.right - S.left, 2, 58, 40, (px) => `400 ${px}px ${SERIF}`);
  const head0 = kickY + 14 + head.px * 0.9, headLH = head.px * 1.04, headBot = head0 + (head.lines.length - 1) * headLH + head.px * 0.24;
  const stampH = 62, stampTop = headBot + 16;
  const nameY = stampTop + stampH + 58; // baseline of the two names
  const sugarTop = nameY + 18, sugarH = 58;
  const blockGap = 14, capFs = 36, capLH = 44, pad = 18;
  const blockH = pad + 30 + 12 + 3 * capLH + pad - 6;
  const blockB = S.bottom - blockH, blockA = blockB - blockGap - blockH;
  return { S, kickY, head, head0, headLH, stampH, stampTop, nameY, sugarTop, sugarH, blockA, blockB, blockH, capFs, capLH, pad };
}

function drawCmp(ctx: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number }, o: CmpOverlay,
  f: { cap: string; capB: string; capA: number; uiA: number; stopsU?: number[]; title?: string; titleB?: string; plateA?: number }) {
  const Lo = layoutCmp(ctx, o), S = Lo.S, L = S.left, R = S.right, RL = S.rightLow;
  // both bodies, side by side, big; the band reaches behind the captions and fades out
  const top = Lo.sugarTop + 10, bot = S.bottom - 40, colW = W / 2, hw = src.width / 2;
  stageBg(ctx, W, H, (top + bot) / 2);
  if (src.width && src.height) {
    for (let k = 0; k < 2; k++) {
      const half = { width: hw, height: src.height };
      const s = Math.max(colW / half.width, (bot - top) / half.height), sw = colW / s, sh = (bot - top) / s;
      ctx.drawImage(src, k * hw + (hw - sw) / 2, (src.height - sh) / 2, sw, sh, k * colW, top, colW, bot - top);
    }
    // fade the band's top and bottom into the background
    const g1 = ctx.createLinearGradient(0, top, 0, top + 160); g1.addColorStop(0, 'rgba(4,7,12,1)'); g1.addColorStop(1, 'rgba(4,7,12,0)');
    ctx.fillStyle = g1; ctx.fillRect(0, top, W, 160);
    const g2 = ctx.createLinearGradient(0, bot - 200, 0, bot); g2.addColorStop(0, 'rgba(4,7,12,0)'); g2.addColorStop(1, 'rgba(4,7,12,1)');
    ctx.fillStyle = g2; ctx.fillRect(0, bot - 200, W, 200); ctx.fillStyle = '#04070c'; ctx.fillRect(0, bot, W, H - bot);
  }
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.font = `700 28px ${SANS}`; ctx.fillStyle = '#5cd3ff'; shade(ctx, true); text(ctx, 'INSIDE 24H', L, Lo.kickY);
  if (o.handle) { ctx.textAlign = 'right'; ctx.fillStyle = '#c9d6e4'; ctx.font = `600 28px ${SANS}`; text(ctx, fit(ctx, o.handle, (R - L) / 2), R, Lo.kickY); ctx.textAlign = 'left'; }
  ctx.save(); ctx.globalAlpha = f.uiA;
  ctx.fillStyle = '#ffffff'; ctx.font = `400 ${Lo.head.px}px ${SERIF}`;
  Lo.head.lines.forEach((ln, i) => text(ctx, ln, L, Lo.head0 + i * Lo.headLH));
  shade(ctx, false);
  if (o.stamp) {
    const w = drawStamp(ctx, L, Lo.stampTop, o.stamp, Lo.stampH);
    ctx.font = `400 48px ${SERIF}`; ctx.fillStyle = '#e6edf5'; shade(ctx, true); text(ctx, o.clock, L + w + 20, Lo.stampTop + Lo.stampH * 0.72); shade(ctx, false);
  }
  // the two names and their blood sugar right now, each over its own body (top part: the whole width is safe)
  const halfL = [L, colW + 10], halfR = [colW - 10, R];
  [o.a, o.b].forEach((s, k) => {
    const x0 = halfL[k], x1 = halfR[k], cx = (x0 + x1) / 2, w = x1 - x0;
    ctx.textAlign = 'center'; shade(ctx, true);
    ctx.font = `400 50px ${SERIF}`; const nm = fit(ctx, s.name, w - 50), nw = ctx.measureText(nm).width;
    ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(cx - nw / 2 - 22, Lo.nameY - 15, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff'; text(ctx, nm, cx + 8, Lo.nameY); shade(ctx, false);
    let fs = 32; ctx.font = `700 ${fs}px ${SANS}`;
    while (fs > 22 && ctx.measureText(s.sugar).width + 44 > w) { fs -= 2; ctx.font = `700 ${fs}px ${SANS}`; }
    const sw = ctx.measureText(s.sugar).width + 44;
    ctx.fillStyle = 'rgba(6,12,20,.9)'; roundRect(ctx, cx - sw / 2, Lo.sugarTop, sw, Lo.sugarH, Lo.sugarH / 2); ctx.fill();
    ctx.strokeStyle = LIGHT[s.sugarLevel]; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = LIGHT[s.sugarLevel]; text(ctx, s.sugar, cx, Lo.sugarTop + Lo.sugarH / 2 + fs * 0.36);
    ctx.textAlign = 'left';
  });
  // VS badge between the bodies
  const vy = Lo.sugarTop + Lo.sugarH + 150;
  ctx.fillStyle = '#04070c'; ctx.beginPath(); ctx.arc(W / 2, vy, 38, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5cd3ff'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#5cd3ff'; ctx.font = `700 30px ${SANS}`; ctx.textAlign = 'center'; text(ctx, 'VS', W / 2, vy + 11); ctx.textAlign = 'left';
  // the two captions, stacked in the safe column
  ctx.save(); ctx.globalAlpha *= f.plateA ?? 1;
  [[o.a, f.cap, Lo.blockA, f.title], [o.b, f.capB, Lo.blockB, f.titleB]].forEach(([s0, cap0, y0, t0]) => {
    const s = s0 as CmpSide, cap = cap0 as string, y = y0 as number, title = (t0 as string | undefined) ?? s.step;
    ctx.fillStyle = 'rgba(6,12,20,.86)'; roundRect(ctx, L, y, RL - L, Lo.blockH, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(220,235,250,.32)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(L + Lo.pad + 10, y + Lo.pad + 20, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = `700 26px ${SANS}`; ctx.fillStyle = '#ffffff';
    const nm = fit(ctx, s.name.toUpperCase(), (RL - L) * 0.45); text(ctx, nm, L + Lo.pad + 30, y + Lo.pad + 29);
    const nx = L + Lo.pad + 30 + ctx.measureText(nm).width + 14;
    ctx.fillStyle = '#5cd3ff'; ctx.font = `700 24px ${SANS}`; text(ctx, fit(ctx, `· ${title.toUpperCase()}`, RL - Lo.pad - nx), nx, y + Lo.pad + 29);
    if (cap) {
      const c = fitWrap(ctx, cap, RL - L - 2 * Lo.pad, 3, Lo.capFs, Lo.capFs - 12, (px) => `600 ${px}px ${SANS}`);
      ctx.save(); ctx.globalAlpha *= f.capA; ctx.fillStyle = '#ffffff';
      c.lines.forEach((ln, i) => text(ctx, ln, L + Lo.pad, y + Lo.pad + 30 + 12 + c.px * 0.86 + i * Lo.capLH));
      ctx.restore();
    }
  });
  ctx.restore(); // plateA
  ctx.restore();
  // below the safe zone: small print and the day bar
  ctx.textAlign = 'left'; ctx.fillStyle = '#7a899d'; ctx.font = `500 22px ${SANS}`;
  text(ctx, shrink(ctx, 'Simulation for a typical body · not medical advice · anatomy: BodyParts3D, CC BY 4.0', R - L), L, S.bottom + 44, true);
  const py = S.bottom + 104;
  ctx.fillStyle = 'rgba(140,170,210,.22)'; roundRect(ctx, L, py, R - L, 10, 5); ctx.fill();
  ctx.fillStyle = '#5cd3ff'; roundRect(ctx, L, py, Math.max(10, (R - L) * Math.min(1, o.progress)), 10, 5); ctx.fill();
  for (const u of f.stopsU ?? []) { ctx.fillStyle = u <= o.progress + 1e-3 ? '#5cd3ff' : 'rgba(140,170,210,.55)'; ctx.beginPath(); ctx.arc(L + (R - L) * u, py + 5, 9, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#8292a7'; ctx.font = `500 24px ${SANS}`; text(ctx, '0 h', L, py + 48, true); ctx.textAlign = 'right'; text(ctx, '24 h', R, py + 48, true); ctx.textAlign = 'left';
}

function drawCmpIntro(ctx: CanvasRenderingContext2D, W: number, _H: number, o: CmpOverlay, alpha: number) {
  if (alpha <= 0.001) return;
  const S = SAFE.reel, L = S.left, R = S.right;
  ctx.save(); ctx.globalAlpha = alpha;
  const top = S.top + 40, bot = S.lowFrom + 120;
  const g = ctx.createLinearGradient(0, top - 120, 0, bot + 140);
  g.addColorStop(0, 'rgba(4,7,12,0)'); g.addColorStop(0.18, 'rgba(4,7,12,.74)'); g.addColorStop(0.8, 'rgba(4,7,12,.74)'); g.addColorStop(1, 'rgba(4,7,12,0)');
  ctx.fillStyle = g; ctx.fillRect(0, top - 120, W, bot - top + 260);
  const kY = top + 70;
  [o.a, o.b].forEach((s, k) => { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(L + 26 + k * 40, kY - 12, 24, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 4; ctx.stroke(); });
  ctx.textAlign = 'left'; ctx.fillStyle = '#5cd3ff'; ctx.font = `700 38px ${SANS}`; text(ctx, 'SIDE BY SIDE · 0–24 H', L + 108, kY);
  const room = S.lowFrom - 10 - (kY + 40);
  let best = fitWrap(ctx, o.hook, R - L, 4, 100, 56, (px) => `400 ${px}px ${SERIF}`);
  while (best.px > 56 && best.lines.length * best.px * 1.02 > room) best = fitWrap(ctx, o.hook, R - L, 4, best.px - 2, 56, (px) => `400 ${px}px ${SERIF}`);
  if (best.lines.length * best.px * 1.02 > room) best = fitWrap(ctx, o.hook, S.rightLow - L, 6, 64, 48, (px) => `400 ${px}px ${SERIF}`);
  ctx.fillStyle = '#ffffff'; ctx.font = `400 ${best.px}px ${SERIF}`; shade(ctx, true);
  best.lines.forEach((ln, i) => text(ctx, ln, L, kY + 30 + best.px * 0.92 + i * best.px * 1.02));
  shade(ctx, false);
  ctx.restore(); ctx.textAlign = 'left';
}

function drawCmpOutro(ctx: CanvasRenderingContext2D, W: number, H: number, o: CmpOverlay, alpha: number) {
  const S = SAFE.reel, L = S.left, RL = S.rightLow;
  ctx.save(); ctx.globalAlpha = alpha;
  bg(ctx, W, H);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  let y = S.top + 44;
  ctx.fillStyle = '#5cd3ff'; ctx.font = `700 32px ${SANS}`; text(ctx, 'AFTER 24 HOURS', L, y);
  y += 26;
  // one card per food: name, kcal, sugar peak, and its four lights in a 2 × 2 grid
  [o.a, o.b].forEach((s) => {
    const h = 300;
    ctx.fillStyle = 'rgba(12,21,34,.95)'; roundRect(ctx, L, y, RL - L, h, 24); ctx.fill();
    ctx.strokeStyle = 'rgba(220,235,250,.3)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(L + 40, y + 46, 16, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = `400 54px ${SERIF}`; text(ctx, fit(ctx, s.name, RL - L - 100), L + 70, y + 64);
    ctx.fillStyle = '#e6edf5'; ctx.font = `700 30px ${SANS}`;
    text(ctx, fit(ctx, `${Math.round(s.summary.kcal)} kcal · Blood sugar ${s.summary.sugarPeak}`, RL - L - 56), L + 28, y + 114);
    const cw = (RL - L - 56) / 2;
    s.summary.worst.slice(0, 4).forEach((l, j) => {
      const cx = L + 28 + (j % 2) * cw, cy = y + 150 + Math.floor(j / 2) * 72;
      ctx.fillStyle = LIGHT[l.level]; ctx.beginPath(); ctx.arc(cx + 18, cy + 22, 18, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'center'; ctx.font = `19px ${EMOJI}`; ctx.fillStyle = '#04070c'; ctx.fillText(l.icon, cx + 18, cy + 29); ctx.textAlign = 'left';
      ctx.fillStyle = '#e6edf5'; ctx.font = `700 25px ${SANS}`; text(ctx, fit(ctx, l.label, cw - 60), cx + 48, cy + 16);
      ctx.fillStyle = LIGHT[l.level]; ctx.font = `600 23px ${SANS}`; text(ctx, fit(ctx, l.note, cw - 60), cx + 48, cy + 46);
    });
    y += h + 18;
  });
  if (o.verdict) {
    const v = fitWrap(ctx, o.verdict, RL - L - 48, 2, 38, 30, (px) => `700 ${px}px ${SANS}`);
    const bh = 30 + v.lines.length * v.px * 1.2;
    ctx.fillStyle = 'rgba(61,220,132,.14)'; roundRect(ctx, L, y, RL - L, bh, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(61,220,132,.7)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = `700 ${v.px}px ${SANS}`;
    v.lines.forEach((ln, i) => text(ctx, ln, L + 24, y + 15 + v.px * 0.95 + i * v.px * 1.2));
    y += bh + 30;
  }
  const cta = fitWrap(ctx, 'Which one would you pick? 👇', RL - L, 2, 46, 32, (px) => `700 ${px}px ${SANS}`);
  ctx.fillStyle = '#ffffff'; ctx.font = `700 ${cta.px}px ${SANS}`;
  cta.lines.forEach((ln, i) => text(ctx, ln, L, y + cta.px * 0.9 + i * cta.px * 1.18));
  y += cta.px * 0.9 + (cta.lines.length - 1) * cta.px * 1.18 + 46;
  ctx.fillStyle = '#5cd3ff'; ctx.font = `600 30px ${SANS}`;
  text(ctx, fit(ctx, o.handle ? `Follow ${o.handle} · a new comparison every day` : 'A new comparison every day', RL - L), L, y);
  ctx.fillStyle = '#7a899d'; ctx.font = `500 22px ${SANS}`;
  text(ctx, shrink(ctx, 'Simulation for a typical body · not medical advice · anatomy: BodyParts3D, CC BY 4.0', S.right - L), L, S.bottom + 44, true);
  ctx.restore(); ctx.textAlign = 'left';
}

/** QA: one composed comparison frame (#cmpframe=<other food>&phase=intro|main|outro). */
export function composeCmpFrame(A: HTMLCanvasElement, o: CmpOverlay, phase: 'intro' | 'main' | 'outro'): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const ctx = c.getContext('2d')!;
  drawCmpFrame(ctx, 1080, 1920, A, o, { phase, m: 0, t: 0, capA: phase === 'main' ? 1 : 0, k: phase === 'outro' ? 0.5 : 0 }, null, null);
  return c;
}

/** One composed video frame on a canvas (QA: #frame=reel-intro / reel-main / reel-outro). */
export function composeFrame(source: HTMLCanvasElement, format: Format, o: Overlay, phase: 'intro' | 'main' | 'outro'): HTMLCanvasElement {
  const [W, H] = SIZE[format];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  // intro = exactly the video's first frame (the cover); outro = the end card fully in
  const fr: VFrame = { phase, m: 0, t: phase === 'intro' ? 2 : 0, cap: o.caption, capA: phase === 'main' ? 1 : 0, k: phase === 'outro' ? 0.5 : 0 }; // (t 2: the kinetic hook is complete on the cover)
  drawFrame(ctx, W, H, source, o, format, fr, null, null);
  return c;
}

/** Round 11 (research R8): the grid-safe cover. Platforms crop the 9:16 cover to 1:1 or 3:4 on the profile grid, so
 *  the hook (big) and a small "INSIDE 24H" series tag sit in the centre band (y 560-1360, x 90-990), over the body. */
export const COVER_BAND = { top: 560, bottom: 1360, left: 90, right: 990 } as const;
export function drawCoverFrame(ctx: CanvasRenderingContext2D, W: number, H: number, src: (CanvasImageSource & { width: number; height: number }) | null, hook: string) {
  stageBg(ctx, W, H, H * 0.45);
  if (src) drawCover(ctx, src, 0, 0, W, H);
  const B = COVER_BAND, g = ctx.createLinearGradient(0, B.top - 80, 0, B.bottom + 80);
  g.addColorStop(0, 'rgba(4,7,12,0)'); g.addColorStop(0.25, 'rgba(4,7,12,.62)'); g.addColorStop(0.75, 'rgba(4,7,12,.62)'); g.addColorStop(1, 'rgba(4,7,12,0)');
  ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, B.top - 80, W, B.bottom - B.top + 160);
  const lines = hook.split('\n').map((s) => s.trim()).filter(Boolean), w = B.right - B.left;
  const fits = lines.map((s) => fitWrap(ctx, s, w, 3, 96, 48, (px) => `400 ${px}px ${SERIF}`));
  const px = Math.min(...fits.map((f) => f.px)), all = fits.flatMap((f) => f.lines), lh = px * 1.08;
  const blockH = 64 + all.length * lh, y0 = Math.max(B.top, (B.top + B.bottom) / 2 - blockH / 2);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = `700 30px ${SANS}`; const tag = 'INSIDE 24H', tw = ctx.measureText(tag).width + 36;
  ctx.fillStyle = 'rgba(92,211,255,.16)'; roundRect(ctx, W / 2 - tw / 2, y0, tw, 46, 23); ctx.fill();
  ctx.fillStyle = ACCENT; text(ctx, tag, W / 2, y0 + 33);
  ctx.fillStyle = '#ffffff'; ctx.font = `400 ${px}px ${SERIF}`; shade(ctx, true);
  all.forEach((ln, i) => text(ctx, ln, W / 2, y0 + 64 + px * 0.9 + i * lh));
  shade(ctx, false); ctx.restore(); ctx.textAlign = 'left';
}
export function composeCover(source: HTMLCanvasElement | null, hook: string): HTMLCanvasElement {
  const [W, H] = SIZE.reel, c = document.createElement('canvas'); c.width = W; c.height = H;
  drawCoverFrame(c.getContext('2d')!, W, H, source, hook);
  return c;
}

// ---------- drawing ----------
export function bg(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const g = ctx.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.42, H * 0.8);
  g.addColorStop(0, '#0c1b2c'); g.addColorStop(1, '#04070c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ---- text helpers: every word goes through `text`, which (in tests) records its box for the safe-zone check ----
export interface TextBox { x0: number; y0: number; x1: number; y1: number; text: string; deco: boolean; /** phase 4h: its opacity */ a?: number;
  /** phase P2: the item-specific number keys it shows (comma-joined), its visual, its v5 role (video-telemetry TeleBox) */ k?: string; v?: string; r?: string }
/** Phase P2: the tag the words drawn now carry (setTag / withTag): which numbers, which visual, which role. */
let tagNow: { k?: string; v?: string; r?: string } | null = null;
const withTag = <T,>(tag: { k?: string; v?: string; r?: string } | null, fn: () => T): T => { const was = tagNow; tagNow = tag; try { return fn(); } finally { tagNow = was; } };
let textLog: TextBox[] | null = null;
/** Tests: the box of every word drawn while `fn` runs (deco = small print allowed under the platform UI). */
export function logText(fn: () => void): TextBox[] { textLog = []; try { fn(); return textLog; } finally { textLog = null; } }
/** Phase 4g: every word of the frame being drawn (always on during a body or split frame), so the gauges' pins
 *  (drawn last, flushPins) keep clear of every word. */
let frameText: TextBox[] | null = null;
const logBox = (b: TextBox) => { textLog?.push(b); frameText?.push(b); };
const fontPx = (ctx: CanvasRenderingContext2D) => Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? 16);
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, deco = false) {
  if (!s) return;
  ctx.fillText(s, x, y);
  if ((textLog || frameText) && ctx.globalAlpha > 0.02) {
    const w = ctx.measureText(s).width, px = fontPx(ctx), a = ctx.textAlign;
    const x0 = a === 'center' ? x - w / 2 : a === 'right' || a === 'end' ? x - w : x;
    logBox({ x0, x1: x0 + w, y0: y - px * 0.78, y1: y + px * 0.22, text: s, deco, a: ctx.globalAlpha, ...(tagNow?.k ? { k: tagNow.k } : {}), ...(tagNow?.v ? { v: tagNow.v } : {}), ...(tagNow?.r ? { r: tagNow.r } : {}) });
  }
}
/** Largest font (from `max` down to `min`) at which `s` wraps into at most `lines` lines of width `w`. */
function fitWrap(ctx: CanvasRenderingContext2D, s: string, w: number, lines: number, max: number, min: number, font: (px: number) => string): { px: number; lines: string[] } {
  for (let px = max; px >= min; px -= 2) {
    ctx.font = font(px);
    const ls = wrap(ctx, s, w, 99);
    if (ls.length <= lines && ls.every((l) => ctx.measureText(l).width <= w)) return { px, lines: ls };
  }
  // still too long at the smallest size: more lines rather than cutting words off (callers make room)
  ctx.font = font(min);
  return { px: min, lines: wrap(ctx, s, w, 99) };
}
/** Soft dark shadow under light text that sits over the body. */
const shade = (ctx: CanvasRenderingContext2D, on: boolean) => { ctx.shadowColor = on ? 'rgba(0,0,0,.75)' : 'transparent'; ctx.shadowBlur = on ? 14 : 0; ctx.shadowOffsetY = on ? 2 : 0; };

/** The 3D view, cover-cropped into a box (the camera keeps the drink in the middle of its view). */
function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  if (!src.width || !src.height) return;
  const s = Math.max(w / src.width, h / src.height), sw = w / s, sh = h / s;
  ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, x, y, w, h);
}

/** The app's stage background: a soft blue glow fading to near-black (v4.css .stage). */
function stageBg(ctx: CanvasRenderingContext2D, W: number, H: number, cy: number) {
  ctx.fillStyle = '#04070c'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, cy, 0, W / 2, cy, Math.max(W, H) * 0.5);
  g.addColorStop(0, '#0c1b2c'); g.addColorStop(1, 'rgba(4,7,12,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
let band: HTMLCanvasElement | OffscreenCanvas | null = null;
/** The 3D view in a horizontal band whose top and bottom fade to transparent. */
function drawBodyBand(ctx: CanvasRenderingContext2D, src: CanvasImageSource & { width: number; height: number }, W: number, y: number, h: number, fadeTop: number, fadeBot: number) {
  if (typeof OffscreenCanvas === 'undefined' && typeof document === 'undefined') { drawCover(ctx, src, 0, y, W, h); return; } // tests
  const mk = (w: number, hh: number) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, hh) : Object.assign(document.createElement('canvas'), { width: w, height: hh }));
  if (!band || band.width !== W || band.height !== h) band = mk(W, h);
  const b = band.getContext('2d') as CanvasRenderingContext2D | null;
  if (!b) { drawCover(ctx, src, 0, y, W, h); return; }
  b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, W, h);
  drawCover(b, src, 0, 0, W, h);
  b.globalCompositeOperation = 'destination-in';
  const g = b.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(fadeTop / h, 'rgba(0,0,0,1)'); g.addColorStop(1 - fadeBot / h, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  b.fillStyle = g; b.fillRect(0, 0, W, h);
  b.globalCompositeOperation = 'source-over';
  ctx.drawImage(band as CanvasImageSource, 0, y);
}

export interface MainIn { cap?: string; capA: number; uiA: number; stopsU?: number[]; title?: string; plateA?: number }
/** Positions of the panels on the main frame (shared by the drawing and the tests). */
function layoutMain(ctx: CanvasRenderingContext2D, o: Overlay, format: Format, cap = '') {
  const reel = format === 'reel', S = SAFE[format];
  const kickY = S.top + (reel ? 34 : 30);
  const head = fitWrap(ctx, o.hook, S.right - S.left, 2, reel ? 62 : 50, reel ? 44 : 38, (px) => `400 ${px}px ${SERIF}`);
  const headLH = head.px * 1.04, head0 = kickY + 14 + head.px * 0.9;
  const headBot = head0 + (head.lines.length - 1) * headLH + head.px * 0.24;
  const stampH = reel ? 68 : 60, stampTop = headBot + (reel ? 18 : 14);
  const lightsTop = stampTop + stampH + (reel ? 14 : 12), lightsH = reel ? 74 : 68;
  const lightsBot = lightsTop + lightsH;
  const capFs = reel ? 50 : 42, capLH = Math.round(capFs * 1.24), capPad = reel ? 26 : 22;
  const capFit = fitWrap(ctx, cap, S.rightLow - S.left - 2 * capPad, 3, capFs, capFs - 12, (px) => `600 ${px}px ${SANS}`);
  const plateH = capPad + 30 + 14 + Math.max(3, capFit.lines.length) * capLH + capPad - 8; // 3 lines, so it never jumps
  const plateTop = S.bottom - plateH;
  const whereH = reel ? 64 : 56, whereTop = plateTop - 14 - whereH;
  return { reel, S, kickY, head, headLH, head0, stampH, stampTop, lightsTop, lightsH, lightsBot, capFs, capLH, capPad, capFit, plateH, plateTop, whereH, whereTop };
}

function drawMain(ctx: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number }, o: Overlay, format: Format,
  f: MainIn = { cap: o.caption, capA: 1, uiA: 1 }) {
  const Lo = layoutMain(ctx, o, format, f.cap ?? ''), { reel, S } = Lo;
  const L = S.left, R = S.right, RL = S.rightLow;
  // the body, big, behind everything; centred a little above the middle so the organ in focus sits in the open
  // window between the panels at the top and the caption at the bottom. The 3D view is transparent: it sits on the
  // app's own glow, and its top and bottom edges dissolve (no visible box).
  const bTop = reel ? 220 : 120, bBot = reel ? 1420 : 1180;
  stageBg(ctx, W, H, (bTop + bBot) / 2);
  drawBodyBand(ctx, src, W, bTop, bBot - bTop, reel ? 200 : 120, reel ? 240 : 140);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';

  // brand + handle: small, always inside the safe zone (it is the watermark)
  ctx.font = `700 ${reel ? 28 : 24}px ${SANS}`; ctx.fillStyle = '#5cd3ff'; shade(ctx, true);
  text(ctx, 'INSIDE 24H', L, Lo.kickY);
  if (o.handle) { ctx.textAlign = 'right'; ctx.fillStyle = '#c9d6e4'; ctx.font = `600 ${reel ? 28 : 24}px ${SANS}`; text(ctx, fit(ctx, o.handle, (R - L) / 2), R, Lo.kickY); ctx.textAlign = 'left'; }

  ctx.save(); ctx.globalAlpha = f.uiA;
  // headline: the hook question stays up all video, so anyone who joins late knows what they are watching
  ctx.fillStyle = '#ffffff'; ctx.font = `400 ${Lo.head.px}px ${SERIF}`;
  Lo.head.lines.forEach((ln, i) => text(ctx, ln, L, Lo.head0 + i * Lo.headLH));
  shade(ctx, false);
  // time stamp + clock
  if (o.stamp) {
    const w = drawStamp(ctx, L, Lo.stampTop, o.stamp, Lo.stampH);
    ctx.font = `400 ${reel ? 54 : 46}px ${SERIF}`; ctx.fillStyle = '#e6edf5'; shade(ctx, true);
    text(ctx, o.clock, L + w + 22, Lo.stampTop + Lo.stampH * 0.72); shade(ctx, false);
  }
  // traffic lights: four chips, a dot in the light's colour + the system + the word
  const n = Math.max(1, o.lights.length), gap = 12, cw = (R - L - gap * (n - 1)) / n;
  o.lights.forEach((l, i) => {
    const x = L + i * (cw + gap), y = Lo.lightsTop, h = Lo.lightsH;
    ctx.fillStyle = 'rgba(6,12,20,.84)'; roundRect(ctx, x, y, cw, h, 16); ctx.fill();
    ctx.strokeStyle = l.level === 2 ? 'rgba(255,90,90,.85)' : l.level === 1 ? 'rgba(255,200,61,.5)' : 'rgba(140,170,210,.25)'; ctx.lineWidth = 2; ctx.stroke();
    const r = reel ? 17 : 15;
    ctx.fillStyle = LIGHT[l.level]; ctx.beginPath(); ctx.arc(x + 14 + r, y + h / 2, r, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center'; ctx.font = `${reel ? 19 : 17}px ${EMOJI}`; ctx.fillStyle = '#04070c'; ctx.fillText(l.icon, x + 14 + r, y + h / 2 + 7); ctx.textAlign = 'left';
    const tx = x + 14 + 2 * r + 10, tw = cw - (tx - x) - 8;
    ctx.fillStyle = '#e6edf5'; ctx.font = `600 ${reel ? 25 : 22}px ${SANS}`; text(ctx, fit(ctx, l.label, tw), tx, y + h * 0.43);
    ctx.fillStyle = LIGHT[l.level]; ctx.font = `700 ${reel ? 25 : 22}px ${SANS}`; text(ctx, fit(ctx, WORD[l.level], tw), tx, y + h * 0.8);
  });
  // the number of this moment, big, so it reads without sound
  if (o.pop) {
    // right edge, above the button column; the side is chosen from the tallest card (3 lines), so it never
    // switches sides between moments of the same video
    const w = reel ? 300 : 290, bigFs0 = reel ? 54 : 48, sFs = reel ? 24 : 21, sLH = reel ? 28 : 25;
    const hOf = (lines: number) => 18 + bigFs0 + 8 + lines * sLH + 12;
    ctx.font = `600 ${sFs}px ${SANS}`;
    const small = wrap(ctx, o.pop.small, w - 36, 3), h = hOf(small.length);
    let x = R - w, y = Lo.lightsBot + 14;
    if (y + hOf(3) > S.lowFrom) x = L; // would reach the platforms' button column: the left edge is safe
    if (y + h > Lo.whereTop - 10) y = Math.max(Lo.lightsBot + 8, Lo.whereTop - 10 - h);
    ctx.fillStyle = 'rgba(6,12,20,.86)'; roundRect(ctx, x, y, w, h, 22); ctx.fill();
    ctx.strokeStyle = LIGHT[o.pop.level]; ctx.lineWidth = 4; ctx.stroke();
    let fs = bigFs0; ctx.font = `700 ${fs}px ${SANS}`;
    while (fs > 30 && ctx.measureText(o.pop.big).width > w - 36) { fs -= 2; ctx.font = `700 ${fs}px ${SANS}`; }
    ctx.fillStyle = LIGHT[o.pop.level]; text(ctx, o.pop.big, x + 18, y + 14 + bigFs0 * 0.86);
    ctx.fillStyle = '#e6edf5'; ctx.font = `600 ${sFs}px ${SANS}`;
    small.forEach((ln, i) => text(ctx, ln, x + 18, y + 18 + bigFs0 + 8 + (i + 0.78) * sLH));
  }
  // where the drink is now, with its real colour
  if (o.where) {
    ctx.font = `700 ${reel ? 34 : 30}px ${SANS}`;
    const t = fit(ctx, o.where, RL - L - 92), w = ctx.measureText(t).width + 92, y = Lo.whereTop;
    ctx.fillStyle = 'rgba(6,12,20,.9)'; roundRect(ctx, L, y, w, Lo.whereH, Lo.whereH / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(220,235,250,.4)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = o.color ?? '#fff'; ctx.beginPath(); ctx.arc(L + 34, y + Lo.whereH / 2, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.stroke();
    ctx.fillStyle = '#ffffff'; text(ctx, t, L + 62, y + Lo.whereH / 2 + (reel ? 12 : 11));
  }
  // caption plate: the step in plain words, big, on a dark plate (fixed height, so it never jumps between captions)
  ctx.save(); ctx.globalAlpha *= f.plateA ?? 1;
  ctx.fillStyle = 'rgba(6,12,20,.84)'; roundRect(ctx, L, Lo.plateTop, RL - L, Lo.plateH, 26); ctx.fill();
  ctx.strokeStyle = 'rgba(140,170,210,.22)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#5cd3ff'; ctx.font = `700 ${reel ? 28 : 24}px ${SANS}`;
  text(ctx, fit(ctx, (f.title ?? o.step).toUpperCase(), RL - L - 2 * Lo.capPad), L + Lo.capPad, Lo.plateTop + Lo.capPad + 22);
  const cap = f.cap ?? '';
  if (cap) {
    const fitC = Lo.capFit; ctx.font = `600 ${fitC.px}px ${SANS}`;
    ctx.save(); ctx.globalAlpha *= f.capA; ctx.fillStyle = '#ffffff';
    fitC.lines.forEach((ln, i) => text(ctx, ln, L + Lo.capPad, Lo.plateTop + Lo.capPad + 30 + 14 + fitC.px * 0.86 + i * Lo.capLH));
    ctx.restore();
  }
  ctx.restore(); // plateA
  ctx.restore();

  // below the safe zone: small print and the day bar (fine if a platform covers them; shown in full on X)
  ctx.textAlign = 'left'; ctx.fillStyle = '#7a899d'; ctx.font = `500 ${reel ? 22 : 19}px ${SANS}`;
  text(ctx, shrink(ctx, 'Simulation for a typical body · not medical advice · anatomy: BodyParts3D, CC BY 4.0', R - L), L, S.bottom + (reel ? 44 : 34), true);
  if (reel) {
    const y = S.bottom + 104, x0 = L, x1 = R;
    ctx.fillStyle = 'rgba(140,170,210,.22)'; roundRect(ctx, x0, y, x1 - x0, 10, 5); ctx.fill();
    ctx.fillStyle = '#5cd3ff'; roundRect(ctx, x0, y, Math.max(10, (x1 - x0) * Math.min(1, o.progress)), 10, 5); ctx.fill();
    for (const u of f.stopsU ?? []) { ctx.fillStyle = u <= o.progress + 1e-3 ? '#5cd3ff' : 'rgba(140,170,210,.55)'; ctx.beginPath(); ctx.arc(x0 + (x1 - x0) * u, y + 5, 9, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#8292a7'; ctx.font = `500 24px ${SANS}`;
    text(ctx, '0 h', x0, y + 48, true); ctx.textAlign = 'right'; text(ctx, '24 h', x1, y + 48, true); ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = 'rgba(140,170,210,.22)'; ctx.fillRect(0, H - 8, W, 8);
    ctx.fillStyle = '#5cd3ff'; ctx.fillRect(0, H - 8, W * Math.min(1, o.progress), 8);
  }
}

/** Hook card (the first frame = the thumbnail): the question, huge, over the body that is already moving. */
function drawIntro(ctx: CanvasRenderingContext2D, W: number, H: number, o: Overlay, alpha: number, format: Format = 'reel') {
  if (alpha <= 0.001) return;
  const reel = format === 'reel', S = SAFE[format];
  ctx.save(); ctx.globalAlpha = alpha;
  // darken behind the words only; the body stays visible below
  const top = S.top + 40, bot = reel ? S.lowFrom + 120 : H * 0.7;
  const g = ctx.createLinearGradient(0, top - 120, 0, bot + 140);
  g.addColorStop(0, 'rgba(4,7,12,0)'); g.addColorStop(0.18, 'rgba(4,7,12,.74)'); g.addColorStop(0.8, 'rgba(4,7,12,.74)'); g.addColorStop(1, 'rgba(4,7,12,0)');
  ctx.fillStyle = g; ctx.fillRect(0, top - 120, W, bot - top + 260);
  ctx.textAlign = 'left';
  // the drop in the food's colour + the kicker
  const L = S.left, R = S.right;
  const kY = top + (reel ? 70 : 50);
  ctx.fillStyle = o.color ?? '#fff'; ctx.beginPath(); ctx.arc(L + 26, kY - 12, 26, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#5cd3ff'; ctx.font = `700 ${reel ? 38 : 32}px ${SANS}`;
  text(ctx, 'MINUTE BY MINUTE · 0–24 H', L + 72, kY);
  // the question: as big as fits in the room above the button column
  const room = (reel ? S.lowFrom - 10 : bot) - (kY + 40);
  let best = fitWrap(ctx, o.hook, R - L, 4, reel ? 104 : 84, 56, (px) => `400 ${px}px ${SERIF}`);
  while (best.px > 56 && best.lines.length * best.px * 1.02 > room) best = fitWrap(ctx, o.hook, R - L, 4, best.px - 2, 56, (px) => `400 ${px}px ${SERIF}`);
  // a very long name still doesn't fit above the button column: narrow the lines so they clear it lower down
  if (reel && best.lines.length * best.px * 1.02 > room) best = fitWrap(ctx, o.hook, S.rightLow - L, 6, 64, 48, (px) => `400 ${px}px ${SERIF}`);
  ctx.fillStyle = '#ffffff'; ctx.font = `400 ${best.px}px ${SERIF}`; shade(ctx, true);
  best.lines.forEach((ln, i) => text(ctx, ln, L, kY + 30 + best.px * 0.92 + i * best.px * 1.02));
  shade(ctx, false);
  ctx.restore(); ctx.textAlign = 'left';
}

/** End card: what the day did, who it was simulated for, and one clear question to comment on. */
function drawOutro(ctx: CanvasRenderingContext2D, W: number, H: number, o: Overlay, alpha: number, format: Format = 'reel') {
  const reel = format === 'reel', S = SAFE[format], L = S.left, RL = S.rightLow;
  ctx.save(); ctx.globalAlpha = alpha;
  bg(ctx, W, H);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  let y = S.top + (reel ? 44 : 40);
  ctx.fillStyle = '#5cd3ff'; ctx.font = `700 ${reel ? 32 : 28}px ${SANS}`; text(ctx, 'AFTER 24 HOURS', L, y);
  const t = fitWrap(ctx, o.title, S.right - L, 2, reel ? 84 : 70, 52, (px) => `400 ${px}px ${SERIF}`);
  ctx.fillStyle = '#ffffff'; ctx.font = `400 ${t.px}px ${SERIF}`;
  t.lines.forEach((ln, i) => text(ctx, ln, L, y + 16 + t.px * 0.9 + i * t.px * 1.02));
  y += 16 + t.px * 0.9 + (t.lines.length - 1) * t.px * 1.02 + (reel ? 50 : 42);
  ctx.fillStyle = '#8fa3b8'; ctx.font = `500 ${reel ? 27 : 23}px ${SANS}`; text(ctx, fit(ctx, `Simulated for: ${o.sub}`, S.right - L), L, y);
  y += reel ? 34 : 26;
  const rows = o.summary.length || 1, rowH = Math.min(reel ? 116 : 96, ((reel ? 1000 : 860) - y) / rows + (reel ? 116 : 96) - (reel ? 116 : 96));
  const rh = Math.max(reel ? 96 : 84, Math.min(reel ? 116 : 96, rowH));
  o.summary.forEach((l, i) => {
    const ry = y + i * rh;
    ctx.fillStyle = 'rgba(12,21,34,.95)'; roundRect(ctx, L, ry, RL - L, rh - 14, 22); ctx.fill();
    ctx.fillStyle = LIGHT[l.level]; ctx.beginPath(); ctx.arc(L + 50, ry + (rh - 14) / 2, 28, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center'; ctx.font = `28px ${EMOJI}`; ctx.fillStyle = '#04070c'; ctx.fillText(l.icon, L + 50, ry + (rh - 14) / 2 + 10); ctx.textAlign = 'left';
    ctx.fillStyle = '#e6edf5'; ctx.font = `700 ${reel ? 33 : 29}px ${SANS}`; text(ctx, fit(ctx, l.label, RL - L - 120), L + 100, ry + (rh - 14) * 0.45);
    ctx.fillStyle = LIGHT[l.level]; ctx.font = `600 ${reel ? 28 : 25}px ${SANS}`; text(ctx, fit(ctx, l.note, RL - L - 120), L + 100, ry + (rh - 14) * 0.82);
  });
  y += rows * rh + (reel ? 40 : 26);
  // call to action
  const cta = fitWrap(ctx, 'Which food should we test next? Comment 👇', RL - L, 2, reel ? 48 : 40, 34, (px) => `700 ${px}px ${SANS}`);
  ctx.fillStyle = '#ffffff'; ctx.font = `700 ${cta.px}px ${SANS}`;
  cta.lines.forEach((ln, i) => text(ctx, ln, L, y + cta.px * 0.9 + i * cta.px * 1.18));
  y += cta.px * 0.9 + (cta.lines.length - 1) * cta.px * 1.18 + (reel ? 52 : 44);
  ctx.fillStyle = '#5cd3ff'; ctx.font = `600 ${reel ? 32 : 28}px ${SANS}`;
  text(ctx, fit(ctx, o.handle ? `Follow ${o.handle} · a new food every day` : 'A new food every day', RL - L), L, y);
  ctx.fillStyle = '#7a899d'; ctx.font = `500 ${reel ? 22 : 19}px ${SANS}`;
  text(ctx, shrink(ctx, 'Simulation for a typical body · not medical advice · anatomy: BodyParts3D, CC BY 4.0', S.right - L), L, S.bottom + (reel ? 44 : 34), true);
  ctx.restore(); ctx.textAlign = 'left';
}

/** Phase P2: an axis word that fits its row at `min` px without a cut ("High in protein, fiber, sodium…" never): the
 *  long nutrient names said short, then the list's last items left out (each word still true of the food). */
function axisWord(ctx: CanvasRenderingContext2D, word: string, w: number, min: number): string {
  const f0 = ctx.font, at = (t: string) => { ctx.font = f0.replace(/\d+(?:\.\d+)?px/, `${min}px`); const ok = ctx.measureText(t).width <= w; ctx.font = f0; return ok; };
  if (at(word)) return word;
  let t = word.replace(/\bfree sugars\b/g, 'sugars');
  while (!at(t)) { const k = Math.max(t.lastIndexOf(', '), t.lastIndexOf(' and ')); if (k <= 0) break; t = t.slice(0, k); }
  return t;
}
/** Phase 4b (M3): a one-line text that shrinks (to `min` px) before it is ever cut (the small print, names). */
export function shrink(ctx: CanvasRenderingContext2D, t: string, w: number, min = 14) {
  let px = fontPx(ctx);
  while (px > min && ctx.measureText(t).width > w) { px -= 1; ctx.font = ctx.font.replace(/\d+(?:\.\d+)?px/, `${px}px`); }
  return fit(ctx, t, w);
}
export function fit(ctx: CanvasRenderingContext2D, t: string, w: number) {
  if (ctx.measureText(t).width <= w) return t;
  // (phase 4b, critique M3: "a nor…"): a cut is made between words, never inside one; only a single word that is
  // too wide on its own is cut by letters (callers shrink or wrap first, so this is the last resort)
  const ws = t.split(' ');
  for (let k = ws.length - 1; k >= 1; k--) { const s = ws.slice(0, k).join(' ').replace(/[\s,:;·–—-]+$/, ''); if (s && ctx.measureText(`${s}…`).width <= w) return `${s}…`; }
  let s = t; while (s.length > 3 && ctx.measureText(`${s}…`).width > w) s = s.slice(0, -1);
  return `${s}…`;
}
export function wrap(ctx: CanvasRenderingContext2D, text: string, w: number, max: number): string[] {
  // a number stays on the line of its unit ("2 h", "500 ml", "7.3 mmol/L", "3 ×"): joined by a no-break space
  const kept = text.replace(/(\d)\s+(?=(?:h|ml|g|mg|kg|cm|min|minutes|hours|mmol\/L|mg\/dL|‰|%|kcal|×)(?![\p{L}]))/gu, '$1 ');
  const words = kept.split(/[ \t\n\r]+/), lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const t = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(t).width > w && cur) { lines.push(cur); cur = word; } else cur = t;
  }
  if (cur) lines.push(cur);
  if (lines.length > max) { lines.length = max; lines[max - 1] = fit(ctx, `${lines[max - 1]}…`, w); }
  return lines;
}
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** First sentence(s) of a chapter, short enough for a caption. */
export { captionOf } from './caption-text'; // (audit C3: moved there so the first screen needs no share.ts)

type Downloads = { save: (r: { filename: string; data: Blob }) => Promise<{ status: string }> };
type ClaudeHost = { use: (name: string) => Promise<unknown> };

/** Offers the file: through the claude.ai viewer when available, otherwise a normal browser download. */
export async function saveFile(filename: string, blob: Blob): Promise<'saved' | 'declined' | 'unavailable'> {
  const host = (window as unknown as { claude?: ClaudeHost }).claude;
  const dl = host ? ((await host.use('downloads')) as Downloads | null) : null;
  if (dl) {
    try { await dl.save({ filename, data: blob }); return 'saved'; } catch (e) { return (e as { code?: string }).code === 'declined' ? 'declined' : 'unavailable'; }
  }
  if (host) return 'unavailable';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'saved';
}

// =====================================================================================================================
// BODY-FIRST FRAMES (2026-10-23 redesign; research/improvements/video-bodyfirst-2026-10-23.md)
// The owner: "people find it far more interesting to WATCH how the food goes through the body than text over the
// screen". So the 3D body now fills the whole 9:16 frame, rendered at the video's own size (AppV4 sizes the canvas
// to 1080×1920 while recording) and filmed by the video camera (video-cam.ts): wide → push in → follow the drink →
// pull back. Words are a frame around it: a short hook and the running clock at the top, one short caption at the
// bottom, and small gauges pinned to the organs (where the drink is, and the number that matters). The comparison
// is a split screen: two bodies, two colours, one clock.
// Every word still goes through `text` (safe-zone tests); the reading rule (video-plan.ts) is unchanged.
// =====================================================================================================================

/** A gauge with its organ's position on the frame (null = the organ is out of the picture). */
export type PinnedGauge = Gauge & { at?: { x: number; y: number } | null };
const ACCENT = '#5cd3ff';
const GLASS = 'rgba(6,12,20,.66)';
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** "+0:45", "+12:05", "+24:00": time since the first sip, hours:minutes. */
export function elapsedText(m: number): string {
  const r = Math.max(0, Math.min(1440, Math.floor(m + 1e-6)));
  return `+${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
}

/** Text drawn in fixed-width digit cells, so a running clock never wobbles. Returns its width. */
function monoText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, measureOnly = false): number {
  const cell = ctx.measureText('0').width;
  let w = 0;
  for (const ch of s) w += /\d/.test(ch) ? cell : ctx.measureText(ch).width;
  if (measureOnly) return w;
  // logged as one word (safe-zone tests), drawn cell by cell
  if ((textLog || frameText) && ctx.globalAlpha > 0.02) { const px = fontPx(ctx); logBox({ x0: x, x1: x + w, y0: y - px * 0.78, y1: y + px * 0.22, text: s, deco: false }); }
  let cx = x;
  const a = ctx.textAlign; ctx.textAlign = 'center';
  for (const ch of s) { const cw = /\d/.test(ch) ? cell : ctx.measureText(ch).width; ctx.fillText(ch, cx + cw / 2, y); cx += cw; }
  ctx.textAlign = a;
  return w;
}

/** The same lines, evened out: the narrowest width that still gives the same number of lines (no lonely "you."
 *  on the second line). The font (set by fitWrap) stays. */
function balanced(ctx: CanvasRenderingContext2D, f: { px: number; lines: string[] }, s: string, w: number): { px: number; lines: string[] } {
  if (f.lines.length < 2) return f;
  let lo = w * 0.5, hi = w, best = f.lines;
  for (let k = 0; k < 10; k++) {
    const mid = (lo + hi) / 2, ls = wrap(ctx, s, mid, 99);
    if (ls.length <= f.lines.length && ls.every((l) => ctx.measureText(l).width <= mid + 0.5)) { best = ls; hi = mid; } else lo = mid;
  }
  return { px: f.px, lines: best };
}

/** The hook in at most two lines; when it needs two, "— inside your body" gets the second one to itself. */
function hookLines(ctx: CanvasRenderingContext2D, hook: string, w: number, max: number, min: number) {
  const font = (px: number) => `400 ${px}px ${SERIF}`;
  if (hook.includes('\n')) { // line 1 / line 2 (video-hook.ts): each its own line, as big as both fit
    const ls = hook.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 2);
    for (let px = max; px >= min; px -= 2) { ctx.font = font(px); if (ls.every((l) => ctx.measureText(l).width <= w)) return { px, lines: ls }; }
    return balanced(ctx, fitWrap(ctx, ls.join(' '), w, 2, min, min, font), ls.join(' '), w);
  }
  const one = fitWrap(ctx, hook, w, 1, max, max, font);
  if (one.lines.length === 1 && ctx.measureText(one.lines[0]).width <= w) return one;
  const at = hook.lastIndexOf(' — ');
  if (at > 0) {
    const a = hook.slice(0, at), b = hook.slice(at + 1);
    for (let px = max; px >= min; px -= 2) { ctx.font = font(px); if (ctx.measureText(a).width <= w && ctx.measureText(b).width <= w) return { px, lines: [a, b] }; }
  }
  return balanced(ctx, fitWrap(ctx, hook, w, 2, max, min, font), hook, w);
}

/** Positions of everything on the body-first frame (shared by drawing and tests). `settle` 0 → 1: the hook shrinks
 *  from its first-frame size to the headline size during the intro. */
export function layoutBody(ctx: CanvasRenderingContext2D, o: { hook: string }, format: Format, settle = 1) {
  const reel = format === 'reel', S = SAFE[format];
  const L = S.left, R = S.right, RL = S.rightLow;
  const kickY = S.top + (reel ? 30 : 26);
  const big = reel ? 84 : 66, small = reel ? 58 : 48;
  const head = hookLines(ctx, o.hook, R - L, Math.round(lerp(big, small, settle)), reel ? 40 : 34);
  const headLH = head.px * 1.04, head0 = kickY + 14 + head.px * 0.88;
  const headBot = head0 + (head.lines.length - 1) * headLH + head.px * 0.24;
  const clockH = reel ? 72 : 60, clockTop = headBot + (reel ? 14 : 10);
  const topBot = clockTop + clockH;
  const capFs = reel ? 52 : 42, capLH = Math.round(capFs * 1.2), kickFs = reel ? 28 : 24;
  const capTop = S.bottom - (kickFs + 16 + 2 * capLH); // room for a kicker + two lines, so it never jumps
  return { reel, S, L, R, RL, kickY, head, headLH, head0, headBot, clockH, clockTop, topBot, capFs, capLH, kickFs, capTop };
}

/** The running clock: a ring for the day so far, "+0:45" in fixed-width digits, and fast-forward marks while the
 *  day runs fast (quiet stretches). */
function drawClock(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, m: number, u: number, rate: number, solid: boolean, reel: boolean, back = false) {
  const fs = Math.round(h * 0.62), label = solid ? 'since the first bite' : 'since the first sip';
  ctx.save();
  ctx.font = `700 ${fs}px ${SANS}`;
  const tW = monoText(ctx, '+24:00', 0, 0, true);
  ctx.font = `500 ${reel ? 24 : 21}px ${SANS}`;
  const lW = ctx.measureText(label).width;
  const r = h * 0.3, ffW = h * 0.5;
  const w = h * 0.22 + 2 * r + h * 0.22 + tW + h * 0.22 + ffW + h * 0.14 + lW + h * 0.3;
  ctx.fillStyle = GLASS; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(92,211,255,.55)'; ctx.lineWidth = 2; ctx.stroke();
  // ring: the day so far
  const cx = x + h * 0.22 + r, cy = y + h / 2;
  ctx.lineWidth = h * 0.09; ctx.strokeStyle = 'rgba(140,170,210,.25)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = ACCENT; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.002, Math.min(1, u))); ctx.stroke(); ctx.lineCap = 'butt';
  let tx = cx + r + h * 0.22;
  ctx.font = `700 ${fs}px ${SANS}`; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left';
  monoText(ctx, elapsedText(m), tx, y + h * 0.7);
  tx += tW + h * 0.22;
  // fast-forward: two chevrons, brighter the faster the day runs
  const ff = back ? 1 : Math.max(0, Math.min(1, (rate - 6) / 40));
  ctx.save(); ctx.globalAlpha *= 0.18 + 0.82 * ff; ctx.fillStyle = back ? '#ffc83d' : ACCENT;
  for (let k = 0; k < 2; k++) {
    const bx = tx + k * ffW * 0.48; ctx.beginPath();
    if (back) { ctx.moveTo(bx + ffW * 0.42, cy - h * 0.16); ctx.lineTo(bx, cy); ctx.lineTo(bx + ffW * 0.42, cy + h * 0.16); } // ◀◀ rewind
    else { ctx.moveTo(bx, cy - h * 0.16); ctx.lineTo(bx + ffW * 0.42, cy); ctx.lineTo(bx, cy + h * 0.16); }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  tx += ffW + h * 0.14;
  ctx.font = `500 ${reel ? 24 : 21}px ${SANS}`; ctx.fillStyle = '#b8c7d8';
  text(ctx, label, tx, y + h * 0.62);
  ctx.restore();
}

/** One small gauge: big number, short label, optional curve of the day with a dot at "now". Returns its height. */
const gaugeSmall = (ctx: CanvasRenderingContext2D, g: Gauge, w: number, reel: boolean) => {
  ctx.font = `600 ${reel ? 23 : 20}px ${SANS}`;
  // (round 9: "BAC … % · US limit 0.08 % · EU limit 0.05 %" breaks at its dots, one thing per line)
  // (phase 4b: each part wraps on its own, never cut: "for a 70 kg man" and both limits always show whole)
  const room = w - 2 * (reel ? 18 : 14);
  return g.small.split(' · ').flatMap((p) => wrap(ctx, p, room, 4));
};
/** Phase 4b (critique B1): the gauge's warning line(s), in its own bold red, on the same card. */
const WARN_COL = '#ff8a8a';
const warnFont = (reel: boolean) => `700 ${reel ? 22 : 19}px ${SANS}`;
const gaugeWarn = (ctx: CanvasRenderingContext2D, g: Gauge, w: number, reel: boolean) => { if (!g.warn) return []; ctx.font = warnFont(reel); return wrap(ctx, g.warn, w - 2 * (reel ? 18 : 14), 3); };
function gaugeHeight(ctx: CanvasRenderingContext2D, g: Gauge, reel: boolean, w: number) {
  const n = gaugeSmall(ctx, g, w, reel).length, lh = reel ? 27 : 24, nw = gaugeWarn(ctx, g, w, reel).length;
  return (reel ? 14 + 46 + 4 : 12 + 40 + 4) + n * lh + (nw ? 6 + nw * (reel ? 26 : 23) : 0) + (g.curve ? (reel ? 52 : 44) : 0) + (reel ? 12 : 10);
}
function drawGauge(ctx: CanvasRenderingContext2D, g: PinnedGauge, x: number, y: number, w: number, reel: boolean, fx: { bounce?: number; flash?: number; count?: boolean } = {}) {
  const h = gaugeHeight(ctx, g, reel, w), col = g.level === 0 && !g.curve ? '#ffffff' : LIGHT[g.level];
  const small = gaugeSmall(ctx, g, w, reel), lh = reel ? 27 : 24;
  ctx.save();
  // the peak: a short bounce (×1.15); a micro-beat: the border lights up once
  const sc = 1 + 0.15 * (fx.bounce ?? 0);
  if (sc !== 1) { ctx.translate(x + w / 2, y + h / 2); ctx.scale(sc, sc); ctx.translate(-(x + w / 2), -(y + h / 2)); }
  ctx.fillStyle = GLASS; roundRect(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = g.curve ? LIGHT[g.level] : 'rgba(220,235,250,.35)'; ctx.lineWidth = 3 + 3 * (fx.flash ?? 0); ctx.stroke();
  const pad = reel ? 18 : 14, bigFs = reel ? 46 : 40, smFs = reel ? 23 : 20;
  let fs = bigFs; ctx.font = `700 ${fs}px ${SANS}`;
  while (fs > 28 && ctx.measureText(g.big).width > w - 2 * pad) { fs -= 2; ctx.font = `700 ${fs}px ${SANS}`; }
  ctx.fillStyle = col; ctx.textAlign = 'left'; text(ctx, g.big, x + pad, y + (reel ? 14 : 12) + bigFs * 0.82);
  ctx.font = `${fx.count ? 700 : 600} ${smFs}px ${SANS}`; ctx.fillStyle = fx.count ? LIGHT[g.level] : '#d5e0ec'; // counting up to the peak
  const sy = y + (reel ? 14 + 46 + 4 : 12 + 40 + 4);
  small.forEach((ln, i) => text(ctx, ln, x + pad, sy + i * lh + smFs * 0.86));
  // (phase 4b, B1: the warning is part of the card, in every frame it is drawn)
  const wl = gaugeWarn(ctx, g, w, reel), wlh = reel ? 26 : 23, wy = sy + small.length * lh + 6;
  ctx.font = warnFont(reel); ctx.fillStyle = WARN_COL;
  wl.forEach((ln, i) => text(ctx, ln, x + pad, wy + i * wlh + (reel ? 22 : 19) * 0.86));
  if (g.curve && g.curve.length > 1) {
    const cy0 = sy + small.length * lh + (wl.length ? 6 + wl.length * wlh : 0) + 10, ch = reel ? 34 : 28, cx0 = x + pad, cw = w - 2 * pad;
    const lo = Math.min(0, ...g.curve), hi = Math.max(1e-6, ...g.curve);
    const P = (i: number) => [cx0 + (i / (g.curve!.length - 1)) * cw, cy0 + ch - ((g.curve![i] - lo) / (hi - lo || 1)) * ch] as const;
    ctx.beginPath(); g.curve.forEach((_v, i) => { const [px, py] = P(i); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.strokeStyle = 'rgba(220,235,250,.35)'; ctx.lineWidth = 3; ctx.stroke();
    // the part of the day already lived, in colour, and a dot at "now"
    const f = Math.max(0, Math.min(1, g.u ?? 0)) * (g.curve.length - 1), i0 = Math.floor(f), i1 = Math.min(g.curve.length - 1, i0 + 1);
    ctx.beginPath(); for (let i = 0; i <= i0; i++) { const [px, py] = P(i); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    const [ax, ay] = P(i0), [bx, by] = P(i1), t = f - i0, nx = lerp(ax, bx, t), ny = lerp(ay, by, t);
    ctx.lineTo(nx, ny); ctx.strokeStyle = LIGHT[g.level]; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(nx, ny, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  return h;
}
/** The pin: a thin line from the gauge to its organ, a dot and a soft pulsing ring on the organ. */
function drawPin(ctx: CanvasRenderingContext2D, from: { x: number; y: number }, to: { x: number; y: number }, col: string, t: number, ring = true) {
  ctx.save();
  ctx.strokeStyle = col; ctx.globalAlpha *= 0.85; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(to.x, to.y, 8, 0, Math.PI * 2); ctx.fill();
  const pulse = (t * 0.9) % 1;
  if (ring) { ctx.globalAlpha *= 0.6 * (1 - pulse); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(to.x, to.y, 10 + 22 * pulse, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}

// ---- Phase 4g (critique 4f: in beer vs red wine the BAC chip's pin line ran over its own words, the brain sat under
// the chip): the pins are queued while a frame is drawn and drawn last, each only where its line, its dot and its
// ring touch no word on the frame and no other gauge; a line that cannot get through is left out (the organ's glow
// still shows where it is). ----
export interface Rect { x0: number; y0: number; x1: number; y1: number }
type P2 = { x: number; y: number };
/** The organ's dot (8 px, kept 10 px clear) and its pulsing ring (up to 32 px, kept 34 px clear); a line keeps 4 px. */
export const PIN_DOT_R = 10, PIN_RING_R = 34, PIN_PAD = 4;
const grow = (r: Rect, d: number): Rect => ({ x0: r.x0 - d, y0: r.y0 - d, x1: r.x1 + d, y1: r.y1 + d });
/** Does the segment a-b pass through the rectangle (Liang-Barsky)? */
export function segHitsRect(a: P2, b: P2, r: Rect): boolean {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - r.x0], [dx, r.x1 - a.x], [-dy, a.y - r.y0], [dy, r.y1 - a.y]] as const) {
    if (p === 0) { if (q < 0) return false; continue; }
    const u = q / p;
    if (p < 0) { if (u > t1) return false; if (u > t0) t0 = u; } else { if (u < t0) return false; if (u < t1) t1 = u; }
  }
  return t0 < t1;
}
export const circleHitsRect = (c: P2, rad: number, r: Rect) => { const dx = c.x - Math.max(r.x0, Math.min(r.x1, c.x)), dy = c.y - Math.max(r.y0, Math.min(r.y1, c.y)); return dx * dx + dy * dy < rad * rad; };
/** Where a gauge's pin may go: the line from the gauge's edge (its preferred point first, then the other edge points,
 *  nearest the organ first) to the organ, never through its own gauge, another gauge or a word; null = no pin. */
export function pinRoute(box: Rect, pref: P2, to: P2, texts: readonly Rect[], boxes: readonly Rect[]): { from: P2; ring: boolean } | null {
  const words = texts.map((b) => grow(b, PIN_PAD)), cards = boxes.map((b) => grow(b, 2)), others = cards.filter((_, i) => boxes[i] !== box);
  const blocks = [...words, ...cards];
  if (blocks.some((r) => circleHitsRect(to, PIN_DOT_R, r))) return null;
  const ring = !blocks.some((r) => circleHitsRect(to, PIN_RING_R, r));
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, w = box.x1 - box.x0, d = (p: P2) => Math.hypot(p.x - to.x, p.y - to.y);
  const edge = [{ x: cx, y: box.y1 }, { x: cx, y: box.y0 }, { x: box.x0, y: cy }, { x: box.x1, y: cy }, { x: box.x0 + w * 0.25, y: box.y1 }, { x: box.x0 + w * 0.75, y: box.y1 }].sort((p, q) => d(p) - d(q));
  const own = grow(box, -2); // (phase 4h: a line along its own edge, 2-3 px inside, crossed its words)
  for (const f of [pref, ...edge]) {
    if (segHitsRect(f, to, own) || words.some((r) => segHitsRect(f, to, r)) || others.some((r) => segHitsRect(f, to, r))) continue;
    return { from: f, ring };
  }
  return null;
}
interface PinReq { box: Rect; pref: P2; to: P2; col: string; t: number; alpha: number }
let pinQueue: PinReq[] | null = null;
/** Tests: every pin drawn while `fn` runs (its line, its ring or not), with the words and gauges of its frame. */
export interface PinDrawn { from: P2; to: P2; ring: boolean; words: TextBox[]; boxes: Rect[] }
let pinLog: PinDrawn[] | null = null;
export function logPins(fn: () => void): PinDrawn[] { pinLog = []; try { fn(); return pinLog; } finally { pinLog = null; } }
/** A frame starts: its words are collected, its pins queued. */
function beginPins() { frameText = []; pinQueue = []; }
function queuePin(ctx: CanvasRenderingContext2D, box: Rect, pref: P2, to: P2, col: string, t: number) {
  if (ctx.globalAlpha > 0.01) pinQueue?.push({ box, pref, to, col, t, alpha: ctx.globalAlpha });
}
/** The frame's words are all down: each pin is drawn where it touches none of them (and the spoken captions, drawn
 *  after, keep clear of its line: its points join the frame's focus). */
function flushPins(ctx: CanvasRenderingContext2D) {
  const words = frameText ?? [], q = pinQueue ?? [], boxes = q.map((p) => p.box);
  frameText = null; pinQueue = null;
  for (const p of q) {
    const r = pinRoute(p.box, p.pref, p.to, words, boxes);
    if (!r) continue;
    ctx.save(); ctx.globalAlpha = p.alpha; drawPin(ctx, r.from, p.to, p.col, p.t, r.ring); ctx.restore();
    pinLog?.push({ from: r.from, to: p.to, ring: r.ring, words, boxes });
    const n = Math.max(1, Math.ceil(Math.hypot(p.to.x - r.from.x, p.to.y - r.from.y) / 40));
    for (let k = 0; k < n; k++) frameFocus.push({ x: r.from.x + ((p.to.x - r.from.x) * k) / n, y: r.from.y + ((p.to.y - r.from.y) * k) / n, r: 12 });
  }
}
const onFrame = (p: { x: number; y: number } | null | undefined, W: number, top: number, bot: number) => !!p && p.x > 20 && p.x < W - 20 && p.y > top && p.y < bot;

/** Soft dark bands behind the words at the top and the bottom; the body in between stays untouched. */
function scrims(ctx: CanvasRenderingContext2D, W: number, H: number, topBot: number, capTop: number) {
  const g1 = ctx.createLinearGradient(0, 0, 0, topBot + 90);
  g1.addColorStop(0, 'rgba(4,7,12,.8)'); g1.addColorStop(0.7, 'rgba(4,7,12,.45)'); g1.addColorStop(1, 'rgba(4,7,12,0)');
  ctx.fillStyle = g1; ctx.fillRect(0, 0, W, topBot + 90);
  // behind the caption only (2026-10-24: below it the body shows again, under a light veil for the small print)
  const y0 = capTop - 90, y1 = Math.min(H, capTop + 330);
  const g2 = ctx.createLinearGradient(0, y0, 0, y1);
  // (round 14b, critic G-1: the bottom quarter read as cut off and dark): no veil below the caption block, the body
  // shows there in full (no words ever go there: it is under the platforms' captions)
  g2.addColorStop(0, 'rgba(4,7,12,0)'); g2.addColorStop(0.3, 'rgba(4,7,12,.55)'); g2.addColorStop(0.75, 'rgba(4,7,12,.5)'); g2.addColorStop(1, 'rgba(4,7,12,0)');
  ctx.fillStyle = g2; ctx.fillRect(0, y0, W, y1 - y0);
}

/** Round 14b (critic G-1): the bottom quarter of the frame (under the platforms' captions, never any words) is lit
 *  from below in the drink's colour, a slow breath (period 4 s, alpha 0.10-0.18), so the body there reads as part of
 *  the picture, not as an empty dark band. Drawn under the words; a glow, never a flash. */
export const FLOOR_FROM = 0.75;
export function drawFloorGlow(ctx: CanvasRenderingContext2D, W: number, H: number, color: string, t: number) {
  const y0 = H * FLOOR_FROM, a = 0.1 + 0.08 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 4));
  const g = ctx.createRadialGradient(W / 2, H * 1.02, 10, W / 2, H * 1.02, H * 0.36);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, y0 - 80, W, H - y0 + 80); ctx.restore();
}

/** Small print and the day bar under the safe zone (fine if a platform covers them; the end card repeats the credit). */
function footer(ctx: CanvasRenderingContext2D, W: number, H: number, format: Format, u: number, stopsU?: number[]) {
  const S = SAFE[format], L = S.left, R = S.right, reel = format === 'reel';
  ctx.textAlign = 'left'; ctx.fillStyle = '#7a899d'; ctx.font = `500 ${reel ? 22 : 19}px ${SANS}`;
  text(ctx, shrink(ctx, VIDEO_COPY.smallPrint, R - L), L, S.bottom + (reel ? 44 : 34), true);
  if (reel) {
    const y = S.bottom + 104;
    ctx.fillStyle = 'rgba(140,170,210,.22)'; roundRect(ctx, L, y, R - L, 10, 5); ctx.fill();
    ctx.fillStyle = ACCENT; roundRect(ctx, L, y, Math.max(10, (R - L) * Math.min(1, u)), 10, 5); ctx.fill();
    for (const s of stopsU ?? []) { ctx.fillStyle = s <= u + 1e-3 ? ACCENT : 'rgba(140,170,210,.55)'; ctx.beginPath(); ctx.arc(L + (R - L) * s, y + 5, 9, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#8292a7'; ctx.font = `500 24px ${SANS}`;
    text(ctx, '0 h', L, y + 48, true); ctx.textAlign = 'right'; text(ctx, '24 h', R, y + 48, true); ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = 'rgba(140,170,210,.22)'; ctx.fillRect(0, H - 8, W, 8);
    ctx.fillStyle = ACCENT; ctx.fillRect(0, H - 8, W * Math.min(1, u), 8);
  }
}

/** Brand line, hook and clock at the top (single and split screen). */
function topBand(ctx: CanvasRenderingContext2D, Lo: ReturnType<typeof layoutBody>, kicker: string, handle: string, m: number, u: number, rate: number, solid: boolean, back = false, kinT = 9) {
  const { reel, L, R } = Lo;
  ctx.font = `700 ${reel ? 26 : 22}px ${SANS}`; ctx.fillStyle = ACCENT; shade(ctx, true); ctx.textAlign = 'left';
  text(ctx, kicker, L, Lo.kickY);
  const kw = ctx.measureText(kicker).width;
  if (handle) { ctx.textAlign = 'right'; ctx.fillStyle = '#c9d6e4'; ctx.font = `600 ${reel ? 26 : 22}px ${SANS}`; const room = R - L - kw - 40; if (room > 120) text(ctx, fit(ctx, handle, room), R, Lo.kickY); ctx.textAlign = 'left'; }
  ctx.fillStyle = '#ffffff'; ctx.font = `400 ${Lo.head.px}px ${SERIF}`;
  Lo.head.lines.forEach((ln, i) => {
    const y = Lo.head0 + i * Lo.headLH;
    if (i === 0 || kinT < 0 || kinT >= 2 || Lo.head.lines.length < 2) { text(ctx, ln, L, y); return; }
    // the promise line's words light up one after another (round 4 kinetic hook). Round 5 (critic: frame 0 showed half
    // the hook): every word is on screen from frame 0, the punch only colours and lifts each word in turn
    let x = L;
    ln.split(' ').forEach((wd, j) => {
      const k = kineticWord(kinT, j);
      const ww = ctx.measureText(wd + ' ').width;
      ctx.save(); if (k > 0) ctx.fillStyle = `rgb(255,${Math.round(255 - 55 * k)},${Math.round(255 - 194 * k)})`;
      text(ctx, wd, x, y - 3 * k); ctx.restore(); // (round 9: a 3 px lift never touches the line above)
      x += ww;
    });
  });
  shade(ctx, false);
  drawClock(ctx, L, Lo.clockTop, Lo.clockH, m, u, rate, solid, reel, back);
}

/** 0..1 highlight of word `j` of the hook's promise line at `t` seconds after the sip (each word 0.12 s after the
 *  last, up to the colour then back to white in 0.4 s). Frame 0 (t < 0) shows every word plain. */
export function kineticWord(t: number, j: number): number {
  const u = t - 0.1 - j * 0.12;
  return u < 0 || u >= 0.4 ? 0 : u < 0.08 ? u / 0.08 : 1 - (u - 0.08) / 0.32;
}
/** How the end of the video hands over, so that two texts are NEVER on screen at the same time (2026-10-24):
 *  the moment's words leave (0.3 s) → the end card comes in (0.4 s) → … → the end card and the headline leave
 *  (0.4 s) → the first frame comes back (0.5 s, the loop). Outside the end card: main = 1, top = 1. */
export function endTiming(fr: Pick<VFrame, 'phase' | 'k'>, outS: number) {
  if (fr.phase !== 'outro') return { main: 1, end: 0, top: 1, first: 0 };
  // (phase 4b, critique M7: quicker hand-overs, the same order, so the end card itself is on screen longer)
  // (phase 4h, critique M5: quicker still, so the end card is fully on screen for outroS - ~0.8 s within the Short's 30 s)
  const tt = fr.k * outS, leave = 1 - smooth((tt - (outS - 0.45)) / 0.2);
  return { main: 1 - smooth(tt / 0.15), end: smooth((tt - 0.15) / 0.2) * leave, top: leave, first: smooth((tt - (outS - 0.25)) / 0.25) };
}

/** Round 4 effects on one body: bubbles in a fizzy stomach (foam on beer), the bloodstream gut → liver → heart → brain
 *  as bright as the level in the blood, and a soft glow on the heart with each heartbeat (only in the model's
 *  heart-stress spans, video-plan 'heart' cues; 1.1 s apart, well under 3 flashes a second). */
function bodyLife(ctx: CanvasRenderingContext2D, pin: (k: string) => { x: number; y: number } | null, side: { fizz?: number; foam?: boolean; flow?: number; color?: string }, cues: Plan['cues'] | undefined, t: number,
  sg: { age: number; kind?: string; build?: number } = { age: Infinity }, win?: [number, number]) {
  const st = pin('stomach'), pa = pin('pancreas');
  if (st && pa) drawBubbles(ctx, st, Math.hypot(st.x - pa.x, st.y - pa.y) * 1.1, t, side.fizz ?? 0, !!side.foam);
  // round 10: the bloodstream surges as the substance reaches half its peak (video-plan 'surge'): more, faster
  // comets, and the heart then the brain light up in the substance's colour as the wave reaches them
  const sl = surgeLevel(sg.age, sg.build ?? 0), sc = SURGE_COLOR[sg.kind ?? ''] ?? lighten(side.color ?? ACCENT);
  drawBloodFlow(ctx, ['jejunum', 'portal_vein', 'liver', 'heart', 'brain'].map(pin), t, side.flow ?? 0, lighten(side.color ?? ACCENT), sl, sg.kind === 'sugar' && sl > 0.02, win);
  if (sl > 0) { drawGlowPulse(ctx, pin('heart'), sg.age - 0.15, sc, 110); drawGlowPulse(ctx, pin('brain'), sg.age - 0.5, sc, 130); }
  const hb = since(cues, 'heart', t);
  if (hb.cue?.data?.v === 1 && hb.age > 0.2) drawGlowPulse(ctx, pin('heart'), (hb.age - 0.2) % 1.1, '#ff5a6a', 90);
}

/** Phase P2: the cues that put something new on the picture (a moment, a page, an impact, a micro-beat, a chip…), and
 *  whether one starts on the frame at `t` (the timeline's visual events, video-telemetry checkTimeline5). */
const EV_CUES = new Set<string>(['teaser', 'rewind', 'sip', 'move', 'stop', 'page', 'riser', 'peak', 'next', 'micro', 'surge', 'lights', 'verdict', 'guess', 'race', 'day', 'punch', 'graph', 'reveal', 'outro']);
const cueStarts = (cues: Plan['cues'] | undefined, t: number) => !!cues?.some((c) => EV_CUES.has(c.kind) && c.t >= t - 1e-6 && c.t < t + 1 / FPS - 1e-6);
/** (and a camera reframe, the plan's next shot of a long card, VFrame.pg: the picture moves on) */
let lastPg: { t: number; pg?: number } = { t: -1 };
const shotStarts = (fr: Pick<VFrame, 't' | 'pg'>) => { const was = lastPg; lastPg = { t: fr.t, pg: fr.pg }; return fr.t > was.t && fr.pg !== undefined && was.pg !== undefined && fr.pg !== was.pg; };
/** Round 10: the colour of the bloodstream surge by substance (the brain's colours, video-body paletteAt). */
const SURGE_COLOR: Record<string, string> = { sugar: '#ffd27a', caffeine: '#5ef0a8', alcohol: '#ffb02e' };

/** Body-first frame of the single video. 2026-10-24 creative upgrade: the cold open and its rewind, the sip splash,
 *  the peak (riser vignette → punch, shake, ring, PEAK), micro-beats, NEXT chips, the night tone (video-fx.ts). */
export function drawBodyFrame(ctx: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number },
  o: Overlay, format: Format, fr: VFrame, plan: PlanView | null, first: HTMLCanvasElement | null) {
  beginPins(); // (phase 4g)
  const introS = plan?.introS ?? INTRO_S.long, ti = fr.k * introS, cues = plan?.cues;
  const settle = fr.phase === 'intro' ? smooth((ti - (introS - 1.0)) / 0.9) : 1;
  const Lo = layoutBody(ctx, o, format, settle), { reel, S, L, R, RL } = Lo;
  const u = fr.u ?? o.progress, t = fr.t;
  const main = (o.gauges ?? []).find((g) => g.curve);
  // 1) the body fills the frame; it moves with the impacts (pivot: the organ of the main number)
  const mo = bodyMotion(cues, t, H, fr.beat);
  const pivot = main?.at && onFrame(main.at, W, 0, H) ? main.at : { x: W / 2, y: H * 0.45 };
  const tf = (p: { x: number; y: number } | null | undefined) => (p ? { x: (p.x - pivot.x) * mo.scale + pivot.x + mo.dx, y: (p.y - pivot.y) * mo.scale + pivot.y + mo.dy } : null);
  stageBg(ctx, W, H, H * 0.45);
  ctx.save(); ctx.translate(pivot.x + mo.dx, pivot.y + mo.dy); ctx.scale(mo.scale, mo.scale); ctx.translate(-pivot.x, -pivot.y);
  drawCover(ctx, src, 0, 0, W, H); ctx.restore();
  const pinOf = (k: string | null | undefined) => (k ? tf(o.pins?.[k] ?? null) : null);
  // (the organ of the moment and the main number's organ; the other pinned organs with a smaller clearance)
  frameFocus = [pinOf(o.focus), tf(main?.at), ...(o.gauges ?? []).filter((g) => g !== main).map((g) => { const p = tf(g.at); return p && { ...p, r: PIN_R }; }),
    ...(swallowing(fr) ? swallowPath(pinOf('tongue'), pinOf('esophagus'), pinOf('stomach')) : [])].filter((p): p is Pt => !!p && onFrame(p, W, 0, H));
  const micro = since(cues, 'micro', t);
  if (micro.cue?.data?.v === 1) drawGlowPulse(ctx, pinOf(o.focus) ?? tf(main?.at), micro.age, lighten(o.color ?? ACCENT));
  drawSplash(ctx, pinOf('tongue'), since(cues, 'sip', t).age, lighten(o.color ?? '#ffffff'));
  const sg = since(cues, 'surge', t);
  bodyLife(ctx, pinOf, o, cues, t, { age: sg.age, kind: sg.cue?.data?.label, build: sg.cue?.data?.v }, [Lo.topBot, Lo.capTop]);
  // round 10b: the 24 h afterglow: a slow breath of light on the organ where the rest still is (under the end card too)
  if (fr.beat === 'end') { const where = (o.gauges ?? []).find((g) => !g.curve) ?? main; drawBreath(ctx, (where?.at ? tf(where.at) : null) ?? pinOf(o.focus), t, lighten(o.color ?? ACCENT), 130, fr.phase === 'outro' ? 0.6 : 1); }
  const peak = since(cues, 'peak', t);
  // round 10: each new moment lands with a hit on its organ (and a thump in the sound), not on the impact itself
  const hit = since(cues, 'stop', t);
  if (hit.cue && hit.cue.t > 1.2 && Math.abs(hit.cue.t - (peak.cue?.t ?? -9)) > 0.3) drawOrganHit(ctx, pinOf(o.focus) ?? tf(main?.at), hit.age, lighten(o.color ?? ACCENT));
  drawShockwave(ctx, tf(main?.at) ?? pinOf(o.focus), peak.age, LIGHT[main?.level ?? 1]);
  drawDayDone(ctx, cues, t, [tf({ x: W / 2, y: H * 0.47 })]);
  if (fr.beat === 'rewind') drawRewindLines(ctx, W, H, (t - TEASER_S) / REWIND_S);
  if (fr.beat === 'glide') drawSpeedLines(ctx, W, t, speedAlpha(fr.rate), Lo.topBot, Lo.capTop); // V17 (round 9)
  drawFloorGlow(ctx, W, H, lighten(o.color ?? ACCENT), t); // (round 14b)
  scrims(ctx, W, H, Lo.topBot, Lo.capTop);
  drawNight(ctx, W, H, fr.night ?? 0, { x: R - 24, y: Lo.clockTop + Lo.clockH / 2 });
  drawSunrise(ctx, W, H, since(cues, 'night', t, (c) => c.data?.v === 0).age);
  drawVignette(ctx, W, H, vignetteAlpha(cues, t));
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const outS = plan?.outroS ?? OUTRO_S.long, E = endTiming(fr, outS);
  let teleCard: string | undefined, teleNext = false; // (phase 4h: the card as drawn, for the timeline; phase 4j: the NEXT chip)
  // 2) gauges pinned to the organs: where the drink is (left), the number that matters (right)
  // (phase P2: the v5 spine: the main curve in the big panel, the guess, the reveal)
  const spv = plan?.spine, pr = panelRect(Lo);
  // (phase P2b, critique M1: the reveal is the answer's own moment, from revealT while its card is on screen, on the curve
  // at that minute; before it, the guessed quantity's numbers wait: GUESS_CURVE)
  const answered = !!spv?.guess && fr.phase !== 'intro' && t >= spv.revealT - 1e-6;
  const revealOn = answered && fr.phase === 'main' && t < (spv!.revealEnd ?? Infinity) - 1e-6;
  const guessCurve = spv?.guess && !answered ? GUESS_CURVE[spv.guess.key] : undefined;
  const guessBig = !!spv?.guess && fr.phase === 'intro' && t >= GUESS_FROM_S && t < GUESS_CORNER_S;
  // (no blood curve that is clear now: what is still in the gut, from the route model, video-segments gutCurve)
  const gutG: PinnedGauge | null = spv?.gut && !(main && main.curve) ? (() => { const cv = spv.gut!.curve, f = Math.max(0, Math.min(1, u)) * (cv.length - 1), i0 = Math.floor(f), v = lerp(cv[i0], cv[Math.min(cv.length - 1, i0 + 1)], f - i0);
    return { big: spv.gut!.label, small: `${v >= 10 ? Math.round(v) : v.toFixed(1)} ${spv.gut!.unit} of it now`, level: 0, organ: 'stomach', curve: cv, u }; })() : null;
  const panelG = spv ? (main && main.curve ? main : gutG) : null;
  // (phase P4: while the twist's card is on screen the panel shows the twist: the what-if ghost line or the 3 bodies)
  const twOn = !!spv?.twist && spv.twistT !== undefined && fr.phase === 'main' && t >= spv.twistT - 1e-6 && t < (spv.twistEnd ?? -Infinity) - 1e-6;
  const inPanel = !!panelG || twOn;
  const bacFull = fr.beat === 'teaser' || (peak.age >= 0 && peak.age < BAC_FULL_S);
  if (E.main > 0.001) {
    ctx.save(); ctx.globalAlpha = E.main * (fr.phase === 'intro' && fr.beat !== 'teaser' ? smooth((ti - 0.8) / 0.5) : 1);
    const top = Lo.topBot + 14, bot = (spv && (inPanel || revealOn) ? pr.y0 : Lo.capTop) - 14, gw = reel ? 300 : 280;
    // never a gauge that names the same thing as the card on screen with another number (safety net, video-beats.ts)
    const capNow = fr.phase === 'intro' ? '' : fr.cap ?? '';
    // (round 6: nor a where-gauge for the thing the card talks about: "22 g fiber" next to "Most of the fiber is still
    // in you", "4 g sugar" next to a blood sugar card; one number per thing)
    const noun = (g: Gauge) => (!g.curve ? /\b(fiber|sugar|caffeine|alcohol)\b/i.exec(g.big)?.[1]?.toLowerCase() : undefined);
    // (phase P2: with the panel on, the main curve is in it, and so are a where-chip's BAC lines; no chip while the
    // guess's options fill the middle)
    const gs = (o.gauges ?? []).filter((g) => !numberConflict(capNow, [g.big]) && !(noun(g) && capNow.toLowerCase().includes(noun(g)!)))
      .filter((g) => !spv || (!guessBig && !(inPanel && g === main) && !(inPanel && SHOWS_BAC.test(`${g.big} ${g.small}`)) && !(gutG && !g.curve && ['stomach', 'duodenum', 'jejunum', 'small_intestine'].includes(g.organ))))
      // (phase P2b, M1: no gauge says the guessed quantity before its reveal, "33 mg caffeine" next to "how much is left?")
      .filter((g) => !guessCurve || !(guessCurve === 'caffeine' ? /caffeine/i : /blood sugar/i).test(`${g.big} ${g.small}`) || (!!g.warn && SHOWS_BAC.test(g.small)))
      // (phase P2b, M1: nor one whose reading is the answer itself, "4.9 g still in your gut" before "5 g of fiber" is revealed)
      .filter((g) => answered || !spv?.answer || !holdsAnswer(`${g.big} ${g.small}`, spv.answer)).slice(0, 2);
    gs.forEach((g, i) => {
      const h = gaugeHeight(ctx, g, reel, gw), right = gs.length === 1 ? !!g.curve : i === 1;
      const at = tf(g.at), pin = onFrame(at, W, top, bot) ? at! : null;
      let y = pin ? pin.y - h / 2 : right ? top + (bot - top) * 0.15 : top + (bot - top) * 0.55;
      y = Math.max(top, Math.min(bot - h - (g.curve ? 44 : 0), y));
      const x = right ? (y + h > S.lowFrom ? RL : R) - gw : L;
      if (pin) queuePin(ctx, { x0: x, y0: y, x1: x + gw, y1: y + h }, { x: right ? x : x + gw, y: Math.max(y + 18, Math.min(y + h - 18, pin.y)) }, pin, g.curve ? LIGHT[g.level] : '#e6edf5', t + i * 0.45);
      // the peak: the main number bounces (×1.15) and gets a PEAK stamp for 1.4 s; it also shows on the cold open
      const isMain = g === main, pk = isMain ? (fr.beat === 'teaser' ? 0.6 : peak.age) : Infinity;
      const flash = isMain && micro.cue?.data?.v === 2 && micro.age < 0.5 ? 1 - micro.age / 0.5 : 0;
      const counting = isMain && (vignetteAlpha(cues, t) > 0.01 && peak.age > 0.5 || peak.age < 0.4);
      withTag(spv && g !== main && /\d/.test(g.big) ? { k: `live:where@${fr.stop ?? 0}`, v: `gauge:where:${fr.stop ?? 0}` } : spv && /\d/.test(`${g.big} ${g.small}`) ? { k: `live:curve@g${fr.stop ?? 0}`, v: `gauge:main:${fr.stop ?? 0}` } : null, /* (a gauge's reading at each moment of the story is the model's value then: a number of its own) */
        () => drawGauge(ctx, g, x, y, gw, reel, { bounce: pk < 0.35 ? Math.sin(Math.PI * pk / 0.35) : 0, flash, count: counting }));
      if (pk <= 1.4) drawStamp2(ctx, 'PEAK', x + (right ? gw - 10 : 10), y + h + 8, LIGHT[g.level], right, Math.min(1, (1.4 - pk) / 0.25));
    });
    if (twOn) drawTwist(ctx, spv!.twist!, pr, reel);
    if (spv && panelG && !guessBig && !twOn) {
      const flash = micro.cue?.data?.v === 2 && micro.age < 0.5 ? 1 - micro.age / 0.5 : 0;
      const kind = curveKind(panelG, panelG === gutG), grade = kind === 'glucose' || kind === 'tg' ? 'C' : 'B';
      // (the panel's title never the first words of the card on screen, or of the caption reading it: "Blood sugar dip"
      // over "Blood sugar dips about 17% below usual." reads twice; video-captions "the card and its caption at once")
      const echo = !!capNow && capNow.toLowerCase().startsWith(panelG.big.toLowerCase());
      const rt = revealOn ? t - spv.revealT : 0;
      const pg: PanelGuess = revealOn ? { answer: { letter: spv.guess!.letter, option: spv.guess!.options[spv.guess!.answer], key: spv.guess!.key, pop: rt < 0.35 ? Math.sin(Math.PI * rt / 0.35) : 0 } } : guessCurve === kind ? { hide: true } : {};
      drawCurvePanel(ctx, echo ? { ...panelG, big: `${panelG.big} now` } : panelG, pr, reel, spv.body, grade, !!panelG.warn && bacFull, flash, spv.pins.filter((p) => p.curve === kind && (answered || !spv.answer || (!p.keys.includes(spv.answer.key) && !holdsAnswer(p.label, spv.answer)))), pg, spv.gut?.unit); // (phase P2b, M1: no pin says the answer before its reveal, "peak · 3.5 h")
      if (peak.age <= 1.4 && panelG === main) drawStamp2(ctx, 'PEAK', pr.x1 - 10, pr.y0 - 44, LIGHT[main.level], true, Math.min(1, (1.4 - peak.age) / 0.25));
    }
    if (spv?.guess && guessBig) drawGuessBig(ctx, Lo, spv.guess.options, Lo.topBot + (pr.y0 - Lo.topBot) * 0.42, smooth((t - GUESS_FROM_S) / 0.2) * (1 - smooth((t - (GUESS_CORNER_S - 0.2)) / 0.2)));
    ctx.restore();
  }
  // (phase P2: the guess waits in the top corner until the reveal; the reveal takes the panel's place)
  if (spv?.guess && t >= GUESS_CORNER_S - 0.2 && !answered && fr.phase !== 'outro') { ctx.save(); ctx.globalAlpha = Math.min(E.top, smooth((t - (GUESS_CORNER_S - 0.2)) / 0.2)); drawGuessCorner(ctx, Lo, spv.guess.options, 1); ctx.restore(); }
  // (a video with no curve panel shows the answer in the panel's place; its claim is the reveal's card below)
  if (spv?.guess && revealOn && !twOn && !(spv && (main && main.curve ? main : gutG)) && E.main > 0.001) { const rt = t - spv.revealT; ctx.save(); ctx.globalAlpha = E.main; drawReveal(ctx, pr, reel, spv.guess, smooth(rt / 0.25), rt < 0.35 ? Math.sin(Math.PI * rt / 0.35) : 0); ctx.restore(); }
  // 3) top: brand, hook, clock (it runs backwards in the rewind)
  if (E.top > 0.001) { ctx.save(); ctx.globalAlpha = E.top; topBand(ctx, Lo, fr.phase === 'intro' ? 'INSIDE 24H · WATCH THE NEXT 24 HOURS' : 'INSIDE 24H', o.handle, fr.m, u, fr.rate ?? 0, !!o.solid, fr.beat === 'rewind', fr.phase === 'intro' ? t - TEASER_S - REWIND_S : 9); ctx.restore(); }
  // 4) bottom: the moment's title and its short card; in a glide, the NEXT chip
  if (E.main > 0.001) {
    // (round 9: the card leaves BEFORE the NEXT chip comes in, never a cross-fade of two texts in the same place)
    const plate = fr.beat === 'glide' && fr.next ? Math.max(0, 2 * (fr.plateA ?? 1) - 1) : fr.plateA ?? 1;
    ctx.save(); ctx.globalAlpha = E.main * plate;
    const title = (fr.title ?? o.step ?? '').trim(), cap = (fr.phase === 'intro' || isHushed(fr.cap, 0) ? '' : fr.cap ?? '').trim();
    const titleOnly = !!cap && cap.replace(/\.$/, '').toLowerCase() === title.toLowerCase();
    if (cap && E.main * plate * fr.capA >= 0.5) teleCard = titleOnly ? cap : `${fr.tease ? 'STILL TO COME' : title.toUpperCase()} | ${cap}`;
    // (phase P2: a card the voice is saying steps aside for its word-by-word caption, which shows its words: the timeline
    // keeps the card, with its numbers and its kind, as a block of no size, so it is never "over" a word)
    const hushedCap = fr.phase !== 'intro' && fr.cap && isHushed(fr.cap, 0) ? fr.cap.trim() : '';
    if (hushedCap && teleOn() && E.main * (isRead(fr.cap, 0) ? 1 : plate) * fr.capA >= 0.5) {
      teleCard = `${title.toUpperCase()} | ${hushedCap}`;
      const li = spv?.lines[hushedCap];
      logBox({ x0: L, x1: L, y0: S.bottom - 40, y1: S.bottom - 40, text: hushedCap, deco: false, a: 1, ...(li?.keys.length ? { k: li.keys.join(',') } : {}), ...(li ? { v: `card:${hushedCap}`, r: li.kind } : {}) });
    }
    const capFit = balanced(ctx, fitWrap(ctx, cap, RL - L, 2, Lo.capFs, 42, (px) => `${titleOnly ? 700 : 600} ${px}px ${SANS}`), cap, RL - L);
    const capBot = S.bottom - 4, capY0 = capBot - (capFit.lines.length - 1) * Lo.capLH - capFit.px * 0.22;
    shade(ctx, true);
    if (fr.tease && cap) { ctx.font = `700 ${Lo.kickFs}px ${SANS}`; ctx.fillStyle = '#ffc83d'; text(ctx, 'STILL TO COME', L, capY0 - capFit.px * 0.86 - 16); }
    else if (title && !titleOnly && cap) { // (round 5: never a label without its card)
      const li = spv?.lines[cap], ky = capY0 - capFit.px * 0.86 - 16;
      ctx.font = `700 ${Lo.kickFs}px ${SANS}`; ctx.fillStyle = li?.kind === 'number' ? '#ffd27a' : li?.kind === 'action' ? '#a7f3c4' : ACCENT;
      const kt = fit(ctx, title.toUpperCase(), RL - L - (li?.grade ? 60 : 0));
      text(ctx, kt, L, ky);
      // (phase P2: the evidence grade of the card's numbers, A/B/C, next to its kicker)
      if (li?.grade) gradePill(ctx, li.grade, L + ctx.measureText(kt).width + 14, ky, Lo.kickFs);
    }
    if (cap) {
      // (phase P2: a card of the spine carries its numbers and its kind: the timeline counts them, the colour tells the kind)
      const li = spv?.lines[cap], kc = li?.kind === 'number' ? '#ffd27a' : li?.kind === 'action' ? '#a7f3c4' : li?.kind === 'forYou' ? '#cfeaff' : null;
      ctx.save(); ctx.globalAlpha *= fr.capA; ctx.fillStyle = fr.tease ? '#ffe2a0' : kc ?? '#ffffff'; ctx.font = `${titleOnly ? 700 : 600} ${capFit.px}px ${SANS}`;
      withTag(li ? { k: li.keys.join(',') || undefined, v: `card:${cap}`, r: li.kind } : null, () => capFit.lines.forEach((ln, i) => text(ctx, ln, L, capY0 + i * Lo.capLH)));
      ctx.restore();
    }
    shade(ctx, false);
    ctx.restore();
    // (phase 4j, critique M6: a lull's card, about the whole body: how much it has taken up so far, video-plan withLullCards)
    if (fr.beat === 'glide' && fr.gcap && (fr.gA ?? 0) > 0.001) {
      const ga = E.main * (fr.gA ?? 1), gc = fitWrap(ctx, fr.gcap, RL - L, 2, Lo.capFs, 42, (px) => `600 ${px}px ${SANS}`);
      const gy0 = S.bottom - 4 - (gc.lines.length - 1) * Lo.capLH - gc.px * 0.22;
      ctx.save(); ctx.globalAlpha = ga; shade(ctx, true);
      ctx.font = `700 ${Lo.kickFs}px ${SANS}`; ctx.fillStyle = ACCENT; text(ctx, fit(ctx, (fr.gtitle ?? '').toUpperCase(), RL - L), L, gy0 - gc.px * 0.86 - 16);
      const chip = spv?.chips.find((c) => c.text === fr.gcap && c.title === fr.gtitle);
      ctx.fillStyle = '#ffffff'; ctx.font = `600 ${gc.px}px ${SANS}`;
      withTag(spv ? { k: chip ? chip.keys.join(',') : /\d/.test(fr.gcap) ? `live:curve@${fr.stop ?? 0}` : undefined, v: chip ? `lull:${fr.gcap}` : `lull:live:${fr.stop ?? 0}` } : null, /* (each lull's live reading is the model's value at that moment: a number of its own) */ () => gc.lines.forEach((ln, i) => text(ctx, ln, L, gy0 + i * Lo.capLH)));
      shade(ctx, false); ctx.restore();
      if (ga >= 0.5) teleCard = `${(fr.gtitle ?? '').toUpperCase()} | ${fr.gcap}`;
    }
    if (fr.beat === 'glide' && fr.next) {
      ctx.save(); ctx.globalAlpha = E.main * Math.max(0, 1 - 2 * (fr.plateA ?? 1));
      if (ctx.globalAlpha >= 0.5) teleNext = true;
      drawNextChip(ctx, `NEXT · ${elapsedText(fr.next.min)} · ${fr.next.title}`, L, S.bottom - 62, RL - L, reel);
      ctx.restore();
    }
  }
  if (fr.celeb !== undefined && fr.phase === 'main') drawCeleb(ctx, Lo, o, fr, cues);
  if (E.top > 0.001) { ctx.save(); ctx.globalAlpha = E.top; footer(ctx, W, H, format, u, plan?.stopsU); ctx.restore(); }
  if (fr.phase === 'outro') { if (spv) drawSpineOutro(ctx, W, H, o, spv.end, E.end, format, Lo.topBot, fr.k * outS); else drawBodyOutro(ctx, W, H, o, E.end, format, Lo.topBot, fr.k * outS, outS <= OUTRO_S.short + 0.05); }
  // (phase 4h: what this frame drew, for the video's timeline: only while one is recorded)
  if (teleOn()) teleFrame(fr, { boxes: frameText ?? [], clock: E.top >= 0.5 ? elapsedText(fr.m) : undefined, card: teleCard, next: teleNext, end: fr.phase === 'outro' ? E.end * (1 - E.first) : 0, ev: shotStarts(fr) || cueStarts(cues, t) });
  flushPins(ctx); // (phase 4g: last, clear of every word)
  if (fr.phase === 'outro' && first && E.first > 0.001) { ctx.save(); ctx.globalAlpha = E.first; ctx.drawImage(first, 0, 0); ctx.restore(); }
}

/** Round 11 (research R1): the 24 h payoff beat over the body: "AFTER 24 HOURS" and the day's lights, each coming on
 *  with its blip (video-plan 'lights' cues), where the caption was. The body stays in frame. */
function drawCeleb(ctx: CanvasRenderingContext2D, Lo: ReturnType<typeof layoutBody>, o: Overlay, fr: VFrame, cues: Plan['cues'] | undefined) {
  const { S, L, RL, reel } = Lo, t = fr.t, items = o.summary.slice(0, 4);
  const lc = (cues ?? []).filter((c) => c.kind === 'lights');
  const a0 = smooth(((fr.celeb ?? 0) * 10 - 1.2) / 1.5); // after the last card has gone (0.25 s)
  if (a0 <= 0.01) return;
  ctx.save(); ctx.globalAlpha = a0; shade(ctx, true);
  const r = reel ? 34 : 28, cy = S.bottom - (reel ? 86 : 72), cw = (RL - L) / Math.max(1, items.length);
  ctx.textAlign = 'left'; ctx.fillStyle = ACCENT; ctx.font = `700 ${Lo.kickFs}px ${SANS}`; text(ctx, 'AFTER 24 HOURS', L, cy - r - 30);
  items.forEach((l, i) => {
    const cue = lc.find((c) => c.data?.v === i), k = cue ? smooth((t - cue.t) / 0.2) : 1;
    if (k <= 0.01) return;
    const cx = L + cw * i + cw / 2, pop = 1 + 0.18 * Math.sin(Math.PI * k);
    ctx.save(); ctx.globalAlpha *= k;
    ctx.fillStyle = lightCol(l); ctx.beginPath(); ctx.arc(cx, cy, r * pop, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center'; ctx.font = `${Math.round(r * 1.05)}px ${EMOJI}`; ctx.fillStyle = '#04070c'; ctx.fillText(l.icon, cx, cy + r * 0.38);
    ctx.fillStyle = '#e6edf5'; ctx.font = `700 ${reel ? 26 : 22}px ${SANS}`; text(ctx, fit(ctx, l.label.split(' & ')[0], cw - 8), cx, cy + r + (reel ? 34 : 28));
    ctx.restore();
  });
  shade(ctx, false); ctx.restore(); ctx.textAlign = 'left';
}
/** Round 11: "day done": a wide ring out from the body (or each body) as the 24 h beat completes, with sparks when
 *  the day was not about alcohol ('day' cue label 'bright'; 'calm' = a ring only: alcohol is never celebrated). */
function drawDayDone(ctx: CanvasRenderingContext2D, cues: Plan['cues'] | undefined, t: number, at: ({ x: number; y: number } | null)[]) {
  const d = since(cues, 'day', t);
  if (!(d.age >= 0 && d.age < 0.9)) return;
  for (const p of at) {
    if (!p) continue;
    drawShockwave(ctx, p, d.age, ACCENT);
    if (d.cue?.data?.label === 'bright') drawSparks(ctx, p.x, p.y, d.age, '#9fe8ff');
  }
}

/** "NEXT · +1:15 · The sugar dip": the moment ahead, in a glass chip (an open loop). */
function drawNextChip(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, reel: boolean, center = false) {
  let fs = reel ? 30 : 26;
  ctx.font = `700 ${fs}px ${SANS}`;
  // (phase 4b, M3: "NEXT · +1:03 · Cola: when it hits…"): smaller before it is ever cut
  while (fs > 18 && ctx.measureText(s).width > maxW - 36) { fs -= 1; ctx.font = `700 ${fs}px ${SANS}`; }
  const t = fit(ctx, s, maxW - 36), w = ctx.measureText(t).width + 36, h = fs + 26, x0 = center ? x - w / 2 : x;
  ctx.fillStyle = GLASS; roundRect(ctx, x0, y, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,61,.7)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#ffe2a0'; ctx.textAlign = 'left'; text(ctx, t, x0 + 18, y + h / 2 + fs * 0.36);
}
/** A small coloured stamp ("PEAK") under a gauge. */
function drawStamp2(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, col: string, alignRight: boolean, a: number) {
  if (a <= 0.01) return;
  ctx.save(); ctx.globalAlpha *= a;
  ctx.font = `800 24px ${SANS}`; const w = ctx.measureText(s).width + 26, h = 36, x0 = alignRight ? x - w : x;
  ctx.fillStyle = col; roundRect(ctx, x0, y, w, h, 8); ctx.fill();
  ctx.fillStyle = '#04070c'; ctx.textAlign = 'left'; text(ctx, s, x0 + 13, y + 26);
  ctx.restore();
}

/** Round 6 (critic: the end card stood frozen for 4-8 s): the whole card drifts in slowly (a 2.5 % push-in over 6 s),
 *  so the picture never stands still while it is read. */
function endDrift(ctx: CanvasRenderingContext2D, W: number, H: number, tt: number) {
  const s = 1 + 0.025 * Math.max(0, Math.min(1, tt / 6));
  ctx.translate(W / 2, H * 0.42); ctx.scale(s, s); ctx.translate(-W / 2, -H * 0.42);
}
/** End card over the body: what the day did (the lights come on one by one) and one line to comment on. The hook and
 *  the clock (+24:00) stay at the top; the body stays visible behind the glass. Wording: VIDEO_COPY. */
/** Phase 4e (critique M-B: beer's end card drew "↻ Now watch the first sip again." over its call to action, and the
 *  👇 fell onto the next line, over the small print): the end card is laid out before it is drawn, bottom up. The loop
 *  line sits on the safe frame's bottom, the call to action above it (its 👇 kept on its last word), and the 24 h value,
 *  the peak, the warning and the lights get only the room left above that: their type gets smaller, then the lights,
 *  then the small lines are left out; nothing is ever drawn over another line. The tests take the same boxes. */
export interface OutroText { kind: 'kicker' | 'title' | 'after24' | 'after24s' | 'hero' | 'heros' | 'warn' | 'cta' | 'loop'; lines: string[]; px: number; font: string; color: string; x: number; y: number; lh: number }
export interface OutroLight { kind: 'light'; y: number; h: number; i: number }
export interface OutroBox { kind: string; l: number; r: number; t: number; b: number }
export function layoutBodyOutro(ctx: CanvasRenderingContext2D, o: Overlay, format: Format, topBot: number, short = false): { items: (OutroText | OutroLight)[]; boxes: OutroBox[]; y0: number } {
  const reel = format === 'reel', S = SAFE[format], L = S.left, RL = S.rightLow;
  const y0 = topBot + (reel ? 40 : 24);
  // the bottom block: the loop line on the safe frame's bottom, the call to action above it
  const loopPx = reel ? 30 : 26, loopY = S.bottom - 8;
  const loop: OutroText = { kind: 'loop', lines: [fit((ctx.font = `600 ${loopPx}px ${SANS}`, ctx), VIDEO_COPY.loop(o.solid), RL - L)], px: loopPx, font: `600 ${loopPx}px ${SANS}`, color: ACCENT, x: L, y: loopY, lh: loopPx };
  const ctaText = (o.alcohol || !o.solid ? VIDEO_COPY.ctaDrink : VIDEO_COPY.ctaSingle).replace(/ (\p{Extended_Pictographic})/u, '\u00a0$1'); // (the 👇 stays on its word)
  const ctaFont = (px: number) => `700 ${px}px ${SANS}`, cf = fitWrap(ctx, ctaText, RL - L, 2, reel ? 46 : 38, reel ? 30 : 26, ctaFont);
  const ctaLH = cf.px * 1.16, ctaLast = loopY - loopPx * 0.82 - (reel ? 30 : 22) - cf.px * 0.26;
  const cta: OutroText = { kind: 'cta', lines: cf.lines, px: cf.px, font: ctaFont(cf.px), color: '#ffffff', x: L, y: ctaLast - (cf.lines.length - 1) * ctaLH, lh: ctaLH };
  const ctaTop = cta.y - cf.px * 0.86, limit = ctaTop - (reel ? 22 : 16);
  const bac = SHOWS_BAC.test(`${o.hero?.big ?? ''} ${o.hero?.small ?? ''} ${o.after24?.big ?? ''} ${o.after24?.small ?? ''}`);
  // the top block at a type scale k, with or without its small lines
  const top = (k: number, smalls: boolean) => {
    const out: OutroText[] = [], sz = (n: number) => Math.round(n * k);
    let y = y0 + (reel ? 40 : 30);
    out.push({ kind: 'kicker', lines: ['AFTER 24 HOURS'], px: reel ? 30 : 26, font: `700 ${reel ? 30 : 26}px ${SANS}`, color: ACCENT, x: L, y, lh: 30 });
    const t = fitWrap(ctx, o.title, S.right - L, 2, sz(reel ? 64 : 52), sz(40), (px) => `400 ${px}px ${SERIF}`);
    out.push({ kind: 'title', lines: t.lines, px: t.px, font: `400 ${t.px}px ${SERIF}`, color: '#ffffff', x: L, y: y + 12 + t.px * 0.9, lh: t.px * 1.02 });
    y += 12 + t.px * 0.9 + (t.lines.length - 1) * t.px * 1.02 + (reel ? 24 : 16);
    const block = (kind: OutroText['kind'], s: string, max: number, min: number, weight: number, color: string, lhK: number, after: number) => {
      const f = fitWrap(ctx, s, RL - L, 2, sz(max), sz(min), (px) => `${weight} ${px}px ${SANS}`);
      out.push({ kind, lines: f.lines, px: f.px, font: `${weight} ${f.px}px ${SANS}`, color, x: L, y: y + f.px * 0.9, lh: f.px * lhK });
      y += f.px * 0.9 + (f.lines.length - 1) * f.px * lhK + after;
    };
    // (phase 4b, M2: the value AT 24 h first, under its heading; the climax follows, called the peak)
    if (o.after24) {
      block('after24', o.after24.big, reel ? 40 : 34, 24, 800, '#ffffff', 1.08, o.after24.small && smalls ? 10 : reel ? 18 : 12);
      if (o.after24.small && smalls) block('after24s', o.after24.small, reel ? 26 : 22, 18, 600, '#e6edf5', 1.15, reel ? 18 : 12);
    }
    if (o.hero) {
      block('hero', o.after24 && o.hero.peak ? `Peak: ${o.hero.big}` : o.hero.big, /* (phase 4j, M2: "Peak" only for a series' own highest value, never "Peak: At bedtime: 45 mg") */ reel ? (o.after24 ? 32 : 40) : (o.after24 ? 28 : 34), 22, 800, '#ffd27a', 1.08, smalls || bac ? 10 : reel ? 24 : 16);
      // (a BAC number keeps its body and limits on the card, B1: never left out)
      if (smalls || SHOWS_BAC.test(o.hero.small)) block('heros', o.hero.small, reel ? 26 : 22, 18, 600, '#e6edf5', 1.15, reel ? 24 : 16);
    }
    // (phase 4b, B1: any blood alcohol number on the card carries the warning, on the same card)
    if (bac) block('warn', DRIVE_WARN, reel ? 28 : 24, 20, 700, WARN_COL, 1.15, reel ? 22 : 14);
    return { out, y };
  };
  let tb = top(1, true);
  for (const [k, sm] of [[0.92, true], [0.84, true], [0.84, false], [0.76, false]] as const) { if (tb.y <= limit) break; tb = top(k, sm); }
  // the lights in the room that is left (none when there is none; the rows that flagged something first)
  const room = limit - tb.y, RMIN = reel ? 50 : 44;
  const rows = short ? 0 : Math.max(0, Math.min(o.summary.length, Math.floor(room / RMIN)));
  const rh = rows ? Math.max(RMIN, Math.min(reel ? 92 : 78, room / rows)) : 0;
  const order = rows >= o.summary.length ? o.summary.map((_l, i) => i) : o.summary.map((l, i) => ({ l, i })).sort((a, b) => (b.l.unknown ? -1 : b.l.level) - (a.l.unknown ? -1 : a.l.level)).slice(0, rows).map((x) => x.i);
  const lights: OutroLight[] = order.map((i, k) => ({ kind: 'light', y: tb.y + k * rh, h: rh - 10, i }));
  const items: (OutroText | OutroLight)[] = [...tb.out, ...lights, cta, loop];
  const boxes: OutroBox[] = items.map((it) => {
    if (it.kind === 'light') return { kind: 'light', l: L, r: RL, t: it.y, b: it.y + it.h };
    ctx.font = it.font;
    const w = Math.max(...it.lines.map((ln) => ctx.measureText(ln).width));
    return { kind: it.kind, l: it.x, r: it.x + w, t: it.y - it.px * 0.86, b: it.y + (it.lines.length - 1) * it.lh + it.px * 0.26 };
  });
  return { items, boxes, y0 };
}
// ---------- Phase P2: the v5 spine on the single video (video-segments.ts, video-plan withSpine) ----------
/** The full legal block (every line of the BAC gauge: the range, the body, both limits, the warning) is shown on the cold
 *  open (the peak) and for this long from the peak's impact; else the compact row (2 lines) says it. */
export const BAC_FULL_S = 2.4;
/** The live curve panel's size on the frame (reel / feed). */
export const PANEL_H = { reel: 262, feed: 236 } as const;
export const panelRect = (Lo: ReturnType<typeof layoutBody>) => { const h = Lo.reel ? PANEL_H.reel : PANEL_H.feed; return { x0: Lo.L, x1: Lo.RL, y0: Lo.capTop - 20 - h, y1: Lo.capTop - 20 }; };
const GRADE_COL: Record<string, string> = { A: '#3ddc84', B: '#ffc83d', C: '#ff9f5a', '?': '#8292a7' };
/** A small evidence-grade pill ("B") at x (left edge), on the text line whose baseline is y; returns its width. */
function gradePill(ctx: CanvasRenderingContext2D, g: string, x: number, y: number, px: number): number {
  ctx.save();
  ctx.font = `800 ${Math.round(px * 0.8)}px ${SANS}`;
  const w = ctx.measureText(g).width + px * 0.7, h = px * 1.05;
  ctx.fillStyle = GRADE_COL[g] ?? GRADE_COL['?']; roundRect(ctx, x, y - h * 0.82, w, h, h / 2); ctx.fill();
  ctx.fillStyle = '#04070c'; ctx.textAlign = 'center'; text(ctx, g, x + w / 2, y - h * 0.18, true);
  ctx.restore();
  return w;
}
/** "BAC 0.012–0.030 % · US limit 0.08 % · EU 0.05 %" / "Never drive after drinking.": the compact limits row. */
export function bacRow(small: string): string[] {
  const r = /BAC [\d.]+–[\d.]+ %/.exec(small)?.[0] ?? 'BAC';
  const over = /Over US limit/.test(small);
  return [`${r} · ${over ? 'over ' : ''}US limit 0.08 % · EU 0.05 %`, DRIVE_WARN];
}
/** The big live curve (roadmap P2, a generalisation of drawGauge): the main gauge's curve over the whole day, the range
 *  where people differ around it (ranges.ts: ±40 % for blood sugar, −40/+50 % for blood alcohol; the same ±40 % for the
 *  others, as the story's "What we don't know" says), its thresholds (the US 0.08 % and EU 0.05 % BAC limits; your usual
 *  blood sugar), a "you are here" dot, the hours on the axis and the body it is estimated for. With alcohol the compact
 *  limits row is its second line, and in `full` mode (the cold open and the peak) every line of the legal block. */
/** The curve a gauge draws, for the spine's pins (video-segments PinCurve). */
export const curveKind = (g: Pick<Gauge, 'big' | 'warn'>, gut = false): 'bac' | 'glucose' | 'caffeine' | 'tg' | 'gut' => (gut ? 'gut' : g.warn ? 'bac' : /blood sugar/i.test(g.big) ? 'glucose' : /caffeine/i.test(g.big) ? 'caffeine' : 'tg');
/** Phase P2b (critique 2026-12-06, M1): the panel while a guess is open or being answered: `hide` takes the guessed
 *  quantity's numbers out of the panel's words until the reveal (the cola's "+18–42 % over usual" at 6 s gave its answer
 *  away), `answer` puts the answer in the panel's title row, on the curve at its own moment ("A · 33 mg"), with the
 *  "you are here" dot on it. */
export interface PanelGuess { hide?: boolean; answer?: { letter: string; option: string; key: string; pop: number } }
/** Phase P2b (M4): the hour marks on the panel's time axis (the axis is the video's day axis: early hours get more room,
 *  so every mark is labelled). */
export const PANEL_HOURS = [1, 3, 6, 12, 24] as const;
/** Phase P2b (M1): the curve whose live reading would say a guess's answer before its reveal. */
export const GUESS_CURVE: Record<string, 'caffeine' | 'glucose'> = { caffeineAtBedMg: 'caffeine', caffeineMg: 'caffeine', sugarPct: 'glucose' };
/** A round step for the panel's value scale: 1, 2 or 5 × 10^n, at most `x`. */
const niceTick = (x: number) => { if (!(x > 0)) return 0; const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p; };
function drawCurvePanel(ctx: CanvasRenderingContext2D, g: PinnedGauge, r: { x0: number; y0: number; x1: number; y1: number }, reel: boolean, body: string, grade: string, full: boolean, flash = 0, pins: readonly { u: number; label: string; keys: string[] }[] = [], gq: PanelGuess = {}, gutUnit = 'g') {
  const { x0, y0, x1, y1 } = r, w = x1 - x0, h = y1 - y0, pad = reel ? 20 : 16, col = LIGHT[g.level];
  const bac = !!g.warn && SHOWS_BAC.test(g.small);
  // (phase P2b, M1: the guessed quantity's own numbers wait for the reveal; never the blood alcohol's, the legal row)
  if (gq.hide && !bac) g = { ...g, big: g.big.replace(/[+\-–]?\d+(?:[.,]\d+)?(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?\s*(?:mg|%|mmol\/L|mg\/dL|ml|g)?\s*/g, '').replace(/^\w/, (c) => c.toUpperCase()).trim() || 'Watch the curve',
    small: /caffeine/i.test(g.big) ? 'The answer is on this curve' : /blood sugar/i.test(g.big) ? 'The answer comes at its peak' : g.small.replace(/[+\-–]?\d+(?:[.,]\d+)?(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?\s*(?:mg|%|mmol\/L|mg\/dL|ml|g)?/g, '').replace(/\s+/g, ' ').replace(/^[\s·]+|[\s·]+$/g, '') || 'The answer is on this curve' };
  ctx.save();
  ctx.fillStyle = GLASS; roundRect(ctx, x0, y0, w, h, 22); ctx.fill();
  ctx.strokeStyle = gq.answer ? '#ffc83d' : col; ctx.lineWidth = gq.answer ? 4 : 3 + 3 * flash; ctx.stroke();
  // (phase P2b, M8: the panel is a place the spoken caption keeps out of, as a block of no words)
  logBox({ x0, y0, x1, y1, text: '', deco: true, v: 'panelBox' });
  ctx.textAlign = 'left';
  // title (what the curve is) and the body it is estimated for, with its grade
  const tFs = reel ? 32 : 28, sFs = reel ? 21 : 19, ty = y0 + pad + tFs * 0.82;
  ctx.font = `600 ${sFs}px ${SANS}`;
  const est = `Estimate for ${body}`, estW = ctx.measureText(est).width, pillW = sFs * 1.9;
  ctx.font = `700 ${tFs}px ${SANS}`; ctx.fillStyle = col;
  const liveTag = { k: /\d/.test(g.big) ? 'live:curve' : undefined, v: 'panel' };
  if (gq.answer) {
    // (the answer, big, in the title row: the letter and the number, on the curve at its moment)
    const sc = 1 + 0.08 * gq.answer.pop, aFs = Math.round((reel ? 38 : 33) * sc);
    ctx.font = `800 ${aFs}px ${SANS}`; ctx.fillStyle = '#ffc83d';
    withTag({ k: gq.answer.key, v: 'reveal', r: 'reveal' }, () => text(ctx, fit(ctx, `${gq.answer!.letter} · ${gq.answer!.option}`, w - 2 * pad - estW - pillW - 24), x0 + pad, ty + 2));
  } else withTag(liveTag, () => text(ctx, fit(ctx, g.big, w - 2 * pad - estW - pillW - 24), x0 + pad, ty));
  ctx.font = `600 ${sFs}px ${SANS}`; ctx.fillStyle = '#9fb0c4'; ctx.textAlign = 'right';
  text(ctx, est, x1 - pad - pillW, ty - 3);
  ctx.textAlign = 'left'; gradePill(ctx, grade, x1 - pad - pillW + 8, ty - 3, sFs);
  // the reading now: the compact limits row with alcohol, else the gauge's words
  const rFs = reel ? 25 : 22, rLH = rFs * 1.18;
  let ry = ty + 12 + rFs * 0.9;
  ctx.font = `600 ${rFs}px ${SANS}`; ctx.fillStyle = '#e6edf5';
  if (bac && full) {
    // (the full legal block: the range, the body, both limits, the warning, each on its own line)
    const parts = [...g.small.split(' · '), DRIVE_WARN];
    parts.forEach((p, i) => { ctx.fillStyle = i === parts.length - 1 ? WARN_COL : '#e6edf5'; ctx.font = `${i === parts.length - 1 ? 700 : 600} ${rFs}px ${SANS}`; withTag({ k: i === 0 ? 'live:curve' : undefined, v: 'panel', r: 'bacFull' }, () => text(ctx, fit(ctx, p, w - 2 * pad), x0 + pad, ry)); ry += rLH; });
    ctx.restore();
    return;
  }
  if (bac) {
    const [a, b] = bacRow(g.small);
    withTag({ k: 'live:curve', v: 'panel', r: 'bacRow' }, () => text(ctx, shrink(ctx, a, w - 2 * pad, 18), x0 + pad, ry));
    ry += rLH; ctx.fillStyle = WARN_COL; ctx.font = `700 ${rFs}px ${SANS}`;
    withTag({ r: 'bacRow' }, () => text(ctx, shrink(ctx, b, w - 2 * pad, 18), x0 + pad, ry));
  } else withTag({ k: /\d/.test(g.small) ? 'live:curve' : undefined, v: 'panel' }, () => text(ctx, shrink(ctx, g.small, w - 2 * pad, 18), x0 + pad, ry));
  // the chart
  // (phase P2b, critique M4: a value scale with its unit on the left, labelled hour marks on the time axis, every label on
  // a plate of its own and placed clear of the others, and the dot says "you are here")
  const cv = g.curve ?? [];
  const axFs = reel ? 19 : 17, scaleW = reel ? 74 : 64;
  const cy0 = ry + 18, cy1 = y1 - pad - (reel ? 30 : 26), cx0 = x0 + pad + scaleW, cx1 = x1 - pad - (reel ? 96 : 84);
  const kind = curveKind(g, !g.warn && !/blood sugar|caffeine|blood fat/i.test(g.big) && /gut|of it now/i.test(`${g.big} ${g.small}`));
  if (cv.length > 1 && cy1 - cy0 > 30) {
    const sugar = /blood sugar/i.test(g.big), lo0 = bac ? 0.4 : 0.4, hi0 = bac ? 0.5 : 0.4;
    const thr: { v: number; label: string }[] = bac ? [{ v: 0.5, label: 'EU 0.05 %' }, { v: 0.8, label: 'US 0.08 %' }] : sugar ? [{ v: 0, label: 'your usual' }] : [];
    const top = Math.max(1e-6, ...cv.map((v) => v * (1 + hi0)), ...thr.map((x) => x.v * 1.08)), bot = Math.min(0, ...cv.map((v) => (v < 0 ? v * (1 + lo0) : v * (1 - lo0))));
    const X = (i: number) => cx0 + (i / (cv.length - 1)) * (cx1 - cx0), Y = (v: number) => cy1 - ((v - bot) / (top - bot || 1)) * (cy1 - cy0);
    const placed: Rect[] = [];
    const clear = (b: Rect) => !placed.some((p) => Math.min(p.x1, b.x1) - Math.max(p.x0, b.x0) > -4 && Math.min(p.y1, b.y1) - Math.max(p.y0, b.y0) > -4);
    /** a label on its own dark plate (the curve never runs through its words), tagged for the timeline */
    const plated = (s: string, x: number, y: number, fs: number, color: string, tag: { k?: string; v?: string; r?: string }) => {
      const tw = ctx.measureText(s).width;
      ctx.save(); ctx.fillStyle = 'rgba(6,12,20,.88)'; roundRect(ctx, x - 5, y - fs * 0.86 - 3, tw + 10, fs * 1.12 + 6, 6); ctx.fill(); ctx.restore();
      ctx.fillStyle = color; withTag(tag, () => text(ctx, s, x, y));
      placed.push({ x0: x - 5, y0: y - fs * 0.86 - 3, x1: x + tw + 5, y1: y + fs * 0.26 + 3 });
    };
    // the value scale: 0 and one round step, with the unit
    ctx.font = `600 ${axFs}px ${SANS}`;
    const step = niceTick(top * 0.9), unitOf = (v: number) => (kind === 'caffeine' ? `${v} mg` : kind === 'bac' ? `${(v / 10).toFixed(2)} %` : kind === 'glucose' ? `+${Math.round((100 * v) / 5)} %` : kind === 'tg' ? `${v} mmol/L` : `${v} ${gutUnit}`);
    const scaleAt = (v: number, s: string) => { const yy = Y(v); ctx.save(); ctx.strokeStyle = 'rgba(220,235,250,.14)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx0, yy); ctx.lineTo(cx1, yy); ctx.stroke(); ctx.restore();
      ctx.fillStyle = '#9fb0c4'; ctx.textAlign = 'right'; withTag({ v: 'axis' }, () => text(ctx, s, cx0 - 8, yy + axFs * 0.36)); ctx.textAlign = 'left';
      const tw = ctx.measureText(s).width; placed.push({ x0: cx0 - 8 - tw, y0: yy - axFs * 0.6, x1: cx0 - 8, y1: yy + axFs * 0.5 }); };
    if (bot < -1e-6) scaleAt(0, kind === 'glucose' ? 'usual' : '0');
    else scaleAt(0, '0');
    if (kind !== 'bac' && step > 0 && Y(step) > cy0 - 2 && Y(0) - Y(step) > axFs * 1.4) scaleAt(step, unitOf(Math.round(step * 100) / 100));
    // the range where people differ
    ctx.beginPath(); cv.forEach((v, i) => { const yy = Y(v >= 0 ? v * (1 + hi0) : v * (1 - lo0)); if (i) ctx.lineTo(X(i), yy); else ctx.moveTo(X(i), yy); });
    for (let i = cv.length - 1; i >= 0; i--) { const v = cv[i]; ctx.lineTo(X(i), Y(v >= 0 ? v * (1 - lo0) : v * (1 + hi0))); }
    ctx.closePath(); ctx.fillStyle = 'rgba(160,190,225,.16)'; ctx.fill();
    // the thresholds
    ctx.save(); ctx.setLineDash?.([8, 6]); ctx.lineWidth = 2;
    for (const x of thr) { const yy = Y(x.v); ctx.strokeStyle = x.v > 0 ? 'rgba(255,138,138,.85)' : 'rgba(220,235,250,.5)'; ctx.beginPath(); ctx.moveTo(cx0, yy); ctx.lineTo(cx1, yy); ctx.stroke(); }
    ctx.restore();
    ctx.font = `600 ${axFs}px ${SANS}`;
    thr.forEach((x, i) => { const yy = Y(x.v), prev = i ? Y(thr[i - 1].v) : Infinity; const ly = Math.min(cy1, Math.max(cy0 + 14, Math.abs(yy - prev) < axFs + 8 ? yy - axFs - 4 : yy + 6)); plated(x.label, cx1 + 10, ly, axFs, '#c9d6e4', { v: 'axis' }); });
    // the time axis: its hour marks, labelled (the day axis gives the first hours more room)
    ctx.save(); ctx.strokeStyle = 'rgba(220,235,250,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx0, cy1); ctx.lineTo(cx1, cy1); ctx.stroke(); ctx.restore();
    ctx.font = `600 ${axFs}px ${SANS}`; ctx.fillStyle = '#8fa1b6';
    let lastR = -Infinity;
    for (const hr of [0, ...PANEL_HOURS]) {
      const xx = cx0 + uFromMinutes(hr * 60) * (cx1 - cx0), s = hr ? `${hr} h` : '0', tw = ctx.measureText(s).width, lx = Math.min(cx1 - tw, Math.max(cx0, xx - tw / 2));
      ctx.save(); ctx.strokeStyle = 'rgba(220,235,250,.3)'; ctx.beginPath(); ctx.moveTo(xx, cy1); ctx.lineTo(xx, cy1 + 6); ctx.stroke(); ctx.restore();
      if (lx < lastR + 10) continue; // (a mark too close to the last one keeps its tick, not its words)
      withTag({ v: 'axis' }, () => text(ctx, s, lx, cy1 + axFs + 6)); lastR = lx + tw;
      placed.push({ x0: lx, y0: cy1 + 6, x1: lx + tw, y1: cy1 + axFs + 10 });
    }
    // the curve: the day lived so far in colour, the rest dim, and the dot where we are
    ctx.beginPath(); cv.forEach((v, i) => { if (i) ctx.lineTo(X(i), Y(v)); else ctx.moveTo(X(i), Y(v)); });
    ctx.strokeStyle = 'rgba(220,235,250,.35)'; ctx.lineWidth = 3; ctx.stroke();
    const f = Math.max(0, Math.min(1, g.u ?? 0)) * (cv.length - 1), i0 = Math.floor(f), i1 = Math.min(cv.length - 1, i0 + 1), tt = f - i0;
    ctx.beginPath(); for (let i = 0; i <= i0; i++) { if (i) ctx.lineTo(X(i), Y(cv[i])); else ctx.moveTo(X(i), Y(cv[i])); }
    const nx = lerp(X(i0), X(i1), tt), ny = lerp(Y(cv[i0]), Y(cv[i1]), tt);
    ctx.lineTo(nx, ny); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = gq.answer ? '#ffc83d' : '#ffffff'; ctx.beginPath(); ctx.arc(nx, ny, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = gq.answer ? '#ffc83d' : col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(nx, ny, 15, 0, Math.PI * 2); ctx.stroke();
    placed.push({ x0: nx - 16, y0: ny - 16, x1: nx + 16, y1: ny + 16 });
    // "you are here" (or, at the reveal, the answer itself), beside the dot, clear of every other label
    const hfs = reel ? 20 : 18;
    ctx.font = `700 ${hfs}px ${SANS}`;
    const hereS = 'you are here', hw = ctx.measureText(hereS).width;
    const hereAt = [[nx + 22, ny - 10], [nx - 22 - hw, ny - 10], [nx + 22, ny + 26], [nx - 22 - hw, ny + 26], [nx - hw / 2, ny - 26], [nx - hw / 2, ny + 40]]
      .map(([x, y]) => [Math.max(cx0, Math.min(cx1 - hw, x)), Math.max(cy0 + hfs, Math.min(cy1 - 6, y))] as const)
      .find(([x, y]) => clear({ x0: x - 5, y0: y - hfs * 0.86 - 3, x1: x + hw + 5, y1: y + hfs * 0.26 + 3 }));
    if (hereAt) plated(hereS, hereAt[0], hereAt[1], hfs, gq.answer ? '#ffc83d' : '#ffffff', { v: 'here' });
    // (the story's moments reached so far, pinned on the curve with their own number: "peak · 45 min"; a pin whose words
    // find no clear place keeps its dot and leaves its words out, never one label over another or the curve through it)
    const pfs = reel ? 21 : 18;
    ctx.font = `700 ${pfs}px ${SANS}`;
    for (const pn of pins.filter((q) => q.u <= (g.u ?? 0) + 1e-6)) {
      const fi = Math.max(0, Math.min(1, pn.u)) * (cv.length - 1), j0 = Math.floor(fi), j1 = Math.min(cv.length - 1, j0 + 1);
      const px = lerp(X(j0), X(j1), fi - j0), py = lerp(Y(cv[j0]), Y(cv[j1]), fi - j0);
      ctx.fillStyle = '#ffe28a'; ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
      const lw = ctx.measureText(pn.label).width;
      const spot = [py - 16, py - 44, py + 34, py + 62].map((y) => [Math.max(cx0, Math.min(cx1 - lw, px - lw / 2)), Math.max(cy0 + pfs, Math.min(cy1 - 6, y))] as const)
        .find(([x, y]) => clear({ x0: x - 5, y0: y - pfs * 0.86 - 3, x1: x + lw + 5, y1: y + pfs * 0.26 + 3 }));
      if (spot) plated(pn.label, spot[0], spot[1], pfs, '#ffe28a', { k: pn.keys.join(','), v: `pin:${pn.label}` });
    }
  }
  ctx.restore();
}
/** Phase P4 (roadmap "Video twists"): the twist in the panel's place while its card is on screen. A ghost: the old run
 *  grey and dashed, the new one in colour, the difference shaded, with the model delta in words; or the same drink in
 *  three bodies (neutral labels, kg and sex only), each with its own blood alcohol peak as a range. Its small print is
 *  always there ("Estimate · Never drive after drinking." with alcohol). Every word tagged for the timeline. */
function drawTwist(ctx: CanvasRenderingContext2D, tw: import('./video-segments').SpineTwist, r: { x0: number; y0: number; x1: number; y1: number }, reel: boolean) {
  const { x0, y0, x1, y1 } = r, w = x1 - x0, h = y1 - y0, pad = reel ? 20 : 16, col = '#ffd27a', grey = 'rgba(200,214,230,.75)';
  ctx.save();
  ctx.fillStyle = GLASS; roundRect(ctx, x0, y0, w, h, 22); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
  logBox({ x0, y0, x1, y1, text: '', deco: true, v: 'panelBox' });
  const tFs = reel ? 30 : 26, sFs = reel ? 21 : 19, nFs = reel ? 20 : 18, ty = y0 + pad + tFs * 0.82, pillW = sFs * 1.9;
  ctx.textAlign = 'left'; ctx.font = `700 ${tFs}px ${SANS}`; ctx.fillStyle = col;
  withTag({ v: 'twist' }, () => text(ctx, fit(ctx, tw.title, w - 2 * pad - pillW - 12), x0 + pad, ty));
  gradePill(ctx, tw.grade, x1 - pad - pillW + 8, ty - 3, sFs);
  // the small print, at the bottom
  const noteY = y1 - pad + 2;
  ctx.font = `600 ${nFs}px ${SANS}`; ctx.fillStyle = tw.curve === 'bac' ? WARN_COL : '#9fb0c4';
  // (the never-drive line is the video's one approved wording, drawn as its own words beside "Estimate ·")
  const ni = tw.note.indexOf(DRIVE_WARN), pre = ni > 0 ? tw.note.slice(0, ni) : '', note = shrink(ctx, tw.note, w - 2 * pad, 14);
  if (pre && note === tw.note) { withTag({ v: 'twist' }, () => text(ctx, pre.trimEnd(), x0 + pad, noteY)); const pw = ctx.measureText(pre).width; withTag({ v: 'twist' }, () => text(ctx, DRIVE_WARN, x0 + pad + pw, noteY)); }
  else withTag({ v: 'twist' }, () => text(ctx, note, x0 + pad, noteY));
  if (tw.kind === 'bodies' && tw.bodies?.length) {
    // the limits above the small print, then three columns: a mini body (its size by its weight), its peak, its label
    const limY = noteY - nFs * 1.25;
    ctx.fillStyle = '#c9d6e4'; withTag({ v: 'twist' }, () => text(ctx, shrink(ctx, 'US limit 0.08 % · EU 0.05 %', w - 2 * pad, 14), x0 + pad, limY));
    const top = ty + 14, labY = limY - nFs * 1.45, valFs = reel ? 26 : 23, valY = labY - nFs * 1.25, bodyB = valY - valFs - 4, bodyH = Math.max(24, bodyB - top);
    const colW = (w - 2 * pad) / tw.bodies.length, kgMax = Math.max(...tw.bodies.map((b) => b.kg));
    tw.bodies.forEach((b, i) => {
      const cx = x0 + pad + colW * (i + 0.5), sc = 0.72 + 0.28 * (b.kg / kgMax), bh = bodyH * sc, hr = bh * 0.16, bw = bh * (0.26 + 0.16 * (b.kg / kgMax));
      ctx.fillStyle = i === 0 ? col : 'rgba(220,235,250,.55)';
      ctx.beginPath(); ctx.arc(cx, bodyB - bh + hr, hr, 0, Math.PI * 2); ctx.fill();
      roundRect(ctx, cx - bw / 2, bodyB - bh + 2 * hr + 3, bw, bh - 2 * hr - 3, Math.min(10, bw / 3)); ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = `800 ${valFs}px ${SANS}`; ctx.fillStyle = i === 0 ? col : '#e6edf5';
      withTag({ v: 'twist', k: tw.key }, () => text(ctx, shrink(ctx, b.text, colW - 10, 14), cx, valY));
      ctx.font = `600 ${nFs}px ${SANS}`; ctx.fillStyle = '#9fb0c4';
      withTag({ v: 'twist' }, () => text(ctx, b.label, cx, labY));
      ctx.textAlign = 'left';
    });
    ctx.restore();
    return;
  }
  // a ghost: the legend row (old grey, new in colour), the chart, the delta on its own plate
  const lgY = ty + tFs * 1.15, sw = 26;
  ctx.font = `600 ${sFs}px ${SANS}`;
  const fromW = ctx.measureText(tw.fromText).width;
  ctx.save(); ctx.strokeStyle = grey; ctx.lineWidth = 3; ctx.setLineDash?.([7, 5]); ctx.beginPath(); ctx.moveTo(x0 + pad, lgY - sFs * 0.3); ctx.lineTo(x0 + pad + sw, lgY - sFs * 0.3); ctx.stroke(); ctx.restore();
  ctx.fillStyle = grey; withTag({ v: 'twist' }, () => text(ctx, tw.fromText, x0 + pad + sw + 8, lgY));
  const x2 = x0 + pad + sw + 8 + fromW + 28;
  ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x2, lgY - sFs * 0.3); ctx.lineTo(x2 + sw, lgY - sFs * 0.3); ctx.stroke(); ctx.restore();
  ctx.fillStyle = col; withTag({ v: 'twist' }, () => text(ctx, shrink(ctx, tw.toText, x1 - pad - (x2 + sw + 8), 14), x2 + sw + 8, lgY));
  const cy0 = lgY + 14, cy1 = noteY - nFs - 8, cx0 = x0 + pad, cx1 = x1 - pad;
  const a = tw.base, b = tw.alt;
  if (a.length > 1 && b.length === a.length && cy1 - cy0 > 24) {
    const top = Math.max(1e-6, ...a, ...b) * 1.08, bot = Math.min(0, ...a, ...b);
    const X = (i: number) => cx0 + (i / (a.length - 1)) * (cx1 - cx0), Y = (v: number) => cy1 - ((v - bot) / (top - bot || 1)) * (cy1 - cy0);
    ctx.save(); ctx.strokeStyle = 'rgba(220,235,250,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx0, Y(0)); ctx.lineTo(cx1, Y(0)); ctx.stroke(); ctx.restore();
    // the difference, shaded
    ctx.beginPath(); a.forEach((v, i) => { if (i) ctx.lineTo(X(i), Y(v)); else ctx.moveTo(X(i), Y(v)); });
    for (let i = b.length - 1; i >= 0; i--) ctx.lineTo(X(i), Y(b[i]));
    ctx.closePath(); ctx.fillStyle = 'rgba(255,210,122,.16)'; ctx.fill();
    ctx.save(); ctx.setLineDash?.([10, 7]); ctx.beginPath(); a.forEach((v, i) => { if (i) ctx.lineTo(X(i), Y(v)); else ctx.moveTo(X(i), Y(v)); }); ctx.strokeStyle = grey; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
    ctx.beginPath(); b.forEach((v, i) => { if (i) ctx.lineTo(X(i), Y(v)); else ctx.moveTo(X(i), Y(v)); }); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.stroke();
    // the delta, on its own plate at the chart's top right (the curves have come down by then)
    const pFs = reel ? 22 : 19; ctx.font = `700 ${pFs}px ${SANS}`;
    const pl = shrink(ctx, tw.plate, (cx1 - cx0) * 0.6, 14), pw = ctx.measureText(pl).width, px = cx1 - pw - 6, py = cy0 + pFs;
    ctx.save(); ctx.fillStyle = 'rgba(6,12,20,.88)'; roundRect(ctx, px - 6, py - pFs * 0.86 - 3, pw + 12, pFs * 1.12 + 6, 6); ctx.fill(); ctx.restore();
    ctx.fillStyle = col; withTag({ v: 'twist', k: tw.key }, () => text(ctx, pl, px, py));
  }
  ctx.restore();
}
/** The guess (roadmap P2 step 2): its three options as big chips in the middle of the frame, then a corner chip at the
 *  top right that stays until the reveal. */
function drawGuessBig(ctx: CanvasRenderingContext2D, Lo: ReturnType<typeof layoutBody>, opts: readonly string[], y: number, a: number) {
  if (a <= 0.01) return;
  const { L, RL, reel } = Lo, gap = 16, cw = (RL - L - 2 * gap) / 3, ch = reel ? 110 : 96;
  ctx.save(); ctx.globalAlpha *= a; ctx.textAlign = 'center';
  ctx.font = `700 ${Lo.kickFs}px ${SANS}`; ctx.fillStyle = ACCENT; shade(ctx, true);
  withTag({ r: 'guess' }, () => text(ctx, 'YOUR GUESS? A, B OR C', (L + RL) / 2, y - 18));
  shade(ctx, false);
  opts.forEach((op, i) => {
    const x = L + i * (cw + gap);
    ctx.fillStyle = 'rgba(6,12,20,.82)'; roundRect(ctx, x, y, cw, ch, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,61,.75)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffc83d'; ctx.font = `800 ${reel ? 28 : 24}px ${SANS}`; withTag({ r: 'guess' }, () => text(ctx, ANSWER_L[i], x + cw / 2, y + (reel ? 36 : 32)));
    ctx.fillStyle = '#ffffff'; ctx.font = `700 ${reel ? 40 : 34}px ${SANS}`; withTag({ r: 'guess' }, () => text(ctx, shrink(ctx, op, cw - 20, 22), x + cw / 2, y + ch - (reel ? 22 : 18)));
  });
  ctx.restore(); ctx.textAlign = 'left';
}
const ANSWER_L = ['A', 'B', 'C'];
function drawGuessCorner(ctx: CanvasRenderingContext2D, Lo: ReturnType<typeof layoutBody>, opts: readonly string[], a: number) {
  if (a <= 0.01) return;
  const s = opts.map((op, i) => `${ANSWER_L[i]} ${op}`).join(' · '), y = Lo.topBot + 10, fs0 = Lo.reel ? 26 : 22;
  ctx.save(); ctx.globalAlpha *= a;
  let fs = fs0; ctx.font = `700 ${fs}px ${SANS}`;
  while (fs > 16 && ctx.measureText(s).width > 560) { fs -= 1; ctx.font = `700 ${fs}px ${SANS}`; }
  const w = ctx.measureText(s).width + 32, h = fs + 22, x = Lo.R - w;
  ctx.fillStyle = 'rgba(6,12,20,.8)'; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,61,.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffe2a0'; ctx.textAlign = 'left'; withTag({ r: 'guess' }, () => text(ctx, s, x + 16, y + h / 2 + fs * 0.36));
  ctx.restore();
}
/** The reveal (roadmap P2 step 8): in the panel's place, the answer's letter, the number big and its claim. */
function drawReveal(ctx: CanvasRenderingContext2D, r: { x0: number; y0: number; x1: number; y1: number }, reel: boolean, gq: NonNullable<NonNullable<PlanView['spine']>['guess']>, a: number, pop: number) {
  if (a <= 0.01) return;
  const { x0, y0, x1, y1 } = r, w = x1 - x0, h = y1 - y0, pad = reel ? 22 : 18;
  ctx.save(); ctx.globalAlpha *= a;
  const sc = 1 + 0.08 * pop; ctx.translate((x0 + x1) / 2, (y0 + y1) / 2); ctx.scale(sc, sc); ctx.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  ctx.fillStyle = 'rgba(6,12,20,.9)'; roundRect(ctx, x0, y0, w, h, 22); ctx.fill();
  ctx.strokeStyle = '#ffc83d'; ctx.lineWidth = 4; ctx.stroke();
  // (phase P2b, M11: the letter and the number only, big; the claim is the reveal's own card, read below it)
  const bFs = reel ? 96 : 80;
  ctx.textAlign = 'center'; ctx.font = `800 ${bFs}px ${SANS}`; ctx.fillStyle = '#ffc83d';
  withTag({ k: gq.key, v: 'reveal', r: 'reveal' }, () => text(ctx, shrink(ctx, `${gq.letter} · ${gq.options[gq.answer]}`, w - 2 * pad, 40), (x0 + x1) / 2, y0 + h / 2 + bFs * 0.32));
  ctx.restore(); ctx.textAlign = 'left';
}
/** The v5 end frame (roadmap P2 step 9), laid out bottom up as layoutBodyOutro: the loop line and the call to action at
 *  the bottom; above them the title, the 24 h line and the peak (they answer the hook), the never-drive line with alcohol,
 *  the 5 axes (Body Score: a word each, no overall number), the 3-line cheat sheet and the sources line. Smaller type
 *  first, then the small lines go, never a line over another. */
export interface SpineOutroItem { kind: string; lines: string[]; px: number; font: string; color: string; x: number; y: number; lh: number; r?: string; v?: string; right?: string; rightColor?: string; rightX?: number }
export function layoutSpineOutro(ctx: CanvasRenderingContext2D, o: Overlay, end: SpineEndView, format: Format, topBot: number): { items: SpineOutroItem[]; boxes: OutroBox[]; y0: number } {
  if (end.lines?.length) return layoutEndLines(ctx, end, format, topBot);
  const reel = format === 'reel', S = SAFE[format], L = S.left, RL = S.rightLow;
  const y0 = topBot + (reel ? 28 : 18);
  const loopPx = reel ? 28 : 24, loopY = S.bottom - 8;
  const loop: SpineOutroItem = { kind: 'loop', lines: [fit((ctx.font = `600 ${loopPx}px ${SANS}`, ctx), VIDEO_COPY.loop(o.solid), RL - L)], px: loopPx, font: `600 ${loopPx}px ${SANS}`, color: ACCENT, x: L, y: loopY, lh: loopPx };
  const ctaText = (o.alcohol || !o.solid ? VIDEO_COPY.ctaDrink : VIDEO_COPY.ctaSingle).replace(/ (\p{Extended_Pictographic})/u, ' $1');
  const ctaFont = (px: number) => `700 ${px}px ${SANS}`, cf = fitWrap(ctx, ctaText, RL - L, 1, reel ? 38 : 32, reel ? 26 : 22, ctaFont);
  const ctaLH = cf.px * 1.16, ctaLast = loopY - loopPx * 0.82 - (reel ? 20 : 14) - cf.px * 0.26;
  const cta: SpineOutroItem = { kind: 'cta', lines: cf.lines, px: cf.px, font: ctaFont(cf.px), color: '#ffffff', x: L, y: ctaLast - (cf.lines.length - 1) * ctaLH, lh: ctaLH };
  const limit = cta.y - cf.px * 0.86 - (reel ? 18 : 12);
  const bac = SHOWS_BAC.test(`${o.hero?.big ?? ''} ${o.hero?.small ?? ''} ${o.after24?.big ?? ''} ${o.after24?.small ?? ''}`);
  const top = (k: number, smalls: boolean, cheatLines: number) => {
    const out: SpineOutroItem[] = [], sz = (n: number) => Math.round(n * k);
    let y = y0 + sz(reel ? 30 : 26);
    out.push({ kind: 'kicker', lines: ['AFTER 24 HOURS'], px: sz(reel ? 28 : 24), font: `700 ${sz(reel ? 28 : 24)}px ${SANS}`, color: ACCENT, x: L, y, lh: 28 });
    const t = fitWrap(ctx, o.title, S.right - L, 1, sz(reel ? 54 : 46), sz(34), (px) => `400 ${px}px ${SERIF}`);
    y += 10 + t.px * 0.9;
    out.push({ kind: 'title', lines: t.lines.slice(0, 1), px: t.px, font: `400 ${t.px}px ${SERIF}`, color: '#ffffff', x: L, y, lh: t.px });
    y += (reel ? 16 : 12);
    const block = (kind: string, s: string, max: number, min: number, weight: number, color: string, lines: number, after: number, r?: string, v?: string) => {
      const f = fitWrap(ctx, s, RL - L, lines, sz(max), sz(min), (px) => `${weight} ${px}px ${SANS}`);
      const ls = f.lines.slice(0, lines);
      out.push({ kind, lines: ls, px: f.px, font: `${weight} ${f.px}px ${SANS}`, color, x: L, y: y + f.px * 0.9, lh: f.px * 1.12, r, v });
      y += f.px * 0.9 + (ls.length - 1) * f.px * 1.12 + after;
    };
    if (o.after24) { block('after24', o.after24.big, reel ? 34 : 30, 22, 800, '#ffffff', 1, smalls ? 8 : 12); if (smalls && o.after24.small) block('after24s', o.after24.small, reel ? 24 : 21, 17, 600, '#e6edf5', 2, 10); }
    if (o.hero) { block('hero', o.after24 && o.hero.peak ? `Peak: ${o.hero.big}` : o.hero.big, reel ? 30 : 26, 20, 800, '#ffd27a', 1, smalls || bac ? 8 : 12); if (smalls || SHOWS_BAC.test(o.hero.small)) block('heros', o.hero.small, reel ? 24 : 21, 17, 600, '#e6edf5', 2, 10); }
    if (o.alcohol || bac) block('warn', DRIVE_WARN, reel ? 26 : 22, 18, 700, WARN_COL, 1, reel ? 14 : 10);
    // the Body Score: five axes, a word each
    block('scorehead', `BODY SCORE · ESTIMATE FOR ${end.body.toUpperCase()}`, reel ? 22 : 19, 15, 700, '#9fb0c4', 1, 6);
    const rowPx = sz(reel ? 27 : 23), rowLH = Math.round(rowPx * 1.32);
    ctx.font = `700 ${rowPx}px ${SANS}`;
    const labW = Math.max(...end.axes.map((a) => ctx.measureText(a.label).width)) + 18;
    for (const a of end.axes) {
      y += rowLH * 0.78;
      ctx.font = `600 ${rowPx}px ${SANS}`;
      out.push({ kind: 'axis', lines: [a.label], px: rowPx, font: `700 ${rowPx}px ${SANS}`, color: '#e6edf5', x: L, y, lh: rowLH, r: 'score', right: shrink(ctx, a.word, RL - L - labW, 14), rightColor: a.tier === null ? '#8292a7' : ['#9ff0c0', '#ffe28a', '#ffc07a', '#ff9f9f'][a.tier], rightX: L + labW });
      y += rowLH * 0.22;
    }
    y += reel ? 14 : 10;
    // the cheat sheet
    end.cheat.forEach((c, i) => block('cheat', `${c.label}: ${c.text}`, reel ? 23 : 20, 16, 600, '#d6e2ee', cheatLines, i === end.cheat.length - 1 ? 8 : 4, 'cheat', `cheat:${i}`));
    block('sources', end.sources, reel ? 21 : 18, 14, 600, '#8fa1b6', 1, 0, 'sources');
    return { out, y };
  };
  let tb = top(1, true, 2);
  for (const [k, sm, cl] of [[0.94, true, 2], [0.9, false, 2], [0.84, false, 2], [0.84, false, 1], [0.76, false, 1], [0.7, false, 1]] as const) { if (tb.y <= limit) break; tb = top(k, sm, cl); }
  const items = [...tb.out, cta, loop];
  const boxes: OutroBox[] = items.map((it) => {
    ctx.font = it.font;
    const w = Math.max(...it.lines.map((ln) => ctx.measureText(ln).width));
    let r = it.x + w;
    if (it.right) { ctx.font = it.font.replace(/^700/, '600'); r = Math.max(r, (it.rightX ?? it.x) + ctx.measureText(it.right).width); }
    return { kind: it.kind, l: it.x, r, t: it.y - it.px * 0.86, b: it.y + (it.lines.length - 1) * it.lh + it.px * 0.26 };
  });
  return { items, boxes, y0 };
}
export type SpineEndView = NonNullable<PlanView['spine']>['end'];
/** Phase P2b (critique 2026-12-06, M11): the end frame with only what can be read in its time (video-segments
 *  endFrameOf chose the lines and the length): the title, the drive warning with alcohol, the body it is estimated for,
 *  the five axes (a short word each), the cheat lines that fit and the sources, large, from the top down. */
function layoutEndLines(ctx: CanvasRenderingContext2D, end: SpineEndView, format: Format, topBot: number): { items: SpineOutroItem[]; boxes: OutroBox[]; y0: number } {
  const reel = format === 'reel', S = SAFE[format], L = S.left, RL = S.rightLow, y0 = topBot + (reel ? 28 : 18);
  const layout = (k: number) => {
    const out: SpineOutroItem[] = [], sz = (n: number) => Math.round(n * k);
    let y = y0 + sz(reel ? 20 : 16);
    const block = (kind: string, s: string, max: number, min: number, weight: number, color: string, lines: number, after: number, family = SANS, r?: string, v?: string) => {
      const f = fitWrap(ctx, s, RL - L, lines, sz(max), sz(min), (px) => `${weight} ${px}px ${family}`), ls = f.lines.slice(0, lines);
      out.push({ kind, lines: ls, px: f.px, font: `${weight} ${f.px}px ${family}`, color, x: L, y: y + f.px * 0.9, lh: f.px * 1.14, r, v });
      y += f.px * 0.9 + (ls.length - 1) * f.px * 1.14 + after;
    };
    const ls = end.lines!;
    ls.forEach((l, i) => {
      if (l.kind === 'title') block('title', l.text, reel ? 64 : 54, 38, 400, '#ffffff', 1, sz(reel ? 22 : 16), SERIF);
      else if (l.kind === 'after') block('after', l.text, reel ? 40 : 34, 24, 700, '#ffe2a0', 2, sz(reel ? 18 : 12));
      else if (l.kind === 'warn') block('warn', l.text, reel ? 34 : 29, 22, 700, WARN_COL, 1, sz(reel ? 18 : 12));
      else if (l.kind === 'score') block('scorehead', l.text.toUpperCase(), reel ? 26 : 22, 16, 700, '#9fb0c4', 1, sz(8));
      else if (l.kind === 'axis') {
        const rowPx = sz(reel ? 40 : 34), rowLH = Math.round(rowPx * 1.34);
        ctx.font = `700 ${rowPx}px ${SANS}`;
        const labW = Math.max(...ls.filter((x) => x.kind === 'axis').map((x) => ctx.measureText(x.label ?? '').width)) + 26;
        y += rowLH * 0.8;
        ctx.font = `600 ${rowPx}px ${SANS}`;
        out.push({ kind: 'axis', lines: [l.label ?? ''], px: rowPx, font: `700 ${rowPx}px ${SANS}`, color: '#e6edf5', x: L, y, lh: rowLH, r: 'score', right: shrink(ctx, l.text, RL - L - labW, 20), rightColor: l.tier === null || l.tier === undefined ? '#8292a7' : ['#9ff0c0', '#ffe28a', '#ffc07a', '#ff9f9f'][l.tier], rightX: L + labW });
        y += rowLH * 0.2 + (ls[i + 1]?.kind !== 'axis' ? sz(reel ? 22 : 16) : 0);
      } else if (l.kind === 'cheat') block('cheat', `${l.label}: ${l.text}`, reel ? 32 : 27, 20, 600, '#d6e2ee', 2, sz(10), SANS, 'cheat', `cheat:${i}`);
      else block('sources', l.text, reel ? 28 : 24, 17, 600, '#8fa1b6', 1, 0, SANS, 'sources');
    });
    return { out, y };
  };
  let lay = layout(1);
  // (the lowest part is kept for the spoken caption, critique M8: the lines shrink to stay above it while they can)
  const capBand = Math.round(0.28 * (S.bottom - topBot));
  for (const k of [0.94, 0.88, 0.82, 0.76, 0.7]) { if (lay.y <= S.bottom - capBand) break; lay = layout(k); }
  if (lay.y > S.bottom - 8) for (const k of [0.66, 0.62]) { lay = layout(k); if (lay.y <= S.bottom - 8) break; }
  const items = lay.out;
  const boxes: OutroBox[] = items.map((it) => {
    ctx.font = it.font;
    const w = Math.max(...it.lines.map((ln) => ctx.measureText(ln).width));
    let r = it.x + w;
    if (it.right) { ctx.font = it.font.replace(/^700/, '600'); r = Math.max(r, (it.rightX ?? it.x) + ctx.measureText(it.right).width); }
    return { kind: it.kind, l: it.x, r, t: it.y - it.px * 0.86, b: it.y + (it.lines.length - 1) * it.lh + it.px * 0.26 };
  });
  return { items, boxes, y0 };
}
function drawSpineOutro(ctx: CanvasRenderingContext2D, W: number, H: number, o: Overlay, end: SpineEndView, alpha: number, format: Format, topBot: number, tt = 9) {
  if (alpha <= 0.001) return;
  ctx.save(); ctx.globalAlpha = alpha;
  endDrift(ctx, W, H, tt);
  const lay = layoutSpineOutro(ctx, o, end, format, topBot), y0 = lay.y0;
  const g = ctx.createLinearGradient(0, y0 - 60, 0, y0 + 40);
  g.addColorStop(0, 'rgba(4,7,12,0)'); g.addColorStop(1, 'rgba(4,7,12,.9)');
  ctx.fillStyle = g; ctx.fillRect(0, y0 - 60, W, 100); ctx.fillStyle = 'rgba(4,7,12,.9)'; ctx.fillRect(0, y0 + 40, W, H - y0 - 40);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const it of lay.items) {
    ctx.fillStyle = it.color; ctx.font = it.font;
    // (phase P2b: the end frame's own words are tagged 'end', so the timeline counts what there is to read on it)
    const own = !!end.lines?.length;
    withTag(it.r ? { r: it.r, v: own && !it.v?.startsWith('cheat:') ? 'end' : it.v } : own ? { v: 'end' } : null, () => it.lines.forEach((ln, i) => text(ctx, ln, it.x, it.y + i * it.lh)));
    if (it.right) { ctx.fillStyle = it.rightColor ?? '#ffffff'; ctx.font = it.font.replace(/^700/, '600'); withTag(own ? { v: 'end' } : null, () => text(ctx, it.right!, it.rightX ?? it.x, it.y)); }
  }
  ctx.restore(); ctx.textAlign = 'left';
}

function drawBodyOutro(ctx: CanvasRenderingContext2D, W: number, H: number, o: Overlay, alpha: number, format: Format, topBot: number, tt = 9, short = false) {
  if (alpha <= 0.001) return;
  const reel = format === 'reel', S = SAFE[format], L = S.left, RL = S.rightLow;
  ctx.save(); ctx.globalAlpha = alpha;
  endDrift(ctx, W, H, tt);
  const lay = layoutBodyOutro(ctx, o, format, topBot, short), y0 = lay.y0;
  const g = ctx.createLinearGradient(0, y0 - 60, 0, y0 + 40);
  g.addColorStop(0, 'rgba(4,7,12,0)'); g.addColorStop(1, 'rgba(4,7,12,.86)');
  ctx.fillStyle = g; ctx.fillRect(0, y0 - 60, W, 100); ctx.fillStyle = 'rgba(4,7,12,.86)'; ctx.fillRect(0, y0 + 40, W, H - y0 - 40);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const it of lay.items) {
    if (it.kind !== 'light') { ctx.fillStyle = it.color; ctx.font = it.font; it.lines.forEach((ln, i) => text(ctx, ln, it.x, it.y + i * it.lh)); continue; }
    // each light row (round 11: the lights came on in the 24 h beat, with the body in frame)
    const l = o.summary[it.i], ry = it.y, hh = it.h;
    ctx.save();
    ctx.fillStyle = 'rgba(16,28,44,.92)'; roundRect(ctx, L, ry, RL - L, hh, 18); ctx.fill();
    const r = Math.min(24, hh * 0.32);
    ctx.fillStyle = lightCol(l); ctx.beginPath(); ctx.arc(L + 18 + r, ry + hh / 2, r, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center'; ctx.font = `${Math.round(r * 1.05)}px ${EMOJI}`; ctx.fillStyle = '#04070c'; ctx.fillText(l.icon, L + 18 + r, ry + hh / 2 + r * 0.38); ctx.textAlign = 'left';
    const tx = L + 18 + 2 * r + 18, tw = RL - tx - 16;
    const lf = Math.min(reel ? 28 : 24, Math.round(hh * 0.4)), nf = Math.min(reel ? 24 : 21, Math.round(hh * 0.34));
    ctx.fillStyle = '#e6edf5'; ctx.font = `700 ${lf}px ${SANS}`; text(ctx, shrink(ctx, l.label, tw, 14), tx, ry + hh * 0.44);
    ctx.fillStyle = lightCol(l); ctx.font = `600 ${nf}px ${SANS}`; text(ctx, shrink(ctx, l.note, tw, 13), tx, ry + hh * 0.86);
    ctx.restore();
  }
  ctx.restore(); ctx.textAlign = 'left';
}

// ---------- the comparison: split screen ----------
/** Positions of the split-screen frame (shared by drawing and tests). 2026-10-24: a compact header (owner review:
 *  it took ~40 % of the height and covered the heads): one line with the hook and the clock, one line with the two
 *  names and their numbers; the bodies, heads and brains included, are visible below it. */
export function layoutSplit(ctx: CanvasRenderingContext2D, o: { hook: string }, settle = 1) {
  const S = SAFE.reel, L = S.left, R = S.right, RL = S.rightLow;
  const kickY = S.top + 22;
  ctx.font = `700 34px ${SANS}`;
  const clockW = 46 + 14 + monoText(ctx, '+24:00', 0, 0, true) + 12 + 30 + 14, clockH = 52;
  const hookW = R - L - clockW - 18;
  const head = fitWrap(ctx, o.hook, hookW, 2, Math.round(lerp(52, 44, settle)), 28, (px) => `400 ${px}px ${SERIF}`);
  const headLH = head.px * 1.04, head0 = kickY + 12 + head.px * 0.88;
  const headBot = head0 + (head.lines.length - 1) * headLH + head.px * 0.24;
  const clockTop = Math.max(kickY + 12, head0 - head.px * 0.62 - (clockH - head.px * 0.7) / 2);
  const topBot = Math.max(headBot, clockTop + clockH);
  const nameY = topBot + 46; // baseline of the two names (and the middle of their number chips)
  const chipH = 62, chipTop = nameY - 42, headerBot = chipTop + chipH;
  // each side's words sit under its own body: left column, and a right column that clears the platform buttons
  const colW = 340, cols: [number, number][] = [[L + 6, L + 6 + colW], [RL - colW, RL]];
  const capFs = 32, capLH = 40, kickFs = 24;
  const capTop = S.bottom - (kickFs + 12 + 3 * capLH);
  return { reel: true, S, L, R, RL, kickY, head, headLH, head0, headBot, clockW, clockH, clockTop, topBot, nameY, chipH, chipTop, headerBot, cols, capFs, capLH, kickFs, capTop };
}

/** The compact clock of the split screen: day ring, "+0:45", fast-forward marks. */
function drawClockCompact(ctx: CanvasRenderingContext2D, x1: number, y: number, w: number, h: number, m: number, u: number, rate: number, back = false) {
  const x = x1 - w;
  ctx.save();
  ctx.fillStyle = GLASS; roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(92,211,255,.55)'; ctx.lineWidth = 2; ctx.stroke();
  const r = h * 0.3, cx = x + 14 + r, cy = y + h / 2;
  ctx.lineWidth = h * 0.09; ctx.strokeStyle = 'rgba(140,170,210,.25)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = ACCENT; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.002, Math.min(1, u))); ctx.stroke(); ctx.lineCap = 'butt';
  ctx.font = `700 34px ${SANS}`; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left';
  const tw = monoText(ctx, elapsedText(m), cx + r + 14, y + h * 0.69);
  const ff = back ? 1 : Math.max(0, Math.min(1, (rate - 6) / 40)), fx = cx + r + 14 + tw + 12;
  ctx.globalAlpha *= 0.18 + 0.82 * ff; ctx.fillStyle = back ? '#ffc83d' : ACCENT;
  for (let k = 0; k < 2; k++) { const bx = fx + k * 13; ctx.beginPath(); if (back) { ctx.moveTo(bx + 11, cy - 9); ctx.lineTo(bx, cy); ctx.lineTo(bx + 11, cy + 9); } else { ctx.moveTo(bx, cy - 9); ctx.lineTo(bx + 11, cy); ctx.lineTo(bx, cy + 9); } ctx.closePath(); ctx.fill(); }
  ctx.restore();
}

/** Phase 4e (critique M-A): the lines under a chip's number: every part of its words, the two driving limits as one
 *  part ("US limit 0.08 % · EU limit 0.05 %") that wraps on its own. */
export function chipParts(small: string): string[] {
  const raw = small.split(' · '), lim = raw.filter((p) => /\blimit\b/.test(p));
  return [...raw.filter((p) => !/\blimit\b/.test(p)), ...(lim.length ? [lim.join(' · ')] : [])];
}
/** A body's number as a compact chip next to its name: the value, and what it is underneath. Returns its width.
 *  (Phase 4b, critique M3: "+16–38 % over usual: a nor…": the words under the value wrap onto a second line and shrink,
 *  never cut; B1: a blood alcohol chip says its body, "for a 70 kg man", and carries its warning, in red.) */
function drawChip(ctx: CanvasRenderingContext2D, g: PinnedGauge, x: number, y: number, maxW: number, h: number, alignRight: boolean, compact = false): Rect & { w: number } {
  ctx.save();
  // (phase P2: a compact chip, its number only: the limits and the warning are in the shared compact row, drawSplitFrame)
  if (compact) g = { ...g, small: '', warn: undefined };
  const room = maxW - 28;
  let bf = 30; ctx.font = `700 ${bf}px ${SANS}`;
  while (bf > 20 && ctx.measureText(g.big).width > room) { bf -= 2; ctx.font = `700 ${bf}px ${SANS}`; } // smaller, never cut
  const big = wrap(ctx, g.big, room, 2), bw = Math.max(...big.map((l) => ctx.measureText(l).width));
  // (phase 4e, critique M-A: the comparison's chip dropped both driving limits; round 6 had left room for the range
  // only): every part is kept, the two limits as one part that wraps on its own
  const parts = g.small ? chipParts(g.small) : [];
  let sf = 20, small: string[] = [];
  for (; sf >= 14; sf--) { ctx.font = `600 ${sf}px ${SANS}`; small = parts.flatMap((p) => wrap(ctx, p, room, 3)); if (small.length <= Math.max(2, parts.length)) break; }
  ctx.font = `600 ${sf}px ${SANS}`; const sw = Math.max(0, ...small.map((l) => ctx.measureText(l).width));
  const wf = 15; ctx.font = `700 ${wf}px ${SANS}`;
  const warn = g.warn ? wrap(ctx, g.warn, room, 3) : [], ww = Math.max(0, ...warn.map((l) => ctx.measureText(l).width));
  const bigH = bf * 0.98 * big.length, slh = sf + 4, wlh = wf + 3;
  const hh = Math.max(h, 10 + bigH + 6 + small.length * slh + (warn.length ? 4 + warn.length * wlh : 0) + 6);
  const w = Math.min(maxW, Math.max(bw, sw, ww) + 28), x0 = alignRight ? x - w : x;
  ctx.fillStyle = GLASS; roundRect(ctx, x0, y, w, hh, 16); ctx.fill();
  ctx.strokeStyle = g.curve ? LIGHT[g.level] : 'rgba(220,235,250,.35)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = `700 ${bf}px ${SANS}`; ctx.fillStyle = g.curve ? LIGHT[g.level] : '#ffffff';
  big.forEach((l, i) => text(ctx, l, x0 + 14, y + 6 + bf * 0.8 + i * bf * 0.98));
  let ly = y + 10 + bigH + 6;
  ctx.font = `600 ${sf}px ${SANS}`; ctx.fillStyle = '#d5e0ec';
  small.forEach((l) => { text(ctx, l, x0 + 14, ly + sf * 0.8); ly += slh; });
  if (warn.length) { ly += 4; ctx.font = `700 ${wf}px ${SANS}`; ctx.fillStyle = WARN_COL; warn.forEach((l) => { text(ctx, l, x0 + 14, ly + wf * 0.8); ly += wlh; }); }
  ctx.restore();
  return { w, x0, y0: y, x1: x0 + w, y1: y + hh }; // (phase 4g: its real box; the pin starts on its edge)
}

/** Split-screen frame of the comparison video: two bodies, each with its colour, name, number and words. */
export function drawSplitFrame(ctx: CanvasRenderingContext2D, W: number, H: number, src: CanvasImageSource & { width: number; height: number },
  o: CmpOverlay, fr: VFrame, plan: PlanView | null, first: HTMLCanvasElement | null) {
  beginPins(); // (phase 4g)
  const introS = plan?.introS ?? INTRO_S.long, ti = fr.k * introS, cues = plan?.cues;
  const settle = fr.phase === 'intro' ? smooth((ti - (introS - 1.0)) / 0.9) : 1;
  const Lo = layoutSplit(ctx, o, settle), { S, L, R } = Lo;
  const u = fr.u ?? o.progress, t = fr.t;
  // the bodies move with the impacts (both halves together, pivot between them)
  const mo = bodyMotion(cues, t, H, fr.beat), pv = { x: W / 2, y: H * 0.45 };
  const tf = (p: { x: number; y: number } | null | undefined) => (p ? { x: (p.x - pv.x) * mo.scale + pv.x + mo.dx, y: (p.y - pv.y) * mo.scale + pv.y + mo.dy } : null);
  stageBg(ctx, W, H, H * 0.45);
  ctx.save(); ctx.translate(pv.x + mo.dx, pv.y + mo.dy); ctx.scale(mo.scale, mo.scale); ctx.translate(-pv.x, -pv.y);
  drawCover(ctx, src, 0, 0, W, H); ctx.restore();
  const sipAge = since(cues, 'sip', t).age, peak = since(cues, 'peak', t);
  frameFocus = [...[o.a, o.b].map((sd) => tf(sd.gauge?.at ?? sd.pins?.stomach ?? null)),
    ...(swallowing(fr) ? [o.a, o.b].flatMap((sd) => swallowPath(tf(sd.pins?.tongue ?? null), tf(sd.pins?.esophagus ?? null), tf(sd.pins?.stomach ?? null))) : [])].filter((p): p is Pt => !!p && onFrame(p, W, 0, H));
  [o.a, o.b].forEach((sd, k) => {
    drawSplash(ctx, tf(sd.pins?.tongue ?? null), sipAge - k * 0.12, lighten(sd.color), 11 + k);
    const sg = since(cues, 'surge', t);
    bodyLife(ctx, (key) => tf(sd.pins?.[key] ?? null), sd, k === 0 ? cues : undefined, t, (sg.cue?.data?.side ?? 0) === k ? { age: sg.age, kind: sg.cue?.data?.label, build: sg.cue?.data?.v } : undefined, [Lo.headerBot, Lo.capTop]); // one heartbeat glow is enough (left)
    if (fr.beat === 'end') drawBreath(ctx, tf(sd.gauge?.at ?? sd.pins?.stomach ?? null), t + k * 0.8, lighten(sd.color), 95, fr.phase === 'outro' ? 0.6 : 1); // (round 10b)
    const hit = since(cues, 'stop', t);
    if (sd.gauge && hit.cue && hit.cue.t > 1.2 && Math.abs(hit.cue.t - (peak.cue?.t ?? -9)) > 0.3) drawOrganHit(ctx, tf(sd.gauge.at), hit.age - k * 0.08, lighten(sd.color), 0.7);
    if (sd.gauge?.curve) drawShockwave(ctx, tf(sd.gauge.at), peak.age, LIGHT[sd.gauge.level]);
  });
  drawDayDone(ctx, cues, t, [tf({ x: W / 4, y: H * 0.5 }), tf({ x: (3 * W) / 4, y: H * 0.5 })]);
  if (fr.beat === 'rewind') drawRewindLines(ctx, W, H, (t - TEASER_S) / REWIND_S);
  if (fr.beat === 'glide') drawSpeedLines(ctx, W, t, speedAlpha(fr.rate), Lo.headerBot, Lo.capTop); // V17 (round 9)
  drawFloorGlow(ctx, W / 2, H, lighten(o.a.color), t); ctx.save(); ctx.translate(W / 2, 0); drawFloorGlow(ctx, W / 2, H, lighten(o.b.color), t + 2); ctx.restore(); // (round 14b: each body lit in its drink's colour)
  scrims(ctx, W, H, Lo.headerBot - 70, Lo.capTop);
  drawNight(ctx, W, H, fr.night ?? 0, { x: W / 2, y: Lo.headerBot + 30 });
  drawSunrise(ctx, W, H, since(cues, 'night', t, (c) => c.data?.v === 0).age);
  drawVignette(ctx, W, H, vignetteAlpha(cues, t));
  const outS = plan?.outroS ?? OUTRO_S.long + CMP_OUTRO_EXTRA_S, E = endTiming(fr, outS);
  const teleCards: string[] = []; // (phase 4h: the cards as drawn, for the timeline)
  // the seam between the two bodies
  const sg = ctx.createLinearGradient(0, Lo.headerBot, 0, Lo.capTop);
  sg.addColorStop(0, 'rgba(92,211,255,0)'); sg.addColorStop(0.2, 'rgba(92,211,255,.35)'); sg.addColorStop(0.8, 'rgba(92,211,255,.35)'); sg.addColorStop(1, 'rgba(92,211,255,0)');
  ctx.fillStyle = sg; ctx.fillRect(W / 2 - 1.5, Lo.headerBot, 3, Lo.capTop - Lo.headerBot);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const sides = [o.a, o.b];
  // (phase P2: the v5 comparison: the BAC limits in one compact row for both, the full legal block on the cold open and
  // at the answer's impact only)
  const c5 = plan?.cmp5, bacFullC = fr.beat === 'teaser' || (peak.age >= 0 && peak.age < BAC_FULL_S), bacSides: string[] = [];
  if (E.main > 0.001) {
    ctx.save(); ctx.globalAlpha = E.main;
    // names (each in its colour) and numbers, one line; VS on the seam
    sides.forEach((s, k) => {
      const x0 = k ? W / 2 + 34 : L, x1 = k ? R : W / 2 - 34, half = x1 - x0;
      const g = s.gauge && !numberConflict((k ? fr.capB : fr.cap) ?? '', [s.gauge.big]) ? s.gauge : null;
      ctx.save(); ctx.globalAlpha *= fr.phase === 'intro' && fr.beat !== 'teaser' ? smooth((ti - 0.8) / 0.5) : 1;
      const cmpact = !!c5 && !!g?.warn && !bacFullC;
      const chip = g ? withTag(c5 ? { k: /\d/.test(`${g.big} ${cmpact ? '' : g.small}`) ? `${k ? 'b:' : ''}live:${k ? 'b' : 'a'}` : undefined, v: `chip:${k}`, ...(c5 && g.warn && !cmpact ? { r: 'bacFull' } : {}) } : null,
        () => drawChip(ctx, g, k ? x1 : x0, Lo.chipTop, Math.min(250, half * 0.55), Lo.chipH, !!k, cmpact)) : null, cw = chip?.w ?? 0;
      if (cmpact && g) bacSides.push(g.small);
      ctx.restore();
      const nx0 = k ? x0 : x0 + cw + 14, nx1 = k ? x1 - cw - 14 : x1;
      const nm = fitWrap(ctx, s.name, nx1 - nx0, 1, 40, 26, (px) => `400 ${px}px ${SERIF}`);
      ctx.font = `400 ${nm.px}px ${SERIF}`; shade(ctx, true);
      const line = fit(ctx, nm.lines[0] ?? s.name, nx1 - nx0), nw = ctx.measureText(line).width;
      ctx.textAlign = k ? 'left' : 'right'; ctx.fillStyle = '#ffffff';
      const tx = k ? nx0 : nx1;
      text(ctx, line, tx, Lo.nameY);
      // round 5 (critic: the servings were never said): how much, under the name ("1 can · 330 ml")
      if (s.serving) { const sv = fitWrap(ctx, s.serving, nx1 - nx0, 2, 24, 15, (px) => `600 ${px}px ${SANS}`); ctx.font = `600 ${sv.px}px ${SANS}`; ctx.fillStyle = '#c9d6e4'; sv.lines.forEach((ln, i) => text(ctx, ln, tx, Lo.nameY + 40 + i * (sv.px + 4))); /* (phase 4b, M3: two lines before a cut) */ ctx.font = `400 ${nm.px}px ${SERIF}`; }
      shade(ctx, false);
      ctx.fillStyle = s.color; roundRect(ctx, k ? tx : tx - nw, Lo.nameY + 9, nw, 5, 2.5); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.textAlign = 'left';
      // the number's pin to its organ, in this body's half
      const at = tf(g?.at), pin = g && onFrame(at, W, Lo.headerBot + 10, Lo.capTop - 10) && (k ? at!.x > W / 2 + 10 : at!.x < W / 2 - 10) ? at! : null;
      if (g && pin && chip) queuePin(ctx, chip, { x: (chip.x0 + chip.x1) / 2, y: chip.y1 }, pin, g.curve ? LIGHT[g.level] : '#e6edf5', t + k * 0.45);
    });
    if (bacSides.length) {
      const rs = bacSides.map((x) => /BAC [\d.]+–[\d.]+ %/.exec(x)?.[0]?.replace(/^BAC /, '') ?? '').filter(Boolean);
      const row = [`BAC ${rs.join(' vs ')} · US limit 0.08 % · EU 0.05 %`, DRIVE_WARN], ry = Lo.nameY + 106;
      ctx.save(); ctx.font = `700 24px ${SANS}`;
      const rw = Math.max(...row.map((x) => ctx.measureText(x).width)) + 28;
      ctx.fillStyle = 'rgba(6,12,20,.78)'; roundRect(ctx, L, ry - 26, Math.min(R - L, rw), 66, 16); ctx.fill();
      ctx.fillStyle = '#e6edf5'; withTag({ k: 'live:a', v: 'bacRow', r: 'bacRow' }, () => text(ctx, shrink(ctx, row[0], R - L - 28, 16), L + 14, ry));
      ctx.fillStyle = WARN_COL; ctx.font = `700 24px ${SANS}`; withTag({ v: 'bacRow', r: 'bacRow' }, () => text(ctx, shrink(ctx, row[1], R - L - 28, 16), L + 14, ry + 30));
      ctx.restore();
    }
    ctx.fillStyle = '#04070c'; ctx.beginPath(); ctx.arc(W / 2, Lo.nameY - 10, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ACCENT; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = ACCENT; ctx.font = `700 21px ${SANS}`; ctx.textAlign = 'center'; text(ctx, 'VS', W / 2, Lo.nameY - 2); ctx.textAlign = 'left';
    // each side's moment: its title, its short card
    // (round 9: the cards leave before the NEXT chip comes in, never two texts cross-fading in one place)
    // (phase 4j, critique M6: a lull shows each body's "taken up so far" card, video-plan withLullCards)
    const lullCard = fr.beat === 'glide' && !!(fr.gcap || fr.gcapB) && (fr.gA ?? 0) > 0.001;
    ctx.save(); ctx.globalAlpha *= lullCard ? fr.gA ?? 1 : fr.beat === 'glide' && fr.next ? Math.max(0, 2 * (fr.plateA ?? 1) - 1) : fr.plateA ?? 1;
    const caps: [string, string][] = lullCard ? [[fr.gtitle ?? '', fr.gcap ?? ''], [fr.gtitle ?? '', fr.gcapB ?? '']]
      : [[fr.title ?? o.a.step, fr.phase === 'intro' || isHushed(fr.cap, 0) ? '' : fr.cap ?? ''], [fr.titleB ?? o.b.step, fr.phase === 'intro' || isHushed(fr.capB, 1) ? '' : fr.capB ?? '']];
    // (round 13, critic P1-3: wine vs beer showed the same sentence twice, side by side): one card across both columns
    // (phase 4h, critique M3: "Both · Blood sugar peak" while one side was past its peak: one card only when both
    // sides are at the same moment, the same title and the same words)
    const same = !!caps[0][1].trim() && caps[0][1].trim() === caps[1][1].trim() && ((caps[0][0] ?? '').trim() === (caps[1][0] ?? '').trim() || [caps[0][0], caps[1][0]].every((t) => /^First\b/i.test((t ?? '').trim())));
    sides.forEach((s, k) => {
      if (same && k === 1) return;
      const [x0, x1] = same ? [Lo.cols[0][0], Lo.cols[1][1]] : Lo.cols[k], w = x1 - x0;
      const title = same ? `Both · ${(caps[0][0] ?? '').trim()}` : (caps[k][0] ?? '').trim(), cap = (caps[k][1] ?? '').trim();
      const titleOnly = !!cap && cap.replace(/\.$/, '').toLowerCase() === title.toLowerCase();
      shade(ctx, true);
      const c = balanced(ctx, fitWrap(ctx, cap, w, 3, Lo.capFs, 26, (px) => `600 ${px}px ${SANS}`), cap, w);
      const capBot = S.bottom - 4, y0 = capBot - (c.lines.length - 1) * Lo.capLH - c.px * 0.22;
      if (title && !titleOnly && cap) { // (round 5: never a label without its card)
        ctx.font = `700 ${Lo.kickFs}px ${SANS}`; ctx.fillStyle = lighten(s.color);
        const tl = cap ? wrap(ctx, title.toUpperCase(), w, 2) : [title.toUpperCase()], ty = cap ? y0 - c.px * 0.86 - 14 : capBot - 6;
        tl.forEach((ln, i) => text(ctx, fit(ctx, ln, w), x0, ty - (tl.length - 1 - i) * (Lo.kickFs + 6)));
      }
      if (cap && ctx.globalAlpha * (fr.phase === 'main' ? fr.capA : 1) >= 0.5) teleCards.push(titleOnly ? cap : `${title.toUpperCase()} | ${cap}`);
      if (cap) {
        ctx.save(); ctx.globalAlpha *= fr.phase === 'main' ? fr.capA : 1; ctx.fillStyle = '#ffffff'; ctx.font = `${titleOnly ? 700 : 600} ${c.px}px ${SANS}`;
        const ks = c5 ? (lullCard ? ((k ? fr.gkB : fr.gk) ?? '').split(',').filter(Boolean) : same ? [...(c5.lines[0][cap] ?? []), ...(c5.lines[1][cap] ?? [])] : c5.lines[k][cap] ?? []) : [];
        // (a lull's live reading with no number of the story, "26 % of it" taken up: the model's value at that moment)
        withTag(ks.length ? { k: ks.join(','), v: `card:${k}:${cap}` } : c5 && lullCard && /\d/.test(cap) ? { k: `live:lull${k}@${fr.stop ?? 0}`, v: `lull:${k}:${fr.stop ?? 0}` } : null, () => c.lines.forEach((ln, i) => text(ctx, ln, x0, y0 + i * Lo.capLH)));
        ctx.restore();
      }
      shade(ctx, false);
    });
    // (phase P4 close-out, real-GPU samples: a comparison's card the voice was saying stepped aside for its caption and
    // was gone from the timeline: as in drawFrame, the timeline keeps it, with its numbers, as a block of no size, held
    // while its words are said)
    if (teleOn() && !lullCard && fr.phase === 'main') {
      const plateA = ctx.globalAlpha;
      ([[fr.cap, fr.title ?? o.a.step, 0], [fr.capB, fr.titleB ?? o.b.step, 1]] as const).forEach(([c, title, k]) => {
        const hc = c && isHushed(c, k) ? c.trim() : '';
        if (!hc || (isRead(c, k) ? 1 : plateA) * fr.capA < 0.5) return;
        const card = `${(title ?? '').trim().toUpperCase()} | ${hc}`;
        if (teleCards.includes(card)) return; // (a card both sides show, said once)
        teleCards.push(card);
        const ks = c5?.lines[k][hc] ?? [];
        logBox({ x0: Lo.cols[k][0], x1: Lo.cols[k][0], y0: S.bottom - 40, y1: S.bottom - 40, text: hc, deco: false, a: 1, ...(ks.length ? { k: ks.join(','), v: `card:${k}:${hc}` } : {}) });
      });
    }
    ctx.restore();
    ctx.restore();
  }
  // the game (spec §3.3): the guess, the open loop, the race out of the stomach and the scoreboard (lower part)
  // (phase 4j: the guess's answer banner is the card on screen while it shows, for the timeline)
  if (E.main > 0.001) { const ans = drawSplitGame(ctx, W, H, o, fr, cues, Lo, E.main); if (ans && E.main >= 0.5) teleCards.push(`ANSWER | ${ans}`); }
  if (fr.celeb !== undefined && fr.phase === 'main') drawCelebSplit(ctx, W, o, fr, cues, Lo);
  // top line: brand, hook, clock
  if (E.top > 0.001) {
    ctx.save(); ctx.globalAlpha = E.top;
    ctx.font = `700 22px ${SANS}`; ctx.fillStyle = ACCENT; shade(ctx, true);
    const kick = fr.phase === 'intro' ? 'INSIDE 24H · SIDE BY SIDE, 24 HOURS' : 'INSIDE 24H';
    text(ctx, kick, L, Lo.kickY);
    if (o.handle) { const kw = ctx.measureText(kick).width; ctx.textAlign = 'right'; ctx.fillStyle = '#c9d6e4'; ctx.font = `600 22px ${SANS}`; const room = R - L - kw - 40; if (room > 120) text(ctx, fit(ctx, o.handle, room), R, Lo.kickY); ctx.textAlign = 'left'; }
    ctx.fillStyle = '#ffffff'; ctx.font = `400 ${Lo.head.px}px ${SERIF}`;
    Lo.head.lines.forEach((ln, i) => text(ctx, ln, L, Lo.head0 + i * Lo.headLH));
    shade(ctx, false);
    drawClockCompact(ctx, R, Lo.clockTop, Lo.clockW, Lo.clockH, fr.m, u, fr.rate ?? 0, fr.beat === 'rewind');
    footer(ctx, W, H, 'reel', u, plan?.stopsU);
    ctx.restore();
  }
  if (fr.phase === 'outro') drawSplitOutro(ctx, W, H, o, E.end, Lo.topBot, fr.k * outS, cues, c5);
  if (teleOn()) teleFrame(fr, { boxes: frameText ?? [], clock: E.top >= 0.5 ? elapsedText(fr.m) : undefined, card: teleCards.join(' || ') || undefined, ev: shotStarts(fr) || cueStarts(plan?.cues, fr.t),
    next: fr.beat === 'glide' && !!fr.next && E.main * Math.max(0, 1 - 2 * (fr.plateA ?? 1)) >= 0.5, end: fr.phase === 'outro' ? E.end * (1 - E.first) : 0 }); // (phase 4j: the NEXT chip, drawSplitGame)
  flushPins(ctx); // (phase 4g: last, clear of every word)
  if (fr.phase === 'outro' && first && E.first > 0.001) { ctx.save(); ctx.globalAlpha = E.first; ctx.drawImage(first, 0, 0); ctx.restore(); }
}
/** A drink colour light enough to read as text on the dark frame (cola is near black, water near white). */
export function lighten(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return ACCENT;
  const n = parseInt(m[1], 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const lum = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  if (lum >= 0.55) return `#${m[1]}`;
  const k = (0.62 - lum) / (1 - lum);
  return `rgb(${c.map((v) => Math.round(v + (255 - v) * k)).join(',')})`;
}

/** Comparison end card: both days in two columns, the verdict (analyze.ts verdictOf: alcohol never "wins"), and a
 *  question to comment on. The hook and the clock stay at the top. */
/** The comparison as a game (2026-10-24 creative spec §3.3, §4.1): "Comment A or B before the end." under the guess,
 *  "Answer at 24 h." at about half time, NEXT chips, and in the lower part of the frame (the legs) the race out of the
 *  stomach with a scoreboard of the four lights for each body. The race finish is a neutral "✓ OUT": never a trophy,
 *  never green, and with alcohol on one side "Faster out ≠ better for you." The verdict is verdictOf's only. */
const SCOREBOARD = false;
function drawSplitGame(ctx: CanvasRenderingContext2D, W: number, _H: number, o: CmpOverlay, fr: VFrame, cues: Plan['cues'] | undefined, Lo: ReturnType<typeof layoutSplit>, alpha: number): string | null {
  const { S, L, R } = Lo, t = fr.t;
  ctx.save(); ctx.globalAlpha = alpha;
  // one chip at a time above the captions: the guess (intro), "Answer at 24 h." (half time), "Faster out ≠ …" (race)
  const sip = since(cues, 'sip', t), tease = since(cues, 'next', t, (c) => c.data?.label === 'tease'), race = since(cues, 'race', t);
  const anyAlcohol = !!(o.a.alcohol || o.b.alcohol);
  // THE ANSWER (round 4): when the race is decided (the plan's 'peak' cue of a comparison), a banner names it, with
  // the impact; the honesty card follows it when alcohol is on either side
  const ans = o.answer, dec = since(cues, 'peak', t), ansS = ans ? readChars(ans.a1.length + ans.a2.length) + 0.6 : 0;
  const showAns = !!ans && dec.age >= 0 && dec.age < ansS;
  // round 5 (critic P0): "Faster out ≠ better for you." only ever frames the ALCOHOL side, i.e. only when the side
  // that is out first has alcohol (it read as "espresso is bad" after "First out: Espresso")
  // (round 14, critic W-1: after "More alcohol: Beer." the chip had no race to refer to): only after a race out
  const raceKind = !ans || ans.kind === 'stomach' || ans.kind === 'blood';
  const sidesAB = [o.a, o.b], alcWon = raceKind && (ans ? !!sidesAB[ans.winner]?.alcohol : !!sidesAB[race.cue?.data?.side ?? 0]?.alcohol);
  void anyAlcohol;
  const chip = showAns ? '' : o.guess && fr.phase === 'intro' && fr.beat !== 'teaser' && fr.beat !== 'rewind' ? VIDEO_COPY.guessChip
    : tease.age < 2.6 && !(ans && dec.age >= 0) ? VIDEO_COPY.answerAt : alcWon && ans && dec.age >= ansS && dec.age < ansS + 3.2 ? VIDEO_COPY.fasterOut
    : alcWon && !ans && race.age < 3.2 && o.race ? VIDEO_COPY.fasterOut : '';
  void sip;
  if (chip) { ctx.save(); drawNextChip(ctx, chip, W / 2, Lo.capTop - 92, 2 * (S.rightLow - W / 2), true, true); ctx.restore(); } // (round 9: centred, so it clears the button column)
  // (round 6: with alcohol on either side the answer is neutral grey, never the winner's colour)
  // (phase P2: its numbers are the two foods' own, from the model)
  if (showAns && ans) withTag(/\d/.test(`${ans.a1} ${ans.a2}`) ? { k: 'live:answer', v: 'answer' } : null, () => drawAnswer(ctx, W, Lo, ans, o.a.alcohol || o.b.alcohol ? '#8a9bb0' : [o.a, o.b][ans.winner].color, dec.age, ansS));
  const shownAns = showAns && ans && dec.age >= 0.06 && dec.age < ansS - 0.15 ? `${ans.a1} ${ans.a2}` : null; // (phase 4j: at least half opaque)
  // the NEXT chip while the day runs on (the captions are away then)
  if (fr.beat === 'glide' && fr.next) {
    ctx.save(); ctx.globalAlpha *= Math.max(0, 1 - 2 * (fr.plateA ?? 1));
    drawNextChip(ctx, `NEXT · ${elapsedText(fr.next.min)} · ${fr.next.title}`, W / 2, S.bottom - 62, 2 * (S.rightLow - W / 2), true, true);
    ctx.restore();
  }
  // lower part (below the captions; graphics, its small words are decoration): the race and the scoreboard
  if (o.race) {
    const y = S.bottom + 110, bh = 20; // (round 13, critic P2-1: 40 px higher, clear of the platforms' captions)
    ctx.fillStyle = '#9fb0c4'; ctx.font = `700 22px ${SANS}`; ctx.textAlign = 'center';
    text(ctx, VIDEO_COPY.raceLabel[o.answer?.kind ?? 'stomach'].toUpperCase(), W / 2, y - 14, true); ctx.textAlign = 'left';
    [o.a, o.b].forEach((sd, k) => {
      const x0 = k ? W / 2 + 24 : L, x1 = k ? R : W / 2 - 24, p = Math.max(0, Math.min(1, k ? o.race!.b : o.race!.a));
      ctx.fillStyle = 'rgba(140,170,210,.22)'; roundRect(ctx, x0, y, x1 - x0, bh, bh / 2); ctx.fill();
      ctx.fillStyle = lighten(sd.color); roundRect(ctx, x0, y, Math.max(bh, (x1 - x0) * p), bh, bh / 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1 - 2, y - 6); ctx.lineTo(x1 - 2, y + bh + 6); ctx.stroke(); // the finish line
      if (p >= 1 && o.answer?.kind !== 'sugar') { ctx.fillStyle = '#e6edf5'; ctx.font = `700 24px ${SANS}`; ctx.textAlign = k ? 'right' : 'left'; text(ctx, '✓ OUT', k ? x1 : x0, y + bh + 34, true); ctx.textAlign = 'left'; }
    });
  }
  // scoreboard: the four lights of each body, as they are now. Round 12 (critic P2-1: at y ≈ 1560 it sat under the
  // platforms' captions): off; the lights come on in the 24 h beat instead (round 11). Kept behind SCOREBOARD.
  if (SCOREBOARD) [o.a, o.b].forEach((sd, k) => {
    const y = S.bottom + 250, x0 = k ? W / 2 + 24 : L, step = 62;
    sd.lights.slice(0, 4).forEach((l, i) => {
      const cx = x0 + 22 + i * step;
      ctx.fillStyle = LIGHT[l.level]; ctx.globalAlpha = alpha * (l.level ? 1 : 0.55); ctx.beginPath(); ctx.arc(cx, y, 20, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = alpha; ctx.textAlign = 'center'; ctx.font = `20px ${EMOJI}`; ctx.fillStyle = '#04070c'; ctx.fillText(l.icon, cx, y + 7); ctx.textAlign = 'left';
    });
  });
  ctx.restore();
  return shownAns;
}

/** The answer banner: "First out: Espresso." / "Out of the stomach in about 1 h.", over the bodies' middle, with a
 *  pop and a ring (the impact); it leaves before the next words come. */
function drawAnswer(ctx: CanvasRenderingContext2D, W: number, Lo: ReturnType<typeof layoutSplit>, a: NonNullable<CmpOverlay['answer']>, color: string, age: number, dur: number) {
  // (round 9: centred between the bodies, so its half-width is what clears the button column: "Bigger rise: Kebab / doner." ran under it)
  const { S } = Lo, maxW = 2 * (S.rightLow - W / 2) - 40;
  const k1 = fitWrap(ctx, a.a1, maxW, 1, 52, 34, (px) => `800 ${px}px ${SANS}`), k2 = fitWrap(ctx, a.a2, maxW, 2, 34, 26, (px) => `600 ${px}px ${SANS}`);
  ctx.font = `800 ${k1.px}px ${SANS}`; const w1 = ctx.measureText(k1.lines[0] ?? '').width;
  ctx.font = `600 ${k2.px}px ${SANS}`; const w2 = Math.max(...k2.lines.map((l) => ctx.measureText(l).width));
  const w = Math.min(2 * (S.rightLow - W / 2), Math.max(w1, w2) + 60), h = 30 + k1.px + 14 + k2.lines.length * k2.px * 1.2 + 18;
  const cx = W / 2, y = Lo.capTop - 130 - h, x = cx - w / 2;
  const a0 = Math.min(1, age / 0.12) * (1 - Math.max(0, (age - (dur - 0.3)) / 0.3)), sc = 1 + 0.18 * (1 - smooth(age / 0.35));
  drawShockwave(ctx, { x: cx, y: y + h / 2 }, age, lighten(color));
  ctx.save(); ctx.globalAlpha *= Math.max(0, a0);
  ctx.translate(cx, y + h / 2); ctx.scale(sc, sc); ctx.translate(-cx, -(y + h / 2));
  ctx.fillStyle = 'rgba(6,12,20,.86)'; roundRect(ctx, x, y, w, h, 24); ctx.fill();
  ctx.strokeStyle = lighten(color); ctx.lineWidth = 4; ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'; ctx.font = `800 ${k1.px}px ${SANS}`;
  text(ctx, k1.lines[0] ?? '', cx, y + 22 + k1.px * 0.86);
  ctx.fillStyle = '#d5e0ec'; ctx.font = `600 ${k2.px}px ${SANS}`;
  k2.lines.forEach((ln, i) => text(ctx, ln, cx, y + 22 + k1.px + 14 + k2.px * 0.9 + i * k2.px * 1.2));
  ctx.textAlign = 'left'; ctx.restore();
}

/** Comparison end card: both days in two columns (the lights come on in turn, left and right), the verdict lands
 *  (verdictOf only: alcohol never "wins"; sparks only with its 🏆), and one line to comment on (VIDEO_COPY). */
/** Phase P2b (critique 2026-12-06, M11: ~110 words for 2.7-3.3 s): a comparison's v5 end frame with only what can be
 *  read in its time (video-segments cmpEndOf chose the lines and the length): each side's name over the axes on which
 *  the two differ, the guess's answer, the verdict, the warning with alcohol, the one action and the sources, large;
 *  then the call to action and the loop line. Its own words are tagged 'end' (the verdict 'reveal', the same visual as
 *  the 24 h beat's), so the timeline checks they can be read. */
function drawCmpEnd5(ctx: CanvasRenderingContext2D, o: CmpOverlay, lines: import('./video-segments').CmpEndLine[], L: number, RL: number, y0: number, bottom: number) {
  const layout = (k: number, draw: boolean) => {
    let y = y0;
    const sz = (n: number) => Math.round(n * k);
    const rows = lines.filter((l) => l.kind === 'axis');
    if (rows.length) {
      const gap = 16, cw = (RL - L - gap) / 2, rowH = sz(44), ch = sz(72) + rows.length * rowH + sz(14);
      if (draw) [o.a, o.b].forEach((s, side) => {
        const x = L + side * (cw + gap);
        ctx.fillStyle = 'rgba(16,28,44,.94)'; roundRect(ctx, x, y, cw, ch, 22); ctx.fill(); ctx.strokeStyle = lighten(s.color); ctx.lineWidth = 3; ctx.stroke();
        const nm = fitWrap(ctx, s.name, cw - 40, 1, sz(44), 24, (px) => `400 ${px}px ${SERIF}`);
        ctx.fillStyle = '#ffffff'; ctx.font = `400 ${nm.px}px ${SERIF}`; withTag({ v: 'end' }, () => text(ctx, fit(ctx, nm.lines[0] ?? s.name, cw - 40), x + 20, y + sz(54)));
        rows.forEach((r, j) => {
          const ry = y + sz(72) + j * rowH + sz(30);
          ctx.font = `700 ${sz(26)}px ${SANS}`; ctx.fillStyle = '#9fb0c4'; withTag({ r: 'score', v: 'end' }, () => text(ctx, r.label ?? '', x + 20, ry));
          const lw = ctx.measureText(`${r.label ?? ''} `).width + 8, tier = r.tiers?.[side];
          ctx.font = `600 ${sz(26)}px ${SANS}`; ctx.fillStyle = tier === null || tier === undefined ? '#8292a7' : ['#9ff0c0', '#ffe28a', '#ffc07a', '#ff9f9f'][tier];
          // (phase P4, "Versus v2": the side ahead on this axis carries a check mark)
          withTag({ r: 'score', v: 'end' }, () => text(ctx, shrink(ctx, `${r.win === side ? '✓ ' : ''}${r.words?.[side] ?? ''}`, cw - 40 - lw, 14), x + 20 + lw, ry));
        });
      });
      y += ch + sz(22);
    }
    for (const l of lines.filter((x) => x.kind !== 'axis')) {
      const st: { px: number; w: number; c: string; r?: string; v: string; s: string } = l.kind === 'verdict' ? { px: sz(34), w: 700, c: '#ffffff', v: 'reveal', s: l.text }
        : l.kind === 'warn' ? { px: sz(32), w: 700, c: WARN_COL, v: 'end', s: l.text } : l.kind === 'answer' ? { px: sz(32), w: 700, c: '#ffe2a0', v: 'end', s: `✓ ${l.text}` }
          : l.kind === 'action' ? { px: sz(28), w: 700, c: '#a7f3c4', r: 'action', v: 'end', s: `→ ${l.text}` } : { px: sz(24), w: 600, c: '#8fa1b6', r: 'sources', v: 'end', s: l.text };
      const f = fitWrap(ctx, st.s, RL - L - (l.kind === 'verdict' ? 44 : 8), l.kind === 'verdict' ? 3 : 2, st.px, 18, (p) => `${st.w} ${p}px ${SANS}`);
      const bh = l.kind === 'verdict' ? 24 + f.lines.length * f.px * 1.22 : 0;
      if (draw) {
        if (l.kind === 'verdict') { ctx.fillStyle = 'rgba(92,211,255,.12)'; roundRect(ctx, L, y, RL - L, bh, 20); ctx.fill(); ctx.strokeStyle = 'rgba(92,211,255,.6)'; ctx.lineWidth = 3; ctx.stroke(); }
        ctx.fillStyle = st.c; ctx.font = `${st.w} ${f.px}px ${SANS}`;
        withTag({ ...(st.r ? { r: st.r } : {}), v: st.v }, () => f.lines.forEach((ln, i) => text(ctx, ln, L + (l.kind === 'verdict' ? 22 : 4), y + (l.kind === 'verdict' ? 12 + f.px * 0.92 + i * f.px * 1.22 : f.px * 0.9 + i * f.px * 1.18))));
      }
      y += (l.kind === 'verdict' ? bh : f.px * 0.9 + (f.lines.length - 1) * f.px * 1.18) + sz(18);
    }
    return y;
  };
  // (the call to action and the loop line at the bottom: the lines above shrink until all of them fit)
  const ctaY = bottom - 46;
  let k = 1; for (const kk of [1, 0.92, 0.85, 0.78, 0.7]) { k = kk; if (layout(kk, false) <= ctaY - 46) break; }
  const yEnd = layout(k, true);
  const cta = fitWrap(ctx, o.answer ? VIDEO_COPY.ctaCompare : VIDEO_COPY.ctaComparePick, RL - L, 1, 42, 30, (px) => `700 ${px}px ${SANS}`);
  ctx.fillStyle = '#ffffff'; ctx.font = `700 ${cta.px}px ${SANS}`;
  const cy = Math.min(yEnd + cta.px * 0.9, ctaY);
  text(ctx, cta.lines[0] ?? '', L, cy);
  ctx.fillStyle = ACCENT; ctx.font = `600 26px ${SANS}`;
  text(ctx, fit(ctx, VIDEO_COPY.loop(o.solid, true, o.mixed), RL - L), L, Math.min(cy + 42, bottom - 4));
}
function drawSplitOutro(ctx: CanvasRenderingContext2D, W: number, H: number, o: CmpOverlay, alpha: number, topBot: number, tt = 9, cues?: Plan['cues'], c5?: Plan['cmp5']) {
  if (alpha <= 0.001) return;
  const S = SAFE.reel, L = S.left, RL = S.rightLow;
  ctx.save(); ctx.globalAlpha = alpha;
  endDrift(ctx, W, H, tt);
  const y0 = topBot + 24;
  const g = ctx.createLinearGradient(0, y0 - 60, 0, y0 + 40);
  g.addColorStop(0, 'rgba(4,7,12,0)'); g.addColorStop(1, 'rgba(4,7,12,.88)');
  ctx.fillStyle = g; ctx.fillRect(0, y0 - 60, W, 100); ctx.fillStyle = 'rgba(4,7,12,.88)'; ctx.fillRect(0, y0 + 40, W, H - y0 - 40);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  let y = y0 + 40;
  // (phase P2b, M11: a v5 comparison's end frame shows only what can be read in its time)
  if (c5?.end?.lines.length) { drawCmpEnd5(ctx, o, c5.end.lines, L, RL, y - 20, S.bottom); ctx.restore(); ctx.textAlign = 'left'; return; }
  ctx.fillStyle = ACCENT; ctx.font = `700 30px ${SANS}`; text(ctx, 'AFTER 24 HOURS', L, y);
  y += 20;
  // round 5 (critic: "two cards of ~10 px text"): bigger words (≥ 26 px), and only the lights that were not green
  // (all green = one line)
  const shown = (s: CmpSide) => { const w = s.summary.worst.filter((l) => l.level > 0).slice(0, 3); return w.length ? w : null; };
  const rowsMax = Math.max(1, ...[o.a, o.b].map((s) => shown(s)?.length ?? 1)), RH = 64;
  // (phase P2: the v5 end frame shows each side's 5 axes, a word each, in place of the lights; no overall number)
  const AH = 34, gap = 16, cw = (RL - L - gap) / 2, ch = c5 ? 150 + 5 * AH + 10 : 150 + rowsMax * RH + 8;
  [o.a, o.b].forEach((s, k) => {
    const x = L + k * (cw + gap);
    ctx.fillStyle = 'rgba(16,28,44,.94)'; roundRect(ctx, x, y, cw, ch, 22); ctx.fill();
    ctx.strokeStyle = lighten(s.color); ctx.lineWidth = 3; ctx.stroke();
    const nm = fitWrap(ctx, s.name, cw - 40, 1, 44, 26, (px) => `400 ${px}px ${SERIF}`);
    ctx.fillStyle = '#ffffff'; ctx.font = `400 ${nm.px}px ${SERIF}`; text(ctx, fit(ctx, nm.lines[0] ?? s.name, cw - 40), x + 20, y + 54);
    ctx.fillStyle = '#e6edf5'; ctx.font = `700 30px ${SANS}`;
    // (phase P2: its kcal only where neither the answer nor the verdict says them already: each number in two visuals at most)
    const kcalSaid = !!c5 && (/\bkcal\b/.test(`${o.answer?.a1 ?? ''} ${o.answer?.a2 ?? ''}`) || /\bkcal\b/.test(o.verdict ?? ''));
    text(ctx, fit(ctx, `${kcalSaid ? '' : `${Math.round(s.summary.kcal)} kcal`}${s.serving && /^\d+(?:[.,]\d+)?\s*(?:ml|g|l|cl)$/.test(s.serving) ? `${kcalSaid ? '' : ' · '}${s.serving}` : ''}` || `${Math.round(s.summary.kcal)} kcal`, cw - 40), x + 20, y + 98); // (phase 4j, critique M1: the serving with its kcal)
    // (phase 4e, critique M-A: an alcohol side shows its blood alcohol peak here, not "Blood sugar: not tracked here")
    const bacRange = s.summary.bac ? s.summary.bac.split(' · ')[0].replace(/^BAC /, '') : '';
    const sg = fitWrap(ctx, bacRange ? `BAC peak: ${bacRange}` : `${/^(?:steady|not tracked|only \d|no curve)/.test(s.summary.sugarPeak) ? 'Blood sugar' : 'Sugar peak'}: ${s.summary.sugarPeak}`, cw - 40, 1, 26, 18, (px) => `600 ${px}px ${SANS}`); // (phase 4b, M2: a peak is called one)
    ctx.font = `600 ${sg.px}px ${SANS}`; ctx.fillStyle = '#b8c7d8';
    // (phase P2: its blood sugar or alcohol peak is this food's own number)
    withTag(c5 && /\d/.test(sg.lines[0] ?? '') ? { k: `${k ? 'b:' : ''}${bacRange ? 'bacPeak' : 'sugarPeak'}`, v: `end:${k}:peak` } : null, () => text(ctx, fit(ctx, sg.lines[0] ?? '', cw - 40), x + 20, y + 134));
    if (c5) {
      const ax = c5.axes[k];
      ax.forEach((a, j) => {
        const ry = y + 168 + j * AH;
        ctx.font = `700 21px ${SANS}`; ctx.fillStyle = '#9fb0c4'; withTag({ r: 'score' }, () => text(ctx, a.label, x + 20, ry));
        ctx.font = `700 21px ${SANS}`; const lw = Math.max(...ax.map((q) => ctx.measureText(q.label).width)) + 14;
        ctx.font = `600 21px ${SANS}`; ctx.fillStyle = a.tier === null ? '#8292a7' : ['#9ff0c0', '#ffe28a', '#ffc07a', '#ff9f9f'][a.tier];
        withTag({ r: 'score' }, () => text(ctx, shrink(ctx, axisWord(ctx, a.word, cw - 40 - lw, 12), cw - 40 - lw, 12), x + 20 + lw, ry));
      });
      return;
    }
    const rows = shown(s) ?? [{ icon: '✓', label: 'All lights green', level: 0 as const, note: 'Nothing flagged all day' }];
    rows.forEach((l, j) => {
      const k2 = 1; // (round 11: the lights and the verdict landed in the 24 h beat)
      if (k2 <= 0.01) return;
      const ry = y + 152 + j * RH;
      ctx.save(); ctx.globalAlpha *= k2;
      ctx.fillStyle = LIGHT[l.level]; ctx.beginPath(); ctx.arc(x + 34, ry + 20, 13 * (1 + 0.2 * Math.sin(Math.PI * k2)), 0, Math.PI * 2); ctx.fill();
      const lb = fitWrap(ctx, l.label, cw - 80, 1, 28, 22, (px) => `700 ${px}px ${SANS}`), nt = fitWrap(ctx, l.note, cw - 80, 1, 26, 20, (px) => `600 ${px}px ${SANS}`);
      ctx.fillStyle = '#e6edf5'; ctx.font = `700 ${lb.px}px ${SANS}`; text(ctx, fit(ctx, l.label, cw - 80), x + 58, ry + 18);
      ctx.fillStyle = LIGHT[l.level]; ctx.font = `600 ${nt.px}px ${SANS}`; text(ctx, fit(ctx, l.note, cw - 80), x + 58, ry + 48);
      ctx.restore();
    });
  });
  y += ch + 16;
  if (c5) {
    // (phase P2: one action, from a side's cheat sheet, and the sources line)
    if (c5.action) { ctx.font = `700 22px ${SANS}`; ctx.fillStyle = '#a7f3c4'; withTag({ r: 'action', v: 'action' }, () => text(ctx, shrink(ctx, `Try this · ${c5.action!.line}`, RL - L - 8, 14), L + 4, y + 6)); y += 30; }
    ctx.font = `600 20px ${SANS}`; ctx.fillStyle = '#8fa1b6'; withTag({ r: 'sources' }, () => text(ctx, shrink(ctx, c5.sources, RL - L - 8, 14), L + 4, y + 4)); y += 22;
  }
  // (phase 4e, critique M-A: a blood alcohol number on the end card keeps its body, both driving limits and the warning,
  // on the same card, B1)
  const bacSide = [o.a, o.b].find((s) => s.summary.bac);
  if (bacSide) {
    const rest = bacSide.summary.bac!.split(' · ').slice(1).join(' · ');
    const bl = fitWrap(ctx, rest, RL - L - 8, 2, 26, 20, (px) => `600 ${px}px ${SANS}`);
    ctx.fillStyle = '#e6edf5'; ctx.font = `600 ${bl.px}px ${SANS}`; bl.lines.forEach((ln, i) => text(ctx, ln, L + 4, y + bl.px * 0.9 + i * bl.px * 1.15));
    y += bl.px * 0.9 + (bl.lines.length - 1) * bl.px * 1.15 + 12;
    const wl = fitWrap(ctx, DRIVE_WARN, RL - L - 8, 2, 28, 20, (px) => `700 ${px}px ${SANS}`);
    ctx.fillStyle = WARN_COL; ctx.font = `700 ${wl.px}px ${SANS}`; wl.lines.forEach((ln, i) => text(ctx, ln, L + 4, y + wl.px * 0.9 + i * wl.px * 1.15));
    y += wl.px * 0.9 + (wl.lines.length - 1) * wl.px * 1.15 + 20;
  }
  // the guess's answer first ("Did you guess right?" is about this), the overall verdict on its own line below
  if (o.answer) {
    const r = fitWrap(ctx, `✓ ${o.answer.recap}`, RL - L - 20, 2, 34, 26, (px) => `700 ${px}px ${SANS}`);
    ctx.fillStyle = '#ffe2a0'; ctx.font = `700 ${r.px}px ${SANS}`;
    r.lines.forEach((ln, i) => text(ctx, ln, L + 4, y + r.px * 0.9 + i * r.px * 1.18));
    y += r.px * 0.9 + (r.lines.length - 1) * r.px * 1.18 + 22;
  }
  if (o.verdict) {
    const vd = since(cues, 'verdict', 1e9).cue, age = vd ? tt - (vd.t - (cues?.find((c) => c.kind === 'outro')?.t ?? 0)) : 1;
    const v = fitWrap(ctx, o.verdict, RL - L - 44, 3, 34, 24, (px) => `700 ${px}px ${SANS}`);
    const bh = 24 + v.lines.length * v.px * 1.22, cx = L + (RL - L) / 2, cy = y + bh / 2;
    if (age >= 0) {
      const sc = 1 + 0.25 * (1 - smooth(age / 0.3));
      if (/^🏆/.test(o.verdict)) drawSparks(ctx, cx, cy, age);
      drawShockwave(ctx, { x: cx, y: cy }, age, ACCENT);
      ctx.save(); ctx.globalAlpha *= smooth(age / 0.15);
      ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
      ctx.fillStyle = 'rgba(92,211,255,.12)'; roundRect(ctx, L, y, RL - L, bh, 20); ctx.fill();
      ctx.strokeStyle = 'rgba(92,211,255,.6)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = `700 ${v.px}px ${SANS}`;
      // (phase P2: the same verdict the 24 h beat revealed: one visual, carried onto the end frame)
      withTag(c5 ? { v: 'reveal' } : null, () => v.lines.forEach((ln, i) => text(ctx, ln, L + 22, y + 12 + v.px * 0.92 + i * v.px * 1.22)));
      ctx.restore();
    }
    y += bh + 16; // its place is kept before it lands, so nothing below moves
  }
  const cta = fitWrap(ctx, o.answer ? VIDEO_COPY.ctaCompare : VIDEO_COPY.ctaComparePick, RL - L, 1, 42, 30, (px) => `700 ${px}px ${SANS}`);
  ctx.fillStyle = '#ffffff'; ctx.font = `700 ${cta.px}px ${SANS}`;
  const cy = Math.min(y + cta.px * 0.9, S.bottom - 46);
  text(ctx, cta.lines[0] ?? '', L, cy);
  ctx.fillStyle = ACCENT; ctx.font = `600 26px ${SANS}`;
  text(ctx, fit(ctx, VIDEO_COPY.loop(o.solid, true, o.mixed), RL - L), L, Math.min(cy + 42, S.bottom - 4)); // (round 11: the loop)
  ctx.restore(); ctx.textAlign = 'left';
}

/** Round 11: the comparison's 24 h payoff beat: "AFTER 24 HOURS" and the verdict (verdictOf), centred where the
 *  captions were, landing with the verdict impact; it stays on the end card below, so it is read for 4 s or more. */
function drawCelebSplit(ctx: CanvasRenderingContext2D, W: number, o: CmpOverlay, fr: VFrame, cues: Plan['cues'] | undefined, Lo: ReturnType<typeof layoutSplit>) {
  if (!o.verdict) return;
  const vd = since(cues, 'verdict', fr.t), a0 = smooth(((fr.celeb ?? 0) * 10 - 1.2) / 1.5);
  if (a0 <= 0.01) return;
  const { S, L } = Lo, w = 2 * (S.rightLow - W / 2) - 20, cx = W / 2;
  ctx.save(); ctx.globalAlpha = a0; shade(ctx, true); ctx.textAlign = 'center';
  ctx.fillStyle = ACCENT; ctx.font = `700 28px ${SANS}`; text(ctx, 'AFTER 24 HOURS', cx, Lo.capTop + 28);
  if (vd.age >= 0) {
    const v = fitWrap(ctx, o.verdict, w, 2, 36, 26, (px) => `700 ${px}px ${SANS}`), sc = 1 + 0.2 * (1 - smooth(vd.age / 0.3)), cy = Lo.capTop + 40 + v.lines.length * v.px * 0.6;
    ctx.globalAlpha *= smooth(vd.age / 0.15); ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    ctx.fillStyle = '#ffffff'; ctx.font = `700 ${v.px}px ${SANS}`;
    // (phase P2: the verdict is the comparison's reveal, in the last seconds before the end frame)
    withTag({ r: 'reveal', v: 'reveal' }, () => v.lines.forEach((ln, i) => text(ctx, ln, cx, Lo.capTop + 36 + v.px * 0.95 + i * v.px * 1.18)));
  }
  void L; shade(ctx, false); ctx.restore(); ctx.textAlign = 'left';
}
