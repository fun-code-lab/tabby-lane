// Whole attempts of Quiet, Please through the attempt frame (FR-5, FR-6, FR-9, FR-16). The clearing
// scripts are the inputs a bot gave, replayed as plain input lists, so they keep working when the
// balance is tuned.
import { describe, expect, it } from 'vitest';
import { carefulPlayer, libraryBot } from '../../../../tests/support/bots/library';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { LIBRARY_BALANCE, MASTERY_HUSH } from '../../balance/library';
import { attemptResult, createAttempt, hashAttempt, stepAttempt } from '../../framework/attempt';
import { library } from '.';

describe('library attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(library, libraryBot, 'perfect', 'normal', 5);
    const run = runAttempt(library, 'normal', 5, inputs);
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.stars).toBeGreaterThanOrEqual(1);
    expect(allEvents(run, 'radiatorReached')).toHaveLength(1);
  });

  it('a scripted run fails it', () => {
    // Hopping up and down by the door: every landing on the carpet makes noise, the librarian goes
    // "shh!" again and again, and the radiator is never reached before the time runs out.
    const hop = script().hold('jump', 30).wait(2);
    let fidget = script();
    for (let i = 0; i < 120; i++) fidget = fidget.then(hop);
    const run = runAttempt(library, 'normal', 5, fidget, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'timeOut', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    expect(allEvents(run, 'hushed').length).toBeGreaterThan(0);
    expect(run.result.score).toBe(allEvents(run, 'hushed').length);
    expect(run.result.steps).toBe(LIBRARY_BALANCE.normal.timeLimitSteps);
  });

  it('mastery is detected', { timeout: 30_000 }, () => {
    // The careful player keeps the meter at or under half, takes every can: three stars.
    const attempt = createAttempt(library, 'normal', 5);
    const careful = carefulPlayer();
    while (attempt.status === 'running') stepAttempt(attempt, careful(attempt.state));
    const best = attemptResult(attempt);
    expect(best.cleared).toBe(true);
    expect(attempt.state.hush.peak).toBeLessThanOrEqual(MASTERY_HUSH);
    expect(best.mastery).toBe(true);
    expect(best.cans).toBe(best.cansTotal);
    expect(best.stars).toBe(3);
    // The perfect player clears faster by letting the meter go nearly full: no mastery.
    const fast = playBot(library, libraryBot, 'perfect', 'normal', 5).result;
    expect(fast.cleared).toBe(true);
    expect(fast.steps).toBeLessThan(best.steps);
    expect(fast.mastery).toBe(false);
    expect(fast.stars).toBeLessThan(3);
  });

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(library, libraryBot, 'reasonable', 'normal', 3);
    const a = runAttempt(library, 'normal', 3, inputs);
    const b = runAttempt(library, 'normal', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(library, 'normal', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
