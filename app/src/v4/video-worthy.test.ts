// Phase P2b, the class-level rule "not video-worthy" (owner decision 2026-12-13): a single video is made in the
// requested cut only when its honest facts per 10 s, measured on its headless timeline (video-film filmSingle,
// video-telemetry density5), reach SPINE.FACTS_PER_10S; else in the next shorter cut that does (long → medium → short);
// when even the Short does not, the plan is flagged `notVideoWorthy` and no video is made (never padded).
// Guarded over every item × cut (the fast tier every 24th item).
import { describe, expect, it } from 'vitest';
import { AUDIT_CUTS, AUDIT_PROFILE, auditItems, auditSingle, auditSingleCut, singleFilmIn } from './text-audit';
import { CUT_FALLBACK, filmSingle } from './video-film';
import { density5, SPINE } from './video-telemetry';
import { sweep } from './sweep.testutil';

describe('phase P2b: a video only where it is video-worthy', () => {
  it('every item × cut: the longest worthy cut at or under the one asked for, its honest density at the floor, or flagged', () => {
    const bad: string[] = [], moved: string[] = [], flagged = new Set<string>();
    for (const it of sweep(auditItems())) for (const cut of AUDIT_CUTS) for (const v of ['A'] as const) { // (hook A: the one the app offers first; B is decided by the same call)
      const o = auditSingle(it.x, cut, v, AUDIT_PROFILE, it.vname), p = o.plan, got = p.cut;
      const where = `${it.id} ${cut} ${v}`;
      if (!got || !CUT_FALLBACK[cut].includes(got)) { bad.push(`${where}: made as ${got}`); continue; }
      // the density it was chosen on is the one its own timeline has
      const per10 = density5(filmSingle(singleFilmIn(it.x, o, got))).factsPer10;
      if (Math.abs(per10 - (p.honestPer10 ?? NaN)) > 1e-9) bad.push(`${where}: chosen on ${p.honestPer10} honest facts / 10 s, its timeline has ${per10}`);
      if (p.notVideoWorthy) {
        if (got !== 'short') bad.push(`${where}: flagged in the ${got} cut, not the Short`);
        if (per10 >= SPINE.FACTS_PER_10S - 1e-9) bad.push(`${where}: flagged at ${per10.toFixed(2)} honest facts / 10 s`);
        flagged.add(it.id);
      } else if (per10 < SPINE.FACTS_PER_10S - 1e-9) bad.push(`${where}: made at ${per10.toFixed(2)} honest facts / 10 s`);
      // every longer cut it passed over is under the floor (the longest worthy cut is taken)
      for (const c of CUT_FALLBACK[cut].slice(0, CUT_FALLBACK[cut].indexOf(got))) {
        const q = auditSingleCut(it.x, c, v, AUDIT_PROFILE, it.vname), d = density5(filmSingle(singleFilmIn(it.x, q, c))).factsPer10;
        if (d >= SPINE.FACTS_PER_10S - 1e-9) bad.push(`${where}: the ${c} cut reaches ${d.toFixed(2)} but ${got} was made`);
      }
      if (got !== cut) moved.push(`${where} → ${got}${p.notVideoWorthy ? ' (not video-worthy)' : ''} ${per10.toFixed(2)}`);
      // the same cut asked for directly is the same video
      if (got !== cut && auditSingle(it.x, got, v, AUDIT_PROFILE, it.vname).plan.seconds !== p.seconds) bad.push(`${where}: its ${got} cut differs from the one asked for directly`);
    }
    console.log(`[worthy] ${moved.length} videos in a shorter cut, ${flagged.size} items not video-worthy`, JSON.stringify(moved));
    expect(bad.slice(0, 20)).toEqual([]);
  }, 1_800_000);
});
