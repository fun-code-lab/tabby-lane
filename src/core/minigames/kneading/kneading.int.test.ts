// Whole attempts of Biscuit Making through the attempt frame (FR-5, FR-6, FR-9, FR-13). The
// clearing scripts are the inputs a bot gave, replayed as plain input lists, so they keep working
// when the balance is tuned.
import { describe, expect, it } from 'vitest';
import { kneadingBot } from '../../../../tests/support/bots/kneading';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { KNEADING_BALANCE, MASTERY_HIT_PERCENT } from '../../balance/kneading';
import { hashAttempt } from '../../framework/attempt';
import type { KneadingState } from '.';
import { kneading } from '.';

const hitPercent = (s: KneadingState): number => (100 * s.hits) / s.chart.beats.length;

describe('kneading attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(kneading, kneadingBot, 'perfect', 'normal', 5);
    const run = runAttempt(kneading, 'normal', 5, inputs);
    // The chart's end is the goal, well before the time runs out.
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.steps).toBeLessThan(KNEADING_BALANCE.normal.timeLimitSteps);
    expect(allEvents(run, 'pawHit')).toHaveLength(run.attempt.state.chart.beats.length);
    expect(allEvents(run, 'chartEnded')).toHaveLength(1);
    expect(run.result.stars).toBe(3);
  });

  it('a scripted run fails it', () => {
    // A cat that never kneads: every beat is missed until the owner wakes up.
    const idle = script().wait(KNEADING_BALANCE.normal.timeLimitSteps);
    const run = runAttempt(kneading, 'normal', 5, idle, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'failure', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    expect(allEvents(run, 'ownerWoke')).toHaveLength(1);
    expect(allEvents(run, 'beatMissed')).toHaveLength(
      Math.ceil(1 / KNEADING_BALANCE.normal.stirPerMiss),
    );
    // Kneading on the wrong beats: a press every 10 steps, alternating paws.
    let mash = script().wait(KNEADING_BALANCE.normal.leadInSteps + 3);
    for (let i = 0; i < 60; i++) mash = mash.tap(i % 2 ? 'right' : 'left', 9);
    const off = runAttempt(kneading, 'normal', 5, mash, { untilEnd: true });
    expect(off.result.status).toBe('failed');
    expect(allEvents(off, 'pawStray').length).toBeGreaterThan(0);
  });

  it('mastery is detected', () => {
    const perfect = runAttempt(
      kneading,
      'challenge',
      3,
      playBot(kneading, kneadingBot, 'perfect', 'challenge', 3).inputs,
    );
    expect(perfect.result).toEqual(
      expect.objectContaining({ cleared: true, mastery: true, cans: 3, stars: 3 }),
    );
    // The reasonable bot clears this seed with every dream bubble but misses too many beats.
    const good = runAttempt(
      kneading,
      'challenge',
      3,
      playBot(kneading, kneadingBot, 'reasonable', 'challenge', 3).inputs,
    );
    expect(good.result).toEqual(
      expect.objectContaining({ cleared: true, mastery: false, cans: 3, stars: 2 }),
    );
    expect(hitPercent(good.attempt.state)).toBeLessThan(MASTERY_HIT_PERCENT);
  });

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(kneading, kneadingBot, 'reasonable', 'normal', 11);
    const a = runAttempt(kneading, 'normal', 11, inputs);
    const b = runAttempt(kneading, 'normal', 11, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(kneading, 'normal', 12, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
