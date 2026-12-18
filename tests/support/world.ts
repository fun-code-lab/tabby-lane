// World builder for physics tests: "a room 480×270, a wooden shelf here, a one-way plank there".
import type { Body } from '../../src/core/physics/body';
import type { Landing } from '../../src/core/physics/collide';
import { moveBody } from '../../src/core/physics/collide';
import type { SolidInput, Solids, Surface } from '../../src/core/physics/solids';
import { createSolids } from '../../src/core/physics/solids';

/** Thickness of the walls, floors and ceilings the builder adds. */
export const THICK = 16;
/** Thickness of a one-way platform. */
export const PLANK = 4;

export interface WorldBuilder {
  /** A full solid rectangle. */
  solid(x: number, y: number, w: number, h: number, surface?: Surface): WorldBuilder;
  /** A one-way platform whose top edge is at `y`. */
  oneWay(x: number, y: number, w: number, surface?: Surface): WorldBuilder;
  /** A floor whose top edge is at `y`, from `x0` to `x1`. */
  floor(y: number, x0: number, x1: number, surface?: Surface): WorldBuilder;
  /** A closed room: floor, ceiling and walls around the inner area `w`×`h` at the origin. */
  room(w: number, h: number, surface?: Surface): WorldBuilder;
  build(): Solids;
}

function make(inputs: readonly SolidInput[]): WorldBuilder {
  const add = (s: SolidInput): WorldBuilder => make([...inputs, s]);
  const builder: WorldBuilder = {
    solid: (x, y, w, h, surface = 'tile') => add({ x, y, w, h, surface }),
    oneWay: (x, y, w, surface = 'wood') => add({ x, y, w, h: PLANK, surface, oneWay: true }),
    floor: (y, x0, x1, surface = 'tile') => add({ x: x0, y, w: x1 - x0, h: THICK, surface }),
    room: (w, h, surface = 'tile') =>
      make([
        ...inputs,
        { x: -THICK, y: h, w: w + 2 * THICK, h: THICK, surface },
        { x: -THICK, y: -THICK, w: w + 2 * THICK, h: THICK, surface },
        { x: -THICK, y: 0, w: THICK, h, surface },
        { x: w, y: 0, w: THICK, h, surface },
      ]),
    build: () => createSolids(inputs),
  };
  return builder;
}

/** Starts an empty world. */
export const world = (): WorldBuilder => make([]);

export interface SimulateOptions {
  /** Added to `vy` before each step (px/step²). */
  readonly gravity?: number;
  /** When set, `vx` is forced to this value before each step. */
  readonly vx?: number;
}

/** Steps a body `steps` times with simple gravity and returns the landings in order. */
export function simulate(
  body: Body,
  solids: Solids,
  steps: number,
  options: SimulateOptions = {},
): Landing[] {
  const landings: Landing[] = [];
  for (let i = 0; i < steps; i++) {
    if (options.vx !== undefined) body.vx = options.vx;
    body.vy += options.gravity ?? 0;
    const landing = moveBody(body, solids);
    if (landing) landings.push(landing);
  }
  return landings;
}
