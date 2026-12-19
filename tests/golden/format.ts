// Golden runs (SPEC §8, PLAN P2.S13): a recorded attempt or street walk (seed + input script) with
// the hash and result it must end with. The runs are data in `tests/golden/runs/`; this module
// reads and replays them, for `golden.int.test.ts`, the determinism tests (Node and browsers) and
// `scripts/golden-update.ts`.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Difficulty } from '../../src/core/balance/difficulty';
import { catFeetX, catFeetY } from '../../src/core/cat/controller';
import type { Attempt, FinalResult } from '../../src/core/framework/attempt';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../../src/core/framework/attempt';
import type { SimEvent } from '../../src/core/framework/events';
import type { MinigameId } from '../../src/core/framework/minigame';
import { registry } from '../../src/core/framework/registry';
import type { GameInput } from '../../src/core/game-input';
import type { PlaceId } from '../../src/core/street/places';
import { createStreet, hashStreet, stepStreet } from '../../src/core/street/street';

export const GOLDEN_DIR = resolve(import.meta.dirname, 'runs');

/**
 * `keys` held for `steps` steps: `L` `R` `U` `D` `A` are left, right, up, down and action; `j` and
 * `a` mark a jump or action press (always a run of one step). `""` is no input.
 */
export type InputRun = readonly [keys: string, steps: number];

export interface StreetResult {
  readonly steps: number;
  readonly catX: number;
  readonly catY: number;
  readonly nearPlace: PlaceId | null;
  /** Places entered, oldest first. */
  readonly entered: readonly PlaceId[];
  /** Times a pigeon took off. */
  readonly flights: number;
}

export interface MinigameGolden {
  readonly kind: 'minigame';
  readonly minigame: MinigameId;
  readonly difficulty: Difficulty;
  readonly seed: number;
  readonly inputs: readonly InputRun[];
  readonly hash: string;
  readonly result: FinalResult;
}

export interface StreetGolden {
  readonly kind: 'street';
  readonly seed: number;
  readonly inputs: readonly InputRun[];
  readonly hash: string;
  readonly result: StreetResult;
}

export type GoldenRun = MinigameGolden | StreetGolden;

/** What is needed to play a run: everything but what it must end with. */
export type GoldenScript =
  Omit<MinigameGolden, 'hash' | 'result'> | Omit<StreetGolden, 'hash' | 'result'>;

export function encodeInput(i: GameInput): string {
  const held =
    (i.left ? 'L' : '') +
    (i.right ? 'R' : '') +
    (i.up ? 'U' : '') +
    (i.down ? 'D' : '') +
    (i.action ? 'A' : '');
  return held + (i.jumpPressed ? 'j' : '') + (i.actionPressed ? 'a' : '');
}

export function decodeInput(keys: string): GameInput {
  if (!/^L?R?U?D?A?j?a?$/.test(keys)) throw new Error(`bad input keys "${keys}"`);
  return {
    left: keys.includes('L'),
    right: keys.includes('R'),
    up: keys.includes('U'),
    down: keys.includes('D'),
    action: keys.includes('A'),
    jumpPressed: keys.includes('j'),
    actionPressed: keys.includes('a'),
  };
}

/** Consecutive equal inputs become one run; a step with a press stays a run of its own. */
export function encodeInputs(inputs: readonly GameInput[]): InputRun[] {
  const runs: [string, number][] = [];
  for (const input of inputs) {
    const keys = encodeInput(input);
    const last = runs[runs.length - 1];
    if (last?.[0] === keys && !input.jumpPressed && !input.actionPressed) last[1]++;
    else runs.push([keys, 1]);
  }
  return runs;
}

export const decodeInputs = (runs: readonly InputRun[]): GameInput[] =>
  runs.flatMap(([keys, steps]) => Array.from({ length: steps }, () => decodeInput(keys)));

/** A simulation being replayed, one step at a time. */
export interface Playback {
  step(input: GameInput): readonly SimEvent[];
  hash(): string;
  result(): FinalResult | StreetResult;
}

export function attemptPlayback(attempt: Attempt<unknown>): Playback {
  return {
    step: (input) => stepAttempt(attempt, input),
    hash: () => hashAttempt(attempt),
    result: () => attemptResult(attempt),
  };
}

export function streetPlayback(seed: number): Playback {
  const street = createStreet({ seed });
  const entered: PlaceId[] = [];
  let flights = 0;
  return {
    step(input) {
      const events = stepStreet(street, input);
      for (const event of events) {
        if (event.type === 'enterPlace') entered.push(event.place);
        if (event.type === 'pigeonFlew') flights++;
      }
      return events;
    },
    hash: () => hashStreet(street),
    result: () => ({
      steps: street.steps,
      catX: catFeetX(street.cat),
      catY: catFeetY(street.cat),
      nearPlace: street.nearPlace,
      entered: [...entered],
      flights,
    }),
  };
}

/** A fresh simulation of what `run` recorded, before its first step. */
export function playbackOf(run: GoldenScript): Playback {
  return run.kind === 'street'
    ? streetPlayback(run.seed)
    : attemptPlayback(createAttempt(registry.get(run.minigame), run.difficulty, run.seed));
}

/** Plays the whole script of `run`: what it ends with now. */
export function replay(run: GoldenScript): Pick<GoldenRun, 'hash' | 'result'> {
  const playback = playbackOf(run);
  for (const input of decodeInputs(run.inputs)) playback.step(input);
  return { hash: playback.hash(), result: playback.result() };
}

export interface NamedGolden {
  /** The file name without `.json`. */
  readonly name: string;
  readonly run: GoldenRun;
}

/** Every recorded run of `dir`, by file name. */
export function loadGoldenRuns(dir: string = GOLDEN_DIR): NamedGolden[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => ({
      name: file.slice(0, -'.json'.length),
      run: JSON.parse(readFileSync(resolve(dir, file), 'utf8')) as GoldenRun,
    }));
}
