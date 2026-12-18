// Runs the cat controller over a list of inputs and records what happened, step by step.
import type { Cat, CatEvent } from '../../src/core/cat/controller';
import { stepCat } from '../../src/core/cat/controller';
import type { GameInput } from '../../src/core/game-input';
import type { Solids } from '../../src/core/physics/solids';

export interface CatStep {
  /** Index of the step in the run (0-based). */
  readonly step: number;
  readonly events: readonly CatEvent[];
  /** Hitbox and state after the step. */
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly vx: number;
  readonly vy: number;
  readonly grounded: boolean;
  readonly anim: Cat['anim'];
}

/** Steps `cat` once per input and returns a record of every step. */
export function runCat(cat: Cat, solids: Solids, inputs: readonly GameInput[]): CatStep[] {
  return inputs.map((input, step) => {
    const events = stepCat(cat, input, solids);
    const { x, y, h, vx, vy, grounded } = cat.body;
    return { step, events, x, y, h, vx, vy, grounded, anim: cat.anim };
  });
}

/** Steps at which an event of `type` happened. */
export const stepsWith = (run: readonly CatStep[], type: CatEvent['type']): number[] =>
  run.filter((s) => s.events.some((e) => e.type === type)).map((s) => s.step);
