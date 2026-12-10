// Phase P5 (roadmap 2026-11-24, R-B9#5): the best-time heatmap, 24 hourly cells: what this food or drink, had at that
// hour, leaves for your sleep. Sleep only, an estimate for you:
//   caffeine: mg left at your bedtime and the extra minutes to fall asleep (the sleep answer's own scale, VS1–VS3);
//   alcohol:  when it is about zero against your bedtime (the sleep answer's 0.02 g/L), never anything about driving;
//   sugar:    NOT shown. There is no model of how the time of day changes the sugar curve, and the page says so.
// The model curves run from the first sip, so one run gives every hour; bestTime.test.ts checks each cell against a fresh
// analyze() run with that hour as Profile.drinkAtMin. Pure: no DOM, no Date.
import type { Analysis } from '../analyze';
import type { Profile } from '../../science/profile';
import { sleepAnchors } from '../../science/anchors';
import { caffeineLatencyMin, sleepConc, sleepRiskOf, type SleepRisk } from '../../science/daily';
import { alcoholClock, ANY_GL } from '../../science/alcoholClock';
import { bacAtBed } from './foodStory';
import type { Level } from './types';

export type BestKind = 'caffeine' | 'alcohol' | 'none';
export interface BestCell {
  hour: number; drinkAtMin: number;
  /** the hour falls in your sleep (bedtime → wake): nothing to estimate */ asleep: boolean;
  /** 0 = nothing for sleep expected … 3 = clearly there at bedtime */ tier: 0 | 1 | 2 | 3;
  /** short, for the cell's label and the table ("18 mg at bedtime", "about zero 2 h before bed") */ text: string;
  caffeineAtBedMg?: number; extraMin?: number; risk?: SleepRisk; bacAtBed?: number; clearBeforeBedMin?: number;
}
export interface BestTime { kind: BestKind; cells: BestCell[]; title: string; note: string; grade: Level; sources: string[] }

const hh = (m: number) => `${String(Math.floor((((m % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:00`;
/** Minutes from a clock minute to bedtime, and whether that minute falls inside your sleep (minutesToBed's own rule). */
export function bedFrom(drinkAtMin: number, p: Pick<Profile, 'bedtimeMin' | 'wakeMin'>): { toBed: number; asleep: boolean } {
  const toBed = ((p.bedtimeMin - drinkAtMin) % 1440 + 1440) % 1440;
  const sleepLen = (((p.wakeMin ?? 7 * 60) - p.bedtimeMin) % 1440 + 1440) % 1440;
  const asleep = toBed > 0 && toBed > 1440 - sleepLen;
  return { toBed: asleep ? 0 : toBed, asleep };
}
const span = (min: number) => (min < 90 ? `${Math.max(5, Math.round(min / 5) * 5)} min` : `${Math.round(min / 30) / 2} h`);

export const SUGAR_NOTE = 'No best time for blood sugar: we have no model of how the time of day changes a sugar curve, so we don’t show one.';
export const BEST_LABEL = 'Estimate for you · sleep only';

/** The heatmap of one model run (x = analyze(parts, p, overMin)); kind 'none' = not shown (the note says why). */
export function bestTimeOf(x: Analysis, p: Profile): BestTime {
  const alc = x.built.alcoholG ?? 0, sim = x.built.caffeine;
  const bed = `${String(Math.floor(p.bedtimeMin / 60)).padStart(2, '0')}:${String(p.bedtimeMin % 60).padStart(2, '0')}`;
  const cells: BestCell[] = [];
  if (alc > 1 && x.built.bac) {
    const bac = x.built.bac, gone = alcoholClock(bac).goneMin;
    for (let h = 0; h < 24; h++) {
      const t = h * 60, { toBed, asleep } = bedFrom(t, p);
      if (asleep) { cells.push({ hour: h, drinkAtMin: t, asleep, tier: 0, text: 'you’re asleep' }); continue; }
      const atBed = bacAtBed(bac, toBed), clear = toBed - gone;
      const tier: BestCell['tier'] = atBed > ANY_GL ? 3 : clear < 0 ? 2 : clear < 60 ? 1 : 0;
      const text = tier >= 2 ? 'still in your blood at bedtime' : `about zero ${span(clear)} before bed`;
      cells.push({ hour: h, drinkAtMin: t, asleep, tier, text, bacAtBed: Math.round(atBed * 1000) / 1000, clearBeforeBedMin: Math.round(clear) });
    }
    return { kind: 'alcohol', cells, title: `When the alcohol is about zero, against your ${bed} bedtime`, grade: 'C', sources: ['jones2010', 'jones2016', 'ebrahim2013'],
      note: 'Alcohol still in your blood at bedtime makes the second half of the night lighter. Livers differ by hours, so this is a rough guide for sleep only.' };
  }
  if (sim.doseMg >= 10) {
    const anchors = sleepAnchors();
    for (let h = 0; h < 24; h++) {
      const t = h * 60, { toBed, asleep } = bedFrom(t, p);
      if (asleep) { cells.push({ hour: h, drinkAtMin: t, asleep, tier: 0, text: 'you’re asleep' }); continue; }
      const mg = sim.body[Math.min(sim.minutes, toBed)], c = sleepConc(sim.conc, toBed), extra = caffeineLatencyMin(c, anchors), risk = sleepRiskOf(extra, c, anchors);
      const tier: BestCell['tier'] = risk === 'none' ? 0 : risk === 'sensitive' ? 1 : extra < 5 ? 2 : 3;
      const text = risk === 'delay' ? `${Math.round(mg)} mg at bedtime · about +${Math.max(1, Math.round(extra))} min to fall asleep` : `${Math.round(mg)} mg at bedtime${risk === 'sensitive' ? ' · may matter if caffeine affects you easily' : ''}`;
      cells.push({ hour: h, drinkAtMin: t, asleep, tier, text, caffeineAtBedMg: Math.round(mg), extraMin: Math.round(extra * 10) / 10, risk });
    }
    return { kind: 'caffeine', cells, title: `Caffeine left at your ${bed} bedtime, by the hour you have it`, grade: 'C', sources: ['gardiner2023', 'gardiner2025', 'drake2013'],
      note: 'Placed between two sleep studies (100 mg had no measurable effect 4 h before bed; 400 mg added about 14 min). People differ a lot.' };
  }
  return { kind: 'none', cells: [], title: 'Best time', note: (x.sugarPeak ?? 1) >= 0.3 ? SUGAR_NOTE : 'Any time for your sleep: it has no caffeine or alcohol to touch it.', grade: '?', sources: [] };
}
/** The hour label of a cell ("14:00"). */
export const cellClock = (c: BestCell) => hh(c.drinkAtMin);
