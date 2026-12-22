// The builders' hoist of The Hoist (FR-21): a cage that runs up its shaft from the lowest stop to
// the highest and back down, standing still at every floor on the way for the level's stop
// length. Where it is depends only on the step and on where in its cycle it started (rolled from
// the seed), never on the cat, so a player can tell when it will come.
import type { HoistBalance } from '../../balance/hoist';
import { createRng } from '../../math/rng';
import { deckY, FLOOR_GAP, HOIST_FLOORS } from './world';

export type CageMotion = 'stopped' | 'up' | 'down';

/** How the cage runs on one level. */
export interface CageSchedule {
  /** The floors it stops at, bottom to top. */
  readonly floors: readonly number[];
  /** Steps from one floor to the next (a positive integer). */
  readonly travelSteps: number;
  /** Steps it stands still at each floor (a positive integer). */
  readonly stopSteps: number;
  /** Where in its cycle the cage is at step 0. */
  readonly phase: number;
}

/** The cage at one step. */
export interface CageAt {
  /** The cage floor's top: the feet line of a cat riding it. */
  readonly y: number;
  readonly motion: CageMotion;
  /** Stopped: the floor it stands at. Moving: the floor it is going to. */
  readonly floor: number;
  /** Steps into the current stop or run (0 on its first step). */
  readonly phaseStep: number;
  /** Steps the current stop or run lasts. */
  readonly phaseLength: number;
}

/** One stop and the run after it; a cycle is the list of these, up then down. */
interface Leg {
  readonly at: number;
  readonly to: number;
}

function legsOf(floors: readonly number[]): Leg[] {
  const legs: Leg[] = [];
  const n = floors.length;
  for (let i = 0; i < n - 1; i++) legs.push({ at: i, to: i + 1 });
  for (let i = n - 1; i > 0; i--) legs.push({ at: i, to: i - 1 });
  return legs;
}

/** Steps of a whole cycle: up through every stop and back down. */
export const cageCycleSteps = (c: CageSchedule): number =>
  2 * (c.floors.length - 1) * (c.stopSteps + c.travelSteps);

/** Steps from one floor to the next at `speed` px/step (at least 1). */
export const cageTravelSteps = (speed: number): number =>
  Math.max(1, Math.round(FLOOR_GAP / speed));

export function checkCageTuning(t: HoistBalance): void {
  if (!(t.hoistSpeed > 0)) throw new Error('hoist: hoistSpeed must be positive');
  if (!Number.isInteger(t.stopSteps) || t.stopSteps < 1) {
    throw new Error('hoist: stopSteps must be an integer ≥ 1');
  }
}

/** The cage's schedule on a level; where it starts in its cycle is rolled from the seed. */
export function createCageSchedule(tuning: HoistBalance, seed: number): CageSchedule {
  checkCageTuning(tuning);
  const base = {
    floors: HOIST_FLOORS,
    travelSteps: cageTravelSteps(tuning.hoistSpeed),
    stopSteps: tuning.stopSteps,
    phase: 0,
  };
  const phase = createRng(seed)
    .fork('hoist:cage')
    .int(0, cageCycleSteps(base) - 1);
  return { ...base, phase };
}

/** Where the cage is at step `t` of the attempt. */
export function cageAt(c: CageSchedule, t: number): CageAt {
  const cycle = cageCycleSteps(c);
  let u = (((t + c.phase) % cycle) + cycle) % cycle;
  const legSteps = c.stopSteps + c.travelSteps;
  const legs = legsOf(c.floors);
  const leg = legs[Math.floor(u / legSteps)];
  if (leg === undefined) throw new Error('hoist: cage cycle out of range');
  u -= Math.floor(u / legSteps) * legSteps;
  const at = c.floors[leg.at] ?? 0;
  const to = c.floors[leg.to] ?? 0;
  if (u < c.stopSteps) {
    return {
      y: deckY(at),
      motion: 'stopped',
      floor: at,
      phaseStep: u,
      phaseLength: c.stopSteps,
    };
  }
  const k = u - c.stopSteps;
  const from = deckY(at);
  return {
    y: from + ((deckY(to) - from) * (k + 1)) / c.travelSteps,
    motion: to > at ? 'up' : 'down',
    floor: to,
    phaseStep: k,
    phaseLength: c.travelSteps,
  };
}

/**
 * Steps from step `t` until the cage next stands still at `floor` (0 if it does now), and how
 * many steps it then stays there.
 */
export function nextStopAt(
  c: CageSchedule,
  t: number,
  floor: number,
): { readonly wait: number; readonly stay: number } {
  const cycle = cageCycleSteps(c);
  for (let d = 0; d <= cycle; d++) {
    const at = cageAt(c, t + d);
    if (at.motion === 'stopped' && at.floor === floor) {
      return { wait: d, stay: at.phaseLength - at.phaseStep };
    }
  }
  throw new Error(`hoist: the cage never stops at floor ${floor}`);
}
