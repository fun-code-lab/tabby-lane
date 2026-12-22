// Whole attempts of The Hoist through the attempt frame (FR-5, FR-6, FR-9, FR-21). The clearing
// scripts are the inputs a bot gave, replayed as plain input lists, so they keep working when the
// balance is tuned.
import { describe, expect, it } from 'vitest';
import { hoistBot } from '../../../../tests/support/bots/hoist';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { HOIST_BALANCE } from '../../balance/hoist';
import { attemptResult, createAttempt, hashAttempt, stepAttempt } from '../../framework/attempt';
import { NO_INPUT } from '../../game-input';
import { CANS, hoist } from '.';

describe('hoist attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(hoist, hoistBot, 'perfect', 'normal', 2);
    const run = runAttempt(hoist, 'normal', 2, inputs);
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.cans).toBe(CANS.length);
    expect(run.result.stars).toBe(3);
    expect(allEvents(run, 'topReached')).toHaveLength(1);
    expect(allEvents(run, 'boarded').length).toBeGreaterThan(0);
  });

  it('a scripted run fails it', () => {
    // Waiting at the foot of the scaffold: the time runs out.
    const wait = script().wait(HOIST_BALANCE.normal.timeLimitSteps);
    const run = runAttempt(hoist, 'normal', 2, wait, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'timeOut', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    expect(allEvents(run, 'topReached')).toHaveLength(0);
  });

  it('mastery is detected', () => {
    const fast = playBot(hoist, hoistBot, 'perfect', 'normal', 2).result;
    expect(fast.cleared).toBe(true);
    expect(fast.steps).toBeLessThanOrEqual(HOIST_BALANCE.normal.masterySteps);
    expect(fast.score).toBe(0);
    expect(fast.mastery).toBe(true);
    // The same climb after dawdling at the start for 10 s is past the target time: no mastery.
    const attempt = createAttempt(hoist, 'normal', 2);
    for (let i = 0; i < 600; i++) stepAttempt(attempt, NO_INPUT);
    const player = hoistBot.player('perfect', 2);
    while (attempt.status === 'running') stepAttempt(attempt, player(attempt.state));
    const slow = attemptResult(attempt);
    expect(slow.cleared).toBe(true);
    expect(slow.steps).toBeGreaterThan(HOIST_BALANCE.normal.masterySteps);
    expect(slow.mastery).toBe(false);
    expect(slow.stars).toBeLessThan(3);
  });

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(hoist, hoistBot, 'reasonable', 'normal', 3);
    const a = runAttempt(hoist, 'normal', 3, inputs);
    const b = runAttempt(hoist, 'normal', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(hoist, 'normal', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
