// Bot for The Hoist (SPEC §8). It climbs by a plan that depends only on where the cat stands:
// up ladder 0, along deck 1 to the shaft, onto the cage when it stops there, off it at deck 6
// (or at the next stop down, if it stayed on too long), then up ladders 6 and 7 and over the brick
// pallet to the far end of the top deck; from any other deck it takes the ladders. Walks are cut at the edges of
// the hazards (the stretches of deck where a swinging plank or a falling bucket can hit a standing
// cat): getting to an edge is safe, crossing is a move. Every move other than a plain walk (a
// crossing, a climb, a jump, a step onto or off the cage) is played first on a copy of the state,
// and only one that arrives without a hit is made; otherwise the bot waits and tries again.
// - `perfect` makes a move as soon as it would work: the simulation is deterministic, so it goes
//   exactly as played on the copy. It takes every can.
// - `reasonable` sees an opening and acts on it late: after the SPEC §8 reaction delay (12 steps)
//   plus a seeded hesitation (its "aim noise"). A crossing is then made without looking again, so
//   a plank or a bucket may hit it; a step onto or off the cage is checked again (the gap in the
//   deck is plain to see), so a late one is not made and the cage is missed. It skips the cans.
import { CAT_HEIGHT, CAT_WIDTH } from '../../../src/core/balance/cat';
import { HOIST_BALANCE } from '../../../src/core/balance/hoist';
import { catFeetX, catFeetY } from '../../../src/core/cat/controller';
import type { Difficulty } from '../../../src/core/balance/difficulty';
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import type { Block, HoistState } from '../../../src/core/minigames/hoist';
import {
  BLOCKS,
  blockTop,
  BUCKET_SIZE,
  cageAt,
  CAGE_X,
  CANS,
  createPlank,
  deckY,
  GOAL,
  layoutFor,
  LADDER_X,
  onCage,
  plankBoxAt,
  SHAFT_X,
  stepHoist,
  TOP_FLOOR,
  WALL_LEFT,
} from '../../../src/core/minigames/hoist';
import { createRng } from '../../../src/core/math/rng';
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
/** The bot waits this far outside a hazard's stretch. */
const HAZARD_MARGIN = 4;

/** Where the cat waits on deck 1 for the cage, and where it stands on the cage. */
export const BOARD_X = SHAFT_X - 12;
export const CAGE_SPOT_X = CAGE_X + 12;
/** Where the cat steps off the cage onto a deck. */
export const ALIGHT_X = SHAFT_X - 20;
/** Take-off points for the jumps onto the cement bags and onto the brick pallet. */
const block = (id: Block['id']): Block => {
  const b = BLOCKS.find((o) => o.id === id);
  if (b === undefined) throw new Error(`hoist bot: no ${id}`);
  return b;
};
const BAGS = block('bags');
const PALLET = block('pallet');
export const BAGS_TAKEOFF = BAGS.x + BAGS.w + 20;
export const PALLET_TAKEOFF = PALLET.x + PALLET.w + 20;
const PALLET_X = PALLET.x + PALLET.w / 2;
const GOAL_X = GOAL.x + GOAL.w / 2;
/** Where the cat stands to pick up the cans on decks 6 and 7 (by their index in `CANS`). */
const CAN_REACH: Readonly<Record<number, number>> = {
  1: (CANS[1]?.x ?? 0) + 4,
  2: (CANS[2]?.x ?? 0) - 4,
};

export type SurfaceId = `f${number}` | 'bags' | 'pallet' | 'cage';

export const floorSurface = (floor: number): SurfaceId => `f${floor}`;

/** How a waypoint is reached (a plain, safe walk when absent). */
export type Via =
  /** A walk across a hazard's stretch: made only when it gets across without a hit. */
  | { readonly kind: 'cross' }
  /** Walk to ladder `ladder` and climb it to the deck above. */
  | { readonly kind: 'climb'; readonly ladder: number }
  /** Jump towards `dir` (0: straight up) from where the cat stands. */
  | { readonly kind: 'jump'; readonly dir: -1 | 0 | 1 }
  /** Step onto or off the cage. */
  | { readonly kind: 'hoist' };

export interface Waypoint {
  readonly on: SurfaceId;
  readonly x: number;
  readonly via?: Via;
  /** Reached only once this can is picked up. */
  readonly can?: number;
}

const near = (a: number, b: number, eps = 0.01): boolean => Math.abs(a - b) < eps;

/** What the cat stands on, or `null` (in the air or on a ladder). */
export function standingOn(s: HoistState): SurfaceId | null {
  const { body } = s.cat;
  if (!body.grounded) return null;
  if (onCage(s)) return 'cage';
  const feet = catFeetY(s.cat);
  const over = (x: number, w: number): boolean => body.x < x + w && body.x + body.w > x;
  for (const b of BLOCKS) if (near(feet, blockTop(b)) && over(b.x, b.w)) return b.id;
  for (let f = 0; f <= TOP_FLOOR; f++) {
    if (!near(feet, deckY(f))) continue;
    if (f === 0 || over(WALL_LEFT, SHAFT_X - WALL_LEFT)) return floorSurface(f);
  }
  return null;
}

/** The floor whose hazards a cat on `on` walks among. */
function floorOfSurface(on: SurfaceId): number | null {
  if (on === 'cage') return null;
  if (on === 'bags') return 0;
  if (on === 'pallet') return TOP_FLOOR;
  return Number(on.slice(1));
}

export type Span = readonly [from: number, to: number];

const spanCache = new Map<string, readonly Span[]>();

/**
 * The stretches of deck `floor` (as ranges of the cat's centre) where a standing cat can be hit,
 * merged and sorted. A plank's is found by sampling one whole swing.
 */
export function hazardSpans(d: Difficulty, floor: number): readonly Span[] {
  const key = `${d}:${floor}`;
  const cached = spanCache.get(key);
  if (cached !== undefined) return cached;
  const tuning = HOIST_BALANCE[d];
  const layout = layoutFor(d);
  const half = CAT_WIDTH / 2;
  const head = deckY(floor) - CAT_HEIGHT;
  const spans: Span[] = [];
  for (const b of layout.buckets) {
    if (b.floor === floor) spans.push([b.x - BUCKET_SIZE / 2 - half, b.x + BUCKET_SIZE / 2 + half]);
  }
  for (const def of layout.planks) {
    if (def.floor !== floor) continue;
    const p = createPlank(def, tuning, 0);
    let lo = Number.POSITIVE_INFINITY;
    let hi = Number.NEGATIVE_INFINITY;
    for (let t = 0; t < tuning.plankPeriod; t++) {
      const box = plankBoxAt(p, def, tuning, t);
      if (box.y + box.h <= head) continue;
      lo = Math.min(lo, box.x - half);
      hi = Math.max(hi, box.x + box.w + half);
    }
    if (lo < hi) spans.push([lo, hi]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [a, b] of spans) {
    const last = merged.at(-1);
    if (last !== undefined && a - HAZARD_MARGIN * 2 <= last[1]) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  spanCache.set(key, merged);
  return merged;
}

/**
 * The next waypoint of a walk on `on` from `x` to `to`: up to the near edge of the first hazard in
 * the way (safe), across it (a crossing), or to `to` when nothing is in the way.
 */
export function walkStep(s: HoistState, on: SurfaceId, x: number, to: number): Waypoint {
  const floor = floorOfSurface(on);
  if (floor === null) return { on, x: to };
  // Off a block, the walk ends on the floor it stands on.
  const ends: SurfaceId = on === 'pallet' || on === 'bags' ? floorSurface(floor) : on;
  const dir = to > x ? 1 : -1;
  const spans = hazardSpans(s.difficulty, floor);
  const ordered = dir > 0 ? spans : [...spans].reverse();
  for (const [a, b] of ordered) {
    const nearEdge = dir > 0 ? a - HAZARD_MARGIN : b + HAZARD_MARGIN;
    const farEdge = dir > 0 ? b + HAZARD_MARGIN : a - HAZARD_MARGIN;
    const ahead = dir > 0 ? farEdge > x + ARRIVE_PX : farEdge < x - ARRIVE_PX;
    const reaches = dir > 0 ? to > nearEdge : to < nearEdge;
    if (!ahead || !reaches) continue;
    const before = dir > 0 ? x < nearEdge - ARRIVE_PX : x > nearEdge + ARRIVE_PX;
    if (before) return { on: ends, x: nearEdge };
    const end = dir > 0 ? Math.min(to, farEdge) : Math.max(to, farEdge);
    return { on: ends, x: end, via: { kind: 'cross' } };
  }
  return { on: ends, x: to };
}

/** The cage stands at `floor` now and will go up from it. */
function stoppedGoingUp(s: HoistState, floor: number): boolean {
  const at = s.hoist;
  if (at.motion !== 'stopped' || at.floor !== floor) return false;
  return cageAt(s.schedule, s.steps + at.phaseLength - at.phaseStep).motion === 'up';
}

/** The cage stands at a floor now and will go down from it (or this is its top stop). */
function stoppedGoingDown(s: HoistState): boolean {
  const at = s.hoist;
  if (at.motion !== 'stopped') return false;
  return cageAt(s.schedule, s.steps + at.phaseLength - at.phaseStep).motion === 'down';
}

interface Plan {
  readonly cans: boolean;
}

/** What to do next from where the cat stands; `null`: wait. */
export function nextWaypoint(s: HoistState, plan: Plan): Waypoint | null {
  const on = standingOn(s);
  if (on === null) return null;
  const x = catFeetX(s.cat);
  const wants = (i: number): boolean => plan.cans && s.cans[i] !== true;
  const walkTo = (to: number): Waypoint => walkStep(s, on, x, to);
  const at = (to: number): boolean => Math.abs(x - to) <= ARRIVE_PX;
  const climb = (k: number): Waypoint => {
    const lx = LADDER_X[k] ?? 0;
    if (!at(lx)) return walkTo(lx);
    return { on: floorSurface(k + 1), x: lx, via: { kind: 'climb', ladder: k } };
  };
  const board: Waypoint = { on: 'cage', x: CAGE_SPOT_X, via: { kind: 'hoist' } };

  switch (on) {
    case 'bags':
      if (wants(0)) return { on, x: CANS[0]?.x ?? 0, can: 0 };
      return { on: 'f0', x: BAGS_TAKEOFF };
    case 'pallet':
      if (wants(3)) return { on, x: PALLET_X, via: { kind: 'jump', dir: 0 }, can: 3 };
      return walkTo(GOAL_X);
    case 'cage': {
      if (stoppedGoingDown(s)) {
        return { on: floorSurface(s.hoist.floor), x: ALIGHT_X, via: { kind: 'hoist' } };
      }
      if (!at(CAGE_SPOT_X)) return { on, x: CAGE_SPOT_X };
      return null;
    }
    default:
      break;
  }

  const floor = Number(on.slice(1));
  if (floor === 0) {
    if (wants(0)) {
      if (!at(BAGS_TAKEOFF)) return walkTo(BAGS_TAKEOFF);
      return { on: 'bags', x: CANS[0]?.x ?? 0, via: { kind: 'jump', dir: -1 }, can: 0 };
    }
    return climb(0);
  }
  if (floor === 1) {
    if (!at(BOARD_X)) return walkTo(BOARD_X);
    return board;
  }
  if (floor === 6) {
    if (wants(1)) return walkTo(CAN_REACH[1] ?? 0);
    return climb(6);
  }
  if (floor === 7) {
    if (wants(2)) return walkTo(CAN_REACH[2] ?? 0);
    return climb(7);
  }
  if (floor === TOP_FLOOR) {
    if (x > PALLET.x + PALLET.w) {
      if (!at(PALLET_TAKEOFF)) return walkTo(PALLET_TAKEOFF);
      return { on: 'pallet', x: PALLET_X, via: { kind: 'jump', dir: -1 } };
    }
    return walkTo(GOAL_X);
  }
  // Decks 2–5: back onto the cage if it is here on its way up, else the ladders.
  if (at(BOARD_X) && stoppedGoingUp(s, floor)) return board;
  return climb(floor);
}

export function atWaypoint(s: HoistState, w: Waypoint): boolean {
  if (s.phase === 'cleared') return true;
  if (w.can !== undefined && s.cans[w.can] !== true) return false;
  return standingOn(s) === w.on && Math.abs(catFeetX(s.cat) - w.x) <= ARRIVE_PX;
}

const walk = (dir: number): GameInput =>
  dir === 0 ? NO_INPUT : { ...NO_INPUT, right: dir > 0, left: dir < 0 };
const jump = (dir: number): GameInput => ({ ...walk(dir), up: true, jumpPressed: true });
const towards = (from: number, to: number, slack: number): number =>
  Math.abs(to - from) <= slack ? 0 : to > from ? 1 : -1;

/** The input that takes the cat towards `w`, by `w.via`. Depends only on the state. */
export function moveInput(s: HoistState, w: Waypoint): GameInput {
  const { cat } = s;
  const x = catFeetX(cat);
  if (cat.grip !== undefined) return { ...NO_INPUT, up: true };
  const on = standingOn(s);
  if (on === null) {
    // In the air: steer over the target, holding jump while rising (a full jump).
    return { ...walk(towards(x, w.x, ARRIVE_PX)), up: cat.body.vy < 0 };
  }
  const via = w.via;
  if (via?.kind === 'climb' && on !== w.on) {
    const lx = LADDER_X[via.ladder] ?? 0;
    const dir = towards(x, lx, 1);
    return dir === 0 ? { ...NO_INPUT, up: true } : walk(dir);
  }
  if (via?.kind === 'jump' && (on !== w.on || (w.can !== undefined && s.cans[w.can] !== true))) {
    if (via.dir === 0 && !near(x, w.x, 1)) return walk(towards(x, w.x, 1));
    return jump(via.dir);
  }
  return walk(towards(x, w.x, ARRIVE_PX));
}

/** Tracks one move: fails on a hit, or when the cat stands anywhere but where it set off or goes. */
export function moveTracker(from: SurfaceId | null, to: Waypoint) {
  let leftGround = false;
  let hits: number | null = null;
  return (s: HoistState): 'going' | 'arrived' | 'failed' => {
    hits ??= s.hits;
    if (s.phase === 'cleared') return 'arrived';
    if (s.hits !== hits) return 'failed';
    if (atWaypoint(s, to)) return 'arrived';
    const on = standingOn(s);
    if (on === null) leftGround = true;
    else if (on !== to.on && (on !== from || leftGround)) return 'failed';
    return 'going';
  };
}

/** Plays the move to `w` on `copy` (changed in place): true if it arrives. */
export function moveWorks(copy: HoistState, w: Waypoint): boolean {
  const track = moveTracker(standingOn(copy), w);
  for (let i = 0; i < MOVE_LIMIT; i++) {
    const state = track(copy);
    if (state === 'failed') return false;
    if (state === 'arrived') return true;
    stepHoist(copy, moveInput(copy, w));
  }
  return false;
}

const sameWaypoint = (a: Waypoint, b: Waypoint): boolean =>
  a.on === b.on && a.x === b.x && a.via?.kind === b.via?.kind && a.can === b.can;

/** One player by `plan`, waiting `delay()` steps between seeing a move work and making it. */
function player(
  plan: Plan,
  delay: () => number,
  recheckHoist: boolean,
): (s: HoistState) => GameInput {
  let move: { readonly w: Waypoint; readonly track: ReturnType<typeof moveTracker> } | null = null;
  let pending: { readonly w: Waypoint; wait: number } | null = null;
  let waited = 0;
  let hits = 0;
  return (s) => {
    if (s.hits !== hits) {
      // Knocked back: whatever it was doing is off.
      hits = s.hits;
      move = null;
      pending = null;
    }
    if (s.stun > 0) return NO_INPUT;
    if (move !== null) {
      if (move.track(s) === 'going') return moveInput(s, move.w);
      move = null;
    }
    if (s.cat.grip !== undefined) return { ...NO_INPUT, up: true };
    const w = nextWaypoint(s, plan);
    if (w === null) {
      pending = null;
      return NO_INPUT;
    }
    const start = (): GameInput => {
      move = { w, track: moveTracker(standingOn(s), w) };
      pending = null;
      waited = 0;
      return moveInput(s, w);
    };
    if (w.via === undefined) return start();
    if (pending !== null && !sameWaypoint(pending.w, w)) pending = null;
    if (pending === null) {
      if (waited++ % PLAN_EVERY !== 0) return NO_INPUT;
      if (!moveWorks(structuredClone(s), w)) return NO_INPUT;
      pending = { w, wait: delay() };
    }
    if (pending.wait-- > 0) return NO_INPUT;
    if (recheckHoist && w.via.kind === 'hoist' && !moveWorks(structuredClone(s), w)) {
      pending = null;
      return NO_INPUT;
    }
    return start();
  };
}

export const hoistBot: MinigameBot<HoistState> = {
  id: 'hoist',
  player: (skill, seed) => {
    if (skill === 'perfect') return player({ cans: true }, () => 0, false);
    const rng = createRng(seed).fork('hoist-bot');
    return player(
      { cans: false },
      () => REACTION_STEPS.reasonable + rng.int(0, HESITATE_MAX),
      true,
    );
  },
};
