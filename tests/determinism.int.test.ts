// The same seed and inputs give the same world, step after step (FR-9, NFR-1). The golden scripts
// are played on two copies side by side: a fresh one, and one that has already been played and
// restarted, with a third copy on another seed stepped in between, so state shared between
// attempts would show up.
import { describe, expect, it } from 'vitest';
import { createAttempt, restartAttempt, stepAttempt } from '../src/core/framework/attempt';
import { registry } from '../src/core/framework/registry';
import type { GoldenRun, Playback } from './golden/format';
import {
  attemptPlayback,
  decodeInputs,
  loadGoldenRuns,
  playbackOf,
  streetPlayback,
} from './golden/format';

/** A copy of `run` that has been used before: for a minigame, played and then restarted. */
function reused(run: GoldenRun): Playback {
  if (run.kind === 'street') return streetPlayback(run.seed);
  const attempt = createAttempt(registry.get(run.minigame), run.difficulty, run.seed);
  for (const input of decodeInputs(run.inputs)) stepAttempt(attempt, input);
  restartAttempt(attempt);
  return attemptPlayback(attempt);
}

/**
 * The test plays every golden run three times with a hash per step, so it grows with each minigame
 * added: about 2 s alone with two minigames, past Vitest's 5 s default when the whole suite runs
 * in parallel (DECISIONS #45).
 */
const REPLAY_TIMEOUT_MS = 30_000;

describe('determinism', () => {
  it('two runs with the same inputs match step by step', { timeout: REPLAY_TIMEOUT_MS }, () => {
    for (const { name, run } of loadGoldenRuns()) {
      const first = playbackOf(run);
      const second = reused(run);
      const other = playbackOf({ ...run, seed: run.seed + 1 });
      expect(second.hash(), `${name} at the start`).toBe(first.hash());

      decodeInputs(run.inputs).forEach((input, step) => {
        const events = first.step(input);
        other.step(input);
        const again = second.step(input);
        // One assertion per step would be slow to report on; compare, then fail with the step.
        if (first.hash() !== second.hash() || JSON.stringify(events) !== JSON.stringify(again)) {
          expect.fail(`${name}: the two runs differ at step ${step}`);
        }
      });
      expect(second.result(), name).toEqual(first.result());
      expect(other.hash(), `${name}: another seed`).not.toBe(first.hash());
    }
  });
});
