// Phase P2b (critique 2026-12-06, research/improvements/video-critique-2026-12-06.md): the class-level guards of the
// critic's findings that are not already held by story/sleep-coherence.test.ts (B1), story.test.ts (M2 options, M3
// question, M6 fullness of a drink), video-segments.test.ts (M1 reveal and spoilers, M2, M3, M5 sources, M9 driving)
// and video-telemetry checkTimelineP2b (M1, M4 panel labels, M8 captions, M9, M11 reading time), over every item ×
// variant × cut (the fast tier every 24th):
//   - M7: the surprising number is never the water of a drink, and every video whose story has a line that depends on
//     the body it is estimated for shows it, in every cut;
//   - M10: no card says "its carbs become blood sugar" of a food whose carbs are mostly sugar (the fructose half goes to
//     the liver), and the comparison's verdict never says "about the same" where an axis of the two differs, nor any
//     driving words; servings of another size are asked about per 100 ml (or g);
//   - M11: the end frame and the reveal hold their words at least 0.3 s a word + 0.5 s.
import { describe, expect, it } from 'vitest';
import { AUDIT_CUTS, AUDIT_PROFILE, auditCompare, auditItems, auditPairs, auditSingle } from './text-audit';
import { sweep } from './sweep.testutil';
import { CMP_END_FADE_S, cmpVerdictOf, END_FADE_S, REVEAL_READ } from './video-segments';
import { DRIVE_ANY } from './story/compliance';
import { storyOf } from './story/foodStory';

const ITEMS = sweep(auditItems(AUDIT_PROFILE));
const words = (s: string) => s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

describe('phase P2b: the critique of 2026-12-06, class by class', () => {
  it('M7 / M10 / M11: every item × cut', () => {
    const bad: string[] = [];
    let forYouWanted = 0;
    for (const it0 of ITEMS) for (const cut of AUDIT_CUTS) {
      const o = auditSingle(it0.x, cut, 'A', AUDIT_PROFILE, it0.vname), sp = o.plan.spine, id = `${it0.id} ${cut}`;
      if (!sp) continue;
      const s = storyOf(it0.x, it0.parts, AUDIT_PROFILE), N = s.numbers;
      const shown = new Set(o.plan.pages.map((p) => p.text));
      // M7: no "The number" card is the water of a drink
      for (const [l, li] of Object.entries(sp.lines)) if (li.kind === 'number' && shown.has(l) && li.keys.includes('waterMl') && (N.kcal?.value ?? 0) >= 20) bad.push(`${id}: the number is its water: "${l}"`);
      // M7: a drink with water and a body has a "for you" line on screen in every cut
      const drink = !/bite/i.test(it0.x.built.story.chapters[0]?.title ?? '');
      if (drink && (N.waterMl?.value ?? 0) >= 100 && sp.guess?.key !== 'waterMl') {
        forYouWanted++;
        // (a card of its own, or the reveal that names the body it is for: "About 3 h for a 70 kg adult.")
        const revealForYou = !!sp.guess && shown.has(sp.guess.claim) && sp.guess.claim.includes(`for ${s.body.label}`);
        // (a Short: on its end frame, read in its time)
        const endForYou = cut === 'short' && !!sp.end.lines?.some((l) => l.text.startsWith(`For ${s.body.label}:`));
        if (!revealForYou && !endForYou && !Object.entries(sp.lines).some(([l, li]) => li.kind === 'forYou' && shown.has(l))) bad.push(`${id}: no "for you" line on screen`);
      }
      // M10: never "its carbs become blood sugar" of carbs that are mostly sugar
      const sg = N.sugarG?.value ?? 0, cb = N.carbsG?.value ?? 0;
      if (sg >= 2 && sg >= 0.5 * cb) for (const p of o.plan.pages) if (/carbs (?:become|turn into|end up as) blood sugar/i.test(p.text)) bad.push(`${id}: "${p.text}" with ${sg} g of its ${cb} g of carbs sugar`);
      // M11: the reveal's moment holds its words, 0.3 s a word + 0.5 s
      if (sp.guess && sp.revealEnd !== undefined) {
        const w = words(`THE ANSWER: ${sp.guess.letter}`) + words(sp.guess.options[sp.guess.answer]) + words(sp.guess.claim);
        if (sp.revealEnd - sp.revealT + 1e-6 < REVEAL_READ(w)) bad.push(`${id}: the reveal ${(sp.revealEnd - sp.revealT).toFixed(2)} s for ${w} words`);
      }
      // M11: the end frame lasts long enough for its own lines
      if (sp.end.lines?.length) {
        const w = sp.end.lines.reduce((a, l) => a + words(`${l.label ?? ''} ${l.text}`), 0);
        if (o.plan.outroS + 1e-6 < REVEAL_READ(w) + END_FADE_S - 0.05) bad.push(`${id}: the end frame ${o.plan.outroS.toFixed(2)} s for ${w} words`);
      }
    }
    console.log(`[p2b] ${ITEMS.length} items × ${AUDIT_CUTS.length} cuts, ${forYouWanted} drinks with a "for you", ${bad.length} problems`, JSON.stringify(bad.slice(0, 8)));
    expect(forYouWanted).toBeGreaterThan(0);
    expect(bad.slice(0, 20)).toEqual([]);
  }, 900_000);

  it('M9 / M10 / M2 / M11: every comparison × cut', () => {
    const bad: string[] = [];
    for (const pr of sweep(auditPairs(auditItems(AUDIT_PROFILE), 120))) for (const cut of AUDIT_CUTS) {
      const c = auditCompare(pr.a, pr.b, cut), p = c.cp.plan, id = `${pr.id} ${cut}`, ax = p.cmp5?.axes;
      if (DRIVE_ANY.test(c.cp.verdict)) bad.push(`${id}: driving words in the verdict "${c.cp.verdict}"`);
      if (ax && /(?:affect|hits) your body about the same/.test(c.cp.verdict) && ax[0].some((x, i) => x.word !== ax[1][i]?.word)) bad.push(`${id}: "${c.cp.verdict}" while the axes differ`);
      const g = c.cp.guess, sa = pr.a.macros.grams, sb = pr.b.macros.grams;
      if (g?.kind === 'sugarG' && /Guess: .*sugar/.test(g.question) && Math.abs(sa - sb) > 0.1 * Math.max(sa, sb) && !/per 100 (?:ml|g)/.test(`${g.question} ${g.answer2}`) && /\d+ g vs \d+ g of sugar \(/.test(g.answer2)) bad.push(`${id}: "${g.question}" for ${Math.round(sa)} g vs ${Math.round(sb)} g`);
      const end = p.cmp5?.end;
      if (!end) { bad.push(`${id}: no end frame lines`); continue; }
      const w = end.lines.reduce((a, l) => a + (l.kind === 'axis' ? 2 * words(l.label ?? '') + words(l.words![0]) + words(l.words![1]) : words(l.text)), 0);
      if (p.outroS + 1e-6 < REVEAL_READ(w) + CMP_END_FADE_S - 0.05) bad.push(`${id}: the end frame ${p.outroS.toFixed(2)} s for ${w} words`);
    }
    expect(bad.slice(0, 20)).toEqual([]);
  }, 900_000);

  it('M10: the verdict as the video says it', () => {
    const axA = [{ label: 'Sugar curve', word: 'Big rise' }, { label: 'Sleep', word: 'Little effect expected' }], axB = [{ label: 'Sugar curve', word: 'Big rise' }, { label: 'Sleep', word: 'No effect expected' }];
    expect(cmpVerdictOf('Apart from that, 330 ml cola and 250 ml orange juice affect your body about the same.', [axA, axB])).toBe('Apart from that, they differ in sleep.');
    expect(cmpVerdictOf('It’s close: cola and lemonade affect your body about the same.', [axA, axA])).toBe('It’s close: cola and lemonade affect your body about the same.');
    expect(cmpVerdictOf('Less alcohol (17 g vs 22 g): mojito. Both: don’t drive.', [axA, axA])).toBe('Less alcohol (17 g vs 22 g): mojito.');
  });
});
