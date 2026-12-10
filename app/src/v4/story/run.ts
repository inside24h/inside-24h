// Phase P5: one model run + Food Story per (parts, profile, pace) on screen, shared by the Story card, the event pins,
// You Draw It and the explorables (each is its own lazy chunk; this module is the small piece they share), so the
// model runs once, not once per panel. Keyed by identity: the app hands the same arrays and objects until they change.
import { analyze, type Analysis } from '../analyze';
import type { Part } from '../food/parse';
import type { Profile } from '../../science/profile';
import { storyOf } from './foodStory';
import type { FoodStory } from './types';

let last: { parts: Part[]; profile: Profile; overMin: number; x: Analysis; s?: FoodStory } | null = null;
const hit = (parts: Part[], profile: Profile, overMin: number) => !!last && last.parts === parts && last.profile === profile && last.overMin === overMin;
/** The model run (cheap to ask twice). */
export function analysisFor(parts: Part[], profile: Profile, overMin = 0): Analysis {
  if (hit(parts, profile, overMin)) return last!.x;
  last = { parts, profile, overMin, x: analyze(parts, profile, overMin) };
  return last.x;
}
/** The run and its story (the story checks a swap: a few more runs, once). */
export function runFor(parts: Part[], profile: Profile, overMin = 0): { x: Analysis; s: FoodStory } {
  const x = analysisFor(parts, profile, overMin);
  if (!last!.s) last!.s = storyOf(x, parts, profile);
  return { x, s: last!.s };
}
/** Already computed? (a panel then shows it at once instead of waiting for an idle moment) */
export const cachedRun = (parts: Part[], profile: Profile, overMin = 0) => (hit(parts, profile, overMin) && last!.s ? { x: last!.x, s: last!.s } : null);

