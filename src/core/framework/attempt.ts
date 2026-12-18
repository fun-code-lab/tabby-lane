// One attempt at a minigame (FR-5, FR-9, SPEC §6.3): time limit, status, instant restart with the
// same seed, the final result and its stars. No pause here: the session simply stops stepping.
import type { Difficulty } from '../balance/difficulty';
import { byDifficulty } from '../balance/difficulty';
import type { GameInput } from '../game-input';
import { hashData } from '../math/hash';
import type { AttemptEndedEvent, EndReason, SimEvent, TimeLostEvent } from './events';
import { isEvent } from './events';
import type { AttemptResult, MinigameDef } from './minigame';
import type { Stars } from './stars';
import { starsFor } from './stars';

export type AttemptStatus = 'running' | 'cleared' | 'failed' | 'quit';

export interface Attempt<S> {
  readonly def: MinigameDef<S, string>;
  /** Every attempt of this run starts from this seed (FR-9). */
  readonly seed: number;
  /** Level of the current attempt; a change applies from the next one (FR-7). */
  difficulty: Difficulty;
  /** 1 for the first attempt, +1 on each restart. */
  attempts: number;
  state: S;
  /** Steps played in the current attempt. */
  steps: number;
  /** Steps taken off the time left by `timeLost` events. */
  timeLost: number;
  /** Time limit of the current attempt, from the minigame's balance table. */
  timeLimit: number;
  status: AttemptStatus;
  /** Why it ended; `null` while running. */
  endReason: EndReason | null;
}

/** The result of an attempt as the results card and the save see it. */
export interface FinalResult extends AttemptResult {
  readonly status: AttemptStatus;
  readonly endReason: EndReason | null;
  readonly stars: Stars;
}

function timeLimitOf<S>(def: MinigameDef<S, string>, difficulty: Difficulty): number {
  const limit = byDifficulty(def.balance, difficulty).timeLimitSteps;
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`${def.id}: timeLimitSteps on ${difficulty} must be a positive integer`);
  }
  return limit;
}

export function createAttempt<S>(
  def: MinigameDef<S, string>,
  difficulty: Difficulty,
  seed: number,
): Attempt<S> {
  return {
    def,
    seed,
    difficulty,
    attempts: 1,
    state: def.create(seed, difficulty),
    steps: 0,
    timeLost: 0,
    timeLimit: timeLimitOf(def, difficulty),
    status: 'running',
    endReason: null,
  };
}

/** Steps of time left (never negative). */
export const timeLeft = (a: Attempt<unknown>): number =>
  Math.max(0, a.timeLimit - a.steps - a.timeLost);

function end<S>(
  a: Attempt<S>,
  status: AttemptEndedEvent['status'],
  reason: EndReason,
): AttemptEndedEvent {
  a.status = status;
  a.endReason = reason;
  return { type: 'attemptEnded', status, reason };
}

/**
 * Advances one step. Returns the minigame's events, plus `attemptEnded` on the step the attempt
 * ends. A minigame that clears or fails on the last step of the time keeps its own outcome.
 * Once ended, does nothing and returns no events.
 */
export function stepAttempt<S>(a: Attempt<S>, input: GameInput): SimEvent[] {
  if (a.status !== 'running') return [];
  // Copied: a minigame may return an array it reuses.
  const events = [...a.def.step(a.state, input)];
  a.steps++;
  for (const e of events.filter(isEvent<TimeLostEvent>('timeLost'))) {
    a.timeLost += Math.max(0, e.steps);
  }

  const status = a.def.status(a.state);
  if (status === 'cleared') events.push(end(a, 'cleared', 'goal'));
  else if (status === 'failed') events.push(end(a, 'failed', 'failure'));
  else if (timeLeft(a) === 0) {
    events.push(a.def.survival ? end(a, 'cleared', 'survived') : end(a, 'failed', 'timeOut'));
  }
  return events;
}

/**
 * Instant restart (FR-5): a new state from the same seed, the attempt counter +1. `difficulty`
 * is the level chosen since the last attempt (FR-7); it defaults to the current one.
 */
export function restartAttempt<S>(a: Attempt<S>, difficulty: Difficulty = a.difficulty): void {
  a.timeLimit = timeLimitOf(a.def, difficulty);
  a.difficulty = difficulty;
  a.state = a.def.create(a.seed, difficulty);
  a.attempts++;
  a.steps = 0;
  a.timeLost = 0;
  a.status = 'running';
  a.endReason = null;
}

/** Leaves a running attempt from the pause menu (FR-5). Returns no event if it already ended. */
export function quitAttempt(a: Attempt<unknown>): AttemptEndedEvent[] {
  return a.status === 'running' ? [end(a, 'quit', 'quit')] : [];
}

/**
 * The result so far. `cleared` and `steps` come from the attempt (a survival clear, a time out);
 * cans, mastery and score from the minigame. Stars are 0 unless cleared.
 */
export function attemptResult(a: Attempt<unknown>): FinalResult {
  const own = a.def.result(a.state);
  const cleared = a.status === 'cleared';
  const result = { ...own, cleared, steps: a.steps };
  return { ...result, status: a.status, endReason: a.endReason, stars: starsFor(result) };
}

/** Stable hash of the attempt and its minigame state (FR-9: same inputs, same hash). */
export function hashAttempt(a: Attempt<unknown>): string {
  return hashData({
    id: a.def.id,
    difficulty: a.difficulty,
    seed: a.seed,
    steps: a.steps,
    timeLost: a.timeLost,
    status: a.status,
    state: a.def.hash(a.state),
  });
}
