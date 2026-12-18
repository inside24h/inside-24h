// Phase 4i: a vitest sequencer for the full tier (vitest.full.config.ts). `--shard=k/n` gives each shard about the same
// total time (the files' measured seconds below, longest first into the shard with the least so far) instead of
// vitest's default, the same NUMBER of files by a hash of their paths, which could put the two slowest sweeps on one
// runner. Within a shard the slowest files start first. Every test file still runs in exactly one shard; a file not in
// the table counts as DEFAULT_S. The table only steers the split: refresh it from a CI run's per-file times when the
// shards drift apart (nothing breaks if it is stale).
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/** Seconds per file on a CI runner (Tests (full) run 50326435001, 2026-12-18, phase P4 close-out; files that did not
 *  finish there: run 50276350654; relative sizes are what count). */
const SECONDS: Record<string, number> = {
  'src/v4/text-audit.test.ts': 2885, 'src/v4/video-endcard.test.ts': 2692, 'src/v4/video-variety.test.ts': 1977, 'src/v4/video-narration.test.ts': 1940,
  'src/v4/video-4b.test.ts': 1844, 'src/v4/video-retention.test.ts': 1292, 'src/v4/video-segments.test.ts': 1214, 'src/v4/video-telemetry.test.ts': 1212,
  'src/v4/tts-normalize.test.ts': 1132, 'src/v4/video-camera.test.ts': 914, 'src/v4/video-4j.test.ts': 832, 'src/v4/video-worthy.test.ts': 788,
  'src/v4/video-sameness.test.ts': 628, 'src/v4/video-captions.test.ts': 538, 'src/v4/category-matrix.test.ts': 492, 'src/v4/video-p2b.test.ts': 470,
  'src/v4/video-4l.test.ts': 399, 'src/v4/video-hook.test.ts': 358, 'src/v4/video-compare-end.test.ts': 210, 'src/v4/video-p4.test.ts': 123,
  'src/v4/story/twists.test.ts': 109, 'src/v4/story/compliance.test.ts': 91, 'src/v4/video-4k.test.ts': 83, 'src/science/fuzz.test.ts': 73,
  'src/v4/video-story.test.ts': 65, 'src/science/fuzzMeals.test.ts': 38, 'src/v4/explore/explore.test.ts': 34, 'src/v4/video-pins.test.ts': 32,
  'src/v4/variants.test.ts': 16, 'src/v4/story/class-stats.gen.test.ts': 9, 'src/v4/story/sleep-coherence.test.ts': 9, 'src/v4/story/versus-curated.test.ts': 8,
  'src/v4/verdict.test.ts': 8, 'src/v4/video-arc.test.ts': 7, 'src/v4/short-middle.test.ts': 6,
  // phase P4 close-out (every item × hook variant × cut and the comparisons, planned, spoken and filmed: an estimate, it
  // never finished inside a shard's hour)
  'src/v4/voice-said-shown.test.ts': 2500,
};
/** Seconds per file in the fast tier (I24_SWEEP_EVERY > 1, vitest.fast.config.ts; CI run 49890812385, 2026-12-16): its
 *  sweeps check every 24th item, so its files weigh otherwise (the category matrix and the hooks sweep everything). */
const FAST_SECONDS: Record<string, number> = {
  'src/v4/voice-said-shown.test.ts': 60, // (phase P4 close-out: an estimate)
  'src/v4/category-matrix.test.ts': 319, 'src/v4/video-hook.test.ts': 205, 'src/v4/video-4b.test.ts': 100, 'src/v4/video-camera.test.ts': 98, 'src/v4/video-story.test.ts': 56,
  'src/v4/video-endcard.test.ts': 51, 'src/v4/video-4j.test.ts': 48, 'src/v4/video-telemetry.test.ts': 47, 'src/v4/video-retention.test.ts': 46, 'src/v4/video-4k.test.ts': 45,
  'src/v4/video-narration.test.ts': 44, 'src/v4/video-variety.test.ts': 43, 'src/v4/tts-normalize.test.ts': 43, 'src/v4/video-sameness.test.ts': 34, 'src/v4/video-4l.test.ts': 34,
  'src/v4/video-worthy.test.ts': 32, 'src/v4/video-segments.test.ts': 27, 'src/v4/video-p2b.test.ts': 27, 'src/v4/video-captions.test.ts': 25, 'src/v4/video-pins.test.ts': 14,
  'src/v4/variants.test.ts': 13, 'src/v4/verdict.test.ts': 10, 'src/v4/text-audit.test.ts': 10, 'src/science/fuzz.test.ts': 9, 'src/v4/video-arc.test.ts': 8,
  'src/v4/story/class-stats.gen.test.ts': 8, 'src/v4/short-middle.test.ts': 7, 'src/v4/video-compare-end.test.ts': 6, 'src/v4/story/compliance.test.ts': 6,
  'src/v4/story/versus-curated.test.ts': 5, 'src/science/fuzzMeals.test.ts': 5, 'src/v4/deeplink.test.ts': 4,
  // phase P4 (an estimate until a CI run refreshes it)
  'src/v4/video-p4.test.ts': 20,
};
const DEFAULT_S = 3;

const rel = (spec: TestSpecification, root: string) => spec.moduleId.replace(/\\/g, '/').slice(root.replace(/\\/g, '/').length).replace(/^\/+/, '');

export class WeightedSequencer extends BaseSequencer {
  protected table: Record<string, number> = SECONDS;
  private weight(spec: TestSpecification) { return this.table[rel(spec, this.ctx.config.root)] ?? DEFAULT_S; }

  async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    const order = [...files].sort((a, b) => this.weight(b) - this.weight(a) || rel(a, this.ctx.config.root).localeCompare(rel(b, this.ctx.config.root)));
    const load = Array.from({ length: count }, () => 0), mine: TestSpecification[] = [];
    for (const f of order) {
      let k = 0;
      for (let j = 1; j < count; j++) if (load[j] < load[k]) k = j;
      load[k] += this.weight(f);
      if (k === index - 1) mine.push(f);
    }
    return mine;
  }

  async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return [...files].sort((a, b) => this.weight(b) - this.weight(a));
  }
}

/** The fast tier's split (vitest.fast.config.ts; CI "check" runs it in parallel shards, `--shard=k/n`): its own weights. */
export class FastWeightedSequencer extends WeightedSequencer {
  protected table: Record<string, number> = FAST_SECONDS;
}
