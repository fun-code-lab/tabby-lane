// Bot for Rising Water (SPEC §8): climbs the shaft from waypoint to waypoint. Each move (a walk, a
// jump, a climb up a pipe or ladder and a jump off it, a jump onto or off a moving piece) is played
// first on a copy of the state, and only a move that arrives without touching the water is made;
// otherwise the bot waits where it stands (riding a moving piece, if it is on one) and tries again.
// - `perfect` makes a move as soon as it would work: the simulation is deterministic, so it goes
//   exactly as played on the copy. It takes every can.
// - `reasonable` sees an opening and acts on it late: after the SPEC §8 reaction delay (12 steps)
//   plus a seeded hesitation (its "aim noise"), without checking again. Jumps onto and off moving
//   pieces then miss when the opening was shorter than its delay, and a miss falls back down the
//   shaft towards the water. It skips the cans that are off its way.
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import type { LedgeId, MoverId, RisingWaterState } from '../../../src/core/minigames/rising-water';
import {
  CLIMBABLES,
  LEDGE_IDS,
  LEDGES,
  stepRisingWater,
} from '../../../src/core/minigames/rising-water';
import { catFeetX, catFeetY } from '../../../src/core/cat/controller';
import { createRng } from '../../../src/core/math/rng';
import { isRiding } from '../../../src/core/physics/platforms';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };

/** The reasonable bot hesitates 0 … this many steps more before each move. */
const HESITATE_MAX = 24;
/** The bots try a move again at most every this many steps while they wait. */
const PLAN_EVERY = 2;
/** A move played on a copy that takes longer than this has failed. */
const MOVE_LIMIT = 400;
/** Close enough to a waypoint to stop there. */
const ARRIVE_PX = 2;

export type SurfaceId = LedgeId | MoverId;

/** How a waypoint is reached from the one before it (a walk when absent). */
export type Via =
  /** Walk to `takeoff` (on a ledge; at once from a moving piece) and jump towards `dir`. */
  | { readonly jump: 1 | -1; readonly takeoff?: number }
  /** Walk to climbable `climb`, climb to its top and jump off towards `dir`. */
  | { readonly climb: number; readonly dir: 1 | -1 };

/**
 * A place to stand. On a ledge `x` is a world x; on a moving piece it is measured from the
 * piece's left edge.
 */
export interface Waypoint {
  readonly on: SurfaceId;
  readonly x: number;
  readonly via?: Via;
  /** Only a detour for a can: the reasonable bot leaves it out. */
  readonly can?: boolean;
}

/** The route from the start to the hatch, the cans included. */
export const ROUTE: readonly Waypoint[] = [
  { on: 'floor', x: 240 },
  { on: 'floor', x: 152, can: true },
  { on: 'floor', x: 270 },
  { on: 'grate1', x: 356, via: { jump: 1 } },
  { on: 'brick1', x: 400, via: { jump: 1 } },
  { on: 'brick1', x: 440 },
  { on: 'grate2', x: 336, via: { climb: 0, dir: -1 } },
  { on: 'platform1', x: 14, via: { jump: -1 } },
  { on: 'brick2', x: 88, via: { jump: -1 } },
  { on: 'brick2', x: 32, can: true },
  { on: 'brick2', x: 64 },
  { on: 'grate3', x: 180, via: { climb: 1, dir: 1 } },
  { on: 'crate', x: 34, via: { jump: 1 } },
  { on: 'brick3', x: 304, via: { jump: 1 } },
  { on: 'brick3', x: 452, can: true },
  { on: 'brick3', x: 440 },
  { on: 'grate4', x: 336, via: { climb: 2, dir: -1 } },
  { on: 'platform2', x: 14, via: { jump: -1 } },
  { on: 'brick4', x: 72, via: { jump: -1 } },
  { on: 'brick4', x: 32, can: true },
  { on: 'brick4', x: 84 },
  { on: 'grate5', x: 172, via: { jump: 1 } },
  { on: 'landing', x: 308, via: { jump: 1 } },
];

const isLedge = (id: SurfaceId): id is LedgeId => (LEDGE_IDS as readonly string[]).includes(id);

/** What the cat stands on, or `null` (in the air or holding a pipe). */
export function standingOn(s: RisingWaterState): SurfaceId | null {
  const { body } = s.cat;
  if (!body.grounded) return null;
  const mover = s.platforms.findIndex((p) => isRiding(body, p));
  const def = s.movers[mover];
  if (def !== undefined) return def.id;
  const feet = catFeetY(s.cat);
  return (
    LEDGE_IDS.find((id) => {
      const l = LEDGES[id];
      return Math.abs(l.y - feet) < 0.01 && body.x < l.x + l.w && body.x + body.w > l.x;
    }) ?? null
  );
}

/** The world x of waypoint `w` now. */
export function waypointX(s: RisingWaterState, w: Waypoint): number {
  if (isLedge(w.on)) return w.x;
  const i = s.movers.findIndex((m) => m.id === w.on);
  return (s.platforms[i]?.x ?? 0) + w.x;
}

export function atWaypoint(s: RisingWaterState, w: Waypoint): boolean {
  if (s.phase === 'cleared') return true;
  return standingOn(s) === w.on && Math.abs(waypointX(s, w) - catFeetX(s.cat)) <= ARRIVE_PX;
}

const walk = (dir: number): GameInput =>
  dir === 0 ? NO_INPUT : { ...NO_INPUT, right: dir > 0, left: dir < 0 };
const jump = (dir: number): GameInput => ({ ...walk(dir), up: true, jumpPressed: true });
const towards = (from: number, to: number, slack: number): number =>
  Math.abs(to - from) <= slack ? 0 : to > from ? 1 : -1;

/** The input that takes the cat towards `w`, by `w.via`. Depends only on the state. */
export function moveInput(s: RisingWaterState, w: Waypoint): GameInput {
  const { cat } = s;
  const x = catFeetX(cat);
  const via = w.via;
  if (cat.grip !== undefined) {
    const c = CLIMBABLES[cat.grip];
    const dir = via !== undefined && 'climb' in via ? via.dir : cat.facing;
    if (c !== undefined && catFeetY(cat) > c.y + 1e-6) return { ...NO_INPUT, up: true };
    return jump(dir);
  }
  const on = standingOn(s);
  if (on === null) {
    // In the air: steer over the target, holding jump while rising (a full jump).
    return { ...walk(towards(x, waypointX(s, w), ARRIVE_PX)), up: cat.body.vy < 0 };
  }
  if (on === w.on || via === undefined) return walk(towards(x, waypointX(s, w), ARRIVE_PX));
  if ('climb' in via) {
    const c = CLIMBABLES[via.climb];
    if (c === undefined) return NO_INPUT;
    const centre = c.x + c.w / 2;
    const dir = towards(x, centre, 1);
    return dir === 0 ? { ...NO_INPUT, up: true } : walk(dir);
  }
  if (via.takeoff !== undefined && isLedge(on)) {
    const dir = towards(x, via.takeoff, 1);
    if (dir !== 0) return walk(dir);
  }
  return jump(via.jump);
}

/** Tracks one move: fails when the cat stands anywhere but where it set off or where it goes. */
export function moveTracker(from: SurfaceId | null, to: Waypoint) {
  let leftGround = false;
  let touches: number | null = null;
  return (s: RisingWaterState): 'going' | 'arrived' | 'failed' => {
    touches ??= s.touches;
    if (s.phase === 'cleared') return 'arrived';
    if (s.phase === 'failed' || s.touches !== touches) return 'failed';
    if (atWaypoint(s, to)) return 'arrived';
    const on = standingOn(s);
    if (on === null) leftGround = true;
    else if (on !== to.on && (on !== from || leftGround)) return 'failed';
    return 'going';
  };
}

/** Plays the move to `w` on `copy` (changed in place): true if it arrives. */
export function moveWorks(copy: RisingWaterState, w: Waypoint): boolean {
  const track = moveTracker(standingOn(copy), w);
  for (let i = 0; i < MOVE_LIMIT; i++) {
    const state = track(copy);
    if (state !== 'going') return state === 'arrived';
    stepRisingWater(copy, moveInput(copy, w));
  }
  return false;
}

/** The waypoint the cat should be at now: the nearest one of the route on what it stands on. */
export function homeWaypoint(s: RisingWaterState, route: readonly Waypoint[]): number {
  const on = standingOn(s);
  if (on === null) return -1;
  const x = catFeetX(s.cat);
  let best = -1;
  route.forEach((w, i) => {
    if (w.on !== on) return;
    const b = route[best];
    if (b === undefined || Math.abs(waypointX(s, w) - x) < Math.abs(waypointX(s, b) - x)) {
      best = i;
    }
  });
  return best;
}

/** One player over `route`, waiting `delay()` steps between seeing a move work and making it. */
function player(
  route: readonly Waypoint[],
  delay: () => number,
): (s: RisingWaterState) => GameInput {
  let target: number | null = null;
  let track: ReturnType<typeof moveTracker> | null = null;
  let waiting = 0;
  let pending: number | null = null;
  let waited = 0;
  let touches = 0;
  return (s) => {
    if (s.touches !== touches) {
      // Tossed out of the water: whatever it was doing is off.
      touches = s.touches;
      target = null;
      pending = null;
    }
    if (s.stun > 0) return NO_INPUT;
    if (target !== null && track !== null) {
      const goal = route[target];
      const state = track(s);
      if (goal !== undefined && state === 'going') return moveInput(s, goal);
      target = null;
    }
    if (standingOn(s) === null && s.cat.grip === undefined) {
      // Falling after a missed move: steer nowhere and land.
      return NO_INPUT;
    }
    const home = homeWaypoint(s, route);
    const at = route[home];
    if (at === undefined) return NO_INPUT;
    if (!atWaypoint(s, at)) return moveInput(s, at);
    const next = route[home + 1];
    if (next === undefined) return NO_INPUT;
    if (next.via === undefined) {
      target = home + 1;
      track = moveTracker(at.on, next);
      return moveInput(s, next);
    }
    if (pending === null) {
      if (waited++ % PLAN_EVERY !== 0) return NO_INPUT;
      if (!moveWorks(structuredClone(s), next)) return NO_INPUT;
      pending = home + 1;
      waiting = delay();
    }
    if (waiting-- > 0) return NO_INPUT;
    target = pending;
    pending = null;
    waited = 0;
    track = moveTracker(at.on, next);
    return moveInput(s, next);
  };
}

export const risingWaterBot: MinigameBot<RisingWaterState> = {
  id: 'rising-water',
  player: (skill, seed) => {
    if (skill === 'perfect') return player(ROUTE, () => 0);
    const rng = createRng(seed).fork('rising-water-bot');
    return player(
      ROUTE.filter((w) => w.can !== true),
      () => REACTION_STEPS.reasonable + rng.int(0, HESITATE_MAX),
    );
  },
};
