// Whole attempts of Rising Water through the attempt frame (FR-5, FR-6, FR-9, FR-15). The clearing
// scripts are the inputs a bot gave, replayed as plain input lists, so they keep working when the
// balance is tuned.
import { describe, expect, it } from 'vitest';
import { risingWaterBot } from '../../../../tests/support/bots/rising-water';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { RISING_WATER_BALANCE } from '../../balance/rising-water';
import { attemptResult, createAttempt, hashAttempt, stepAttempt } from '../../framework/attempt';
import { NO_INPUT } from '../../game-input';
import { CANS, risingWater } from '.';

describe('rising-water attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(risingWater, risingWaterBot, 'perfect', 'normal', 5);
    const run = runAttempt(risingWater, 'normal', 5, inputs);
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.cans).toBe(CANS.length);
    expect(run.result.stars).toBe(3);
    expect(allEvents(run, 'hatchReached')).toHaveLength(1);
  });

  it('a scripted run fails it', () => {
    // Waiting on the floor: the water rises over it, the lifebuoy tosses the cat onto a ledge
    // above it, and the next touch is the fail.
    const wait = script().wait(RISING_WATER_BALANCE.normal.timeLimitSteps);
    const run = runAttempt(risingWater, 'normal', 5, wait, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'failure', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    expect(
      allEvents(run)
        .map((e) => e.type)
        .filter((t) => t !== 'landed'),
    ).toEqual(expect.arrayContaining(['lifebuoyUsed', 'catTossed', 'soaked']));
    expect(allEvents(run, 'splash')).toHaveLength(2);
    expect(run.result.score).toBe(2);
  });

  it('mastery is detected', () => {
    const fast = playBot(risingWater, risingWaterBot, 'perfect', 'normal', 5).result;
    expect(fast.cleared).toBe(true);
    expect(fast.steps).toBeLessThanOrEqual(RISING_WATER_BALANCE.normal.masterySteps);
    expect(fast.score).toBe(0);
    expect(fast.mastery).toBe(true);
    // A clear after the water touched the cat once (the lifebuoy) is not mastery: wait on the
    // floor until the water tosses the cat, then climb well.
    const attempt = createAttempt(risingWater, 'normal', 5);
    while (attempt.state.touches === 0) stepAttempt(attempt, NO_INPUT);
    expect(attempt.state.lifebuoys).toBe(0);
    const player = risingWaterBot.player('perfect', 5);
    while (attempt.status === 'running') stepAttempt(attempt, player(attempt.state));
    const soaked = attemptResult(attempt);
    expect(soaked.cleared).toBe(true);
    expect(soaked.score).toBe(1);
    expect(soaked.mastery).toBe(false);
    expect(soaked.stars).toBeLessThan(3);
  });

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(risingWater, risingWaterBot, 'reasonable', 'normal', 3);
    const a = runAttempt(risingWater, 'normal', 3, inputs);
    const b = runAttempt(risingWater, 'normal', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(risingWater, 'normal', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
