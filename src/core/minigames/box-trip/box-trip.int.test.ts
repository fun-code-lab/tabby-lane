// Whole attempts of The Travelling Box through the attempt frame (FR-5, FR-6, FR-9, FR-10).
// The clearing scripts are the inputs a bot gave, replayed as plain input lists, so they keep
// working when the balance is tuned.
import { describe, expect, it } from 'vitest';
import { boxTripBot } from '../../../../tests/support/bots/box-trip';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { BOX_TRIP_BALANCE, MASTERY_STEPS } from '../../balance/box-trip';
import { attemptResult, createAttempt, hashAttempt, stepAttempt } from '../../framework/attempt';
import { NO_INPUT } from '../../game-input';
import { boxTrip } from '.';

describe('box-trip attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(boxTrip, boxTripBot, 'perfect', 'normal', 5);
    const run = runAttempt(boxTrip, 'normal', 5, inputs);
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.stars).toBeGreaterThanOrEqual(1);
    expect(allEvents(run, 'liftReached')).toHaveLength(1);
  });

  it('a scripted run fails it', () => {
    // Walking straight at the concierge: caught and carried back until the time runs out.
    const walkIn = script().hold('right', BOX_TRIP_BALANCE.normal.timeLimitSteps);
    const run = runAttempt(boxTrip, 'normal', 5, walkIn, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'timeOut', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    expect(allEvents(run, 'caught').length).toBeGreaterThan(0);
    expect(allEvents(run, 'catDropped').length).toBe(allEvents(run, 'caught').length);
  });

  it('mastery is detected', () => {
    const fast = playBot(boxTrip, boxTripBot, 'perfect', 'normal', 5).result;
    expect(fast.cleared).toBe(true);
    expect(fast.steps).toBeLessThanOrEqual(MASTERY_STEPS);
    expect(fast.mastery).toBe(true);
    expect(fast.score).toBe(0);
    // A clear with a catch on the way is not mastery: walk into a cone, then play well.
    const attempt = createAttempt(boxTrip, 'normal', 5);
    while (!stepAttempt(attempt, { ...NO_INPUT, right: true }).some((e) => e.type === 'caught')) {
      expect(attempt.status).toBe('running');
    }
    const player = boxTripBot.player('perfect', 5);
    while (attempt.status === 'running') stepAttempt(attempt, player(attempt.state));
    const caught = attemptResult(attempt);
    expect(caught.cleared).toBe(true);
    expect(caught.score).toBeGreaterThan(0);
    expect(caught.mastery).toBe(false);
    expect(caught.stars).toBeLessThan(3);
  });

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(boxTrip, boxTripBot, 'reasonable', 'normal', 3);
    const a = runAttempt(boxTrip, 'normal', 3, inputs);
    const b = runAttempt(boxTrip, 'normal', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(boxTrip, 'normal', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
