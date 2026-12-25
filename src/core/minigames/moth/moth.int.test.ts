// Whole attempts of Moth and Lamp through the attempt frame (FR-5, FR-6, FR-9, FR-19). The
// clearing scripts are the inputs a bot gave, replayed as plain input lists, so they keep working
// when the balance is tuned.
import { describe, expect, it } from 'vitest';
import { mothBot } from '../../../../tests/support/bots/moth';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { MASTERY_CATCHES, MASTERY_COMBO, MOTH_BALANCE } from '../../balance/moth';
import { hashAttempt } from '../../framework/attempt';
import type { MothState } from '.';
import { moth } from '.';

describe('moth attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(moth, mothBot, 'perfect', 'normal', 5);
    const run = runAttempt(moth, 'normal', 5, inputs);
    // The clear is judged when the time is up (FR-19: catch 8 by then).
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.steps).toBe(MOTH_BALANCE.normal.timeLimitSteps);
    expect(run.result.score).toBeGreaterThanOrEqual(MOTH_BALANCE.normal.catchTarget);
    expect(run.result.stars).toBeGreaterThanOrEqual(1);
    expect(allEvents(run, 'mothCaught')).toHaveLength(run.result.score);
    expect(allEvents(run, 'goalReached')).toHaveLength(1);
  }, 30_000);

  it('a scripted run fails it', () => {
    // A cat that never jumps catches nothing: the time runs out short of the target.
    const idle = script().hold('right', 300).hold('left', 300);
    const run = runAttempt(moth, 'normal', 5, idle, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'timeOut', cleared: false, score: 0 }),
    );
    expect(run.result.stars).toBe(0);
    expect(run.result.steps).toBe(MOTH_BALANCE.normal.timeLimitSteps);
    expect(allEvents(run, 'mothCaught')).toEqual([]);
  });

  it('mastery is detected', () => {
    const good = runAttempt(
      moth,
      'relaxed',
      1,
      playBot(moth, mothBot, 'perfect', 'relaxed', 1).inputs,
    );
    const state: MothState = good.attempt.state;
    expect(good.result.cleared).toBe(true);
    expect(state.catches >= MASTERY_CATCHES || state.bestCombo >= MASTERY_COMBO).toBe(true);
    expect(good.result.mastery).toBe(true);
    expect(good.result.cans).toBe(good.result.cansTotal);
    expect(good.result.stars).toBe(3);
    // A clear with fewer catches and no long chain is not mastery: the reasonable bot reaches the
    // target, knocking many leaves away on the way.
    const fair = runAttempt(
      moth,
      'normal',
      7,
      playBot(moth, mothBot, 'reasonable', 'normal', 7).inputs,
    );
    const fairState: MothState = fair.attempt.state;
    expect(fair.result.cleared).toBe(true);
    expect(fairState.catches).toBeLessThan(MASTERY_CATCHES);
    expect(fairState.bestCombo).toBeLessThan(MASTERY_COMBO);
    expect(fairState.leavesSwiped).toBeGreaterThan(0);
    expect(fair.result.mastery).toBe(false);
    expect(fair.result.stars).toBeLessThan(3);
  }, 30_000);

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(moth, mothBot, 'reasonable', 'challenge', 3);
    const a = runAttempt(moth, 'challenge', 3, inputs);
    const b = runAttempt(moth, 'challenge', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(moth, 'challenge', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  }, 30_000);
});
