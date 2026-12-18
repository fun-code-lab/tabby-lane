// The three watchers of the lobby (FR-10). Each follows a queue of legs (stand, turn, walk, come
// in, go out, pick up or put down a spot) planned from the attempt's seed, so their schedules
// differ between attempts but never react to the cat, except for the concierge's carry-back
// (`step.ts`). Every turn is telegraphed: the turn animation starts TURN_TELEGRAPH_STEPS before
// the cone flips. Plain data only, so a state can be cloned and hashed.
import type { BoxTripBalance, StepRange, WalkerTuning } from '../../balance/box-trip';
import { EYE_HEIGHT, INTERACT_STEPS, TURN_TELEGRAPH_STEPS } from '../../balance/box-trip';
import { createRng } from '../../math/rng';
import type { Body } from '../../physics/body';
import type { Cone, Facing } from '../../stealth/cone';
import { createCone } from '../../stealth/cone';
import type { Meter } from '../../stealth/detection';
import { createMeter } from '../../stealth/detection';
import type { HidingSpot } from '../../stealth/hides';
import { isInside, moveSpot, pickUpSpot, putDownSpot } from '../../stealth/hides';
import {
  BASKET_DROP_X,
  BASKET_SPOT,
  BOX_DROP_X,
  BOX_SPOT,
  CONCIERGE_POSTS,
  DOOR_X,
  FLOOR_Y,
  LIFT_X,
} from './world';

export type WatcherId = 'concierge' | 'neighbour' | 'courier';
export type MovableSpotId = 'box' | 'basket';

export type Leg =
  | { readonly kind: 'stand'; readonly steps: number }
  | { readonly kind: 'turn' }
  | { readonly kind: 'walk'; readonly toX: number }
  | { readonly kind: 'enter'; readonly x: number; readonly facing: Facing }
  | { readonly kind: 'away'; readonly steps: number }
  | { readonly kind: 'pick'; readonly spot: MovableSpotId }
  | { readonly kind: 'drop' };

/** What the watcher is doing this step (the view picks the animation from it). */
export type WatcherAction = 'stand' | 'walk' | 'turn' | 'interact' | 'away' | 'fetch' | 'carry';

export interface Watcher {
  readonly id: WatcherId;
  /** Feet x (the centre of the 32×48 human) and facing; the cone looks along `facing`. */
  x: number;
  facing: Facing;
  /** In the lobby (the neighbour and the courier come and go). */
  present: boolean;
  action: WatcherAction;
  /** Planned legs; the first one is under way. */
  legs: Leg[];
  /** Steps spent in the current leg. */
  legStep: number;
  /** How many rolls this watcher has drawn from the seed. */
  rolls: number;
  /** Crossings planned (neighbour and courier). */
  cycles: number;
  /** The spot this watcher carries, if any. */
  carrying: MovableSpotId | null;
  /** Busy with a caught cat (concierge): no cone, the schedule waits. */
  busy: boolean;
  meter: Meter;
}

/** What a watcher needs from the rest of the state while it steps. */
export interface WatcherContext {
  readonly seed: number;
  readonly tuning: BoxTripBalance;
  readonly spots: readonly HidingSpot[];
  /** The cat's body, moved along when it is inside a carried spot. */
  readonly cat: Body;
}

export type WatcherEvent =
  | { readonly type: 'turnStart'; readonly watcher: WatcherId; readonly facing: Facing }
  | { readonly type: 'turned'; readonly watcher: WatcherId; readonly facing: Facing }
  | { readonly type: 'watcherEnter'; readonly watcher: WatcherId; readonly x: number }
  | { readonly type: 'watcherLeave'; readonly watcher: WatcherId; readonly x: number }
  | {
      readonly type: 'spotPicked';
      readonly watcher: WatcherId;
      readonly spot: MovableSpotId;
      readonly withCat: boolean;
    }
  | {
      readonly type: 'spotDropped';
      readonly watcher: WatcherId;
      readonly spot: MovableSpotId;
      readonly x: number;
      readonly withCat: boolean;
    };

/** An integer in `range`, rolled from the seed: the n-th roll of this watcher. */
function roll(w: Watcher, seed: number, range: StepRange): number {
  return createRng(seed).fork(`${w.id}:${w.rolls++}`).int(range[0], range[1]);
}

function chance(w: Watcher, seed: number, p: number): boolean {
  return createRng(seed).fork(`${w.id}:${w.rolls++}`).next() < p;
}

const MOVABLE: Readonly<
  Record<MovableSpotId, { readonly homeX: number; readonly w: number; readonly dropX: number }>
> = {
  box: { homeX: BOX_SPOT.cover.x, w: BOX_SPOT.cover.w, dropX: BOX_DROP_X },
  basket: { homeX: BASKET_SPOT.cover.x, w: BASKET_SPOT.cover.w, dropX: BASKET_DROP_X },
};

export const spotCentreX = (spot: HidingSpot): number => spot.cover.x + spot.cover.w / 2;

/** A movable spot still where it started (only then can a watcher take it). */
export function isHome(spot: HidingSpot): boolean {
  const movable = MOVABLE[spot.id as MovableSpotId] as (typeof MOVABLE)['box'] | undefined;
  return movable !== undefined && !spot.carried && spot.cover.x === movable.homeX;
}

function findSpot(ctx: WatcherContext, id: MovableSpotId): HidingSpot {
  const spot = ctx.spots.find((s) => s.id === id);
  if (spot === undefined) throw new Error(`box-trip: no spot "${id}"`);
  return spot;
}

function newWatcher(id: WatcherId, x: number, facing: Facing, present: boolean): Watcher {
  return {
    id,
    x,
    facing,
    present,
    action: present ? 'stand' : 'away',
    legs: [],
    legStep: 0,
    rolls: 0,
    cycles: 0,
    carrying: null,
    busy: false,
    meter: createMeter(),
  };
}

/** The concierge at the left post facing the door; the others come in later. */
export function createWatchers(): Watcher[] {
  return [
    newWatcher('concierge', CONCIERGE_POSTS[0], -1, true),
    newWatcher('neighbour', DOOR_X, 1, false),
    newWatcher('courier', DOOR_X, 1, false),
  ];
}

/** The watcher's cone, or `null` when it cannot see (away, or busy with a caught cat). */
export function coneOf(w: Watcher, tuning: BoxTripBalance): Cone | null {
  if (!w.present || w.busy) return null;
  return createCone({ x: w.x, y: FLOOR_Y - EYE_HEIGHT }, w.facing, tuning.cone);
}

/** The concierge looks one way, turns, looks the other way, then walks to the other post. */
function planConcierge(w: Watcher, ctx: WatcherContext): Leg[] {
  const look = ctx.tuning.concierge.look;
  const [a, b] = CONCIERGE_POSTS;
  const other = Math.abs(w.x - a) <= Math.abs(w.x - b) ? b : a;
  // The first look is cut at a seeded point, so the attempt starts mid-schedule.
  const first = w.cycles === 0 ? roll(w, ctx.seed, [0, look[1]]) : roll(w, ctx.seed, look);
  w.cycles++;
  return [
    { kind: 'stand', steps: first },
    { kind: 'turn' },
    { kind: 'stand', steps: roll(w, ctx.seed, look) },
    { kind: 'walk', toX: other },
  ];
}

/**
 * The neighbour and the courier: come in at the door, maybe move their spot (basket or box) to
 * its drop point, go out by the lift; later come back from the lift and go out by the door.
 */
function planWalker(w: Watcher, ctx: WatcherContext, tuning: WalkerTuning): Leg[] {
  const spotId: MovableSpotId = w.id === 'neighbour' ? 'basket' : 'box';
  const legs: Leg[] = [];
  if (w.cycles === 0) legs.push({ kind: 'away', steps: roll(w, ctx.seed, tuning.first) });
  w.cycles++;
  legs.push({ kind: 'enter', x: DOOR_X, facing: 1 });
  if (isHome(findSpot(ctx, spotId)) && chance(w, ctx.seed, tuning.moveChance)) {
    const { homeX, w: width, dropX } = MOVABLE[spotId];
    legs.push(
      { kind: 'walk', toX: homeX + width / 2 },
      { kind: 'pick', spot: spotId },
      { kind: 'walk', toX: dropX },
      { kind: 'drop' },
    );
  }
  legs.push(
    { kind: 'walk', toX: LIFT_X },
    { kind: 'away', steps: roll(w, ctx.seed, tuning.pause) },
    { kind: 'enter', x: LIFT_X, facing: -1 },
    { kind: 'walk', toX: DOOR_X },
    { kind: 'away', steps: roll(w, ctx.seed, tuning.pause) },
  );
  return legs;
}

function plan(w: Watcher, ctx: WatcherContext): Leg[] {
  switch (w.id) {
    case 'concierge':
      return planConcierge(w, ctx);
    case 'neighbour':
      return planWalker(w, ctx, ctx.tuning.neighbour);
    case 'courier':
      return planWalker(w, ctx, ctx.tuning.courier);
  }
}

function speedOf(w: Watcher, tuning: BoxTripBalance): number {
  switch (w.id) {
    case 'concierge':
      return tuning.concierge.speed;
    case 'neighbour':
      return tuning.neighbour.speed;
    case 'courier':
      return tuning.courier.speed;
  }
}

function nextLeg(w: Watcher): void {
  w.legs.shift();
  w.legStep = 0;
}

/** Moves the carried spot (and the cat inside it) so that it stays centred on the watcher. */
function carry(w: Watcher, ctx: WatcherContext): void {
  if (w.carrying === null) return;
  const spot = findSpot(ctx, w.carrying);
  moveSpot(spot, w.x - spot.cover.w / 2, spot.cover.y, ctx.cat);
}

/**
 * Advances a watcher by one step along its legs. Instant legs (`enter`, a `drop` with nothing to
 * drop, a `walk` already at its end) give way to the next leg in the same step.
 */
export function stepWatcher(w: Watcher, ctx: WatcherContext): WatcherEvent[] {
  const events: WatcherEvent[] = [];
  if (w.busy) return events;
  for (let guard = 0; guard < 8; guard++) {
    if (w.legs.length === 0) w.legs = plan(w, ctx);
    const leg = w.legs[0];
    if (leg === undefined) return events;
    if (runLeg(w, leg, ctx, events)) return events;
  }
  throw new Error(`box-trip: watcher ${w.id} has no leg that takes time`);
}

/** Runs one step of `leg`. Returns `false` when the leg took no time and the next one should run. */
function runLeg(w: Watcher, leg: Leg, ctx: WatcherContext, events: WatcherEvent[]): boolean {
  switch (leg.kind) {
    case 'stand':
      w.action = 'stand';
      if (++w.legStep >= leg.steps) nextLeg(w);
      return leg.steps > 0;
    case 'away':
      if (w.present) {
        w.present = false;
        events.push({ type: 'watcherLeave', watcher: w.id, x: w.x });
      }
      w.action = 'away';
      if (++w.legStep >= leg.steps) nextLeg(w);
      return leg.steps > 0;
    case 'enter':
      w.x = leg.x;
      w.facing = leg.facing;
      w.present = true;
      events.push({ type: 'watcherEnter', watcher: w.id, x: w.x });
      nextLeg(w);
      return false;
    case 'turn':
      w.action = 'turn';
      if (w.legStep === 0) {
        events.push({ type: 'turnStart', watcher: w.id, facing: w.facing === 1 ? -1 : 1 });
      }
      // The old cone stays for the TURN_TELEGRAPH_STEPS steps of the animation, then flips.
      if (w.legStep++ < TURN_TELEGRAPH_STEPS) return true;
      w.facing = w.facing === 1 ? -1 : 1;
      events.push({ type: 'turned', watcher: w.id, facing: w.facing });
      nextLeg(w);
      return true;
    case 'walk': {
      const dx = leg.toX - w.x;
      if (dx === 0) {
        nextLeg(w);
        return false;
      }
      const dir: Facing = dx > 0 ? 1 : -1;
      if (dir !== w.facing) {
        w.legs.unshift({ kind: 'turn' });
        w.legStep = 0;
        return false;
      }
      w.action = 'walk';
      const speed = speedOf(w, ctx.tuning);
      w.x = Math.abs(dx) <= speed ? leg.toX : w.x + dir * speed;
      carry(w, ctx);
      if (w.x === leg.toX) nextLeg(w);
      return true;
    }
    case 'pick': {
      const spot = findSpot(ctx, leg.spot);
      if (!isHome(spot)) {
        nextLeg(w);
        return false;
      }
      w.action = 'interact';
      if (++w.legStep >= INTERACT_STEPS) {
        pickUpSpot(spot);
        w.carrying = leg.spot;
        const withCat = isInside(spot, ctx.cat);
        events.push({ type: 'spotPicked', watcher: w.id, spot: leg.spot, withCat });
        carry(w, ctx);
        nextLeg(w);
      }
      return true;
    }
    case 'drop': {
      if (w.carrying === null) {
        nextLeg(w);
        return false;
      }
      w.action = 'interact';
      if (++w.legStep >= INTERACT_STEPS) {
        const spot = findSpot(ctx, w.carrying);
        putDownSpot(spot);
        const withCat = isInside(spot, ctx.cat);
        events.push({
          type: 'spotDropped',
          watcher: w.id,
          spot: w.carrying,
          x: spotCentreX(spot),
          withCat,
        });
        w.carrying = null;
        nextLeg(w);
      }
      return true;
    }
  }
}
