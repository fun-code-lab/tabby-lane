// Plays a whole attempt of a minigame from an input script: `runAttempt(def, difficulty, seed, script)`.
import type { Difficulty } from '../../src/core/balance/difficulty';
import type { Attempt, FinalResult } from '../../src/core/framework/attempt';
import { attemptResult, createAttempt, stepAttempt } from '../../src/core/framework/attempt';
import type { SimEvent } from '../../src/core/framework/events';
import type { MinigameDef } from '../../src/core/framework/minigame';
import type { GameInput } from '../../src/core/game-input';
import { NO_INPUT } from '../../src/core/game-input';
import { gameInputs } from './game-input';
import type { Script } from './script';

export interface RunOptions {
  /** After the script, keep stepping with no input until the attempt ends (default false). */
  readonly untilEnd?: boolean;
}

export interface AttemptRun<S> {
  readonly attempt: Attempt<S>;
  /** Events of every step played, in order (index = step of this run). */
  readonly events: readonly (readonly SimEvent[])[];
  readonly result: FinalResult;
}

const inputsOf = (inputs: Script | readonly GameInput[]): readonly GameInput[] =>
  'build' in inputs ? gameInputs(inputs) : inputs;

/**
 * Steps an existing attempt with `inputs` until they run out or the attempt ends (then, with
 * `untilEnd`, with no input until it ends: the time limit guarantees it does).
 */
export function playAttempt<S>(
  attempt: Attempt<S>,
  inputs: Script | readonly GameInput[],
  options: RunOptions = {},
): AttemptRun<S> {
  const events: SimEvent[][] = [];
  for (const input of inputsOf(inputs)) {
    if (attempt.status !== 'running') break;
    events.push(stepAttempt(attempt, input));
  }
  if (options.untilEnd === true) {
    while (attempt.status === 'running') events.push(stepAttempt(attempt, NO_INPUT));
  }
  return { attempt, events, result: attemptResult(attempt) };
}

/** Creates an attempt of `def` and plays `inputs` on it. */
export function runAttempt<S>(
  def: MinigameDef<S, string>,
  difficulty: Difficulty,
  seed: number,
  inputs: Script | readonly GameInput[],
  options: RunOptions = {},
): AttemptRun<S> {
  return playAttempt(createAttempt(def, difficulty, seed), inputs, options);
}

/** Every event of a run, flattened, optionally of one type. */
export const allEvents = (run: AttemptRun<unknown>, type?: string): SimEvent[] =>
  run.events.flat().filter((e) => type === undefined || e.type === type);
