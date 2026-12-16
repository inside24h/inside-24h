// Phase P4 (roadmap 2026-11-24, "Video twists, comparisons without ties, several bodies"): the comparison video never asks
// a question whose answer is a tie ("Almost the same. 15 g vs 16 g", AU-A1.7, is impossible), and its end frame always
// shows an axis with its winner (story/versus axisWinner, the same rule as the site's versus pages) or says on which the
// two are alike. Every curated versus pair and the audit's seeded pairs (the fast tier every 24th), every cut.
// (The single video's twist moment is checked where it is drawn: video-telemetry checkTimelineP4, run by every filmed and
// rendered timeline, and the medium and long sweep in video-telemetry.test.ts; its model side in story/twists.test.ts.)
import { describe, expect, it } from 'vitest';
import { AUDIT_CUTS, auditCompare, auditItems, auditPairs } from './text-audit';
import { sweep } from './sweep.testutil';
import { TIE_SHARE, type Guess } from './video-guess';
import { VERSUS_CURATED } from './story/versus-curated';
import { CMP_SAME_PREFIX } from './video-segments';

/** The two values an answer says ("10.2 g vs 8.3 g per 100 ml.", "89 vs 52 kcal per 100 g."), or null. */
const valuesOf = (g: Guess): [number, number] | null => { const m = /(\d+(?:\.\d+)?)\s*(?:g|kcal)?\s*vs\s*(\d+(?:\.\d+)?)/.exec(g.answer2); return m ? [Number(m[1]), Number(m[2])] : null; };
/** A question with a clear answer: never "Almost the same."; a count asked is at least TIE_SHARE apart (within its rounding). */
function tieIssue(g: Guess): string | null {
  if (/^Almost the same/.test(g.answer1) || /almost the same/i.test(g.recap)) return `a tie asked: ${g.answer1} ${g.answer2}`;
  if (!['sugarG', 'kcal', 'alcohol', 'nutrient'].includes(g.kind)) return null;
  const v = valuesOf(g);
  if (!v) return `no values in "${g.answer2}"`;
  const round = Number.isInteger(v[0]) && Number.isInteger(v[1]) ? 1 : 0.1;
  return Math.abs(v[0] - v[1]) + round < TIE_SHARE * Math.max(v[0], v[1]) ? `${g.question}: ${v[0]} vs ${v[1]} is under ${100 * TIE_SHARE}% apart` : null;
}

describe('phase P4: comparisons without ties, a winner per axis', () => {
  const items = auditItems(), byId = new Map(items.map((i) => [i.id, i]));
  const curated = VERSUS_CURATED.map((c) => ({ id: `${c.a} vs ${c.b}`, a: byId.get(c.a)?.x, b: byId.get(c.b)?.x })).filter((p) => p.a && p.b);
  const pairs = [...sweep(curated), ...sweep(auditPairs(items, 300))];
  it('no compare video asks a question whose answer differs by less than 10%; its end frame shows a winner or says they are alike', () => {
    const bad: string[] = [];
    let n = 0, asked = 0;
    for (const pr of pairs) for (const cut of AUDIT_CUTS) {
      n++;
      const o = auditCompare(pr.a!, pr.b!, cut), g = o.cp.guess;
      if (g) { asked++; const t = tieIssue(g); if (t) bad.push(`${pr.id} ${cut}: ${t}`); }
      const end = o.cp.plan.cmp5?.end?.lines ?? [];
      if (!end.some((l) => l.win !== undefined || l.text.startsWith(`${CMP_SAME_PREFIX} `))) bad.push(`${pr.id} ${cut}: no axis winner and no "alike" on the end frame: ${end.map((l) => l.kind).join(' ')}`);
    }
    console.log(`[P4 compare] ${n} videos (${curated.length} curated pairs, fast tier every 24th), ${asked} ask a question, ${bad.length} issues`);
    expect(bad.slice(0, 20)).toEqual([]);
    expect(curated.length).toBeGreaterThan(0);
  }, 900_000);
});
