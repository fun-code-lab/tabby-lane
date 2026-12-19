// Whole attempts of Kitten Daycare through the attempt frame (FR-5, FR-6, FR-9, FR-12). The
// clearing scripts are the inputs a bot gave, replayed as plain input lists, so they keep working
// when the balance is tuned.
import { describe, expect, it } from 'vitest';
import { kittensBot } from '../../../../tests/support/bots/kittens';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { KITTENS_BALANCE, MASTERY_RESCUES } from '../../balance/kittens';
import { attemptResult, createAttempt, hashAttempt, stepAttempt } from '../../framework/attempt';
import { NO_INPUT } from '../../game-input';
import type { KittensState } from '.';
import { FLOOR_Y, HAZARD_ZONES, hazardX, kittens } from '.';

describe('kittens attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(kittens, kittensBot, 'perfect', 'normal', 5);
    const run = runAttempt(kittens, 'normal', 5, inputs);
    // Survival (FR-12): the clock running out is the clear.
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'survived', cleared: true }),
    );
    expect(run.result.steps).toBe(KITTENS_BALANCE.normal.timeLimitSteps);
    expect(run.result.stars).toBeGreaterThanOrEqual(1);
    expect(allEvents(run, 'kittenRescued').length).toBe(run.result.score);
  });

  it('a scripted run fails it', () => {
    // A cat that never moves: on Challenge the first kitten that wanders into a hazard ends it.
    const idle = script().wait(KITTENS_BALANCE.challenge.timeLimitSteps);
    const run = runAttempt(kittens, 'challenge', 5, idle, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'failure', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    expect(run.result.steps).toBeLessThan(KITTENS_BALANCE.challenge.timeLimitSteps);
    expect(allEvents(run, 'kittenLost')).toHaveLength(KITTENS_BALANCE.challenge.lostAllowed + 1);
  });

  it('mastery is detected', () => {
    const good = playBot(kittens, kittensBot, 'perfect', 'normal', 5).result;
    expect(good.cleared).toBe(true);
    expect(good.score).toBeGreaterThanOrEqual(MASTERY_RESCUES);
    expect(good.mastery).toBe(true);
    // A clear with a kitten lost on the way is not mastery: one walks out of the gate at once,
    // then the perfect bot herds the rest until the time is up.
    const attempt = createAttempt(kittens, 'normal', 5);
    const s: KittensState = attempt.state;
    const k = s.kittens[0];
    if (k === undefined) throw new Error('no kitten');
    Object.assign(k, {
      mode: 'wander',
      x: HAZARD_ZONES.gate.x - KITTENS_BALANCE.normal.kittenSpeed / 2,
      y: FLOOR_Y,
      targetX: hazardX('gate'),
      target: 'gate',
      threat: 'gate',
      facing: 1,
    });
    expect(stepAttempt(attempt, NO_INPUT).map((e) => e.type)).toContain('kittenLost');
    const player = kittensBot.player('perfect', 5);
    while (attempt.status === 'running') stepAttempt(attempt, player(attempt.state));
    const lost = attemptResult(attempt);
    expect(lost.cleared).toBe(true);
    expect(s.lost).toBe(1);
    expect(lost.score).toBeGreaterThanOrEqual(MASTERY_RESCUES);
    expect(lost.mastery).toBe(false);
    expect(lost.stars).toBeLessThan(3);
  });

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(kittens, kittensBot, 'reasonable', 'normal', 3);
    const a = runAttempt(kittens, 'normal', 3, inputs);
    const b = runAttempt(kittens, 'normal', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(kittens, 'normal', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
