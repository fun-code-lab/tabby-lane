// Whole attempts of Strike a Pose through the attempt frame (FR-5, FR-6, FR-9, FR-17). The
// clearing scripts are the inputs a bot gave, replayed as plain input lists, so they keep working
// when the balance is tuned.
import { describe, expect, it } from 'vitest';
import { plushShopBot } from '../../../../tests/support/bots/plush-shop';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { DIFFICULTIES } from '../../balance/difficulty';
import { SUSPICION_LIMIT } from '../../balance/plush-shop';
import { hashAttempt } from '../../framework/attempt';
import { plushShop } from '.';

describe('plush-shop attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(plushShop, plushShopBot, 'perfect', 'normal', 5);
    const run = runAttempt(plushShop, 'normal', 5, inputs);
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.stars).toBeGreaterThanOrEqual(1);
    expect(allEvents(run, 'stockroomReached')).toHaveLength(1);
    expect(allEvents(run, 'look').length).toBeGreaterThan(0);
  });

  it('a scripted run fails it', () => {
    // Dawdling near the door, now walking, now standing about: the clerk sees a cat that is no
    // plush on three looks and catches it long before the stockroom.
    let dawdle = script();
    for (let i = 0; i < 40; i++)
      dawdle = dawdle.hold('right', 20).wait(20).hold('left', 20).wait(20);
    const run = runAttempt(plushShop, 'normal', 5, dawdle, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'failure', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    expect(allEvents(run, 'suspicion')).toHaveLength(SUSPICION_LIMIT);
    expect(allEvents(run, 'caught')).toHaveLength(1);
    expect(allEvents(run, 'stockroomReached')).toHaveLength(0);
  });

  it('mastery is detected', () => {
    // The perfect player is never seen and paws down every can: three stars.
    const best = playBot(plushShop, plushShopBot, 'perfect', 'normal', 5).result;
    expect(best.cleared).toBe(true);
    expect(best.score).toBe(0);
    expect(best.mastery).toBe(true);
    expect(best.cans).toBe(best.cansTotal);
    expect(best.stars).toBe(3);
    // A reasonable player that clears after being seen gets no mastery.
    let seen = false;
    for (let seed = 1; seed <= 40 && !seen; seed++) {
      const r = playBot(plushShop, plushShopBot, 'reasonable', 'normal', seed).result;
      if (r.cleared && r.score > 0) {
        seen = true;
        expect(r.mastery).toBe(false);
        expect(r.stars).toBeLessThan(3);
      }
    }
    expect(seen).toBe(true);
    // Every level can be mastered.
    for (const difficulty of DIFFICULTIES) {
      for (let seed = 1; seed <= 10; seed++) {
        const r = playBot(plushShop, plushShopBot, 'perfect', difficulty, seed).result;
        expect(r.stars, `${difficulty} seed ${seed}`).toBe(3);
      }
    }
  });

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(plushShop, plushShopBot, 'reasonable', 'normal', 3);
    const a = runAttempt(plushShop, 'normal', 3, inputs);
    const b = runAttempt(plushShop, 'normal', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(plushShop, 'normal', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
