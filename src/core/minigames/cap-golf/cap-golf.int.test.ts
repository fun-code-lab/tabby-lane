// Whole attempts of Bottle-Cap Golf through the attempt frame (FR-5, FR-6, FR-9, FR-14). The
// clearing scripts are the inputs a bot gave, replayed as plain input lists, so they keep working
// when the balance is tuned.
import { describe, expect, it } from 'vitest';
import { capGolfBot } from '../../../../tests/support/bots/cap-golf';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { CAP_GOLF_BALANCE } from '../../balance/cap-golf';
import { hashAttempt } from '../../framework/attempt';
import { capGolf, parTotal, strokeLimit, totalStrokes } from '.';

describe('cap-golf attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(capGolf, capGolfBot, 'perfect', 'normal', 5);
    const run = runAttempt(capGolf, 'normal', 5, inputs);
    // The third hole is the goal, well before the time runs out.
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(run.result.steps).toBeLessThan(CAP_GOLF_BALANCE.normal.timeLimitSteps);
    expect(allEvents(run, 'capHoled')).toHaveLength(3);
    expect(allEvents(run, 'holeStart')).toHaveLength(2);
    expect(run.result.stars).toBe(3);
  });

  it('a scripted run fails it', () => {
    // A cat that never swats: the time runs out.
    const idle = script().wait(CAP_GOLF_BALANCE.normal.timeLimitSteps);
    const run = runAttempt(capGolf, 'normal', 5, idle, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'timeOut', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    // A cat that only taps the cap: every stroke allowed is spent short of the first hole.
    let taps = script();
    for (let i = 0; i < 30; i++) taps = taps.tap('action', 79);
    const tapped = runAttempt(capGolf, 'normal', 5, taps, { untilEnd: true });
    expect(tapped.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'failure', cleared: false }),
    );
    expect(allEvents(tapped, 'outOfStrokes')).toHaveLength(1);
    expect(totalStrokes(tapped.attempt.state)).toBe(strokeLimit(tapped.attempt.state));
    expect(allEvents(tapped, 'capHoled')).toEqual([]);
  });

  it('mastery is detected', () => {
    const perfect = runAttempt(
      capGolf,
      'challenge',
      3,
      playBot(capGolf, capGolfBot, 'perfect', 'challenge', 3).inputs,
    );
    expect(perfect.result).toEqual(
      expect.objectContaining({ cleared: true, mastery: true, cans: 3, stars: 3 }),
    );
    expect(totalStrokes(perfect.attempt.state)).toBeLessThanOrEqual(
      parTotal(CAP_GOLF_BALANCE.challenge),
    );
    // The reasonable bot clears this seed, but over par.
    const good = runAttempt(
      capGolf,
      'normal',
      6,
      playBot(capGolf, capGolfBot, 'reasonable', 'normal', 6).inputs,
    );
    expect(good.result).toEqual(expect.objectContaining({ cleared: true, mastery: false }));
    expect(good.result.stars).toBeLessThan(3);
    expect(totalStrokes(good.attempt.state)).toBeGreaterThan(parTotal(CAP_GOLF_BALANCE.normal));
  });

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(capGolf, capGolfBot, 'reasonable', 'normal', 16);
    const a = runAttempt(capGolf, 'normal', 16, inputs);
    const b = runAttempt(capGolf, 'normal', 16, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    // Another seed sends the dog at other times.
    const other = runAttempt(capGolf, 'normal', 17, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  });
});
