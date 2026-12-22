// Whole attempts of Trolley Dash through the attempt frame (FR-5, FR-6, FR-9, FR-20). The clearing
// scripts are the inputs a bot gave, replayed as plain input lists, so they keep working when the
// balance is tuned.
import { describe, expect, it } from 'vitest';
import { cartRunBot } from '../../../../tests/support/bots/cart-run';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { WOBBLE_LIMIT } from '../../balance/cart-run';
import { hashAttempt } from '../../framework/attempt';
import type { CartRunState } from '.';
import { cartRun } from '.';

describe('cart-run attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(cartRun, cartRunBot, 'perfect', 'normal', 5);
    const run = runAttempt(cartRun, 'normal', 5, inputs);
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.stars).toBeGreaterThanOrEqual(1);
    expect(allEvents(run, 'gateReached')).toHaveLength(1);
    expect(allEvents(run, 'carLights').length).toBeGreaterThan(0);
  }, 30_000);

  it('a scripted run fails it', () => {
    // A cat that never hops or ducks rolls into everything: the third wobble tips the trolley.
    const run = runAttempt(cartRun, 'normal', 5, script().wait(60), { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'failure', cleared: false }),
    );
    expect(run.result.score).toBe(WOBBLE_LIMIT);
    expect(run.result.stars).toBe(0);
    expect(allEvents(run, 'wobbled')).toHaveLength(WOBBLE_LIMIT);
    expect(allEvents(run, 'tipped')).toHaveLength(1);
  });

  it('mastery is detected', () => {
    const good = runAttempt(
      cartRun,
      'challenge',
      2,
      playBot(cartRun, cartRunBot, 'perfect', 'challenge', 2).inputs,
    );
    const state: CartRunState = good.attempt.state;
    expect(good.result.cleared).toBe(true);
    expect(state.wobbles).toBe(0);
    expect(good.result.mastery).toBe(true);
    expect(good.result.cans).toBe(good.result.cansTotal);
    expect(good.result.stars).toBe(3);
    // A clear with a wobble on the way is no mastery.
    const seed = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => {
      const r = playBot(cartRun, cartRunBot, 'reasonable', 'normal', n).result;
      return r.cleared && r.score > 0;
    });
    if (seed === undefined) throw new Error('no wobbly clear');
    const fair = runAttempt(
      cartRun,
      'normal',
      seed,
      playBot(cartRun, cartRunBot, 'reasonable', 'normal', seed).inputs,
    );
    expect(fair.result.cleared).toBe(true);
    expect(fair.result.score).toBeGreaterThan(0);
    expect(fair.result.mastery).toBe(false);
    expect(fair.result.stars).toBeLessThan(3);
  }, 30_000);

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(cartRun, cartRunBot, 'reasonable', 'challenge', 3);
    const a = runAttempt(cartRun, 'challenge', 3, inputs);
    const b = runAttempt(cartRun, 'challenge', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(cartRun, 'challenge', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  }, 30_000);
});
