// The contract every minigame implements (SPEC §6.3). `attempt.ts` wraps it with the time limit,
// restart and the final result; `registry.ts` lists the minigames.
import type { Difficulty, DifficultyTable } from '../balance/difficulty';
import type { GameInput } from '../game-input';
import type { SimEvent } from './events';

/** Every minigame of SPEC §3 (FR-10 to FR-22), in the order of the spec. */
export const MINIGAME_IDS = [
  'box-trip',
  'kitchen',
  'kittens',
  'kneading',
  'cap-golf',
  'rising-water',
  'library',
  'plush-shop',
  'cushion-stack',
  'moth',
  'cart-run',
  'hoist',
  'vet-escape',
] as const;

export type MinigameId = (typeof MINIGAME_IDS)[number];

export function isMinigameId(value: unknown): value is MinigameId {
  return typeof value === 'string' && (MINIGAME_IDS as readonly string[]).includes(value);
}

/** The one verb of each minigame (DECISIONS #12); the place card shows it as an icon (FR-3). */
export type Verb =
  | 'sneak' // box-trip: stealth by sight
  | 'jump' // kitchen
  | 'herd' // kittens
  | 'rhythm' // kneading
  | 'aim' // cap-golf
  | 'climb' // rising-water
  | 'hush' // library: stealth by noise
  | 'freeze' // plush-shop
  | 'stack' // cushion-stack
  | 'chase' // moth
  | 'dash' // cart-run: auto-runner
  | 'ride' // hoist: timed climb with a ride
  | 'all'; // vet-escape

/** Status a minigame reports after each step. Time outs are decided by the attempt. */
export type MinigameStatus = 'running' | 'cleared' | 'failed';

/** What a minigame reports about its run so far (SPEC §6.3). */
export interface AttemptResult {
  readonly cleared: boolean;
  /** Cans collected (FR-8). */
  readonly cans: number;
  /** Cans in the minigame (3–5, FR-8). */
  readonly cansTotal: number;
  /** The minigame's mastery condition holds (FR-6: counts only with a clear and every can). */
  readonly mastery: boolean;
  /** Simulation steps played. */
  readonly steps: number;
  /** A minigame-specific number shown on the results card (rescues, catches, strokes…). */
  readonly score: number;
}

/** Numbers every balance table carries, whatever else it holds. */
export interface BaseBalance {
  /** Time limit of an attempt in steps of 1/60 s (a positive integer). */
  readonly timeLimitSteps: number;
}

/**
 * A minigame. Methods (not function properties) so a `MinigameDef<BoxState>` can be listed as a
 * `MinigameDef<unknown>` in the registry. `Id` is widened only by the test minigame
 * (`tests/support/test-minigame.ts`); the registry takes real ids only.
 */
export interface MinigameDef<S, Id extends string = MinigameId> {
  readonly id: Id;
  readonly verb: Verb;
  /** The minigame's table of numbers for each level (`src/core/balance/<id>.ts`, FR-7). */
  readonly balance: DifficultyTable<BaseBalance>;
  /** "Survive the time" (FR-12): running out of time is a clear, not a fail. */
  readonly survival: boolean;
  create(seed: number, difficulty: Difficulty): S;
  /** Advances one step: mutates `state` and returns what happened. */
  step(state: S, input: GameInput): SimEvent[];
  status(state: S): MinigameStatus;
  result(state: S): AttemptResult;
  /**
   * How far the goal is, from 0 to 1, for the HUD (FR-5). Optional: without it the HUD shows the
   * share of the time limit that has passed.
   */
  progress?(state: S): number;
  /** How close the danger is, from 0 to 1, for the music. Optional: without it the music is steady. */
  tension?(state: S): number;
  /** Stable hash of the state, for determinism and golden tests. */
  hash(state: S): string;
  /**
   * The world x the player is at, when the world is wider than what they see: sounds of things far
   * from it are left out. Not part of the simulation.
   */
  focusX?(state: S): number;
}

/** Any minigame, whatever its state type (the registry's element type). */
export type AnyMinigameDef = MinigameDef<unknown>;
