import { describe, expect, it } from 'vitest';
import { gameInputs } from '../../../tests/support/game-input';
import { allEvents, playAttempt, runAttempt } from '../../../tests/support/run-attempt';
import { script } from '../../../tests/support/script';
import {
  STUMBLE_STEPS,
  SURVIVAL_TEST_MINIGAME,
  TEST_BALANCE,
  TEST_CANS,
  TEST_MINIGAME,
  testMinigame,
} from '../../../tests/support/test-minigame';
import { DIFFICULTIES } from '../balance/difficulty';
import { NO_INPUT } from '../game-input';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  quitAttempt,
  restartAttempt,
  stepAttempt,
  timeLeft,
} from './attempt';

const SEED = 1234;
const limit = (d: keyof typeof TEST_BALANCE): number => TEST_BALANCE[d].timeLimitSteps;
/** Walks right far enough to reach any goal of `d` (stops early when the attempt ends). */
const walkToGoal = (d: keyof typeof TEST_BALANCE) =>
  script().hold('right', TEST_BALANCE[d].goal + TEST_BALANCE[d].goalSpread);

describe('attempt', () => {
  it('times out, clears, fails and restarts with the same seed', () => {
    // Times out: standing still until the limit is a fail by time.
    const idle = runAttempt(TEST_MINIGAME, 'normal', SEED, script().wait(1), { untilEnd: true });
    expect(idle.attempt.status).toBe('failed');
    expect(idle.attempt.endReason).toBe('timeOut');
    expect(idle.attempt.steps).toBe(limit('normal'));
    expect(timeLeft(idle.attempt)).toBe(0);
    expect(idle.result).toMatchObject({ cleared: false, stars: 0, status: 'failed' });
    expect(allEvents(idle, 'attemptEnded')).toEqual([
      { type: 'attemptEnded', status: 'failed', reason: 'timeOut' },
    ]);
    // The ending event comes on the last step.
    expect(idle.events.at(-1)).toContainEqual(expect.objectContaining({ type: 'attemptEnded' }));

    // Clears: walking to the goal, collecting every can on the way.
    const clear = runAttempt(TEST_MINIGAME, 'normal', SEED, walkToGoal('normal'));
    expect(clear.attempt.status).toBe('cleared');
    expect(clear.attempt.endReason).toBe('goal');
    expect(clear.result).toMatchObject({
      cleared: true,
      cans: TEST_CANS.length,
      mastery: true,
      stars: 3,
    });
    expect(allEvents(clear, 'canCollected')).toHaveLength(TEST_CANS.length);
    expect(clear.result.steps).toBe(clear.attempt.steps);
    expect(clear.attempt.steps).toBe(clear.attempt.state.goal);

    // Fails: the minigame's own failure ends the attempt at once.
    const fail = runAttempt(TEST_MINIGAME, 'normal', SEED, script().hold('right', 5).tap('action'));
    expect(fail.attempt.status).toBe('failed');
    expect(fail.attempt.endReason).toBe('failure');
    expect(fail.attempt.steps).toBe(6);
    expect(fail.result.stars).toBe(0);
    // Steps after the end do nothing.
    expect(stepAttempt(fail.attempt, gameInputs(script().hold('right', 1))[0] ?? NO_INPUT)).toEqual(
      [],
    );
    expect(fail.attempt.steps).toBe(6);

    // Restarts: a new state from the same seed, the counter goes up, time is full again.
    const a = fail.attempt;
    const fresh = createAttempt(TEST_MINIGAME, 'normal', SEED);
    restartAttempt(a);
    expect(a.attempts).toBe(2);
    expect(a.seed).toBe(SEED);
    expect(a.status).toBe('running');
    expect(a.endReason).toBeNull();
    expect(a.steps).toBe(0);
    expect(timeLeft(a)).toBe(limit('normal'));
    expect(TEST_MINIGAME.hash(a.state)).toBe(TEST_MINIGAME.hash(fresh.state));
    expect(hashAttempt(a)).toBe(hashAttempt(fresh));
    // …and the same inputs then give the same run as a first attempt.
    const again = playAttempt(a, walkToGoal('normal'));
    const first = runAttempt(TEST_MINIGAME, 'normal', SEED, walkToGoal('normal'));
    expect(hashAttempt(again.attempt)).toBe(hashAttempt(first.attempt));
    expect(again.result).toEqual(first.result);
    restartAttempt(a);
    expect(a.attempts).toBe(3);
  });

  it('survival minigames clear on time out', () => {
    for (const d of DIFFICULTIES) {
      const run = runAttempt(SURVIVAL_TEST_MINIGAME, d, SEED, walkToGoal(d), { untilEnd: true });
      expect(run.attempt.status).toBe('cleared');
      expect(run.attempt.endReason).toBe('survived');
      expect(run.attempt.steps).toBe(limit(d));
      // The minigame itself never reports a clear; the attempt does.
      expect(SURVIVAL_TEST_MINIGAME.result(run.attempt.state).cleared).toBe(false);
      expect(run.result.cleared).toBe(true);
      expect(run.result.stars).toBeGreaterThanOrEqual(1);
    }
    // Its own failure still fails it before the time.
    const fail = runAttempt(SURVIVAL_TEST_MINIGAME, 'normal', SEED, script().tap('action'));
    expect(fail.attempt.status).toBe('failed');
    expect(fail.attempt.endReason).toBe('failure');
  });

  it('a non-survival minigame does not clear on time out, even with every can', () => {
    const run = runAttempt(TEST_MINIGAME, 'normal', SEED, script().hold('right', 35), {
      untilEnd: true,
    });
    expect(run.result).toMatchObject({
      cleared: false,
      cans: TEST_CANS.length,
      stars: 0,
      endReason: 'timeOut',
    });
  });

  it('time lost by setbacks shortens the attempt', () => {
    const run = runAttempt(TEST_MINIGAME, 'normal', SEED, script().tap('jump').tap('jump'), {
      untilEnd: true,
    });
    expect(allEvents(run, 'setback')).toHaveLength(2);
    expect(run.attempt.timeLost).toBe(2 * STUMBLE_STEPS);
    expect(run.attempt.steps).toBe(limit('normal') - 2 * STUMBLE_STEPS);
    expect(run.attempt.endReason).toBe('timeOut');
  });

  it('a clear on the last step of the time is a clear', () => {
    const def = testMinigame();
    const a = createAttempt(def, 'normal', SEED);
    // Waste time so that the goal is reached exactly on the last step.
    const wait = limit('normal') - a.state.goal;
    const run = playAttempt(a, script().wait(wait).hold('right', a.state.goal));
    expect(run.attempt.steps).toBe(limit('normal'));
    expect(run.attempt.endReason).toBe('goal');
    expect(run.result).toMatchObject({ cleared: true, mastery: false, stars: 2 });
  });

  it('a changed difficulty applies from the next attempt', () => {
    const a = createAttempt(TEST_MINIGAME, 'normal', SEED);
    stepAttempt(a, NO_INPUT);
    expect(a.difficulty).toBe('normal');
    restartAttempt(a, 'challenge');
    expect(a.difficulty).toBe('challenge');
    expect(a.timeLimit).toBe(limit('challenge'));
    expect(a.state.tuning).toBe(TEST_BALANCE.challenge);
    expect(a.attempts).toBe(2);
  });

  it('quits a running attempt once', () => {
    const a = createAttempt(TEST_MINIGAME, 'relaxed', SEED);
    stepAttempt(a, NO_INPUT);
    expect(quitAttempt(a)).toEqual([{ type: 'attemptEnded', status: 'quit', reason: 'quit' }]);
    expect(attemptResult(a)).toMatchObject({
      status: 'quit',
      endReason: 'quit',
      cleared: false,
      stars: 0,
    });
    expect(quitAttempt(a)).toEqual([]);
    expect(stepAttempt(a, NO_INPUT)).toEqual([]);
  });

  it('reports the result so far while running', () => {
    const run = runAttempt(TEST_MINIGAME, 'relaxed', SEED, script().hold('right', 15));
    expect(run.result).toMatchObject({
      status: 'running',
      endReason: null,
      cleared: false,
      cans: 1,
      cansTotal: TEST_CANS.length,
      steps: 15,
      score: 15,
      stars: 0,
    });
  });

  it('the same seed and inputs give the same hash; another seed does not', () => {
    const inputs = script().hold('right', 12).tap('jump').hold('left', 3).hold('right', 20);
    const a = runAttempt(TEST_MINIGAME, 'challenge', 99, inputs);
    const b = runAttempt(TEST_MINIGAME, 'challenge', 99, inputs);
    expect(hashAttempt(a.attempt)).toBe(hashAttempt(b.attempt));
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) =>
      TEST_MINIGAME.hash(createAttempt(TEST_MINIGAME, 'normal', seed).state),
    );
    expect(new Set(seeds).size).toBeGreaterThan(1);
  });

  it('rejects a balance table without a valid time limit', () => {
    const broken = {
      ...TEST_MINIGAME,
      balance: { ...TEST_BALANCE, challenge: { ...TEST_BALANCE.challenge, timeLimitSteps: 0 } },
    };
    expect(() => createAttempt(broken, 'challenge', SEED)).toThrow(/timeLimitSteps on challenge/);
    const a = createAttempt(broken, 'normal', SEED);
    expect(() => {
      restartAttempt(a, 'challenge');
    }).toThrow(/positive integer/);
    // A refused restart leaves the attempt as it was.
    expect(a.difficulty).toBe('normal');
    expect(a.attempts).toBe(1);
  });
});
