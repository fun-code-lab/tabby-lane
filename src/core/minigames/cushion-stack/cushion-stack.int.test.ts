// Whole attempts of Cushion Tower through the attempt frame (FR-5, FR-6, FR-9, FR-18). The clearing
// scripts are the inputs a bot gave, replayed as plain input lists, so they keep working when the
// balance is tuned.
import { describe, expect, it } from 'vitest';
import { cushionStackBot } from '../../../../tests/support/bots/cushion-stack';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { CUSHION_STACK_BALANCE } from '../../balance/cushion-stack';
import { DIFFICULTIES } from '../../balance/difficulty';
import { hashAttempt } from '../../framework/attempt';
import { cushionStack, LAYOUTS } from '.';

const par = (d: (typeof DIFFICULTIES)[number]): number =>
  LAYOUTS[CUSHION_STACK_BALANCE[d].layout].par;

describe('cushion-stack attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(cushionStack, cushionStackBot, 'perfect', 'normal', 5);
    const run = runAttempt(cushionStack, 'normal', 5, inputs);
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.stars).toBeGreaterThanOrEqual(1);
    expect(allEvents(run, 'treatGrabbed')).toHaveLength(1);
    expect(allEvents(run, 'pushed')).toHaveLength(par('normal'));
    expect(allEvents(run, 'bodyLanded').length).toBeGreaterThan(0);
  });

  it('a scripted run fails it', () => {
    // Pushing the stool along the floor and back, never climbing: the owner comes home.
    const dawdle = script().hold('right', 300).hold('left', 300);
    const run = runAttempt(cushionStack, 'normal', 5, dawdle, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'timeOut', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    expect(allEvents(run, 'pushed').length).toBeGreaterThan(0);
    expect(allEvents(run, 'ownerFootsteps')).toHaveLength(1);
    expect(allEvents(run, 'ownerKeys')).toHaveLength(1);
    expect(allEvents(run, 'treatGrabbed')).toHaveLength(0);
  });

  it('mastery is detected', () => {
    // The perfect player clears in par pushes and takes every can: three stars.
    const best = playBot(cushionStack, cushionStackBot, 'perfect', 'normal', 5).result;
    expect(best.cleared).toBe(true);
    expect(best.score).toBe(par('normal'));
    expect(best.mastery).toBe(true);
    expect(best.cans).toBe(best.cansTotal);
    expect(best.stars).toBe(3);
    // A reasonable player that clears with pushes to spare gets no mastery.
    let over = false;
    for (let seed = 1; seed <= 40 && !over; seed++) {
      const r = playBot(cushionStack, cushionStackBot, 'reasonable', 'normal', seed).result;
      if (r.cleared && r.score > par('normal')) {
        over = true;
        expect(r.mastery).toBe(false);
        expect(r.stars).toBeLessThan(3);
      }
    }
    expect(over).toBe(true);
    // Every level can be mastered.
    for (const difficulty of DIFFICULTIES) {
      for (let seed = 1; seed <= 5; seed++) {
        const r = playBot(cushionStack, cushionStackBot, 'perfect', difficulty, seed).result;
        expect(r.stars, `${difficulty} seed ${seed}`).toBe(3);
      }
    }
  }, 30_000);

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(cushionStack, cushionStackBot, 'reasonable', 'normal', 3);
    const a = runAttempt(cushionStack, 'normal', 3, inputs);
    const b = runAttempt(cushionStack, 'normal', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    // Another seed puts the ball somewhere else.
    const other = runAttempt(cushionStack, 'normal', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
