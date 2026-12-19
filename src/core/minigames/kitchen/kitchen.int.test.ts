// Whole attempts of Kitchen Chaos through the attempt frame (FR-5, FR-6, FR-9, FR-11). The
// clearing scripts are the inputs a bot gave, replayed as plain input lists, so they keep working
// when the balance is tuned.
import { describe, expect, it } from 'vitest';
import { kitchenBot } from '../../../../tests/support/bots/kitchen';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { createCat } from '../../cat/controller';
import { HIT_TIME_LOST_STEPS, KITCHEN_BALANCE, MASTERY_STEPS } from '../../balance/kitchen';
import { attemptResult, createAttempt, hashAttempt, stepAttempt } from '../../framework/attempt';
import { NO_INPUT } from '../../game-input';
import { hazardById, hazardDef, kitchen, SOLIDS, zoneOf } from '.';

describe('kitchen attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(kitchen, kitchenBot, 'perfect', 'normal', 5);
    const run = runAttempt(kitchen, 'normal', 5, inputs);
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.stars).toBeGreaterThanOrEqual(1);
    expect(allEvents(run, 'fishReached')).toHaveLength(1);
  });

  it('a scripted run fails it', () => {
    // Running right without jumping: off the window counter, into the cook's broom, and stuck
    // against the hob until the time runs out.
    const rush = script().hold('right', KITCHEN_BALANCE.normal.timeLimitSteps);
    const run = runAttempt(kitchen, 'normal', 5, rush, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'timeOut', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    const hits = allEvents(run, 'hit');
    expect(hits.length).toBeGreaterThan(0);
    // Each hit took 2 s off the clock: the attempt ended that much earlier.
    expect(run.attempt.timeLost).toBe(hits.length * HIT_TIME_LOST_STEPS);
    expect(run.result.steps + run.attempt.timeLost).toBe(KITCHEN_BALANCE.normal.timeLimitSteps);
  });

  it('mastery is detected', () => {
    const fast = playBot(kitchen, kitchenBot, 'perfect', 'normal', 5).result;
    expect(fast.cleared).toBe(true);
    expect(fast.steps).toBeLessThanOrEqual(MASTERY_STEPS);
    expect(fast.mastery).toBe(true);
    expect(fast.score).toBe(0);
    // A clear with a hit on the way is not mastery: stand under a falling pot, then play well.
    const attempt = createAttempt(kitchen, 'normal', 5);
    const s = attempt.state;
    const pot = zoneOf(s, 'pot1');
    s.cat = createCat(pot.x + pot.w / 2, hazardDef('pot1').y, SOLIDS);
    const h = hazardById(s, 'pot1');
    h.phase = 'warn';
    h.phaseStep = h.phaseLength;
    // The warning is over: the pot lands on the next step.
    expect(stepAttempt(attempt, NO_INPUT).map((e) => e.type)).toContain('hit');
    const player = kitchenBot.player('perfect', 5);
    while (attempt.status === 'running') stepAttempt(attempt, player(attempt.state));
    const hit = attemptResult(attempt);
    expect(hit.cleared).toBe(true);
    expect(hit.score).toBe(1);
    expect(hit.mastery).toBe(false);
    expect(hit.stars).toBeLessThan(3);
  });

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(kitchen, kitchenBot, 'reasonable', 'normal', 3);
    const a = runAttempt(kitchen, 'normal', 3, inputs);
    const b = runAttempt(kitchen, 'normal', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(kitchen, 'normal', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
