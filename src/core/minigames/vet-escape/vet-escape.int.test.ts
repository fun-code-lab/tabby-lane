// Whole attempts of Vet Escape through the attempt frame (FR-5, FR-6, FR-9, FR-22). The clearing
// scripts are the inputs a bot gave, replayed as plain input lists, so they keep working when the
// balance is tuned.
import { describe, expect, it } from 'vitest';
import { vetEscapeBot } from '../../../../tests/support/bots/vet-escape';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import { VET_ESCAPE_BALANCE } from '../../balance/vet-escape';
import { attemptResult, createAttempt, hashAttempt, stepAttempt } from '../../framework/attempt';
import { NO_INPUT } from '../../game-input';
import { vetEscape } from '.';

describe('vet-escape attempts', () => {
  it('a scripted run clears it', () => {
    const { inputs } = playBot(vetEscape, vetEscapeBot, 'perfect', 'normal', 2);
    const run = runAttempt(vetEscape, 'normal', 2, inputs);
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'cleared', endReason: 'goal', cleared: true }),
    );
    expect(
      allEvents(run, 'sectionCleared').map((e) => (e as unknown as { section: string }).section),
    ).toEqual(['waiting', 'storeroom', 'corridor']);
    expect(allEvents(run, 'checkpoint')).toHaveLength(2);
    expect(allEvents(run, 'escaped')).toHaveLength(1);
    expect(run.result.stars).toBeGreaterThanOrEqual(1);
  }, 30_000);

  it('a scripted run fails it', () => {
    // Waiting by the exam-room door: the time runs out.
    const wait = script().wait(VET_ESCAPE_BALANCE.normal.timeLimitSteps);
    const run = runAttempt(vetEscape, 'normal', 2, wait, { untilEnd: true });
    expect(run.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'timeOut', cleared: false }),
    );
    expect(run.result.stars).toBe(0);
    expect(allEvents(run, 'escaped')).toHaveLength(0);
  });

  it('mastery is detected', () => {
    const fast = playBot(vetEscape, vetEscapeBot, 'perfect', 'normal', 2).result;
    expect(fast.cleared).toBe(true);
    expect(fast.score).toBe(0);
    expect(fast.steps).toBeLessThanOrEqual(VET_ESCAPE_BALANCE.normal.masterySteps);
    expect(fast.mastery).toBe(true);
    // The same escape after dawdling by the door for 30 s is past the target time: no mastery.
    const attempt = createAttempt(vetEscape, 'normal', 2);
    for (let i = 0; i < 1800; i++) stepAttempt(attempt, NO_INPUT);
    const player = vetEscapeBot.player('perfect', 2);
    while (attempt.status === 'running') stepAttempt(attempt, player(attempt.state));
    const slow = attemptResult(attempt);
    expect(slow.cleared).toBe(true);
    expect(slow.steps).toBeGreaterThan(VET_ESCAPE_BALANCE.normal.masterySteps);
    expect(slow.mastery).toBe(false);
    expect(slow.stars).toBeLessThan(3);
    // Caught on the way: no mastery either, even when cleared.
    const caught = [1, 2, 3, 4, 5, 6, 7, 8]
      .map((seed) => playBot(vetEscape, vetEscapeBot, 'reasonable', 'normal', seed).result)
      .find((r) => r.cleared && r.score > 0);
    expect(caught).toBeDefined();
    expect(caught?.mastery).toBe(false);
  }, 60_000);

  it('the same seed and inputs give the same hash', () => {
    const { inputs } = playBot(vetEscape, vetEscapeBot, 'reasonable', 'normal', 3);
    const a = runAttempt(vetEscape, 'normal', 3, inputs);
    const b = runAttempt(vetEscape, 'normal', 3, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    expect(a.result).toEqual(b.result);
    const other = runAttempt(vetEscape, 'normal', 4, inputs);
    expect(hashAttempt(other.attempt)).not.toBe(hashAttempt(a.attempt));
  }, 30_000);
});
