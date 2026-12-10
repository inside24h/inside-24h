// Phase P2b (critique 2026-12-06, B1: the espresso's end frame said "Sleep: No effect expected" beside "At bedtime: 33 mg
// of caffeine" and "Best time: Before 18:45"; beer and vodka said "Little effect expected" beside "alcohol still in your
// blood at bedtime makes the second half of the night lighter"). The Sleep axis, the best time and the video's action
// come from the same model numbers (story/foodStory ALCOHOL_AT_BED, the caffeine's sleep risk at bedtime); no axis word
// may contradict a number or an action of the same story. Swept over every item × variant (the fast tier every 24th)
// and the first sip at several times of day.
import { describe, expect, it } from 'vitest';
import { analyze } from '../analyze';
import { AUDIT_PROFILE, auditItems } from '../text-audit';
import { sweep } from '../sweep.testutil';
import { minutesToBed } from '../../science/daily';
import { storyOf } from './foodStory';
import { SLEEP_CAFFEINE_SHOWN_MG } from './axes';

const ITEMS = sweep(auditItems()).filter((i) => (i.x.built.alcoholG ?? 0) > 1 || i.x.built.caffeine.doseMg >= 1);
const AT = [8 * 60, 14 * 60, 16 * 60 + 20, 19 * 60, 21 * 60 + 30, 22 * 60 + 50];

describe('phase P2b: the Sleep axis never contradicts the numbers and the best time of its own story (B1)', () => {
  it('every caffeine or alcohol item × first sip time', () => {
    const bad: string[] = [];
    let n = 0;
    for (const it0 of ITEMS) for (const at of AT) {
      const p = { ...AUDIT_PROFILE, drinkAtMin: at }, x = analyze(it0.parts, p), s = storyOf(x, it0.parts, p), a = s.axes.sleep, bt = s.cheat.bestTime;
      const toBed = minutesToBed(p), id = `${it0.id} @${at}`;
      if (!(toBed > 0 && toBed <= 1440)) continue;
      n++;
      const caf = s.numbers.caffeineAtBedMg?.value ?? 0, alcAtBed = /still in your blood/i.test(a.why);
      // 1) "No effect expected" only when nothing that acts on sleep is left: no caffeine worth showing, no alcohol
      if (a.word === 'No effect expected' && (caf >= SLEEP_CAFFEINE_SHOWN_MG || alcAtBed)) bad.push(`${id}: "No effect expected" with ${caf} mg caffeine${alcAtBed ? ', alcohol' : ''} at bedtime`);
      // 2) the why says the story's own number
      const m = /(\d+) mg of caffeine left/.exec(a.why);
      if (m && Number(m[1]) !== caf) bad.push(`${id}: why "${a.why}" vs ${caf} mg`);
      // 3) tier 0 never sits beside a best time that says it is too late; tier >= 1 never beside "too little to touch"
      if (bt && a.tier === 0 && /still in your blood at bedtime|As early as you can/i.test(bt.text)) bad.push(`${id}: Sleep tier 0 beside "${bt.text}"`);
      if (bt && (a.tier ?? 0) >= 1 && /too little to touch/i.test(bt.text)) bad.push(`${id}: Sleep "${a.word}" beside "${bt.text}"`);
      // 4) the best time's latest moment agrees with this sip: drunk later than it, sleep is touched; earlier, it is not
      if (bt?.beforeBedMin !== undefined) {
        if ((a.tier ?? 0) >= 1 && toBed >= bt.beforeBedMin) bad.push(`${id}: had ${toBed} min before bed, best time ${bt.beforeBedMin} min before, yet Sleep "${a.word}"`);
        if (a.tier === 0 && toBed < bt.beforeBedMin - 30) bad.push(`${id}: had ${toBed} min before bed, best time at least ${bt.beforeBedMin} min before, yet Sleep "${a.word}"`);
        if (bt.beforeBedMin % 30 !== 0) bad.push(`${id}: best time ${bt.beforeBedMin} min before bed is no half hour`);
      }
      // 5) times of day in US English, never "23:00"
      for (const t of [a.why, bt?.text ?? '']) if (/\b\d\d:\d\d\b(?! ?[AP]M)/.test(t)) bad.push(`${id}: 24-hour time in "${t}"`);
    }
    console.log(`[sleep coherence] ${n} stories, ${bad.length} problems`, JSON.stringify(bad.slice(0, 8)));
    expect(n).toBeGreaterThan(0);
    expect(bad.slice(0, 20)).toEqual([]);
  }, 900_000);
});
