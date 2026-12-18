// 2026-11-05 (owner: "the videos feel sonically monotonous"): the voiceover script. A few short, plain spoken lines
// that COMPLEMENT the on-screen cards (they never read them out), placed on the video's own cue list (the same
// timeline as picture and sound, video-plan.ts): the hook, the mid-video tease, the climax, the 24 h beat, the end
// card's one number and a loop line that hands over to frame 0.
// Rules (tested in video-narration.test.ts over every database item and the audit comparisons; linted in text-audit):
// - nothing is said in the first HOOK_QUIET_S (the hook frame has enough going on);
// - a line fits its slot at WPS words per second, and never runs over the riser → impact (the hush and the drop);
// - every number said is a number on screen at that moment (the end card's hero, one source: video-story heroOf);
// - American English; alcohol is never framed as good, fun or a reward.
// Pure: no audio here (voice-tts.ts speaks it, video-audio.ts mixes it).
// v20 (owner: "not a boring reel"; retention review 2026-11-06: the voice covered only 8-16 % of a video, with 17-42 s
// of silence in the middle): the voice now TELLS THE STORY. It reads the hook card, then every card of the story as it
// comes up (the card itself steps aside while it is said: the word-by-word caption takes its place, share.ts), the
// climax with an exclamation, the tease, the 24 h beat, the end card's number and a loop line that ends on the last
// frame. Spoken = on screen, word for word, so every number said is a number shown (lintNarration). Target: 60-75 %
// of a video voiced, no silence over ~4 s except the hush before an impact (video-narration.test.ts sweeps).
import { FPS, type Cue, type Plan, type VFrame } from './video-plan';
import { timeAt, type Arc } from './video-facts';

/** Speaking rate the slots are planned with (words per second; Kokoro af_heart at speed 1 says ~2.6-2.9). */
export const WPS = 2.6;
/** No voice during the first half second (the cold open and the hook card land first). */
export const HOOK_QUIET_S = 0.5;
/** Silence kept before an impact (the riser falls away, the hush, the drop) and after it. */
export const IMPACT_PRE_S = 1.7, IMPACT_POST_S = 0.35;
/** The last bit of the video is the loop fade. */
export const TAIL_S = 0.3;
export const GAP_S = 0.25;

export type NarrId = 'hook' | 'card' | 'beat' | 'setup' | 'tease' | 'climax' | 'twist' | 'payoff' | 'day' | 'answer' | 'loop' | /** phase P2: the spine's "so what" after a numbered card (no number of its own) */ 'seg';
export interface NarrLine {
  id: NarrId;
  /** start (s) */ t: number;
  /** the most time it may take (s) */ slotS: number;
  /** the line as written (numbers as on screen) */ text: string;
  /** the same line for the speech engine (units in words, "30–50" as "30 to 50"); the same numbers */ say: string;
  /** the on-screen text this line's numbers come from (empty when it has none) */ source: string;
  /** v20: the story card this line reads out (word for word): that card steps aside while it is said */ card?: string;
  /** v20, comparison: the side whose card it reads (0 left, 1 right, 2 both) */ side?: 0 | 1 | 2;
  /** phase P4 close-out: until when what it says is on screen (its card while it reads it; else the cards that show its
   *  numbers): its voice ends by then (placeClips, with the real clip), its caption is cut there (captionTrack) */ shownTill?: number;
}
export interface NarrIn {
  plan: Pick<Plan, 'seconds' | 'cues' | 'introS' | 'outroS'> & { frames?: readonly (Pick<VFrame, 'phase' | 't' | 'cap' | 'capB' | 'title' | 'titleB' | 'tease'> & { stop?: number } & Partial<Pick<VFrame, 'beat' | 'next' | 'plateA' | 'capA' | 'gcap' | 'gcapB' | 'gA'>>)[];
    /** phase P2: the v5 spine's cards (their "so what") and its guess (the reveal is said) */ spine?: { lines: Record<string, { soWhat?: string; kind?: string }>; guess: { letter: string; options: string[]; answer: number } | null; revealT: number } };
  kind: 'single' | 'compare';
  seed: number;
  alcohol?: boolean; caffeine?: boolean; solid?: boolean;
  /** single: the end card's hero number (video-story heroOf) */ hero?: { big: string; small: string };
  /** compare: the guess game is on (a question with an answer banner at the 'peak' cue) */ guess?: boolean;
  /** v20: the hook card on screen (single: two lines; comparison: line1 is the question or the hook); v23b: the title of
   *  the moment that answers its question (video-hook payoff, or its extra moment) */ hook?: { line1: string; line2: string; payoff?: string; extra?: { title: string } };
  /** v20, comparison: the two names (left, right) and the guess's answer banner (its first line) */ names?: [string, string]; answer?: string;
  /** v21b, single: the food's short name ("Ham sub"): the hook says it first */ name?: string;
  /** v21c: this food's facts as short spoken lines (video-facts.ts; a comparison's name their side): the only fillers */ facts?: string[];
  /** v21c, comparison: its differences as spoken lines, said only after the answer */ lateFacts?: string[];
  /** phase P4 close-out, comparison: each side's number-free lines of how the body handles it, named ("Cola: caffeine
   *  blocks the signal that makes you sleepy.", video-facts compareExtras): fillers when no card shows a fact's number */ extras?: string[];
  /** v23, single: the story arc of this food's class (video-facts arcFor): hook, setup, twist, close and loop lines */ arc?: Arc;
  /** v21c, comparison: the end card's verdict ("🏆 Cod wins: no blood sugar peak, 486 fewer kcal.") */ verdict?: string;
}

/** Words as spoken: a number counts as the words it is said with ("22" two, "0.04" four), hyphens split words. */
const numWords = (n: number): number => (n <= 20 ? 1 : n < 100 ? (n % 10 ? 2 : 1) : n < 1000 ? 2 + (n % 100 ? numWords(n % 100) : 0) : numWords(Math.floor(n / 1000)) + 1 + (n % 1000 ? numWords(n % 1000) : 0));
export const wordsOf = (s: string) => s.replace(/(\d+)(?:\.(\d+))?/g, (_m, a: string, b?: string) => Array(numWords(Number(a)) + (b ? 1 + b.length : 0)).fill('w').join(' '))
  .trim().split(/[\s-]+/).filter((w) => /\w/.test(w)).length;
/** Seconds a line takes at WPS (counted on its spoken form: units in words). */
export const speakS = (s: string) => wordsOf(ttsText(speakable(s))) / WPS;
/** Phase 4i: the fastest a voice says a line (words per second), and how much sooner than speakS it then ends (the
 *  engine's ~0.12 s lead-in and lead-out aside): a pause the planner leaves is judged with it. */
export const VOICE_MAX_WPS = 3.0;
export const fastSlack = (s: string) => Math.max(0, speakS(s) * (1 - WPS / VOICE_MAX_WPS) - 0.12);
/** Phase P4 close-out (real-GPU samples: the voice said "64 mg of caffeine." after its card had left): the slowest the
 *  engine is assumed to speak (words per second; Kokoro af_heart at VOICE_SPEED 0.92 measured ~2.4-3.4 on the P4
 *  samples), its lead-in and lead-out (s), and the most a clip too long for its slot is sped up (voice-tts makeVoice). A
 *  line that says what a card shows is planned so that even this slow voice, sped up, ends while that card is on. */
export const SLOW_WPS = 2.2, VOICE_LEAD_S = 0.12, MAX_SPEEDUP = 1.2;
export const slowS = (s: string) => wordsOf(ttsText(speakable(s))) / SLOW_WPS + VOICE_LEAD_S;
/** Numbers in a text ("+30–50 %" → 30, 50; "0.04" stays "0.04"). */
export const numbersOf = (s: string) => (clock12(s).match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.').replace(/\.0+$/, ''));
/** v20: a clock time as Americans say it ("07:00" → "7 AM", "22:30" → "10:30 PM"); numbers compare in this form. */
export const clock12 = (s: string) => s.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_m, h: string, mm: string) => {
  const H = Number(h), h12 = H % 12 || 12;
  return `${h12}${mm === '00' ? '' : `:${mm}`} ${H < 12 ? 'AM' : 'PM'}`;
});

/** v22: the quantities in a text with their unit ("2 g", "2 hours", "26 kcal"): a filler's number is "new" unless the
 *  same quantity was shown or said (not just the same digits in another unit) */
export const qtyOf = (s: string) => (shownText(s).match(/\d+(?:[.,]\d+)?(?:(?:-|\s*)(?:%|kcal|calories|mg|ml|g|grams|hours?|minutes?|teaspoons?|liters?|(?:US\s)?standard)(?![a-z]))?/g) ?? []).map((q) => {
  // (phase 4k: "About 1 US standard drink." is 1 standard drink, as "1 standard drink.": not the "1" of "1–5 hours")
  // (phase 4i: "a 35-minute walk" is 35 minutes, as "35 minutes of brisk walking" said before it: no number twice)
  const m = /^(\d+(?:[.,]\d+)?)(?:-|\s*)(.*)$/.exec(q)!, u = ({ 'US standard': 'standard', grams: 'g', calories: 'kcal', hour: 'hours', minute: 'minutes', teaspoon: 'teaspoons', liter: 'liters' } as Record<string, string>)[m[2]] ?? m[2];
  return `${m[1].replace(',', '.').replace(/\.0+$/, '')}${u ? ` ${u}` : ''}`;
});
/** v21: a clock time said the way people say it ("7 AM" → "7 in the morning", "10:30 PM" → "10:30 at night"). */
const dayPart = (h12: number, pm: boolean) => (!pm ? (h12 === 12 || h12 < 5 ? 'at night' : 'in the morning') : h12 === 12 || h12 < 5 ? 'in the afternoon' : h12 < 9 ? 'in the evening' : 'at night');
/** v21: "1 hours" → "1 hour" (the unit after a lone 1 is singular). */
const singular = (s: string) => s.replace(/(^|[^\d.,])1 (hours|minutes|grams|milligrams|milliliters|calories|teaspoons)\b/g, (_m, a: string, u: string) => `${a}1 ${u.slice(0, -1)}`);
/** v21: the line as shown in the word-by-word captions: what the voice says, in a readable form (clock times in
 *  12 h, "h"/"min" as words, "&" as "and"); "g", "ml", "mg", "kcal" and "%" stay short on screen. Keeps every number. */
export function shownText(s: string): string {
  return singular(clock12(s.replace(/\+(\d{1,2}):(\d\d)\b/g, (_m, h: string, mm: string) => `${Number(h)} h${mm === '00' ? '' : ` ${Number(mm)} min`} later`))
    .replace(/\b(\d+)\+ h\b/g, 'over $1 hours') // (phase 4k: the morning card's "Alcohol-free 3+ h.")
    .replace(/(\d)\s*h\b/g, '$1 hours')
    .replace(/(\d)\s*min\b/g, '$1 minutes')
    .replace(/\s&\s/g, ' and ')
    .replace(/\b(\d+ (?:hours|minutes)) later later\b/g, '$1 later'));
}

/** The words a speech engine needs: units spelled out, ranges with "to", clock times in 12 h said with the part of the
 *  day, symbols as words. Keeps every number (the lint compares them with the screen). */
export function speakable(s: string): string {
  let part = ''; // (phase P2b: a second whole-hour clock time in the same part of the day is said bare: "at 10 at night … at 11?")
  return singular(shownText(s)
    // (a verdict's serving or amounts in brackets, "Cider (355 ml): 14 g", said as an aside: "Cider, 355 ml: 14 g")
    .replace(/\s*\(([^()]*)\)/g, ', $1')
    .replace(/(\d+)(?::(\d\d))? (AM|PM)\b/g, (_m, h: string, mm: string | undefined, ap: string) => { const d = dayPart(Number(h), ap === 'PM'), same = !mm && d === part; part = d; return same ? h : `${h}${mm ? `:${mm}` : ''} ${d}`; })
    .replace(/(\d)\s*[–-]\s*(\d)/g, '$1 to $2')
    .replace(/\bvs\.?(?=\s)/g, 'versus')
    .replace(/\+(?=\d)/g, '')
    .replace(/(\d)\s*%/g, '$1 percent')
    .replace(/(\d)\s*×/g, '$1 times')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/[~≈]\s*½\s*/g, 'about half a ') // (phase P2: an everyday anchor, "≈ ½ glass", "≈ 1½ glasses")
    .replace(/(\d)½/g, '$1 and a half')
    .replace(/(^|[\s(])½\s+(?=[a-z])/g, '$1half a ') // (any other "½ glass", "like ½ sugar cube")
    .replace(/[~≈]\s*(?=\d)/g, 'about ')
    .replace(/(\d)\s*mg\b/g, '$1 milligrams')
    .replace(/(\d)\s*kcal\b/g, '$1 calories')
    .replace(/\bkcal\b/g, 'calories')
    .replace(/(\d)\s*ml\b/g, '$1 milliliters')
    .replace(/(\d)\s*g\b/g, '$1 grams')
    .replace(/(\d)\s*kg\b/g, '$1 kilogram') // (phase P2b: "for a 70 kg adult", said "a 70 kilogram adult")
    .replace(/\bBAC\b/g, 'blood alcohol')
    .replace(/\s{2,}/g, ' ').trim());
}

/** v21: the last step before the speech engine (not shown, not linted on numbers): durations as people say them
 *  ("1.5 hours" → "an hour and a half", "1 hour 30 minutes" → "an hour and a half", "6.0" → "6"). */
export function ttsText(say: string): string {
  const half = (h: number) => (h === 0 ? 'half an hour' : h === 1 ? 'an hour and a half' : `${h} and a half hours`);
  return say
    .replace(/\b(\d+)\.0+\b/g, '$1')
    .replace(/\b(\d+)\.5 hours\b/g, (_m, h: string) => half(Number(h)))
    .replace(/\b(\d+) hours? (?:and )?(\d+) minutes\b/g, (_m, h: string, mm: string) => (mm === '30' ? half(Number(h)) : `${h === '1' ? 'an hour' : `${h} hours`} and ${mm} minutes`))
    .replace(/(^|[^\d.,])1 hour\b/g, '$1an hour')
    .replace(/\s{2,}/g, ' ').trim();
}

/** One option per slot, from the video's seed; v19: each slot hashed on its own (with one shared index the slots moved
 *  together and a pool of n lines made only n different scripts). */
const pick = <T,>(xs: readonly T[], seed: number, salt: number) => {
  let h = Math.imul((seed >>> 0) ^ Math.imul(salt + 1, 0x9e3779b1), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return xs[((h ^ (h >>> 16)) >>> 0) % xs.length];
};

/** The end card's number as one spoken line, longest first (the planner keeps the first that fits its slot); the
 *  numbers are exactly the hero's. Unknown shapes: none (the line falls back to a number-free one). */
export function heroLines(hero: { big: string; small: string } | undefined, alcohol = false): string[] {
  if (!hero) return [];
  const { big, small } = hero, all = `${big} ${small}`;
  let m: RegExpExecArray | null;
  if (/^Blood sugar up/.test(big) && (m = /\+?(\d+)–(\d+) %/.exec(small))) return [`The peak? Blood sugar up ${m[1]}–${m[2]} %.`, `Blood sugar: up ${m[1]}–${m[2]} %.`, `Sugar: up ${m[1]}–${m[2]} %.`];
  if ((m = /^Blood fat up · (\d+) h/.exec(big))) return [`The slowest part? The fat.`, `The fat took longest.`, `The slowest part took ${m[1]} hours.`];
  // (phase 4b, critique M2: the hero is the PEAK, never "a day later")
  if ((m = /^(\d+) mg caffeine/.exec(big)) && /still in your body|at its highest/.test(small)) return [`At its peak, ${m[1]} mg of caffeine.`, `The caffeine peaked at ${m[1]} mg.`, `${m[1]} mg at its peak.`];
  // alcohol: the BAC range is too long to say well ("zero point zero one one to …"): the safety line instead
  if (/BAC/.test(small) || alcohol) return ['Never drive after drinking.']; // (phase P2b, M9: the one approved driving wording, video-body DRIVE_WARN)
  if ((m = /^(\d+) kcal$/.exec(big))) return [`The total? ${m[1]} kcal.`, `${m[1]} kcal in total.`];
  if ((m = /^(\d+) g$/.exec(big)) && /^(fat|protein|sugar)$/.test(small)) return [`The total? ${m[1]} g of ${small}.`, `${m[1]} g of ${small}.`];
  void all; void alcohol;
  return [];
}

// v19 (owner: "even more viral"): punchier, curious lines: questions, "watch this", reveals. Bigger pools, so the
// scripts differ from video to video (text-audit: no script on more than 10 % of the videos).
const HOOKS = {
  alcohol: ['Watch what this really does to your body.', "Here's what happens after you drink this.", 'Where does the alcohol go? Watch.', 'Ever wonder where this goes? Watch.', 'Your body after this drink. Watch.', 'Follow every sip of this.', 'What does this do to you? Watch.', 'Watch your body handle this drink.'],
  caffeine: ['Watch where all that caffeine goes.', "Here's what this does to you all day.", 'Where does the caffeine go? Watch.', 'How long does this last? Watch.', 'Ever wonder where this goes? Watch.', 'Watch this hit your body.', 'Follow every sip of this.', 'What does this really do? Watch.'],
  solid: ['Watch what happens after the first bite.', "Here's where this food actually goes.", 'Where does this food go? Watch.', 'Ever wonder where this goes? Watch.', 'What does this do to you? Watch.', 'Follow this bite all the way.', 'Watch your body take this on.', 'One bite. Now watch closely.'],
  drink: ['Watch where this drink goes inside you.', "Here's what this does to your body.", 'Where does this drink go? Watch.', 'Ever wonder where this goes? Watch.', 'What does this do to you? Watch.', 'Follow every sip of this.', 'Watch your body take this in.', 'One sip. Now watch closely.'],
  compareGuess: ['Make your guess now.', 'Lock in your guess.', 'Which one? Guess now.', 'Pick one before the answer.', 'Guess now. No peeking.', 'Your guess? Lock it in.'],
  compare: ['Same day. Two very different stories.', 'Two bodies. Watch them closely.', 'Which body has the harder day?', 'Two choices. Watch both closely.', 'Side by side. Spot the difference?', 'Same body. Two very different days.'],
} as const;
const TEASE = ['Stay with this one.', 'Keep watching.', 'Wait for it.', "Don't scroll yet.", 'The big part is coming.', "It's not over yet.", 'Watch what comes next.', 'Now watch this part.'] as const;
const CLIMAX = {
  sugar: ["And there's the sugar spike.", 'Here comes the sugar spike.', 'See that? The sugar spike.', 'Boom. The sugar spike.', 'There it is: the sugar spike.'],
  caffeine: ["Here's the caffeine peak.", 'Caffeine peaks right here.', 'See that? The caffeine peak.', 'Boom. Peak caffeine.', 'There it is: peak caffeine.'],
  alcohol: ['Blood alcohol peaks right here.', 'This is the alcohol peak.', 'See that? Peak blood alcohol.', 'There it is: the alcohol peak.'],
  fat: ["Here's where blood fat peaks.", 'Blood fat peaks right here.', 'See that? The blood fat peak.', 'There it is: peak blood fat.'],
  other: ["Here's the big moment.", 'This is the big one.', 'See that? The big moment.', 'There it is: the big moment.'],
  compareGuess: ['There it is. Did you guess right?', 'Did you get it right?', 'So, were you right?', 'Called it? Here it is.'],
  compare: ["Here's the big difference.", "There's the difference.", 'See that? The big difference.', 'There it is: the difference.'],
} as const;
const DAY = ['One full day later.', 'Twenty-four hours later.', 'A day later.', 'Fast forward a full day.', 'And a whole day later?', 'Next day.'] as const;
const LOOP = { sip: ['From the first sip.', 'Back to the start.', 'Watch it again.', 'One more time?'], bite: ['From the first bite.', 'Back to the start.', 'Watch it again.', 'One more time?'] } as const;
/** Phase 4f: the number-free close said another way, when "Every bite, accounted for." would say a word a third time. */
// (phase P2b, full tier, variety: a short one too, for a close with little room)
const CLOSE_ALT = { sip: ['Every sip, traced to the end.', 'The whole journey, start to finish.', 'Traced to the end.'], bite: ['Every bite, traced to the end.', 'The whole journey, start to finish.', 'Traced to the end.'] } as const;
const ANSWER_FALLBACK = { single: ["That's one full day inside you.", 'Now you know where it goes.', 'One day, inside you.'], compare: ['Now you know the difference.', 'Now you know.'] } as const;
/** v19: the most words a line may have in each slot (short and spoken: a viewer hears it once). */
export const SLOT_WORDS: Record<NarrId, number> = { hook: 18, card: 16, beat: 12, setup: 14, tease: 12, climax: 14, twist: 15, payoff: 14, day: 6, answer: 14, loop: 5, seg: 12 };
/** v23 (editor: "filler lines add nothing"): lines that only restate the state the viewer already sees, with no new
 *  information (a card like this stays on screen but is not read; the lint flags any line like this). */
export const RESTATE: readonly RegExp[] = [
  /^There is still (?:some )?(?:alcohol|caffeine|sugar|fat|food) in (?:your blood|you)\.$/i, /^(?:Some of it|It) is still in (?:you|your blood)\.$/i,
  /^(?:A day later|Next day|One full day later|Twenty-four hours later|Fast forward a full day|And a whole day later\?|One day later)[.?]?$/i,
  /^(?:That's|That’s) one full day inside you\.$/i, /^Your stomach fills up\.$/i, /^One day, inside you\.$/i, /^Now you know where it goes\.$/i,
  /^(?:Look closely|Right inside you|All of this, inside you|Step by step|Here it goes|Watch it happen|Stay with it|Pretty wild|Look at it go|See it move\?)\.?$/i,
];
export const restates = (x: string) => RESTATE.some((re) => re.test(x.trim()));
/** v23: a clock time ("At 7 AM", "07:00"): the voice times everything from the first sip or bite instead */
export const CLOCK = /\b\d{1,2}(?::\d\d)?\s?(?:AM|PM)\b|\b\d\d:\d\d\b/;
/** v23: a line that says when the body has cleared it (the hook's answer for a drink: said one way only) */
export const CLEAR_TIME = /^(?!Half\b)(?:.*?)\b(?:gone|clear\w*|out of your blood|burns? it off|break it down)\b[^.]*\b\d+(?:[.,]\d+)?(?:–\d+)?\s*(?:hours?|minutes?|h)\b|\b\d+(?:–\d+)?\s*(?:hours?|h)\b[^.]*\b(?:to clear|cleared|gone|clear it|break it down|burns? it off|liver work)\b/i;
/** v23b (editor: "About three quarters of the caffeine remains." had no when): a line about what is still there says when */
export const STATE = /\b(?:remains?|still (?:in|there|working|here)|is left|left in you)\b/i;
export const ANCHOR = /\b(?:bedtime|morning|night|tonight|tomorrow|now|at \d|after|hours?|minutes?|later|by|until|day|in|to bed)\b/i; // (phase 4e: "tomorrow", the day-later hooks; phase 4j: "when you go to bed?")
export const unanchored = (x: string) => STATE.test(x) && !ANCHOR.test(x.replace(/\bstill in\b/gi, ''));
/** v23b: the time a moment is at, said from the first sip ("5 hours in, …"; bedtime and morning by name) */
export function whenLead(title: string, stop?: number): string {
  if (/bed/i.test(title)) return 'At bedtime, ';
  if (/morning/i.test(title)) return 'By morning, ';
  if (stop === undefined || stop < 5) return '';
  const [k, u] = timeAt(stop);
  return `${k} ${k === 1 ? u.replace(/s$/, '') : u} in, `;
}
/** v23b: the hook's question, when it asks how soon something happens (the model's peak time answers it) */
export const FAST_Q = /\b(?:how fast does it hit|when does (?:it|its caffeine) hit)\b/i;
/** v23: present-tense leads that tie a card to what is on screen right now (rising tension, before the peak) */
const RISE = ['Right now, ', 'Watch: ', 'Look, '] as const;
const PRESENT = /\b(?:is|are|leaves|reaches|climbs|passes|absorbs|starts|turns|filters|collects|burns|moves|enters|hits|takes)\b/;
/** v20: a card is read from this long after it comes up; a reading may start this much later (after the line before). */
export const CARD_LEAD_S = 0.15, CARD_DELAY_S = 2.5;
/** v20: exclamations in front of the climax card (calm ones for alcohol: never celebrated). */
const EXCL = { std: ['There it is.', 'Boom.', 'See that?', 'Right there.', 'Look at that.'], calm: ['There it is.', 'See that?', 'Right there.'] } as const;
const TEASE_LEAD = ['Stay with me.', 'Wait for it.', "Don't scroll yet.", 'Keep watching.', 'Hold on.'] as const;
const GUESS_TAIL = ['Guess now.', 'Lock it in.', 'Make your guess.', 'Pick one now.'] as const;
const REVEAL_LEAD = ['Called it?', 'Were you right?', 'Did you get it?'] as const;
/** v20: a short beat in a long moment (6.5 s or more), after its card: keeps the eyes on the body, says no number. */
export const BEAT = ['Watch it happen.', 'Look closely.', 'Keep your eyes on it.', 'See it move?', 'Right inside you.', 'All of this, inside you.', 'Watch this part.', 'Look at it go.',
  'Stay with it.', 'Step by step.', 'Here it goes.', 'Pretty wild.', 'Now notice this.'] as const;
const ORGAN_WORDS = ['hard at work', 'Watch your', 'right now'];
/** v21b: a comparison's own short beats (both bodies at once) */
export const CMP_BEAT = ['Keep an eye on both.', 'Two bodies, one clock.', 'Left and right, side by side.', 'Both at work.'] as const;
const isPoolBeat = (x: string) => (BEAT as readonly string[]).includes(x) || /^(Your [\w ]+, hard at work|Watch your [\w ]+ work|That's your [\w ]+, right now)\.$/.test(x); void ORGAN_WORDS;
export const BEAT_MIN_SPAN_S = 6.5, BEAT_EVERY_S = 4;
export const ORGANS = /\b(stomach|small intestine|large intestine|liver|kidneys|bladder|brain|heart|pancreas|gut)\b/i;
export const ORGAN_BEAT = [(o: string) => `Your ${o}, hard at work.`, (o: string) => `Watch your ${o} work.`, (o: string) => `That's your ${o}, right now.`];
/** A card whose subject leans on its title ("Half has moved on…" under IN YOUR STOMACH) is said with the title first. */
const VAGUE = /^(Half|Most|Almost|Nearly|Some|All|Much|Little|None|Less|More)\b/;
const lc1 = (s: string) => (/^[A-Z][a-z’']*\b/.test(s) && !/^I\b|^I[’']/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Phase 4i: the earliest a single video's first impact may come so that its hook's question can be said, the food
 *  named first ("Light beer: when has your liver cleared 500 ml?"), before the hush of that impact (video-plan
 *  PlanFx.questionByS); 0 = the hook asks nothing. */
/** The food's name as the voice says it before a question (its amount off: "1 slice of pizza" → "Pizza"). */
export const bareName = (x: string) => cap1(x.trim().replace(/^[\d½.,]+\s+(?:(?:small|medium|large|restaurant|regular|standard)\s+)?(?:(?:ml|g|l|cl|oz|slices?|pieces?|cups?|glass(?:es)?|cans?|bottles?|bowls?|servings?|portions?|shots?|scoops?|handfuls?|drinks?|plates?|mugs?)\s+of\s+)?/i, '').replace(/\s+\d+(?:[.,]\d+)?\s*%\.?$/, ''));
export function questionImpactS(hook: { line1: string; line2: string }, name: string): number {
  const q = [hook.line1, hook.line2].map((x) => (x ?? '').trim()).find((x) => /\?$/.test(x));
  if (!q) return 0;
  // (phase 4k: the very name the hook line says, narrationFor's lead: "Tbsp of hummus: …" was counted as "Hummus: …")
  const nm = bareName(name).split(/ with | in /)[0].replace(/ (?:made|cooked|served|topped|filled|mixed|fried|baked)$/i, '');
  return Math.max(HOOK_QUIET_S + 0.1, 0.6) + speakS(`${nm}: ${q}`) + GAP_S + IMPACT_PRE_S + 0.1;
}
/** v21: "Cod: protein keeps arriving" (after a name and a colon, a sentence goes on in lower case; not "I" or a name). */
const lower1 = (s: string, names: readonly string[] = []) => (/^[A-Z][a-z’']*\b/.test(s) && !/^I\b|^I’|^I'/.test(s) && !names.some((nm) => nm && s.toLowerCase().startsWith(nm.toLowerCase())) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const words = (s: string) => s.toLowerCase().replace(/[’']/g, "'").split(/[^a-z0-9.']+/).map((w) => w.replace(/\.$/, '')).filter((w) => w.length > 2 || /\d/.test(w));
/** Every word (3+ letters) and number of `card` is in `said` (the card would only repeat what was just said). */
export const saidAlready = (card: string, said: string) => { const s = new Set(words(said)); const c = words(card); return c.length > 0 && c.every((w) => s.has(w)); };

/** v20: the story cards as they are on screen: one span per card (left and right for a comparison). */
export interface CardSpan { t0: number; t1: number; a: string; b: string; title: string; titleB: string; tease: boolean; /** the moment (min) */ stop?: number }
export function cardSpans(frames: NonNullable<NarrIn['plan']['frames']>): CardSpan[] {
  const out: CardSpan[] = [];
  for (const f of frames) {
    if (f.phase !== 'main' || (f as { lull?: boolean }).lull) continue; // (phase 4e: a lull shows no card)
    const a = (f.cap ?? '').trim(), b = (f.capB ?? '').trim();
    if (!a && !b) continue;
    const l = out[out.length - 1];
    if (l && l.a === a && l.b === b && f.t - l.t1 < 0.1) { l.t1 = f.t + 1 / FPS; continue; }
    out.push({ t0: f.t, t1: f.t + 1 / FPS, a, b, title: (f.title ?? '').trim(), titleB: (f.titleB ?? '').trim(), tease: !!f.tease, stop: (f as { stop?: number }).stop });
  }
  return out;
}
type SpanFrame = NonNullable<NarrIn['plan']['frames']>[number];
/** Phase P4 close-out: how legibly a frame draws its story card (share.ts drawFrame / drawCmpFrame: the plate fades out
 *  as a glide starts, twice as fast before the NEXT chip, times the card's own fade-in; a comparison's lull card takes
 *  the cards' place). The timeline counts a card from 0.5 up (video-telemetry). */
export function cardAlpha(f: SpanFrame, cmp: boolean): number {
  if (f.phase !== 'main') return 0;
  if (cmp && f.beat === 'glide' && !!(f.gcap || f.gcapB) && (f.gA ?? 0) > 0.001) return 0;
  const plate = f.beat === 'glide' && f.next ? Math.max(0, 2 * (f.plateA ?? 1) - 1) : f.plateA ?? 1;
  return plate * (f.capA ?? 1);
}
/** Phase P4 close-out: the cards while they are legibly on screen (cardSpans counts a card on until the next one, through
 *  the glide where it has faded out: a line that says a card's number, without reading that card, needs this one). */
export const shownSpans = (frames: NonNullable<NarrIn['plan']['frames']>, cmp: boolean): CardSpan[] => cardSpans(frames.filter((f) => cardAlpha(f, cmp) >= 0.5));
/** Phase P4 close-out: the longest a spoken clip of `l` may be (its slot and the overrun, and no longer than what it says
 *  stays on screen, `shownTill`), and the length a clip too long is sped up to (voice-tts makeVoice, placeClips). */
export const maxClipS = (l: Pick<NarrLine, 't' | 'slotS' | 'shownTill'>) => Math.min(l.slotS + OVERRUN_S, l.shownTill === undefined ? Infinity : l.shownTill - l.t - 1 / FPS);
export const roomS = (l: Pick<NarrLine, 't' | 'slotS' | 'shownTill'>) => Math.min(l.slotS, l.shownTill === undefined ? Infinity : l.shownTill - l.t - 1 / FPS);
/** A card as it is said: the card word for word, its title first when the card leans on it. */
export function cardSaid(card: string, title: string): string[] {
  const c = card.trim();
  if (!/[.?!]$/.test(c)) return [];
  const t = title.replace(/[.:]+$/, '').trim();
  const key = /stomach|intestine/i.exec(t)?.[0]?.toLowerCase();
  return VAGUE.test(c) && key && !c.toLowerCase().includes(key) && t.toLowerCase() !== c.replace(/\.$/, '').toLowerCase() ? [`${cap1(t.toLowerCase())}: ${lc1(c)}`, c] : [c];
}

/** What the climax is about, from the hero (the same climax moment, video-story heroOf / climaxFx). */
export function climaxKind(n: NarrIn): keyof typeof CLIMAX {
  if (n.kind === 'compare') return n.guess ? 'compareGuess' : 'compare';
  const h = n.hero ? `${n.hero.big} ${n.hero.small}` : '';
  if (/BAC|alcohol/i.test(h) || (n.alcohol && !h)) return 'alcohol';
  if (/Blood sugar/.test(h)) return 'sugar';
  if (/caffeine/.test(h)) return 'caffeine';
  if (/Blood fat/.test(h)) return 'fat';
  return 'other';
}

/** The voiceover script for one video plan. */
/** v21: two lines say the same thing (3+ content words shared, most of them, on 4-letter stems; the hook's question is
 *  not repeated by its answer). */
const STOP = new Set("the and your you are was has have had its it’s it's this that these those there here now then than what with from into after about over still should will can one all see when does did just".split(' '));
const stems = (x: string) => new Set(x.toLowerCase().replace(/[^a-z'’ ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => w.slice(0, 4)));
export const repeats = (a: string, b: string) => {
  const A = stems(a), B = stems(b);
  if (!A.size || !B.size) return false;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n >= 3 && n / (A.size + B.size - n) >= 0.5;
};
/** v21b: word variety. Within VARIETY_S no content word (4-letter stem; the food's own name aside) is said a third time. */
export const VARIETY_S = 15, VARIETY_MAX = 2;
/** v21b: the longest silence the planner leaves (the hush before an impact aside) */
export const GAP_FILL_S = 2.0;
/** v22: a number the hook card gave may be said again (as a fact) this long after it was last said */
export const RECALL_S = 20;
export const stemList = (x: string) => [...stems(x)];
/** The stems said too often in the window that ends at line `k` (of lines in time order). */
export function overused(lines: readonly { t: number; text: string }[], k: number, nameWords: Set<string> = new Set()): string[] {
  const c = new Map<string, number>();
  for (const l of lines) if (l.t <= lines[k].t + 1e-6 && l.t > lines[k].t - VARIETY_S) for (const w of stems(l.text)) if (!nameWords.has(w)) c.set(w, (c.get(w) ?? 0) + 1);
  return [...c].filter(([, v]) => v > VARIETY_MAX).map(([w]) => w);
}
const fresh = (out: readonly NarrLine[], x: string, t: number, nameWords: Set<string>) => {
  const win = out.filter((l) => l.t > t - VARIETY_S && l.t < t + VARIETY_S);
  return [...stems(x)].every((w) => nameWords.has(w) || win.filter((l) => stems(l.text).has(w)).length < VARIETY_MAX);
};
/** v21b: the same line said another way (numbers kept; a pronoun once the thing was just named). Each rule gives one
 *  variant; the original comes first. */
const VARY: [RegExp, string | ((m: string, ...g: string[]) => string)][] = [
  [/\byour blood sugar\b/gi, 'it'], [/\bblood sugar\b/gi, 'glucose'], [/\bIn your stomach: /g, ''], [/\byour stomach churns it\b/gi, 'it gets churned'],
  // (phase P2b, full tier "hour" said a third time in 15 s: a moment's own hour, said at that moment, said as "now"; the
  // card still reads its hour; about as long, so no silence opens after it)
  [/\bBlood fat is highest \d+(?:\.\d+)? (?:h|hours?) after eating\b/g, 'Blood fat is at its highest right about now'],
  [/\bBlood sugar peaks \d+ (?:h|hours?)(?: (?:and )?\d+ (?:min|minutes))? in\b/g, 'Blood sugar is at its peak right about now'],
  // (phase P4, full tier "hour" a third time in 15 s in a comparison, "Tiramisu: caffeine peaks 3 hours 15 minutes in.":
  // a side's card is said after its name, its first word in lower case)
  [/\b([Cc])affeine peaks \d+ (?:h|hours?)(?: (?:and )?\d+ (?:min|minutes))? in\b/g, '$1affeine is at its peak right about now'],
  // (phase P2b, full tier: the stomach's "half" and "almost all" cards both said this way read as one line said twice,
  // "In your stomach: ... moved on by this point.": the place word goes with the hour, the scene shows the stomach)
  [/(?:\bIn your stomach: )?\b(almost all|half) has moved on (?:by|after) \d+(?:\.\d+)? (?:h|hours)\b/gi, '$1 has moved on by this point'],
  [/^About \d+(?:\.\d+)? (?:h|hours) in, half has left\b/g, 'By this point, half has left'],
  [/^Day or night: (\d+ mg) of caffeine\b/g, 'Day or night: $1 of it'], // (the caffeine just named, a third time in 15 s)
  [/\babsorbs it within minutes\b/g, 'absorbs it quickly'], // (phase 4f: honey, Reels, said "minutes" three times in 15 s)
  [/\bThe food is mostly in your stomach\b/g, 'Most of it sits in your stomach'], [/\bHalf leaves your stomach within\b/g, 'Half moves on within'],
  [/\balmost all has moved on by\b/gi, 'almost all is out by'], [/\bthe alcohol is gone\b/gi, 'it clears'], [/\bthe alcohol should be gone\b/gi, 'it should be cleared'],
  [/\bwhen it is finally gone\b/gi, 'when it finally clears'], [/\bThere is still alcohol in your blood\b/g, 'Some of it is still in you'],
  [/\bBlood alcohol is at its highest now\b/g, "It's at its highest now"], [/\bBlood fat is highest around now\b/g, 'Levels are highest around now'],
  [/\bThe fat joins your blood later\b/g, 'It joins your blood later'], [/\bThe fat joins your blood later\b/g, 'The fat follows later'], /* (phase 4i: a hook asking when the fat joins the blood, the climax on blood sugar: "blood" a third time) */ [/\ball the fat\b/gi, 'all of it'], [/(?<!all )\bthe fat\b(?= [a-z])/gi, 'it'], [/\bfat takes\b/gi, 'it takes'],
  // (phase 4l: a peak card's own minute, "Blood sugar peaks 25 min in.", said another way where its words would come a third time)
  [/\b(Blood sugar|Caffeine) peaks (?:\d+ (?:h|hours?)(?: (?:and )?\d+ (?:min|minutes))?|\d+ (?:min|minutes)) in\b/g, '$1 peaks now'],
  // (phase P2: the spine's numbered cards and a comparison's two sides say "minutes" and the nutrient often: the same
  // fact in other words, always true of the number on the card, which still reads it)
  [/\bCaffeine peaks (\d+ (?:hours?|h)(?: (?:and )?\d+ (?:minutes|min))?) in\b/g, 'Caffeine is highest about $1 in'],
  [/\bCaffeine is highest (?:about )?\d+ (?:hours?|h)(?: (?:and )?\d+ (?:minutes|min))? in\b/g, 'The caffeine is at its highest now'],
  [/\b(caffeine|blood alcohol) peaks (?:[1-9]|[1-5]\d) (?:min|minutes) in\b/gi, '$1 peaks within the hour'],
  [/\bhalf leaves your stomach within (?:[1-9]|[12]\d|30) (?:min|minutes)\b/gi, 'half moves on within half an hour'],
  [/\bhalf leaves your stomach within (?:3[1-9]|[45]\d) (?:min|minutes)\b/gi, 'half moves on within the hour'],
  [/\b(\d+) ?% of a day's saturated fat is here\b/g, "$1% of a day's worth is here"], [/\b(\d+) ?% of 2,000 kcal\b/g, "$1% of a day's energy"],
  [/\bInsulin handles its (\d+(?:\.\d+)?) g of carbs\b/g, 'Insulin handles all $1 g'],
  [/\b(\d+(?:\.\d+)? g) of fat, the slowest part\b/g, '$1 of it, the slowest part'],
  [/\bBlood fat peaks about (\d+(?:\.\d+)? (?:h|hours?)) in\b/g, 'In your blood, it tops out about $1 in'],
  [/\bIts (?:fat|carbs|protein) gives? (\d+) ?% of its energy\b/g, 'That is $1% of its energy'],
  [/\bIts energy: (\d+) ?% from (?:fat|carbs|protein)\b/g, '$1% of its energy'], [/\b(\d+) ?% of its energy comes from (?:fat|carbs|protein)\b/g, '$1% of its energy'],
  [/\bBy energy, it is (\d+) ?% (?:fat|carbs|protein)\b/g, '$1% of its energy'], [/\bOf its energy, (\d+) ?% is (?:fat|carbs|protein)\b/g, '$1% of its energy'],
  // (a comparison reads a side's card after its name: the same card a little shorter fits the slot)
  [/\byour stomach holds (\d+(?:\.\d+)? g) of it now\b/gi, 'your stomach holds $1'], [/\ball (\d+(?:\.\d+)? g) of it are absorbed fast\b/gi, 'all $1 absorbed fast'],
  [/\bits (\d+(?:\.\d+)? g) of carbs are taken apart\b/gi, '$1 of carbs taken apart'], [/\b(\d+(?:\.\d+)? g) of (carbs|fat|protein|fiber|sugar) per serving\b/g, '$1 of $2'],
  [/\bits (\d+(?:\.\d+)? g) of (fat|protein|carbs) (?:is|are) taken apart\b/gi, '$1 of $2 taken apart'],
  [/\b(\d+) ?% of a day[’']s (saturated fat|protein|fiber|sodium) (?:is here|keeps arriving|arrives here)\b/g, "$1% of a day's $2"], [/\bkidneys filter the (?:drink|food)[’']s (\d+ ml) of water\b/gi, 'kidneys filter $1 of water'],
  [/\bat bedtime, almost all the caffeine is still in you\b/gi, 'at bedtime, almost all is still in you'],
  [/\bAlmost all the caffeine is still in you\b/g, 'Almost all is still in you'], // (its card as the voice says it after "At bedtime,")
  [/\bCaffeine in your blood peaks now\b/g, 'It peaks in your blood now'], [/\ball the caffeine\b/gi, 'all of it'], [/(?<!all )\bthe caffeine\b(?= [a-z])(?! peak\b)/gi, 'it'] /* (phase 4l: never "Here's it peak.") */,
  [/\bteaspoons of sugar\b/gi, 'teaspoons'], [/\b(\d+) g of sugar: about\b/g, '$1 g: about'], [/\bStarch and sugar turn into blood sugar\b/g, 'Starch turns into glucose'],
  [/\bYour kidneys filter the extra water\b/g, 'The extra water gets filtered'], [/\bThe urine collects in your bladder\b/g, 'It collects in your bladder'],
  [/\bMost of the fiber is still in you\b/g, 'Most of it is still in you'], [/\bThe fiber reaches\b/g, 'It reaches'],
];
const capAfter = (x: string) => x.replace(/(^|[.?!]\s+)([a-z])/g, (_m, a: string, c: string) => a + c.toUpperCase());
export function variants(x: string): string[] {
  const out = [x];
  for (const [re, to] of VARY) {
    const y = typeof to === 'function' ? x.replace(re, to as (m: string, ...g: string[]) => string) : x.replace(re, (m: string, ...g: unknown[]) => { const r = to.replace(/\$(\d)/g, (_q, d: string) => String(g[Number(d) - 1])); return /^[A-Z]/.test(m) ? cap1(r) : r; });
    if (y !== x) out.push(capAfter(y).replace(/\s{2,}/g, ' '));
  }
  return out;
}
/** The kinds of line that are fixed beats of the video (said as planned) */
const FIXED = new Set<NarrId>(['hook']);
/** v21b: a hook names the food before anything else (its first clause holds a word of the name). */
export function namesFirst(x: string, names: readonly string[]): boolean {
  const first = x.split(/[.?!:]/)[0] ?? '', w = stems(first);
  return names.some((nm) => stemList(nm).some((s) => w.has(s)));
}

/** v22: a fact that says how long the body needs to clear it (video-facts clearH, liverRate) */
const CLEARS = /\b(clear|burns? it off|break it down|liver work)\w*\b.*\bhours?\b|\bhours?\b.*\bclear/i;
/** The kinds of line that may not repeat an earlier one (the hook, the climax, the day and the loop lines are fixed beats). */
const DEDUP = new Set<NarrId>(['card', 'beat', 'tease']);

/** v23d: a line says a number an earlier line already said */
export const saysAgain = (x: string, said: readonly { text: string }[]) => qtyOf(x).some((v) => said.some((o) => qtyOf(o.text).includes(v)));
export function narrationFor(n0: NarrIn): NarrLine[] {
  // (phase P2b, critique M8: in a v5 single video the voice says a number only with its card, what is said is what is
  // shown: the pools' facts and the arc's twist with a number of their own are left out; phase P4 close-out: every video)
  const n = n0;
  const { cues, seconds } = n.plan, s = n.seed;
  const at = (k: Cue['kind'], f?: (c: Cue) => boolean) => cues.filter((c) => c.kind === k && (!f || f(c))).map((c) => c.t);
  const impacts = [...at('peak'), ...at('verdict')].sort((a, b) => a - b);
  const outro = at('outro')[0] ?? seconds - n.plan.outroS, end = at('end')[0] ?? seconds;
  const lights = at('lights')[0], dayCue = at('day')[0];
  // a window [t, t + slot) that keeps clear of the impacts and the tail, cut at `until`
  const clearSlot = (t: number, until: number) => {
    let e = Math.min(until, end - TAIL_S);
    for (const p of impacts) { if (t < p + IMPACT_POST_S && t >= p - IMPACT_PRE_S) return 0; if (p - IMPACT_PRE_S > t) e = Math.min(e, p - IMPACT_PRE_S); }
    return Math.max(0, e - t);
  };
  // candidates; placed in time order, each as soon after the one before as it may (`delay`), else left out
  type Cand = Omit<NarrLine, 'slotS' | 'say' | 'text'> & { until: number; delay: number; options: readonly string[]; /** phase P4: the card says the video's twist (when its number was said before, its "so what" is said in its place) */ twistOf?: readonly string[]; /** v22: tried first */ pref?: readonly string[]; /** v23b: said even if a word repeats */ must?: boolean; /** phase 4k: the card that answers the hook (its words are kept free for it) */ pay?: boolean; /** phase P4 close-out: says a number only while a card shows it (the end card's rise, said at the peak) */ gate?: boolean };
  const cands: Cand[] = [];
  const cmp = n.kind === 'compare', calm = !!n.alcohol;
  const peak = at('peak')[0];
  const ck = climaxKind(n);
  // 1. the hook: the hook card read out (its numbers are on it), else a line from the pool
  const hookT = Math.max(HOOK_QUIET_S + 0.1, 0.6);
  const hookSet = cmp ? (n.guess ? HOOKS.compareGuess : HOOKS.compare) : n.alcohol ? HOOKS.alcohol : n.caffeine ? HOOKS.caffeine : n.solid ? HOOKS.solid : HOOKS.drink;
  // (phase 4j, full tier: "1 shot of vodka: 14 g of alcohol." said aloud made "1" a number of the video, and the answer
  // "gone after about 1–5 hours" could no longer be said: a counted serving word is not read, "Vodka: 14 g of alcohol.";
  // the card shows it)
  const unCount = (x: string) => (n.kind === 'compare' ? x : x.replace(/^(?:\d+|½)\s+(?:(?:small|medium|large|restaurant|regular|standard)\s+)?(?:slices?|pieces?|cups?|glass(?:es)?|cans?|bottles?|bowls?|servings?|portions?|shots?|scoops?|handfuls?|drinks?|plates?|mugs?)\s+of\s+(\S)/i, (_m, c: string) => c.toUpperCase()));
  const h1 = (n.hook?.line1 ?? '').trim(), h2 = (n.hook?.line2 ?? '').trim(), ends = (x: string) => /[.?!]$/.test(x), s1 = unCount(h1), s2 = unCount(h2);
  const hookOpts: string[] = [];
  if (cmp && n.guess && s1) { const q = cap1(s1.replace(/^Guess:\s*/i, '')); if (ends(q)) hookOpts.push(`${q} ${pick(GUESS_TAIL, s, 6)}`, q); }
  else if (cmp && ends(s1)) hookOpts.push(s1);
  // (a question over a bare name, "How long does it stay in your blood? / Beer.", is said name first)
  else if (ends(s1) && ends(s2) && /\?$/.test(s1) && wordsOf(s2) <= 4 && !/\d/.test(s2)) hookOpts.push(`${s2} ${s1}`, s1);
  // (phase P2b: a question that names the food itself under a bare name, "One espresso. / Espresso at 10 PM: left at
  // 11 PM?", is said alone: the name once)
  else if (ends(s1) && ends(s2) && /\?$/.test(s2) && wordsOf(s1) <= 4 && !/\d/.test(s1) && namesFirst(s2, [s1.replace(/\.$/, '')])) hookOpts.push(s2, `${s1} ${s2}`);
  else if (ends(s1) && ends(s2)) hookOpts.push(`${s1} ${s2}`, /\?$/.test(s2) ? s2 : s1, /\?$/.test(s2) ? s1 : s2);
  else if (ends(s1)) hookOpts.push(s1);
  // v21b (review: "What is left of it a day later?" before the food was named): every hook names the food first.
  // A question over the name is said name first; else "Ham sub: what is left of it a day later?"; a pool line too.
  // (the name without its amount: "1 slice of pizza with salami" → "Pizza with salami"; the amount is on the hook card)
  const bare = bareName;
  const named = (cmp ? (n.names ?? ['', '']) : [n.name ?? '']).map(bare).filter((x) => x && !/\d\s*(?:ml|g|l|oz|×|x)\b/i.test(x)); // (v22: a comparison keeps "2% milk"; phase P2: a single too, "2% milk: 129 kcal: …")
  // v22: a comparison's hook names BOTH foods first ("Cod or muffin: which leaves first?", "Cod versus muffin: …")
  const lead = cmp ? (named.length === 2 ? `${named[0]} ${n.guess ? 'or' : 'versus'} ${lower1(named[1])}` : '') : (named[0] ?? '').split(/ with | in /)[0].replace(/ (?:made|cooked|served|topped|filled|mixed|fried|baked)$/i, ''); // (master audit 2026-11-12, C18: never "Oatmeal made:")
  const nameFirst = (x: string) => !lead || (cmp ? named.every((nm) => namesFirst(x, [nm])) : namesFirst(x, named));
  const q = [s1, s2].find((x) => /\?$/.test(x)) ?? '';
  const st = [s1, s2].find((x) => ends(x) && !/\?$/.test(x)) ?? '';
  for (const x of [...hookOpts]) if (!nameFirst(x)) {
    const i = hookOpts.indexOf(x);
    if (st && q && x === `${q} ${st}` && nameFirst(st)) hookOpts.splice(i, 1, `${st} ${q}`);
    else hookOpts.splice(i, 1);
  }
  const qq = cmp && n.guess ? cap1(s1.replace(/^Guess:\s*/i, '')) : q;
  if (lead && qq && ends(qq)) hookOpts.push(`${lead}: ${lower1(qq, named)}`); // (the names make it long enough: the screen says "Guess")
  if (st && nameFirst(st) && !hookOpts.includes(st)) hookOpts.push(st);
  // v23: the arc's curiosity line between the food and the hook card's question ("150 ml of red wine. Your liver can't
  // rush it. When is the alcohol gone?"), else after the hook card's statement; tried first (the plain hook card after)
  // (before a question, the name without its amount, "Red wine.": the hook card shows the amount; a statement hook keeps its number)
  const arcHead = q && lead ? `${cap1(lead)}.` : st && nameFirst(st) ? st : lead ? `${cap1(lead)}.` : '';
  // (not one that repeats a phrase of the question: "Watch your blood sugar … How high does your blood sugar go?")
  const pairs = (x: string) => { const w = x.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean); return w.slice(1).map((y, i) => `${w[i]} ${y}`); };
  const arcHook = !cmp && n.arc && arcHead ? n.arc.hook.filter((x) => !(q && /\?$/.test(x)) && !pairs(x).some((p) => pairs(`${q} ${arcHead}`).includes(p))).map((x) => (q ? `${arcHead} ${x} ${q}` : `${arcHead} ${x}`)) : [];
  hookOpts.unshift(...arcHook);
  // (chosen here: the cards after it skip what it said; it is the first line, so its window is known)
  const hookPool = [pick(hookSet, s, 1), ...hookSet].map((x) => (lead ? `${lead}: ${lower1(x, named)}` : x));
  // v21c: the hook card's question is always said (options with it first)
  const hasQ = (x: string) => !!qq && x.toLowerCase().includes(qq.toLowerCase().replace(/^which|^how|^what|^when|^where|^does|^is/, '').slice(0, 20));
  hookOpts.sort((a, b) => Number(hasQ(b)) - Number(hasQ(a)));
  const hookAll = [...hookOpts, ...hookPool, ...(lead ? [`${cap1(lead)}.`] : [])];
  // (v23: an arc hook only when the first card can still be read after it, before the hush of the first impact)
  const sp0 = n.plan.frames ? cardSpans(n.plan.frames).find((x) => x.t0 > hookT && !saidAlready(x.a || x.b, `${h1} ${h2}`)) : undefined, imp0 = impacts[0] ?? Infinity;
  const roomy = (x: string) => !arcHook.includes(x) || !sp0 || (hookT + speakS(x) + GAP_S <= sp0.t0 + CARD_LEAD_S + CARD_DELAY_S && hookT + speakS(x) + GAP_S + speakS(sp0.a || sp0.b || 'x') <= imp0 - IMPACT_PRE_S);
  const hookText = hookAll.find((x) => speakS(x) <= clearSlot(hookT, hookT + 6.5) && wordsOf(x) <= SLOT_WORDS.hook && roomy(x)) ?? '';
  cands.push({ id: 'hook', t: hookT, until: hookT + 6.5, delay: 0, options: hookText ? [hookText] : [], source: `${h1} ${h2}${cmp ? ` ${named.join(' ')}` : ''}${arcHook.includes(hookText) ? ` ${n.arc!.hook.join(' ')}` : ''}`.trim() });
  // (phase P2: the guess's reveal, said as it lands: its letter and its answer, the numbers on screen then)
  const gs = !cmp ? n.plan.spine?.guess : null;
  // (phase P4 close-out: a reveal that shows the peak time, "Peak at +45 min: up about 36 %.", for "How fast does it hit
  // your blood sugar?", says that time with its letter: "It's B. Peak: about 45 minutes in.", the card on screen then)
  const pkCard = gs && n.arc?.fastShort ? /^Peak at \+(\d+(?:\.\d+)?) (min|h):/.exec((gs as { claim?: string }).claim ?? '') : null;
  const pkSaid = pkCard && qtyOf(n.arc!.fastShort!).includes(`${pkCard[1]} ${pkCard[2] === 'h' ? 'hours' : 'minutes'}`) ? [`Peak: ${lc1(n.arc!.fastShort!).replace(/ after the first (?:sip|bite)\.$/, ' in.')}`] : [];
  if (gs && n.plan.spine) { const op = gs.options[gs.answer]; cands.push({ id: 'answer', t: n.plan.spine.revealT + 0.35, until: outro - 0.05, delay: 0.3, options: [...pkSaid.flatMap((x) => [`It's ${gs.letter}. ${x}`, `The answer is ${gs.letter}. ${x}`]), `The answer is ${gs.letter}. Did you get it?`, `It's ${gs.letter}. Did you get it?`, `The answer is ${gs.letter}.`, `It's ${gs.letter}.`], source: pkSaid.length ? n.arc!.fast! : '', must: true }); void op; /* (the letter only: its number is on screen, on the reveal itself) */ }
  // 2. the story cards, read as they come up (the hook's own words are not read twice)
  const spans = n.plan.frames ? cardSpans(n.plan.frames) : [];
  // (phase P2b, critique M8: what is said is what is shown: in a v5 single video a line from the pools says a number only
  // while a card on screen shows that number)
  const numsIn = (x: string): string[] => Array.from(x.match(/\d+(?:[.,]\d+)?/g) ?? []);
  // (phase P4 close-out, real-GPU samples: a comparison's fact said "129 kcal in total." with no card showing it, and a
  // single's while its card was fading out: every video now, a line says a number only while a card LEGIBLY shows it,
  // from its first word to its last, at the slowest voice: `shownEnd` is until when every number of it stays shown)
  const seen = n.plan.frames ? shownSpans(n.plan.frames, cmp) : [];
  // (a card stays on while the other side's card changes: the run of back-to-back spans that still show it)
  const runEnd = (list: CardSpan[], t: number, has: (sp: CardSpan) => boolean) => {
    let i = list.findIndex((sp) => sp.t0 <= t + 0.05 && sp.t1 >= t && has(sp));
    if (i < 0) return undefined;
    while (list[i + 1] && list[i + 1].t0 - list[i].t1 < 0.1 && has(list[i + 1])) i++;
    return list[i].t1;
  };
  const shownEnd = (x: string, t: number) => numsIn(x).reduce((e, v) => Math.min(e, runEnd(seen, t, (sp) => numsIn(`${sp.a} ${sp.b ?? ''}`).includes(v)) ?? -Infinity), Infinity);
  // (the time a line needs: at WPS for its slot, and at the slowest voice sped up as far as it goes)
  const needS = (x: string) => Math.max(speakS(x), slowS(x) / MAX_SPEEDUP);
  const shownAt = (x: string, t: number) => t + needS(x) + 1 / FPS <= shownEnd(x, t);
  // (the end of the card a line reads, while it is said: the card counts as on screen as long as its words are said,
  // share.ts, until the next card comes up)
  // (phase P4 close-out, full tier, apricot nectar vs ginger ale: in a comparison, the card on the side the line reads:
  // the right's "Blood sugar peaks 25 min in." gave way to the same words fading in on the left)
  const cardEnd = (card: string, t: number, side?: 0 | 1 | 2) => runEnd(spans, t, (x) => (cmp && side === 0 ? x.a === card : cmp && side === 1 ? x.b === card : x.a === card || x.b === card || card.split('|').every((c) => c === x.a || c === x.b)));
  const reading = (card: string | undefined, x: string) => !!card && card.split('|').every((c) => variants(c).some((v) => x.toLowerCase().includes(v.slice(1).toLowerCase())));
  // (the lines whose numbers come from the cards and the facts: the hook, the climax's banner, the answer, the end frame
  // and the close have their own text on screen)
  const POOLED = new Set<NarrId>(['beat', 'twist', 'setup', 'card', 'tease']);
  const cmpEnd = (n.plan as { cmp5?: { end?: { lines?: { text: string; label?: string; words?: readonly string[] }[] } } }).cmp5?.end?.lines;
  const endNums = cmp && cmpEnd ? new Set(cmpEnd.flatMap((l) => numsIn(`${l.text} ${l.label ?? ''} ${(l.words ?? []).join(' ')}`))) : null;
  const showsOk = (id: NarrId, card: string | undefined, x: string, t: number, gate = false, side?: 0 | 1 | 2) => {
    if (reading(card, x)) { const e = cardEnd(card!, t, side); return e !== undefined && t + needS(x) + 1 / FPS <= e; }
    return !(POOLED.has(id) || gate) || !numsIn(x).length || shownAt(x, t);
  };
  const names = n.names ?? ['', ''];
  const spoken = hookOpts.includes(hookText) ? hookText : '';
  let prevA = '', prevB = '';
  // short beats, each video's own order, none twice in a row
  let nBeat = 0;
  // v21c (review: "gap-filler lines must be data-specific, never generic"): the fillers are this food's facts (its
  // numbers, video-facts.ts), each said once, none whose numbers the screen already shows; no generic beat
  const screenNums = new Set([h1, h2, ...spans.flatMap((x) => [x.a, x.b]), n.hero ? `${n.hero.big} ${n.hero.small}` : ''].flatMap((x) => qtyOf(x)));
  // (v22: a fact without a number, "No sugar, no alcohol, no caffeine.", is always new)
  const facts = (n.facts ?? []).filter((f) => !qtyOf(f).length || qtyOf(f).some((x) => !screenNums.has(x)));
  // v22: the facts whose numbers the screen showed (a callback, much later: RECALL_S after the number was last shown or said)
  const recall = (n.facts ?? []).filter((f) => !facts.includes(f));
  // v23: time references said one way (a clear-time card on screen answers the hook: no other clearing time; no clock
  // times), no fact that the twist says, no line that only restates; the arc's setup (the striking number) leads
  const twistL = !cmp ? (n.arc?.twist ?? []).filter((x) => !spans.some((sp) => repeats(x, sp.a) || (/coffee/i.test(x) && /coffee/i.test(sp.a)) || (/speed/i.test(x) && /speed/i.test(sp.a)) || (/sleep/i.test(x) && /sleep/i.test(sp.a)))) : [];
  const clearCard = spans.some((x) => CLEAR_TIME.test(x.a) || CLEAR_TIME.test(x.b)), twistQ = new Set(twistL.flatMap((x) => qtyOf(x)));
  const dropF = (x: string) => (clearCard && CLEAR_TIME.test(x)) || CLOCK.test(x) || restates(x) || qtyOf(x).some((v) => twistQ.has(v));
  // (phase 4i: the facts that say the twist's number, short: said as the twist only when the twist itself fits no pause)
  const twistFacts = (n.facts ?? []).filter((x) => qtyOf(x).some((v) => twistQ.has(v)) && !((clearCard && CLEAR_TIME.test(x)) || CLOCK.test(x) || restates(x))).sort((p, q) => speakS(p) - speakS(q));
  for (const xs of [facts, recall]) for (let i = xs.length - 1; i >= 0; i--) if (dropF(xs[i])) xs.splice(i, 1);
  const setupL = !cmp && n.arc ? n.arc.setup.filter((x) => !dropF(x)) : [];
  facts.unshift(...setupL);
  let nRise = 0;
  // v23b (editor: "the hook asks and it is never answered"): the moment that answers the hook's question is always said
  const qHook = !cmp && /\?/.test(`${h1} ${h2}`), payT = (n.hook?.payoff ?? n.hook?.extra?.title ?? '').toLowerCase();
  const paySpan = qHook && payT ? spans.find((x) => x.title.toLowerCase() === payT && !!x.a && /[.?!]$/.test(x.a) && !restates(x.a) && !CLOCK.test(x.a)) : undefined;
  // v23b: the setup is its own line, right after the hook, before the first card ("1 standard drink: 16 g, 127 kcal.")
  const hookNums = new Set(qtyOf(hookText)), hookEnd = hookT + speakS(hookText) + GAP_S;
  const setupNew = setupL.filter((x) => !qtyOf(x).some((v) => hookNums.has(v)));
  const nextSp = spans.find((x) => x.t0 + CARD_LEAD_S + CARD_DELAY_S > hookEnd && !!x.a && !saidAlready(x.a, `${h1} ${h2}`));
  // (a "127 kcal in total." card right after the hook is said inside the setup: "1 standard drink: 16 g, 127 kcal."; the
  // card stays on screen)
  const kcalLead = !!nextSp && /^\d+ kcal in total\.$/.test(nextSp.a) && setupNew.some((x) => qtyOf(x).some((v) => qtyOf(nextSp.a).includes(v)));
  const sp2 = kcalLead ? spans[spans.indexOf(nextSp!) + 1] : nextSp;
  if (setupNew.length && nextSp && sp2 && (peak === undefined || nextSp.t0 < peak)) cands.push({ id: 'setup', t: hookEnd, until: Math.min(sp2.t0 + CARD_LEAD_S + CARD_DELAY_S, (impacts.find((p) => p > sp2.t0) ?? Infinity) - IMPACT_PRE_S - speakS(sp2.a || 'x')) - GAP_S, delay: 0.6, options: kcalLead ? [...setupNew.filter((x) => qtyOf(x).some((v) => qtyOf(nextSp.a).includes(v))), ...setupNew] : setupNew, source: '' });
  let shortTwist = false, shortFast = false;
  // (v23c: "how high?" answered at the peak itself, "… climbs to its peak. Up 26–60 %.", so a Shorts cut keeps room for its twist)
  const hiAt = qHook && /how high/i.test(`${h1} ${h2}`) && n.hero && /^Blood sugar up/.test(n.hero.big) ? /\+?(\d+)–(\d+) %/.exec(n.hero.small) : null;
  // v23b: "how fast does it hit?" is answered at the peak itself, with the model's time ("There it is. Your blood sugar peaks about 25 minutes after the first sip.")
  const fastQ = qHook && FAST_Q.test(`${h1} ${h2}`) && n.arc?.fast ? n.arc.fast : '';
  // (said at the peak only when the peak is that one: blood sugar for a sugar peak, caffeine for a caffeine peak)
  const fastShort = fastQ ? n.arc?.fastShort ?? '' : '', peakShort = fastShort ? `Peak: ${lc1(fastShort).replace(/ after the first (?:sip|bite)\.$/, ' in.')}` : '';
  const fastAtPeak = (card: string) => !!fastShort && ((/sugar/i.test(card) && /sugar/i.test(fastQ)) || (/caffeine/i.test(card) && /caffeine/i.test(fastQ)));
  const shortCut = n.plan.seconds < 35;
  const late = (n.lateFacts ?? []).filter((f) => qtyOf(f).some((x) => !screenNums.has(x))), reveal0 = peak ?? Infinity;
  // (a difference that cannot give the guess away may come before the answer: "Butter has 12 g more fat" when the
  // question is which raises blood sugar more)
  const subject = `${h1} ${h2}`.toLowerCase();
  const spoils = (x: string) => !n.guess ? false : /stomach|first|leaves/.test(subject) ? /stomach|half (is )?(through|out|gone)|minutes/i.test(x) : /sugar|sweet|rise/.test(subject) ? /sugar|carb|teaspoon|glucose|glycemic/i.test(x)
    : /calorie|kcal|energy/.test(subject) ? /kcal/i.test(x) : /caffeine/.test(subject) ? /caffeine/i.test(x) : /alcohol/.test(subject) ? /alcohol/i.test(x)
    : /fat/.test(subject) ? /fat/i.test(x) : /protein/.test(subject) ? /protein/i.test(x) : late.includes(x);
  // (v21c: no fact that gives the guess away before the answer: "Blueberries: half is out in 87 minutes" before "which leaves first?")
  // v22: a single whose hook asks how long it stays does not hear the clearing time before the card that answers it
  const answerCard = !cmp && /how long|out of your blood|stay/.test(subject) ? spans.find((x) => /\d/.test(x.a) && /gone|clear|out of your blood/i.test(x.a))?.t0 ?? dayCue ?? outro : -Infinity;
  const revealOf = (x: string) => (spoils(x) ? reveal0 : CLEARS.test(x) ? answerCard : -Infinity);
  facts.push(...late);
  // v22: a comparison's contrasts (both names, one number each: "Sugar: cod none, muffin 57 g."); one is said instead of a
  // "Same amount" card (the screen shows it), so every cut has a fact for each side
  const contrasts = cmp ? facts.filter((f) => names.every((nm) => !!nm && f.toLowerCase().includes(nm.toLowerCase()))) : [];
  // (phase P4 close-out: a comparison's facts now wait for a card that shows their numbers, so its pauses also take each
  // side's number-free lines of how the body handles it, after the facts: "Cola: caffeine blocks the signal …")
  const extras = cmp ? (n.extras ?? []).filter((x) => !numsIn(x).length) : [];
  const beats = (_about = '') => { void _about; const k = facts.length ? nBeat++ % facts.length : 0; return [...facts.slice(k), ...facts.slice(0, k), ...extras]; };
  spans.forEach((sp, i) => {
    const nx = spans[i + 1], until = Math.min(sp.t1 + 0.3, nx ? nx.t0 - GAP_S : Infinity);
    // (a card that comes up in the hush before an impact, or on it, is read after the impact's own line)
    const hit = impacts.find((p) => sp.t0 + CARD_LEAD_S >= p - IMPACT_PRE_S && sp.t0 + CARD_LEAD_S < p + IMPACT_POST_S);
    const t = hit !== undefined ? hit + IMPACT_POST_S + 0.1 : sp.t0 + CARD_LEAD_S, late = hit !== undefined ? 99 : CARD_DELAY_S;
    // (phase P2: a numbered card of the spine gets its "so what" after it, no number of its own, never a "Boom.")
    const sw = !cmp && sp.a ? n.plan.spine?.lines[sp.a]?.soWhat : undefined;
    // (phase P4: a twist's "so what" right after its card is read: its card holds long, so no silence opens after it)
    const swTwist = !!sw && n.plan.spine?.lines[sp.a]?.kind === 'twist';
    if (sw && sp.t1 - sp.t0 >= 3.4) cands.push({ id: 'seg', t: swTwist ? Math.max(t + speakS(sp.a) + 0.3, sp.t0 + 2.4) : Math.max(t, sp.t0 + 2.4, sp.t1 - 1.0), until: nx ? nx.t0 - GAP_S : sp.t1 + 0.3, delay: 99, options: [sw], source: '' }); // (it may run on after its card: it says no number)
    // a long moment gets a short beat after its card
    else if (sp.t1 - sp.t0 >= BEAT_MIN_SPAN_S) cands.push({ id: 'beat', t: Math.max(t, sp.t0 + 3.2), until: sp.t1 - 0.2, delay: 99, options: beats(`${sp.title} ${sp.a} ${sp.b}`), source: '' });
    // v21: a stretch with no card after this one (the bodies just move on) gets a short beat, not silence
    if (nx && nx.t0 - sp.t1 >= 3) cands.push({ id: 'beat', t: sp.t1 + 0.3, until: nx.t0 - GAP_S, delay: 99, options: beats(`${sp.title} ${sp.a} ${sp.b}`), source: '' });
    const atPeak = !cmp && peak !== undefined && sp.t0 <= peak + 0.5 && sp.t1 > peak + 0.5;
    if (!cmp) {
      // v23: a card that only restates the state, or tells the time by the clock, is not read (it stays on screen): the
      // arc's twist takes its place after the peak, else a fact
      if (sp.a && (restates(sp.a) || CLOCK.test(sp.a))) {
        const tw = peak !== undefined && (sp.t0 > peak || shortCut) && twistL.length > 0; // (v23c: a Shorts cut takes its twist where it can)
        cands.push({ id: tw ? 'twist' : 'beat', t, until: tw ? Math.max(sp.t1 - 0.2, nx ? nx.t0 - GAP_S : until) : sp.t1 - 0.2, delay: 1.5, options: tw ? [...twistL].sort((p, q) => speakS(p) - speakS(q)) : beats(), source: '' });
        return;
      }
      if (!sp.a || saidAlready(sp.a, spoken)) { if (sp.t1 - sp.t0 >= 2.5 && sp.t1 - sp.t0 < BEAT_MIN_SPAN_S) cands.push({ id: 'beat', t, until: sp.t1 - 0.2, delay: 99, options: beats(), source: '' }); return; }
      const said = cardSaid(sp.a, sp.title);
      if (!said.length) return;
      if (atPeak) {
        const tp = peak! + IMPACT_POST_S + 0.05, ex = EXCL[calm ? 'calm' : 'std'];
        // (phase 4h: when this card answers the hook's question, the climax reads it, even if a word comes again)
        const payNow = sp === paySpan;
        cands.push({ id: 'climax', t: tp, until, delay: 0.3, ...(payNow ? { must: true } : {}), options: [...(fastAtPeak(sp.a) ? said.map((x) => `${x} ${fastShort}`) : []), ...(hiAt && /sugar/i.test(sp.a) ? said.map((x) => `${x} Up ${hiAt[1]}–${hiAt[2]} %.`) : []), ...(n.plan.spine?.lines[sp.a] ? [] : said.map((x) => `${pick(ex, s, 2)} ${x}`)), ...said, ...(payNow ? [] : [pick(CLIMAX[ck], s, 2), ...CLIMAX[ck]])], source: `${sp.title} ${sp.a} ${fastShort} ${hiAt ? `${n.hero!.big} ${n.hero!.small}` : ''}`, card: sp.a, side: 0 });
        return;
      }
      if (sp.tease) { cands.push({ id: 'tease', t, until, delay: late, options: [`${pick(TEASE_LEAD, s, 3)} ${sp.a}`, sp.a, pick(TEASE, s, 3)], source: sp.a, card: sp.a, side: 0 }); return; }
      const isPay = sp === paySpan;
      if (kcalLead && sp === nextSp) return;
      // v23b: a Shorts cut with "how fast?" answers before the peak, in place of a lower-value card (no room after it)
      if (shortCut && fastQ && !shortFast && i > 0 && !isPay && peak !== undefined && sp.t1 < peak) {
        shortFast = true;
        cands.push({ id: 'payoff', t, until, delay: late, options: [fastQ, peakShort], source: `${fastQ} ${peakShort}`, must: true });
        return;
      }
      // v23b: a Shorts cut trims a lower-value card after the peak to make room for the twist (the card stays on screen)
      if (shortCut && !isPay && !shortTwist && twistL.length && peak !== undefined && sp.t0 > peak + ((fastQ && !spans.some((x) => x.t0 <= peak + 0.5 && x.t1 > peak + 0.5 && fastAtPeak(x.a))) || (/how high/i.test(`${h1} ${h2}`) && !hiAt) ? 6 : 0)) {
        shortTwist = true;
        cands.push({ id: 'twist', t, until: nx ? nx.t0 - GAP_S : until + 3, delay: 1.5, options: twistL, source: '' });
        return;
      }
      // (a card the headline already shows is read, but not captioned and not hidden: the screen already says it)
      const onTop = saidAlready(sp.a, `${h1} ${h2}`);
      // v23: the payoff, timed from the first sip ("From your first sip, the alcohol is gone after about 1–4 hours."); a
      // card before the peak in the present tense, tied to the screen ("Watch: half leaves your stomach …"), twice at most
      const pay = CLEAR_TIME.test(sp.a) && !/first (?:sip|bite)/i.test(sp.a) ? said.map((x) => `${n.solid ? 'From your first bite' : 'From your first sip'}, ${lc1(x)}`) : [];
      const rise = !pay.length && i > 0 && nRise < 2 && peak !== undefined && sp.t0 < peak && PRESENT.test(sp.a) && !VAGUE.test(sp.a) && !/^(?:Right now|Watch|Look)\b/i.test(sp.a) && !/\?/.test(sp.a) /* (phase P4: never 'Look, which body are you?') */ ? said.map((x) => `${pick(RISE, s, 10 + nRise)}${lc1(x)}`) : [];
      if (rise.length) nRise++;
      // v23b: a state line says when ("5 hours in, about three quarters of the caffeine remains.")
      const wl = unanchored(sp.a) ? whenLead(sp.title, sp.stop) : '';
      const anch = wl ? said.map((x) => `${wl}${lc1(x)}`) : [];
      // v23d: a card whose numbers the hook said in part says only the rest ("Plus 32 mg of caffeine.")
      const parts = sp.a.replace(/\.$/, '').split(/,\s+/), fresh1 = parts.filter((x) => !qtyOf(x).some((v) => hookNums.has(v)));
      const plus = fresh1.length && fresh1.length < parts.length && fresh1.every((x) => qtyOf(x).length > 0) ? [`Plus ${lc1(fresh1.join(', '))}.`] : [];
      // (phase P2b: the reveal's card is read after its letter, "The answer is B.", never left a silent hold)
      const isReveal = !!n.plan.spine?.guess && sp.a === (n.plan.spine.guess as { claim?: string }).claim;
      const twistOf = n.plan.spine?.lines[sp.a]?.kind === 'twist' ? said : undefined;
      cands.push({ id: 'card', t, until: isPay ? Math.max(until, sp.t1 + 0.3) : until, delay: isPay ? 99 : isReveal ? Math.max(late, 3) : late, ...(isPay ? { pay: true } : {}), ...(twistOf ? { twistOf } : {}), options: [...pay, ...anch, ...rise, ...(wl ? [] : said), ...plus, ...(twistOf && sw ? [sw] : []), ...(isPay ? [] : beats()), ...(isPay && wl ? said : [])] /* (phase 4b: the hook's answer is never swapped for a filler) */, source: `${sp.title} ${sp.a} ${wl}`, ...(onTop ? {} : { card: sp.a, side: 0 as const }), ...(isPay ? { must: true } : {}) });
      return;
    }
    // comparison: a card both sides show is said once; the two names as "Left: … Right: …"; else each side whose card
    // changed, with its name first ("Cola: Your blood sugar climbs to its peak.")
    const a = sp.a, b = sp.b, newA = !!a && a !== prevA, newB = !!b && b !== prevB;
    prevA = a; prevB = b;
    // (v23: a clock-time or restating card is not read in a comparison either)
    const quiet = (x: string) => CLOCK.test(x) || restates(x);
    if (a && a === b) {
      if (!saidAlready(a, spoken) && ends(a) && !quiet(a)) cands.push({ id: sp.tease ? 'tease' : 'card', t, until, delay: late, options: sp.tease ? [`${pick(TEASE_LEAD, s, 3)} ${a}`, a, pick(TEASE, s, 3)] : (() => { const wl = unanchored(a) ? whenLead(sp.title, sp.stop) : '', aa = wl ? `${wl}${lc1(a)}` : a; return [...(a.includes(':') ? [] : [`Both: ${lower1(aa)}`]), aa, ...beats()]; })(), source: `${a} ${unanchored(a) ? whenLead(sp.title, sp.stop) : ''}`, card: a, side: 2, ...(/^Same amount\b/i.test(a) ? { pref: contrasts.filter((x) => !spoils(x)) } : {}) });
      return;
    }
    const isName = (x: string, nm: string) => !!nm && x.replace(/\.$/, '').toLowerCase() === nm.toLowerCase();
    if (newA && newB && isName(a, names[0]) && isName(b, names[1])) { cands.push({ id: 'card', t, until, delay: late, options: [`Left: ${a} Right: ${b}`], source: `${a} ${b}` }); return; } // (the names are on screen: no caption)
    const side = (x: string, nm: string, title: string, k: 0 | 1, tt: number, delay: number) => {
      if (!ends(x) || quiet(x)) return;
      // (v23b: a state card says when, "Cola: at bedtime, almost all the caffeine is still in you.")
      const wl = unanchored(x) ? whenLead(title, sp.stop) : '', an = (y: string) => (wl ? `${wl}${lc1(y)}` : y);
      const said = cardSaid(x, title).map(an), who = x.toLowerCase().includes(nm.trim().toLowerCase()) ? '' : cap1(nm.trim());
      cands.push({ id: 'card', t: tt, until, delay, options: [...(who ? [`${who}${x.includes(':') ? ',' : ':'} ${lower1(an(x), names)}`, ...said.map((y) => `${who}${y.includes(':') ? ',' : ':'} ${lower1(y, names)}`)] : said), ...beats()], source: `${title} ${x} ${who} ${wl}`, ...(isName(x, nm) || saidAlready(x, spoken) ? {} : { card: x, side: k }) });
    };
    if (newA) side(a, names[0], sp.title, 0, t, late);
    if (newB) side(b, names[1], sp.titleB, 1, t + (newA ? 0.01 : 0), newA ? 99 : late);
  });
  // 3. the climax (comparison: the answer banner; a single without a card at its peak: the pool)
  if (peak !== undefined && !cands.some((c) => c.id === 'climax')) {
    const tp = peak + IMPACT_POST_S + 0.05, ans = (n.answer ?? '').trim();
    const opts = cmp && n.guess && ends(ans) ? [`${pick(REVEAL_LEAD, s, 2)} ${ans}`, ans, pick(CLIMAX[ck], s, 2), ...CLIMAX[ck]] : [pick(CLIMAX[ck], s, 2), ...CLIMAX[ck]];
    cands.push({ id: 'climax', t: tp, until: tp + 4, delay: 0.3, options: opts, source: ans });
  }
  // v23b: a hook that asks how soon gets the model's time, right after the peak ("It peaks about 25 minutes after the first sip.")
  // (and "how high?" the end card's rise, said at the peak: "At its peak, blood sugar is up 26–60 %.")
  const hi = qHook && /how high/i.test(`${h1} ${h2}`) && n.hero && /^Blood sugar up/.test(n.hero.big) ? /\+?(\d+)–(\d+) %/.exec(n.hero.small) : null;
  if (hi && peak !== undefined) cands.push({ id: 'payoff', t: peak + IMPACT_POST_S + 2.2, until: peak + 12, delay: 6, options: [`At its peak, blood sugar is up ${hi[1]}–${hi[2]} %.`, `Blood sugar: up ${hi[1]}–${hi[2]} %.`], source: `${n.hero!.big} ${n.hero!.small}`, must: true, gate: true });
  if (fastQ && peak !== undefined) cands.push({ id: 'payoff', t: peak + IMPACT_POST_S + 2.2, until: peak + 12, delay: 6, options: [fastQ, peakShort], source: `${fastQ} ${peakShort}`, must: true });
  // 4. the 24 h beat (the lights come on): single only (a comparison's verdict impact lands there)
  // (v23: a single has no "A day later." line: it only restated the clock; its pause goes to a fact)
  if (!cmp && lights !== undefined && !n.arc) { const t = lights - 0.25; cands.push({ id: 'day', t, until: Math.min(outro, (dayCue ?? outro) + 0.6) - GAP_S, delay: 0.3, options: [pick(DAY, s, 4), ...DAY], source: '' }); }
  // 5. the end card: its one number (single), else a number-free close; then the loop line, ending on the last frame
  const heroL = !cmp ? heroLines(n.hero, n.alcohol) : [];
  // v23: a number-free close (no "A day later." before it any more) starts before the end card, so the loop line fits
  // (also when the end card's number cannot be said in the time the end card has: then the close says no number)
  const heroFits = heroL.some((x) => /\d/.test(x) && speakS(x) <= end - TAIL_S - outro - 0.3 && !(!cmp && qtyOf(x).some((v) => hookNums.has(v))));
  // (phase P2b, M11: a v5 end frame takes its own time to be read: the close is said before it, over the 24 h beat)
  const v5End = !!(n.plan as { spine?: { end?: { lines?: unknown[] } }; cmp5?: { end?: unknown } }).spine?.end?.lines?.length;
  const early = v5End || (!cmp && !!n.arc && !heroFits), ansT = early ? outro - 2.6 : outro + 0.25;
  // v23: when the close says the end card's number, the lights' moment sets it up (a question it answers, never "A day later.")
  if (!cmp && n.arc && !early && lights !== undefined) {
    const lead = /still in your body/.test(n.hero?.small ?? '') ? ['And a day later?', 'What is left now?'] : ['So, the big number?', 'The verdict?'];
    cands.push({ id: 'day', t: lights - 0.8, until: outro - GAP_S, delay: 0.8, options: lead, source: '' });
  }
  // v21c: a comparison closes on its verdict ("Cod wins: no blood sugar peak, 486 fewer kcal."), else its first clause
  const vd = (n.verdict ?? '').replace(/^[^A-Za-z0-9]+/, '').trim(), vd1 = /^([^:;]+?)[:;]/.exec(vd)?.[1];
  const verdictL = cmp && /[.!]$/.test(vd) ? [vd, ...(vd1 && /\bwins?\b/.test(vd1) ? [`${vd1}.`] : [])] : [];
  cands.push({ id: 'answer', t: ansT, until: early ? end - TAIL_S - 1.6 : end, delay: early ? 2.2 : 0.6, options: [...heroL.filter((x) => !early || !/\d/.test(x)), ...verdictL, ...(cmp ? ANSWER_FALLBACK.compare : [...(n.arc?.answer ?? []), n.solid ? 'Every bite, accounted for.' : 'Every sip, accounted for.'])], source: heroL.length && n.hero ? `${n.hero.big} ${n.hero.small}` : verdictL.length ? vd : '' });
  const lp = LOOP[n.solid ? 'bite' : 'sip'];
  cands.push({ id: 'loop', t: ansT + 0.01, until: end, delay: 99, options: !cmp && n.arc ? [...n.arc.loop, ...lp] : [pick(lp, s, 5), ...lp], source: '' });
  // place them: time order, none over the next, each in its own window
  // (phase P2b, M11: a v5 end frame is read for as long as it takes: the voice says its first axes over it, the words
  // on it, so it is no silent stretch; then the loop line)
  const endLs = (n.plan as { spine?: { end?: { lines?: { kind: string; label?: string; text: string }[] } } }).spine?.end?.lines ?? [];
  const axSaid = endLs.filter((l) => l.kind === 'axis').map((l) => `${l.label}: ${l.text.toLowerCase()}.`);
  // (a comparison's end frame: the warning it shows with alcohol, and its call to action, words that are on it)
  if (cmp && (n.plan as { cmp5?: { end?: unknown } }).cmp5?.end) {
    // (phase P2b, full tier, retention: a Short's end frame is too brief for the lines below, 3 s silent after its answer:
    // a short line right after the answer, words that ask nothing new)
    if (n.plan.seconds < 35) cands.push({ id: 'seg', t: outro + 1.0, until: end - TAIL_S - 1.6, delay: 2.5, options: ['Take a second to compare.', 'Save it for later.'], source: '' });
    // (phase P2b, full tier, retention: an end frame of 10 s left 3 s silent before the loop line, one of 18 s left 3.4 s
    // between its lines: a line every 2.8 s from its fourth second while the loop line still has room after it, each said
    // once, in this order)
    const segPool = [...(n.alcohol ? ['Never drive after drinking.'] : []), 'Pause here to read it all.', 'Save it to read again.', n.guess ? 'Did you guess right?' : 'Which one would you pick?'];
    for (let t = outro + 3.5; t <= end - TAIL_S - 3.0; t += 2.8) cands.push({ id: 'seg', t, until: end - TAIL_S - 1.6, delay: 1.5, options: segPool, source: '' });
  }
  if (!cmp && axSaid.length) {
    const one = axSaid.slice(0, 2).join(' '), two = axSaid.slice(2, 4).join(' ');
    cands.push({ id: 'seg', t: outro + 0.3, until: end - TAIL_S - 1.7, delay: 3.5, options: [one, axSaid[0], axSaid[1] ?? axSaid[0]], source: '', must: true });
    // (then a line its caption can carry in the band the end frame keeps free: no claim of its own)
    cands.push({ id: 'seg', t: outro + 3.6, until: end - TAIL_S - 2.4, delay: 1.5, options: ['Pause here to read it all.', 'Save it to read again.'], source: '' }); void two;
  }
  // (phase P2b, full tier, retention: a comparison's end frame stood 4-5 s silent, its loop line placed first and the
  // lines over the end frame left without room: the loop line is placed last, at the end in any case)
  cands.sort((p, q) => (cmp ? Number(p.id === 'loop') - Number(q.id === 'loop') : 0) || p.t - q.t);
  const out: NarrLine[] = [];
  const isFact = (x: string) => facts.some((f) => f === x || variants(f).includes(x)) || extras.includes(x);
  const filler = (x: string) => isPoolBeat(x) || isFact(x);
  const nameWords = new Set((cmp ? names : [n.name ?? '']).flatMap((x) => stemList(x)));
  let free = 0, lastBeat = -Infinity;
  for (const c of cands) {
    const t = Math.max(c.t, free);
    if (t - c.t > c.delay + 1e-6) continue;
    if (c.id === 'beat' && t - lastBeat < BEAT_EVERY_S) continue;
    const slot = clearSlot(t, c.until);
    // v21: no line that says again what an earlier one said ("Don't drive after drinking." … "Never drink and drive.")
    const ok = (x: string) => speakS(x) <= slot && wordsOf(x) <= SLOT_WORDS[c.id] && (cmp || !DEDUP.has(c.id) || !out.some((o) => o.id !== 'hook' && repeats(shownText(x), o.text))) /* (phase P2b: as it is shown and said, "1 h 15 min" as "1 hour 15 minutes") */
      && !(/\bdriv/i.test(x) && out.some((o) => /\bdriv/i.test(o.text))) // (the driving warning: said once)
      && !(c.id === 'seg' && out.some((o) => o.text === x)) // (phase P2b: an end frame's line, said once)
      // (phase P2b, full tier: iced mocha's voice said "The caffeine high crests about 1 hour 15 minutes in." and then read
      // the answer card "Caffeine is highest 1 hour 15 minutes in.": nothing before a card that must be read says it first)
      && !(!c.must && DEDUP.has(c.id) && cands.some((d) => d !== c && d.id === 'card' && !!d.must && d.t > t && d.options.some((y) => repeats(shownText(x), shownText(y)))))
      // (phase P2b, critique M8: in a v5 video a beat, twist or setup from the pool says a number only while a card shows it)
      // (phase P4 close-out: in every video, and a line that reads its card ends while that card is still on)
      && showsOk(c.id, c.card, x, t, c.gate, c.side)
      // (phase P4 close-out: a comparison's close says a number only when its end frame shows it: "Beer (500 ml): 20 g of
      // alcohol." was said over an end frame of words)
      && !(cmp && c.id === 'answer' && endNums && numsIn(x).some((v) => !endNums.has(v)))
      // (a side's number-free line, once in its sense: not "Both: no digesting needed." after "Both: it needs no digesting at all.")
      && !(extras.includes(x) && out.some((o) => repeats(x, o.text)))
      && !(c.id === 'answer' && out.length > 0 && [...stems(x)].filter((w) => stems(out[out.length - 1].text).has(w)).length >= 2) // (v21b: not "One full day later. That's one full day…")
      && !(isFact(x) && t < revealOf(x)) // (a fact that would give the answer away: after it)
      && !(!cmp && c.id !== 'hook' && saysAgain(x, out)) // (v23d: no number twice in one video)
      && !(c.id !== 'hook' && filler(x) && qtyOf(x).length > 0 && qtyOf(x).every((v) => out.some((o) => qtyOf(o.text).includes(v)))) // (no number twice)
      && !(c.id === 'payoff' && out.some((o) => /peak/i.test(o.text) && qtyOf(o.text).some((v) => qtyOf(x).includes(v)))) // (the peak already said it)
      && !(c.id === 'twist' && (out.some((o) => o.id === 'twist') || (qtyOf(x).length > 0 && qtyOf(x).every((v) => out.some((o) => qtyOf(o.text).includes(v))))))
      && !(filler(x) && (out.some((o) => o.text === x) || (out.length >= 2 && out.slice(-2).every((o) => filler(o.text))))); // (v21b: no filler twice, never 3 in a row)
    // v21b: word variety: no content word a third time within VARIETY_S (a line is said another way, else the next option)
    // (every option as written first; the other wordings after them, so a pronoun is used only when it must be)
    const own = c.options.filter((x) => !filler(x));
    // (v21c: the card said another way comes before any filler)
    // (v23: the setup, the striking number, before the first impact, once)
    const setupFirst = c.id === 'beat' && (peak === undefined || t < peak) && !out.some((o) => setupL.includes(o.text)) ? setupL : [];
    // (phase P2b, full tier, retention: a comparison's long answer, said by a slower voice, ran past its slot and was left
    // out: the answers that fit with room come first)
    const opts = c.id === 'answer' ? (cmp && n.plan.seconds < 35 ? [...c.options.filter((x) => speakS(x) * 1.2 <= slot), ...c.options] : [...c.options]) : [...setupFirst, ...(c.pref ?? []), ...own, ...own.filter((x) => !fastQ || (!x.includes(fastQ.slice(0, -1)) && !(fastShort && x.includes(fastShort)))).flatMap((x) => variants(x).slice(1)), ...c.options.filter(filler)]; // (the closing line is said as written)
    // (phase 4k: the card that answers the hook is read later in any case: a line before it leaves its words free, so
    // no word comes a third time within VARIETY_S, e.g. "blood" before "Blood fat is highest around now.")
    const ahead = c.pay ? out : [...out, ...cands.filter((p) => (p.pay || (!cmp && p.id === 'climax' && (c.id === 'card' || c.id === 'beat')) /* (phase P2b: the climax, always said, keeps its word: olive oil's "fat" a third time in 15 s) */) && p.t > c.t + 1e-6 && p.t < t + VARIETY_S).map((p) => ({ t: p.t, text: p.options[p.options.length > 1 && /^From your first/.test(p.options[0]) ? 1 : 0] ?? '' } as NarrLine))];
    const text = (FIXED.has(c.id) ? undefined : opts.find((x) => ok(x) && fresh(ahead, x, t, nameWords))) ?? (c.id === 'climax' || c.id === 'answer' || c.id === 'day' || c.id === 'loop' || c.must || FIXED.has(c.id) ? c.options.find(ok) : undefined);
    if (!text) continue;
    // (a line from a pool has no on-screen source: it says no number)
    const fromPool = (c.id === 'answer' && !heroL.some((h) => variants(h).includes(text)) && !verdictL.includes(text)) || (c.id === 'hook' && !hookOpts.includes(text)) || (c.id === 'climax' && !c.card && cmp && !text.endsWith((n.answer ?? '').trim() || '\u0000'));
    const { until: _u, delay: _d, options: _o, pref: _p, must: _m, pay: _y, card, side, ...rest } = c; void _u; void _d; void _o; void _p; void _m; void _y;
    // (a pool line instead of the card: the card stays on screen, and the line has no on-screen source)
    const reads = !!card && card.split('|').every((x) => variants(x).some((v) => text.toLowerCase().includes(v.slice(1).toLowerCase())));
    out.push({ ...rest, ...(reads ? { card, side } : {}), t, slotS: slot, text: shownText(text), say: speakable(text), source: isFact(text) || c.id === 'twist' || c.id === 'payoff' || c.id === 'setup' || (!!fastQ && text.includes(fastQ.slice(0, -1))) ? text : fromPool || (card && !reads && !/^Plus /.test(text)) ? '' : c.source });
    free = t + speakS(text) + GAP_S;
    if (c.id === 'beat') lastBeat = t;
  }
  // v21b: no silence over GAP_FILL_S (but the hush before an impact): a short beat in the middle of it
  const hushed = (a: number, b: number) => impacts.some((p) => a < p + IMPACT_POST_S + 0.6 && b > p - IMPACT_PRE_S);
  // (phase P2: a line said another way, shorter, never opens a silence the voice had filled: "Blood sugar peaks now."
  // for "Blood sugar peaks 1 hour 15 minutes in." left 3.4 s before the next card)
  const flows = (o: NarrLine, y: string) => { const j = out.indexOf(o), nx = Math.min(out[j + 1]?.t ?? outro, outro), e = o.t + speakS(y); return nx - e <= 2.8 || hushed(e, nx) || e >= o.t + speakS(o.text) - 0.05; };
  // (phase P2b, full tier: a line said another way never becomes a card, beat or tease said twice: no card, beat or
  // tease repeats a line before it, the hook aside; a comparison names its side first, as its cards are chosen)
  const unrepeated = (o: NarrLine, y: string) => cmp || o.id === 'hook' || (!(DEDUP.has(o.id) && out.some((p) => p !== o && p.id !== 'hook' && p.t <= o.t && repeats(shownText(y), p.text)))
    && !out.some((p) => p !== o && DEDUP.has(p.id) && p.t >= o.t && repeats(p.text, shownText(y))));
  // (the end card's number is said at the end: no callback to it just before)
  let recalled = 0;
  // (phase 4i) the lines near `t` that say a word of `x` twice already, said another way where one wording leaves that
  // word out; kept only when `ok()` then holds, else undone
  const revary = (x: string, t: number, ok: () => boolean) => {
    const win = out.filter((o) => o.t > t - VARIETY_S && o.t < t + VARIETY_S);
    const ws = [...stems(x)].filter((w) => !nameWords.has(w) && win.filter((o) => stems(o.text).has(w)).length >= VARIETY_MAX), undo: [NarrLine, string, string][] = [];
    for (const o of win) {
      if (o.id === 'hook' || !ws.some((w) => stems(o.text).has(w))) continue;
      // (phase P4: a line said another way still fits its own slot: "Blood sugar is at its peak right about now." is longer)
      const v = variants(o.text).slice(1).find((y) => ws.every((w) => !stems(y).has(w)) && unrepeated(o, y) && speakS(y) <= o.slotS + 1e-6 && (!o.card || o.card.split('|').every((c) => variants(c).some((z) => y.toLowerCase().includes(z.slice(1).toLowerCase())))));
      if (!v) continue;
      undo.push([o, o.text, o.say]);
      Object.assign(o, { text: shownText(v), say: speakable(v) });
    }
    if (undo.length && ok()) return true;
    for (const [o, tx, sy] of undo) Object.assign(o, { text: tx, say: sy });
    return false;
  };
  const heroSaid = new Set(out.filter((o) => o.id === 'answer').flatMap((o) => qtyOf(o.text)));
  for (let i = 0, guard = 0; i < out.length && guard < 40; i++) {
    let e = out[i].t + speakS(out[i].text);
    let nx = Math.min(out[i + 1]?.t ?? outro, outro);
    // (phase P2: a pause that runs on past the hush after an impact is filled after that hush: "Blood sugar peaks now."
    // is short, and the card after it came 3.5 s later)
    const hs = impacts.filter((p) => e < p + IMPACT_POST_S + 0.6 && nx > p - IMPACT_PRE_S && p <= e + 0.05);
    if (hs.length) e = Math.max(e, ...hs.map((p) => p + IMPACT_POST_S + 0.6));
    // (phase P4 close-out, full tier, retention: a comparison's pause that runs into the hush before an impact is filled
    // up to that hush: black tea vs diet cola, a Short, had its voice on for only 41 %)
    if (cmp && hushed(e, nx)) { const h0 = Math.min(...impacts.map((p) => p - IMPACT_PRE_S).filter((x) => x > e)); if (h0 < nx) nx = h0; }
    // (a single: only a longer silence; a third fact in a row only for a pause the voice could not bridge otherwise)
    // v22: the threshold leaves room for a voice a little faster than WPS (the sweeps: no silence over 3 s)
    const pool = (l?: NarrLine) => !!l && filler(l.text);
    if (e >= outro - 0.5 || nx - e <= GAP_FILL_S - (cmp ? 0.4 : 0) - 0.1 * speakS(out[i].text) || hushed(e, nx) || ((pool(out[i]) || pool(out[i + 1])) && (pool(out[i - 1]) || pool(out[i + 1]) && pool(out[i])) && nx - e <= 2.4)) continue;
    const t = e + Math.min(0.3, (nx - e) / 4), slot = Math.min(clearSlot(t, nx - GAP_S), nx - GAP_S - t);
    // v22: a fact a later pause got may move up to this one (that later pause is filled in its turn)
    const movable = (o: NarrLine, j: number) => j > i && o.id === 'beat' && o.t > t + 4;
    const prevBeat = out.filter((o, j) => !movable(o, j)).map((o) => o.text);
    // (the one that fills the pause best)
    const fitsAny = (x: string) => shownAt(x, t) && speakS(x) <= slot && !(!cmp && saysAgain(x, out)) && !(/\bdriv/i.test(x) && out.some((o) => /\bdriv/i.test(o.text))) && !prevBeat.includes(shownText(x)) && fresh(out, x, t, nameWords) && !(t < revealOf(x));
    const fits = (x: string) => fitsAny(x) && !(!cmp && saysAgain(x, out)) && !out.some((o) => o.id !== 'hook' && repeats(x, o.text)) && wordsOf(x) <= SLOT_WORDS.beat; // (v23: a filler's own length limit, too)
    // v23: after the peak, the arc's twist first (once); before it, the setup first
    const tw = twistL.length && !out.some((o) => o.id === 'twist') && peak !== undefined && (t > peak + IMPACT_POST_S || (n.plan.seconds < 35 && t > hookEnd)) && t < outro - 1
      ? twistL.find((x) => fitsAny(x) && wordsOf(x) <= SLOT_WORDS.twist && speakS(x) >= slot - (n.plan.seconds < 35 ? 2.6 : 2) && !(qtyOf(x).length > 0 && qtyOf(x).every((v) => out.some((o) => qtyOf(o.text).includes(v))))) : undefined;
    // (v23b: "how fast?" not answered yet: the model's peak time first, in any pause it fits)
    const pf = fastQ && !out.some((o) => /peak|after the first/i.test(o.text) && qtyOf(o.text).some((v) => qtyOf(fastQ).includes(v))) ? [fastQ, peakShort].find((x) => fitsAny(x)) : undefined;
    if (pf) { out.splice(i + 1, 0, { id: 'payoff', t, slotS: slot, text: shownText(pf), say: speakable(pf), source: pf }); guard++; continue; }
    if (tw) { out.splice(i + 1, 0, { id: 'twist', t, slotS: slot, text: shownText(tw), say: speakable(tw), source: tw }); guard++; continue; }
    const pre = peak === undefined || t < peak;
    const text = beats().sort((p, q) => (pre ? Number(setupL.includes(q)) - Number(setupL.includes(p)) : 0) || speakS(q) - speakS(p)).find((x) => fits(x)
      && !(qtyOf(x).length > 0 && qtyOf(x).every((v) => out.some((o, j) => !movable(o, j) && qtyOf(o.text).includes(v)))))
      // v22: else a callback to a number the hook card gave (its fact said in full: "Water in it: 250 ml."), when
      // nothing has said that number for RECALL_S and no other fact of this food is left
      ?? [...recall, ...facts].filter((x) => recalled < 2 && !out.some((o) => repeats(x, o.text) || (o.id === 'beat' && o.t > t - 2 * RECALL_S + 10 && qtyOf(o.text).some((v) => qtyOf(x).includes(v)))) && qtyOf(x).length > 0 && !qtyOf(x).some((v) => heroSaid.has(v)) && !out.some((o) => o.id === 'setup' && saidAlready(x, o.text)) && !out.some((o) => o.t > t - (t > outro - 10 ? RECALL_S / 2 : RECALL_S) && qtyOf(o.text).some((v) => qtyOf(x).includes(v)))).sort((p, q) => speakS(q) - speakS(p)).find(fits);
    // v23d: else a number-free line of how the body handles it (no number twice, no silence)
    const ex = !text && !cmp && n.arc?.extra ? n.arc.extra.find((x) => fits(x) && !out.some((o) => o.text === x || repeats(x, o.text))) : undefined;
    if (ex) { out.splice(i + 1, 0, { id: 'beat', t, slotS: slot, text: shownText(ex), say: speakable(ex), source: '' }); guard++; continue; }
    // v23: a late pause no fact can fill gets the arc's number-free closer ("Remember that at bedtime."), when the close
    // itself says the end card's number
    const close = !text && !cmp && n.arc && t > outro - 12 && t < outro ? n.arc.answer.find((x) => !/accounted for/.test(x) && fitsAny(x) && wordsOf(x) <= SLOT_WORDS.day && !out.some((o) => o.id === 'day' || o.text === x || repeats(x, o.text) || (Math.abs(o.t - t) < 12 && [...stems(x)].some((w) => stems(o.text).has(w))))) : undefined;
    if (close) { out.splice(i + 1, 0, { id: 'day', t, slotS: slot, text: shownText(close), say: speakable(close), source: '' }); guard++; continue; }
    // (phase P2: before the reveal of a guess, the voice asks for the viewer's pick, no number)
    const gq = !text && !cmp && n.plan.spine?.guess && t < n.plan.spine.revealT && t > n.plan.spine.revealT - 9 ? ['Your pick: A, B or C?', 'A, B or C? Lock it in.'].find((x) => !out.some((o) => o.text === x) && fitsAny(x)) : undefined;
    if (gq) { out.splice(i + 1, 0, { id: 'seg', t, slotS: slot, text: shownText(gq), say: speakable(gq), source: '' }); guard++; continue; }
    // (phase P2: else what the last card of the spine read before this pause means, when the voice has not said it)
    const swl = !text && !cmp && n.plan.spine ? out.filter((o) => o.t < t && !!o.card && !!n.plan.spine!.lines[o.card]?.soWhat).pop() : undefined, sw = swl ? n.plan.spine!.lines[swl.card!].soWhat! : '';
    if (sw && !out.some((o) => o.text === sw) && fits(sw)) { out.splice(i + 1, 0, { id: 'seg', t, slotS: slot, text: shownText(sw), say: speakable(sw), source: '' }); guard++; continue; }
    // (phase 4i, full tier: green salad Reels left 3.4 s silent: its twist, "Burning it off takes about 2 minutes of
    // brisk walking.", fit no pause and every other fact was said; the twist's own number said short, "Just walking 2
    // minutes burns it.", fills a pause nothing else can, once, as the twist)
    // (a word it would say a third time is said another way in the line before, when that line has such a wording:
    // "absorbs it within minutes" → "absorbs it quickly")
    const twNew = (x: string) => !out.some((o) => qtyOf(o.text).some((v) => qtyOf(x).includes(v)));
    const twShort = !text && !cmp && twistL.length && !out.some((o) => o.id === 'twist') && peak !== undefined && t > peak + IMPACT_POST_S && t < outro - 1
      ? twistFacts.find((x) => twNew(x) && (fits(x) || revary(x, t, () => fits(x)))) : undefined;
    if (twShort) { out.splice(i + 1, 0, { id: 'twist', t, slotS: slot, text: shownText(twShort), say: speakable(twShort), source: twShort }); guard++; continue; }
    // (phase P4, full tier: red vs white wine, long, left 3.1 s silent after "Were you right?": every fact left was 0.15 s
    // too long for the pause; a pause that would stay silent over 3 s takes one after the least breath, GAP_S, and in a
    // comparison a side's fact may name its side short, "Right: 15 g of alcohol, total.", as the side facts do)
    if (!text && nx - e > 2.9) {
      const t2 = e + GAP_S + 0.01, slot2 = Math.min(clearSlot(t2, nx - GAP_S), nx - GAP_S - t2);
      const sideShort = (x: string) => (cmp ? names.map((nm, k) => (nm && x.startsWith(`${nm}: `) ? `${k ? 'Right' : 'Left'}: ${x.slice(nm.length + 2)}` : '')).filter(Boolean) : []);
      // (phase P4 close-out: or a side's number-free line, when no card shows a fact's number then)
      const free2 = new Set(extras.flatMap((x) => [x, ...sideShort(x)]));
      const x2 = slot2 > 0.5 ? beats().flatMap((x) => [x, ...sideShort(x)]).find((x) => (qtyOf(x).length > 0 || free2.has(x)) && speakS(x) <= slot2 && shownAt(x, t2) && fresh(out, x, t2, nameWords) && !(t2 < revealOf(x)) && !prevBeat.includes(shownText(x))
        && !(!cmp && saysAgain(x, out)) && !(/\bdriv/i.test(x) && out.some((o) => /\bdriv/i.test(o.text))) && !out.some((o) => o.id !== 'hook' && repeats(x, o.text)) && wordsOf(x) <= SLOT_WORDS.beat
        && !(qtyOf(x).length > 0 && qtyOf(x).every((v) => out.some((o) => qtyOf(o.text).includes(v))))) : undefined;
      if (x2) { out.splice(i + 1, 0, { id: 'beat', t: t2, slotS: slot2, text: shownText(x2), say: speakable(x2), source: x2 }); guard++; continue; }
    }
    if (!text) continue;
    if (!beats().includes(text) || out.some((o) => o.t < t && qtyOf(o.text).some((v) => qtyOf(text).includes(v)))) recalled++;
    const nums = qtyOf(text);
    for (let j = out.length - 1; j > i; j--) if (movable(out[j], j) && ((nums.length && qtyOf(out[j].text).some((v) => nums.includes(v))) || out[j].text === shownText(text))) out.splice(j, 1);
    out.splice(i + 1, 0, { id: 'beat', t, slotS: slot, text: shownText(text), say: speakable(text), source: text }); guard++;
  }
  // v22: a comparison says a data fact for EACH side (its own, a "Left:"/"Right:" one, or a contrast naming both): a
  // side without one gets it in a pause it fits, else in place of a fact of the other side (that side keeps one)
  if (cmp && names[0] && names[1]) {
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const sideRe = (k: number) => new RegExp(`(^${k ? 'Right' : 'Left'}:)|\\b${esc(names[k])}\\b`, 'i');
    // (phase P4 close-out: a fact with its number, not a side's number-free line)
    const factLine = (l: NarrLine) => l.id !== 'hook' && facts.some((f) => f === l.text || shownText(f) === l.text || variants(f).includes(l.text));
    const has = (k: number) => out.some((l) => factLine(l) && sideRe(k).test(l.text));
    for (const k of [0, 1]) {
      if (has(k)) continue;
      const pool = facts.filter((f) => sideRe(k).test(f) && !out.some((o) => o.text === shownText(f))).sort((p, q) => speakS(p) - speakS(q));
      let done = false;
      for (let i = 0; i < out.length && !done; i++) {
        const e = out[i].t + speakS(out[i].text), nx = Math.min(out[i + 1]?.t ?? outro, outro), t = e + GAP_S + 0.05;
        if (e >= outro - 0.5 || hushed(t, nx)) continue;
        const slot = Math.min(clearSlot(t, nx - GAP_S), nx - GAP_S - t);
        const x = pool.find((f) => shownAt(f, t) && speakS(f) <= slot && wordsOf(f) <= SLOT_WORDS.beat && !(t < revealOf(f)) && fresh(out, f, t, nameWords) && !(qtyOf(f).length > 0 && qtyOf(f).every((v) => out.some((o) => qtyOf(o.text).includes(v)))));
        if (x) { out.splice(i + 1, 0, { id: 'beat', t, slotS: slot, text: shownText(x), say: speakable(x), source: x }); done = true; }
      }
      // (else: in place of a number-free closing line, "Now you know.", after the answer: a contrast fits best)
      const fb = out.find((l) => l.id === 'answer' && (ANSWER_FALLBACK.compare as readonly string[]).includes(l.text));
      // (the line said next in time, wherever it sits in the list: the end frame's lines are added late)
      const fbNx = fb ? out.filter((o) => o !== fb && o.t > fb.t).sort((p, q) => p.t - q.t)[0] : undefined;
      const fbRoom = fb ? (fbNx ? (fbNx.id === 'loop' ? end - TAIL_S - speakS(fbNx.text) - 0.1 : fbNx.t) : end - TAIL_S) - GAP_S - fb.t : 0;
      if (!done && fb) { const x = [...pool].sort((p, q) => Number(names.every((nm) => q.includes(nm) || q.toLowerCase().includes(nm.toLowerCase()))) - Number(names.every((nm) => p.toLowerCase().includes(nm.toLowerCase())))).find((y) => speakS(y) <= fbRoom && shownAt(y, fb.t) && fresh(out.filter((o) => o !== fb), y, fb.t, nameWords)); if (x) { Object.assign(fb, { text: shownText(x), say: speakable(x), source: x, slotS: Math.max(fb.slotS ?? 0, fbRoom) }); done = true; } }
      // (else: a beat of the other side, when that side has another fact line)
      const other = out.filter((l) => l.id === 'beat' && factLine(l) && sideRe(1 - k).test(l.text) && !sideRe(k).test(l.text));
      if (!done && other.length > 1) for (const l of other) {
        const x = pool.find((f) => shownAt(f, l.t) && speakS(f) <= l.slotS && wordsOf(f) <= SLOT_WORDS.beat && !(l.t < revealOf(f)) && fresh(out.filter((o) => o !== l), f, l.t, nameWords));
        if (x) { Object.assign(l, { text: shownText(x), say: speakable(x), source: x }); break; }
      }
    }
  }
  // v22: a silence no fact can fill is split: the line before it moves later (a card only while it is still on screen,
  // never into the hush before an impact), so two short pauses replace one long one
  for (let pass = 0; pass < 2; pass++) for (let i = 1; i < out.length; i++) {
    const l = out[i];
    // (phase P4 close-out: and a spine's "so what", which says no number: the facts that once filled such a pause now
    // wait for a card that shows their number)
    if (l.id !== 'card' && l.id !== 'beat' && l.id !== 'tease' && !(l.id === 'seg' && !numsIn(l.text).length)) continue;
    // (phase 4i, full tier: dates vs walnuts Reels, 3.2 s silent: a pause is measured as a voice at its fastest says the
    // line before it, VOICE_MAX_WPS, not at WPS: a long line said faster leaves a longer pause after it)
    const d = speakS(l.text), before = l.t - (out[i - 1].t + speakS(out[i - 1].text)) + fastSlack(out[i - 1].text), nxT = Math.min(out[i + 1]?.t ?? outro, outro), after = nxT - l.t - d + fastSlack(l.text);
    if (after <= 2.6 || after - before < 0.6 || before >= 2.3 || l.t + d > outro) continue;
    const sp = l.card ? spans.find((x) => (x.a === l.card || x.b === l.card || l.card!.split('|').every((c) => c === x.a || c === x.b)) && x.t0 <= l.t + 0.05 && x.t1 >= l.t) : undefined;
    if (l.card && !sp) continue;
    // (phase P4 close-out: no later than it can still end, at the slowest voice, while what it says is on screen)
    const till = sp ? sp.t1 : numsIn(l.text).length && POOLED.has(l.id) ? shownEnd(l.text, l.t) : Infinity;
    let shift = Math.min((after - before) / 2, 2.4 - before, till - needS(l.text) - 1 / FPS - l.t);
    while (shift > 0.05 && clearSlot(l.t + shift, nxT - GAP_S) < d) shift -= 0.1;
    if (shift <= 0.05) continue;
    const t0 = l.t, s0 = l.slotS;
    l.t += shift; l.slotS = clearSlot(l.t, nxT - GAP_S);
    // (a "so what" moved only when no word comes a third time in 15 s for it)
    if (l.id === 'seg' && out.some((o, j) => Math.abs(o.t - l.t) < VARIETY_S && overused(out, j, nameWords).length)) { l.t = t0; l.slotS = s0; }
  }
  // v22: the hook may start a little later (at most 0.8 s) when a long pause follows it, and the 24 h line a little
  // earlier (it leads into the lights coming on) when a long pause comes before it
  {
    const h = out[0], nx = out[1];
    if (h?.id === 'hook' && nx) {
      const d = speakS(h.text), after = Math.min(nx.t, outro) - h.t - d;
      let sh = Math.min(0.8, (after - h.t) / 2);
      while (sh > 0.05 && clearSlot(h.t + sh, nx.t - GAP_S) < d) sh -= 0.1;
      if (after > 2.2 && sh > 0.05) {
        const t0 = h.t, s0 = h.slotS; h.t += sh; h.slotS = clearSlot(h.t, nx.t - GAP_S);
        // (not when that brings a word said a third time into one 15 s window)
        if (out.some((o, j) => o.t < h.t + VARIETY_S && overused(out, j, nameWords).length)) { h.t = t0; h.slotS = s0; }
      }
    }
    const k = out.findIndex((o) => o.id === 'day');
    if (k > 0) {
      const l = out[k], pe = out[k - 1].t + speakS(out[k - 1].text), sh = Math.min(0.8, l.t - pe - 2.2);
      if (sh > 0.05 && !hushed(l.t - sh, l.t)) { l.t -= sh; l.slotS += sh; }
    }
  }
  // v22: a fact that the moves above brought into a window where a word is said a third time is said as another fact
  for (let j = 0; j < out.length; j++) {
    const l = out[j];
    if (l.id !== 'beat' || !overused(out, j, nameWords).length && !out.some((o, q) => q > j && o.t < l.t + VARIETY_S && overused(out, q, nameWords).length)) continue;
    // (first: a card line nearby said another way, "Insulin brings it back down.", the card still read)
    const over = new Set([...overused(out, j, nameWords), ...out.flatMap((o, q) => (q > j && o.t < l.t + VARIETY_S ? overused(out, q, nameWords) : []))]);
    for (const o of out) if (o !== l && o.id === 'card' && Math.abs(o.t - l.t) < VARIETY_S && [...stems(o.text)].some((w) => over.has(w))) {
      const v = variants(o.text).slice(1).find((y) => speakS(y) <= o.slotS && flows(o, y) && unrepeated(o, y) && ![...stems(y)].some((w) => over.has(w)));
      if (v) { Object.assign(o, { text: shownText(v), say: speakable(v) }); break; }
    }
    if (!overused(out, j, nameWords).length && !out.some((o, q) => q > j && o.t < l.t + VARIETY_S && overused(out, q, nameWords).length)) continue;
    // (phase P2: else the fact itself said another way, its numbers kept: "19 g of it, the slowest part.")
    { const vb = variants(l.text).slice(1).find((y) => speakS(y) <= l.slotS && unrepeated(l, y) && ![...stems(y)].some((w) => over.has(w))); if (vb) { Object.assign(l, { text: shownText(vb), say: speakable(vb) }); if (!overused(out, j, nameWords).length && !out.some((o, q) => q > j && o.t < l.t + VARIETY_S && overused(out, q, nameWords).length)) continue; } }
    const rest = out.filter((o) => o !== l);
    const once = (y: string) => !(/driv/i.test(y) && rest.some((o) => /driv/i.test(o.text)));
    const x = beats().find((y) => once(y) && shownAt(y, l.t) && !(!cmp && saysAgain(y, rest)) && speakS(y) <= l.slotS && fresh(rest, y, l.t, nameWords) && !rest.some((o) => o.text === shownText(y)) && !(l.t < revealOf(y))
      && !(qtyOf(y).length > 0 && qtyOf(y).every((v) => rest.some((o) => qtyOf(o.text).includes(v)))))
      ?? [...recall, ...facts].find((y) => once(y) && shownAt(y, l.t) && !(!cmp && saysAgain(y, rest)) && qtyOf(y).length > 0 && speakS(y) <= l.slotS && fresh(rest, y, l.t, nameWords) && !rest.some((o) => o.text === shownText(y) || repeats(y, o.text)) && !(l.t < revealOf(y))
        && !rest.some((o) => Math.abs(o.t - l.t) < RECALL_S / 2 && qtyOf(o.text).some((v) => qtyOf(y).includes(v))));
    if (x) Object.assign(l, { text: shownText(x), say: speakable(x), source: x });
  }
  // (phase 4l: a card line that says a word a third time in VARIETY_S is said another way when one wording leaves it,
  // "Blood sugar peaks now." for "Blood sugar peaks 30 min in.": the card still reads its minute)
  for (let j = 0; j < out.length; j++) {
    const o = out[j], over = o.id === 'card' || !!o.card || o.id === 'setup' || o.id === 'climax' ? [...new Set(out.flatMap((x, q) => (q >= j && x.t < o.t + VARIETY_S ? overused(out, q, nameWords) : [])))] : [];
    if (!over.length) continue;
    // (never one that drops a time a "how fast" hook asks for)
    const keepQty = FAST_Q.test(`${n.hook?.line1 ?? ''} ${n.hook?.line2 ?? ''}`);
    const v = variants(o.text).slice(1).find((y) => speakS(y) <= o.slotS && flows(o, y) && unrepeated(o, y) && ![...stems(y)].some((w) => over.includes(w)) && !(keepQty && qtyOf(y).length < qtyOf(o.text).length));
    if (v) Object.assign(o, { text: shownText(v), say: speakable(v) });
  }
  // (v23: no close placed: the loop's place goes to it, the shortest number-free close that fits)
  // (else the last line after the peak gives way to it: every video has an end line)
  const last = out[out.length - 1];
  if (!out.some((o) => o.id === 'answer') && last && last.id !== 'loop' && last.id !== 'hook' && last.id !== 'climax' && last.id !== 'payoff' && !(last.id === 'card' && last.card) && !cmp && n.arc && last.t > outro - 8) Object.assign(last, { id: 'loop' });
  if (!out.some((o) => o.id === 'answer') && out[out.length - 1]?.id === 'loop' && !cmp && n.arc) {
    const l = out[out.length - 1], room = end - TAIL_S - l.t;
    const xs = [...n.arc.answer, n.solid ? 'Every bite, accounted for.' : 'Every sip, accounted for.'].filter((y) => !out.some((o) => o.text === y)).sort((p, q) => speakS(p) - speakS(q)).filter((y) => speakS(y) <= room);
    // (phase 4f: the close is one that says no word a third time in its 15 s, when one fits)
    const rest = out.filter((o) => o !== l), x = xs.find((y) => fresh(rest, y, l.t, nameWords)) ?? xs[0];
    if (x) Object.assign(l, { id: 'answer', text: shownText(x), say: speakable(x), source: '', slotS: room });
  }
  // phase 4f (full tier: "Every bite, accounted for." after "for hours" twice, "Sugar: up 12–26 %." after two sugar
  // lines, the fills above having brought them into its 15 s): a close that says a word a third time has a line before
  // it said another way ("Your blood sugar climbs to its peak." → "It climbs to its peak.", the card still read), else
  // the close another way, one that keeps its number when it said one
  if (!cmp) {
    // (phase P2b: the close, the last answer line: a v5 reveal says "The answer is B." as an answer line before it)
    const k = out.map((o) => o.id).lastIndexOf('answer'), l = out[k];
    // (phase P2b, full tier: measured over a second more than VARIETY_S: the lines after it may still move a little
    // earlier, the loop line's and the end frame's)
    const overAt = () => [...new Set(out.flatMap((o, q) => (q >= k && o.t < l.t + VARIETY_S ? overused(out.map((x, j) => (j === q ? x : { ...x, t: x.t + (x.t < o.t ? 1 : 0) })), q, nameWords) : [])))];
    let over = l ? overAt() : [];
    if (over.length) {
      for (const o of out) if (o !== l && o.id !== 'hook' && o.t < l.t && l.t - o.t < VARIETY_S && [...stems(o.text)].some((w) => over.includes(w))) {
        const v = variants(o.text).slice(1).find((y) => speakS(y) <= o.slotS && flows(o, y) && unrepeated(o, y) && ![...stems(y)].some((w) => over.includes(w)));
        if (v) { Object.assign(o, { text: shownText(v), say: speakable(v) }); over = overAt(); if (!over.length) break; }
      }
      const nums = qtyOf(l.text);
      const alt = over.length ? [...variants(l.text).slice(1), ...(nums.length ? [] : [...(n.arc?.answer ?? []), ...CLOSE_ALT[n.solid ? 'bite' : 'sip']])]
        .find((y) => y !== l.text && speakS(y) <= l.slotS && ![...stems(y)].some((w) => over.includes(w)) && qtyOf(y).join() === nums.join()) : undefined;
      if (alt) Object.assign(l, { text: shownText(alt), say: speakable(alt) });
    }
  }
  // the loop line ends on the last frame (it hands over to frame 0)
  // (phase P2b: the end frame's own lines may come after the loop line's first place: it still ends the video)
  const loop = out.find((o) => o.id === 'loop') ?? out[out.length - 1];
  if (loop?.id === 'loop') { const t = Math.max(loop.t, end - TAIL_S - speakS(loop.text) - 0.1); loop.slotS -= t - loop.t; loop.t = t; out.sort((p, q) => p.t - q.t); }
  // (an end-frame line that the loop line now runs into is said shorter, its first axis, else not at all)
  for (let i = out.length - 2; i >= 0; i--) {
    const l = out[i], nx = out[i + 1];
    if (l.id !== 'seg' || l.t < outro || l.t + speakS(l.text) <= nx.t - GAP_S + 1e-6) continue;
    const short = /^[^.]+\./.exec(l.text)?.[0];
    if (short && short !== l.text && l.t + speakS(short) <= nx.t - GAP_S) Object.assign(l, { text: shownText(short), say: speakable(short) });
    else if (nx.t - GAP_S - speakS(l.text) >= outro) l.t = nx.t - GAP_S - speakS(l.text);
    else out.splice(i, 1);
  }
  // (v23b: the close before it moves later when that leaves a long pause before the loop line: two short pauses instead)
  if (loop?.id === 'loop' && out.length >= 3) {
    const pv = out[out.length - 2], pp = out[out.length - 3];
    const after = loop.t - pv.t - speakS(pv.text), before = pv.t - pp.t - speakS(pp.text);
    const sh = Math.min((after - before) / 2, after - GAP_S - 0.05);
    if (after > 2.2 && sh > 0.05 && (pv.id === 'answer' || pv.id === 'day' || (pv.id === 'seg' && pv.t >= outro))) { pv.t += sh; pv.slotS = loop.t - GAP_S - pv.t; }
  }
  // (phase P2: a close that is no reveal's answer comes a little earlier when a long pause stands before it)
  if (!cmp) { const k = out.findIndex((o) => o.id === 'answer' && !/^(?:The answer|It's [A-C]\.)/.test(o.text)); if (k > 0) { const l = out[k], pe = out[k - 1].t + speakS(out[k - 1].text), gap = l.t - pe; const after = (out[k + 1]?.t ?? outro) - l.t - speakS(l.text); if (gap > 2.0 && gap > after && !/\d/.test(l.text) && !hushed(pe, l.t)) { const a0 = Math.max(0, after), sh0 = Math.max((gap - a0) / 2, gap - 2.0), sh = a0 + sh0 <= 2.4 ? sh0 : (gap - a0) / 2; l.t -= sh; l.slotS += sh; } } }
  // (phase P2b: an end frame's own words, read over it, wait for the line before them to be said: later when they still
  // fit before the next, else left unsaid, the frame shows them)
  for (let i = 0; i + 1 < out.length; i++) {
    const nx = out[i + 1], e = out[i].t + speakS(out[i].text) + GAP_S;
    if (nx.id !== 'seg' || nx.t < outro || e <= nx.t) continue;
    if (e + speakS(nx.text) <= Math.min(out[i + 2]?.t ?? end - TAIL_S, end - TAIL_S) - GAP_S) nx.t = e;
    // (the drive warning stays: an invitation to pause after it gives way first)
    else if (out[i + 2]?.id === 'seg' && /^(?:Pause here|Save it)/.test(out[i + 2].text)) { out.splice(i + 2, 1); i--; }
    else { out.splice(i + 1, 1); i--; }
  }
  for (let i = 0; i < out.length; i++) { const nx = out[i + 1]; if (nx) out[i].slotS = Math.min(out[i].slotS, nx.t - GAP_S - out[i].t); }
  // (phase P4 close-out: until when what each line says stays on screen, its card while it reads it, else the cards that
  // show its numbers; the real clip must end by then, voice-tts makeVoice / placeClips; a line moved past it is left out)
  for (let i = out.length - 1; i >= 0; i--) {
    const l = out[i], till = l.card ? cardEnd(l.card, l.t, l.side) : POOLED.has(l.id) && numsIn(l.text).length ? shownEnd(l.text, l.t) : undefined;
    if (till === undefined) continue;
    if (l.t + speakS(l.text) + 1 / FPS > till) { out.splice(i, 1); continue; }
    l.shownTill = till;
  }
  return out;
}

/** v22: both names of a comparison are said by EARLY_NAMES_S (the hook line: each name's words before then, at WPS). */
export const EARLY_NAMES_S = 4;
export function bothNamesEarly(l: Pick<NarrLine, 't' | 'text'>, names: readonly string[]): boolean {
  const k = Math.max(1, Math.floor((EARLY_NAMES_S - l.t) * WPS));
  const head = new Set(stemList(l.text.split(/\s+/).slice(0, k).join(' ')));
  return names.every((nm) => stemList(nm).some((s) => head.has(s)));
}
export type NarrIssue = { cls: string; text: string };
const BRITISH = /\b(colour|favourite|flavour|litre|metre|centre|programme|whilst|mum|fibre|grey|analyse|realise|organise|optimise|behaviour|haemo)\b/i;
const POSITIVE_ALCOHOL = /\b(fun|enjoy|relax|cheers|treat yourself|reward|good for you|healthy|celebrate|party|buzz|worth it)\b/i;
/** Lints a script (pure; text-audit and the sweep test run it). `onScreen`: text visible at a time t (seconds). */
export function lintNarration(lines: NarrLine[], n: NarrIn): NarrIssue[] {
  const out: NarrIssue[] = [], bad = (cls: string, text: string) => out.push({ cls, text });
  const { cues, seconds } = n.plan;
  const impacts = cues.filter((c) => c.kind === 'peak' || c.kind === 'verdict').map((c) => c.t);
  const outro = cues.find((c) => c.kind === 'outro')?.t ?? seconds;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], d = speakS(l.text), e = l.t + d;
    if (l.t < HOOK_QUIET_S) bad('voice during the hook frame', l.text);
    if (d > l.slotS + 1e-6) bad('narration too long for its slot', `${l.text} (${d.toFixed(2)} s > ${l.slotS.toFixed(2)} s)`);
    if (e > seconds - TAIL_S + 1e-6) bad('narration over the end', l.text);
    if (impacts.some((p) => l.t < p + IMPACT_POST_S - 1e-6 && e > p - IMPACT_PRE_S + 1e-6)) bad('narration over an impact', `${l.text} @${l.t.toFixed(2)}`);
    if (lines[i + 1] && e > lines[i + 1].t + 1e-6) bad('narration overlap', l.text);
    // numbers: each one said is on screen (the line's source) and the speech text keeps them all
    const said = numbersOf(l.text), src = new Set(numbersOf(l.source));
    if (said.some((x) => !src.has(x))) bad('spoken number not on screen', `${l.text} | ${l.source}`);
    if (numbersOf(l.say).join() !== said.join()) bad('speech text changed a number', `${l.text} → ${l.say}`);
    if (said.length && l.id === 'answer' && l.t < outro) bad('spoken number before its card', l.text);
    if (BRITISH.test(l.text)) bad('not American English', l.text);
    if (n.alcohol && POSITIVE_ALCOHOL.test(l.text)) bad('alcohol framed positively', l.text);
    if (/guess/i.test(l.text) && n.kind === 'compare' && !n.guess) bad('narration contradicts the video', `${l.text} (no guess game)`);
    if (l.id === 'climax' && n.kind === 'single' && !l.card) {
      const k = climaxKind(n), want = { sugar: /sugar/i, caffeine: /caffeine/i, alcohol: /alcohol/i, fat: /fat/i, other: /moment|big/i }[k as 'sugar'] ?? /./;
      if (!want.test(l.text)) bad('narration contradicts the video', `${l.text} (climax: ${k})`);
    }
    if (/\b(sugar)\b/i.test(l.text) && n.hero && !/sugar/i.test(`${n.hero.big} ${n.hero.small}`) && l.id === 'climax' && !l.card) bad('narration contradicts the video', l.text);
    if (/undefined|NaN|\bnull\b|\$\{/.test(l.say)) bad('broken', l.say);
    // v23: every line earns its place (no line that only restates the state); time phrases from the first sip, not the clock
    if (restates(l.text)) bad('restates without new info', l.text);
    if (l.id !== 'hook' && CLOCK.test(l.text)) bad('clock time in narration', l.text);
    // (a card that answers the hook's own question, "Is it still in you at bedtime?", has its time in that question)
    const qAnch = ANCHOR.test(`${n.hook?.line1 ?? ''} ${n.hook?.line2 ?? ''}`.split(/(?<=[.?!])\s+/).filter((x) => x.includes('?')).join(' '));
    if (l.id !== 'hook' && unanchored(l.text) && !(qAnch && l.card)) bad('state without time anchor', l.text);
    // v23c: a crash or a dip is said only when the model's glucose curve dips below where it started
    if (n.kind === 'single' && n.arc && /\b(?:crash|dips?)\b/i.test(l.text) && !n.arc.dip) bad('crash not in the model', l.text);
    // v19: length per slot, and the grammar of a spoken line (a capital, an end mark, a question that is one)
    if (wordsOf(l.text) > SLOT_WORDS[l.id]) bad('narration line too long for its kind', `${l.id}: ${l.text}`);
    if (!/^[A-Z0-9]/.test(l.text) || !/[.?!]$/.test(l.text)) bad('narration grammar', l.text);
    const q = l.text.split(/(?<=[.?!:])\s+/).find((x) => x.includes('?'));
    if (q && l.id !== 'hook' && !/^(Where|What|When|How|Which|Who|Why|Ever|Did|Does|Do|Is|Are|Can|Will|Were|Has|Have|On|So|Called|And|The|A|Your|Same|Side|Spot|One|Two|See)\b/i.test(q)) bad('narration grammar', `odd question: ${l.text}`);
    if (/\s{2,}|\s[,.?!:]|\.\.|\?\.|[,:]$/.test(l.text)) bad('narration grammar', l.text);
    if (/\b(\w+)\s+\1\b/i.test(l.text)) bad('narration grammar', `repeated word: ${l.text}`);
    // v22: a filler is this food's own fact (video-facts), never a generic line
    // (a comparison's fact may name its side short, "Right: 15 g of alcohol, total." for "White wine: …": the same fact)
    const sideFull = (x: string) => (n.kind === 'compare' && n.names?.[0] && n.names?.[1] ? x.replace(/^Left: /, `${n.names[0]}: `).replace(/^Right: /, `${n.names[1]}: `) : x);
    if (l.id === 'beat' && ![...(n.facts ?? []), ...(n.lateFacts ?? []), ...(n.arc?.setup ?? []), ...(n.arc?.extra ?? []), ...(n.extras ?? [])].some((f) => [f, ...variants(f)].map(shownText).some((y) => y === l.text || y === sideFull(l.text)))) bad('generic filler', l.text);
    // v22: a comparison says both names within its first ~4 s (the hook: both in its first words)
    if (l.id === 'hook' && n.kind === 'compare' && n.names && n.names.every(Boolean) && !bothNamesEarly(l, n.names)) bad('comparison names not said early', `${l.text} (${n.names.join(' / ')})`);
    // v20: a line that reads a card says that card word for word (its caption takes the card's place: one text)
    if (l.card && !l.card.split('|').every((c) => variants(c).some((v) => l.text.toLowerCase().includes(shownText(v).slice(1).toLowerCase())))) bad('narration differs from its card', `${l.text} | ${l.card}`);
  }
  // v23d: no number is said twice in one video (a fact once; the hook's number is not read again from a card)
  if (n.kind === 'single') { const seen = new Map<string, string>();
    for (const l of lines) for (const q of new Set(qtyOf(l.text))) { if (seen.has(q)) bad('number said twice', `${q}: ${seen.get(q)} | ${l.text}`); else seen.set(q, l.text); } }
  // v23: the clearing time is said one way only (the hook's answer: "1–4 hours" twice, never "about 3 hours" as well)
  const clr = [...new Set(lines.filter((l) => l.id !== 'hook' && CLEAR_TIME.test(l.text)).map((l) => qtyOf(l.text).filter((x) => /\d$|hours|minutes/.test(x)).join(' ')))];
  if (clr.length > 1 && n.kind === 'single') bad('inconsistent time reference', clr.join(' | '));
  // v23b: a hook question is answered out loud: the moment that answers it is read (and, for "how fast", the model's time)
  if (n.kind === 'single' && /\?/.test(`${n.hook?.line1 ?? ''} ${n.hook?.line2 ?? ''}`)) {
    const pt = (n.hook?.payoff ?? n.hook?.extra?.title ?? '').toLowerCase(), sp = n.plan.frames ? cardSpans(n.plan.frames).filter((x) => x.title.toLowerCase() === pt && /[.?!]$/.test(x.a) && !restates(x.a) && !CLOCK.test(x.a)) : [];
    const said = (c: string) => lines.some((l) => l.id !== 'hook' && l.text.toLowerCase().includes(c.slice(1).replace(/\.$/, '').toLowerCase()));
    // (phase P2: or the guess's reveal says the answer out loud)
    if (pt && sp.length && !sp.some((x) => said(x.a) || lines.some((l) => l.card === x.a)) && !lines.some((l) => l.id === 'payoff' || (l.id === 'answer' && !!n.plan.spine?.guess) || (!!n.arc?.fast && FAST_Q.test(`${n.hook?.line1} ${n.hook?.line2}`) && /peak|after the first/i.test(l.text) && qtyOf(l.text).some((v) => qtyOf(n.arc!.fast!).includes(v))))) bad('hook question never answered', `${n.hook?.line1} ${n.hook?.line2} | ${sp.map((x) => x.a).join(' / ')}`);
    // (the model's peak time said anywhere counts: "Peak sugar: about 60 minutes in.", "… About 25 minutes after the first sip.")
    const pkN = qtyOf(n.arc?.fast ?? '');
    const timed = (l: NarrLine) => l.id === 'payoff' || (/peak|after the first/i.test(l.text) && qtyOf(l.text).some((v) => pkN.includes(v)));
    if (FAST_Q.test(`${n.hook?.line1} ${n.hook?.line2}`) && n.arc?.fast && !lines.some(timed)) bad('hook question never answered', `${n.hook?.line1} ${n.hook?.line2} (no time said)`);
  }
  return out;
}

/** How much a spoken clip may run over its planned slot (s); a longer clip is said a little faster, else left out. */
export const OVERRUN_S = 0.15;
export interface PlacedClip { line: NarrLine; t: number; dur: number }
/** Puts the spoken clips on the timeline (real durations from the speech engine, or mocked by word count in tests):
 *  a clip that does not fit its slot is left out; none runs into the next one or past the end. */
export function placeClips(lines: NarrLine[], durs: (number | null)[], seconds: number): PlacedClip[] {
  const out: PlacedClip[] = [];
  lines.forEach((line, i) => {
    const dur = durs[i];
    // (phase P4 close-out: nor one that would still be speaking after what it says has left the screen, maxClipS; a clip
    // sped up to just fit its room may come out a rounding error longer: "Its 37 g of carbs …" was left out for 1e-16 s)
    if (dur === null || dur === undefined || !(dur > 0) || dur > maxClipS(line) + 1e-6) return;
    if (line.t + dur > seconds - TAIL_S) return;
    const nx = lines[i + 1];
    if (nx && line.t + dur > nx.t - 0.1) return;
    out.push({ line, t: line.t, dur });
  });
  return out;
}
