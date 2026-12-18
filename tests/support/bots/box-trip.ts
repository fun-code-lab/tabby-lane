// Bot for The Travelling Box (SPEC §8): hops from hiding spot to hiding spot towards the lift and
// crosses when the cones are away. Both skills plan the same way: they play a candidate dash to a
// spot (or the lift) on a copy of the state and commit only to a dash that ends hidden with every
// meter below a limit. What differs is the copy they plan on.
// - `perfect` plans on the true state: the simulation is deterministic, so the dash goes exactly
//   as planned.
// - `reasonable` plans on what a player knows (SPEC §8 reaction delay): the watchers as they were
//   12 steps ago, assumed to keep doing what they did (standing stays standing, walking keeps
//   walking, a turn being telegraphed is taken as done); it cannot know when a watcher will turn
//   next. Its "aim noise" is a seeded risk it accepts per dash (how full a meter it thinks is
//   fine) and a seeded hesitation before each dash. When a meter it sees rises during a dash, it
//   runs for the nearest hiding spot.
import type { Leg, BoxTripState } from '../../../src/core/minigames/box-trip';
import {
  catCentreX,
  LIFT_ENTRY_X,
  LOBBY_W,
  stepBoxTrip,
} from '../../../src/core/minigames/box-trip';
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import { createRng } from '../../../src/core/math/rng';
import type { Facing } from '../../../src/core/stealth/cone';
import type { HidingSpot } from '../../../src/core/stealth/hides';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };

/** The bots re-plan at most every this many steps while they wait. */
const PLAN_EVERY = 3;
/** A planned dash is abandoned if it takes longer than this. */
const DASH_LIMIT = 1200;
/** The perfect bot refuses a dash that would fill any meter above this level. */
const PERFECT_METER_LIMIT = 0.5;
/** …unless no such dash exists: then any dash that ends before a catch. */
const PERFECT_LAST_RESORT = 0.95;
/** The meter level the reasonable bot accepts on a dash: rolled per dash in this range. */
const REASONABLE_RISK: readonly [min: number, max: number] = [0.35, 0.8];
/** The reasonable bot waits 0 … this many steps before each dash. */
const HESITATE_MAX = 24;
/** A meter the reasonable bot sees rising above this level makes it run for cover. */
const FLEE_LEVEL = 0.3;
/** A step count no attempt reaches: "keeps doing this". */
const FOREVER = 1_000_000;

/**
 * A dash to a hiding spot or to the lift (`sneak`: crouched, wearing the box), or, wearing the
 * box, a sneak to a stop on the open floor (a worn box hides a still cat anywhere).
 */
type Target =
  | { readonly kind: 'spot'; readonly id: string; readonly sneak: boolean }
  | { readonly kind: 'lift'; readonly sneak: boolean }
  | { readonly kind: 'stop'; readonly x: number; readonly sneak: true };

/** Stops a cat in the box tries, as distances ahead, farthest first. */
const BOX_STOPS = [192, 144, 96, 48];

const hold: GameInput = { ...NO_INPUT, down: true };
const walk = (dir: Facing, sneak: boolean): GameInput => ({
  ...NO_INPUT,
  right: dir === 1,
  left: dir === -1,
  down: sneak,
});

const coverOf = (s: BoxTripState, id: string): HidingSpot | undefined =>
  s.spots.find((spot) => spot.id === id);

const centre = (spot: HidingSpot): number => spot.cover.x + spot.cover.w / 2;

/** The cat's hitbox lies inside the spot's cover (crouching there hides it). */
function insideSpot(s: BoxTripState, spot: HidingSpot): boolean {
  const { x, w } = s.cat.body;
  return x >= spot.cover.x && x + w <= spot.cover.x + spot.cover.w;
}

/** The input that takes the cat to `target` and hides it there. */
export function goTo(s: BoxTripState, target: Target): GameInput {
  if (target.kind === 'lift') return walk(1, target.sneak);
  if (target.kind === 'stop') {
    const dx = target.x - catCentreX(s);
    return Math.abs(dx) <= 1 ? hold : walk(dx > 0 ? 1 : -1, true);
  }
  const spot = coverOf(s, target.id);
  if (spot === undefined || insideSpot(s, spot)) return hold;
  return walk(catCentreX(s) < centre(spot) ? 1 : -1, target.sneak);
}

/** The cat is where `target` wants it: hidden in the spot, or the minigame is cleared. */
export function arrived(s: BoxTripState, target: Target): boolean {
  if (s.phase === 'cleared') return true;
  if (target.kind === 'lift') return false;
  if (target.kind === 'stop') {
    return s.cover === 'hidden' && Math.abs(target.x - catCentreX(s)) <= 1 && s.cat.body.vx === 0;
  }
  const spot = coverOf(s, target.id);
  return spot !== undefined && s.cover === 'hidden' && insideSpot(s, spot) && s.cat.body.vx === 0;
}

/**
 * Spots and the lift, in the order a bot tries them: walking to the farthest ahead first; then,
 * from inside the box, sneaking in it to the farthest spot ahead, then to the farthest stop on
 * the floor; then walking back to the nearest spot.
 */
function targets(s: BoxTripState): Target[] {
  const x = catCentreX(s);
  const free = s.spots.filter((spot) => !spot.carried);
  const inBox = free.some((spot) => spot.kind === 'box' && insideSpot(s, spot));
  // The spot the cat is in is no target: "going" there would be standing still.
  const others = free.filter((spot) => !insideSpot(s, spot));
  const ahead = others.filter((spot) => centre(spot) > x + 4).sort((a, b) => centre(b) - centre(a));
  const behind = others
    .filter((spot) => centre(spot) <= x + 4)
    .sort((a, b) => Math.abs(centre(a) - x) - Math.abs(centre(b) - x));
  const forward = (sneak: boolean): Target[] => [
    { kind: 'lift', sneak },
    ...ahead.map((spot): Target => ({ kind: 'spot', id: spot.id, sneak })),
  ];
  return [
    ...forward(false),
    ...(inBox ? forward(true) : []),
    ...(inBox
      ? BOX_STOPS.filter((d) => x + d < LIFT_ENTRY_X).map((d): Target => ({
          kind: 'stop',
          x: x + d,
          sneak: true,
        }))
      : []),
    ...behind.map((spot): Target => ({ kind: 'spot', id: spot.id, sneak: false })),
  ];
}

/** Where a target is along the floor (`fallback` for a spot that is gone). */
function targetX(s: BoxTripState, t: Target, fallback: number): number {
  if (t.kind === 'lift') return LIFT_ENTRY_X;
  if (t.kind === 'stop') return t.x;
  const spot = coverOf(s, t.id);
  return spot === undefined ? fallback : centre(spot);
}

const maxMeter = (s: BoxTripState): number => Math.max(...s.watchers.map((w) => w.meter.level));

/**
 * Plays the dash to `target` on `copy` (changed in place): true if it ends there without a catch
 * and without any meter going above `limit`.
 */
export function dashIsSafe(copy: BoxTripState, target: Target, limit: number): boolean {
  for (let i = 0; i < DASH_LIMIT; i++) {
    if (arrived(copy, target)) return true;
    stepBoxTrip(copy, goTo(copy, target));
    if (copy.phase !== 'play' && copy.phase !== 'cleared') return false;
    if (maxMeter(copy) > limit) return false;
  }
  return false;
}

/** The first target (in `targets` order) whose dash is safe on copies made by `world`. */
function pickDash(
  s: BoxTripState,
  world: () => BoxTripState,
  limit: number,
  candidates: readonly Target[] = targets(s),
): Target | null {
  return candidates.find((t) => dashIsSafe(world(), t, limit)) ?? null;
}

function perfectPlayer(): (s: BoxTripState) => GameInput {
  let target: Target | null = null;
  let waited = 0;
  return (s) => {
    if (s.phase !== 'play') {
      target = null;
      return NO_INPUT;
    }
    if (s.riding !== null) return hold;
    if (target !== null && !arrived(s, target)) return goTo(s, target);
    target = null;
    if (waited++ % PLAN_EVERY !== 0) return hold;
    const world = (): BoxTripState => structuredClone(s);
    // Unseen if it can; when no such dash exists, any dash that is not caught.
    target = pickDash(s, world, PERFECT_METER_LIMIT) ?? pickDash(s, world, PERFECT_LAST_RESORT);
    if (target === null) return hold;
    waited = 0;
    return goTo(s, target);
  };
}

/** What the reasonable bot remembers of a watcher. */
interface Seen {
  readonly x: number;
  readonly facing: Facing;
  readonly present: boolean;
  readonly action: string;
  readonly meter: number;
}

/**
 * The state as the reasonable bot imagines it: the cat and the spots as they are now, the
 * watchers as `seen` (12 steps ago), each frozen in what it was doing then.
 */
export function believedState(s: BoxTripState, seen: readonly Seen[]): BoxTripState {
  const copy = structuredClone(s);
  copy.watchers.forEach((w, i) => {
    const m = seen[i];
    if (m === undefined) return;
    w.x = m.x;
    w.present = m.present;
    w.busy = false;
    w.legStep = 0;
    const turning = m.action === 'turn';
    w.facing = turning ? (m.facing === 1 ? -1 : 1) : m.facing;
    const walking = m.action === 'walk' || m.action === 'carry' || m.action === 'fetch';
    const end = w.facing === 1 ? LOBBY_W : 0;
    const legs: Leg[] = !m.present
      ? [{ kind: 'away', steps: FOREVER }]
      : walking
        ? [
            { kind: 'walk', toX: end },
            { kind: 'stand', steps: FOREVER },
          ]
        : [{ kind: 'stand', steps: FOREVER }];
    w.legs = legs;
  });
  return copy;
}

function reasonablePlayer(seed: number): (s: BoxTripState) => GameInput {
  const rng = createRng(seed).fork('box-trip-bot');
  const memory: Seen[][] = [];
  let target: Target | null = null;
  let fleeing = false;
  let pending: Target | null = null;
  let hesitate = 0;
  let waited = 0;
  return (s) => {
    memory.push(
      s.watchers.map((w) => ({
        x: w.x,
        facing: w.facing,
        present: w.present,
        action: w.action,
        meter: w.meter.level,
      })),
    );
    if (memory.length > REACTION_STEPS.reasonable + 2) memory.shift();
    const seen = memory[1] ?? memory[0] ?? [];
    const before = memory[0] ?? seen;
    if (s.phase !== 'play') {
      target = null;
      pending = null;
      return NO_INPUT;
    }
    if (s.riding !== null) return hold;
    const x = catCentreX(s);

    if (target !== null && !arrived(s, target)) {
      // On the way: a meter it sees rising sends it to the nearest spot.
      const rising = seen.some((w, i) => w.meter > FLEE_LEVEL && w.meter > (before[i]?.meter ?? 0));
      if (!fleeing && rising) {
        const spots = s.spots.filter((spot) => !spot.carried);
        spots.sort((a, b) => Math.abs(centre(a) - x) - Math.abs(centre(b) - x));
        const nearest = spots[0];
        if (
          nearest !== undefined &&
          Math.abs(centre(nearest) - x) < Math.abs(targetX(s, target, x) - x)
        ) {
          target = { kind: 'spot', id: nearest.id, sneak: false };
        }
        fleeing = true;
      }
      return goTo(s, target);
    }
    target = null;
    fleeing = false;
    if (pending === null) {
      if (waited++ % PLAN_EVERY !== 0) return hold;
      const risk = REASONABLE_RISK[0] + rng.next() * (REASONABLE_RISK[1] - REASONABLE_RISK[0]);
      const ahead = targets(s).filter((t) => targetX(s, t, x) > x + 4);
      pending = pickDash(s, () => believedState(s, seen), risk, ahead);
      if (pending === null) return hold;
      hesitate = rng.int(0, HESITATE_MAX);
    }
    if (hesitate-- > 0) return hold;
    target = pending;
    pending = null;
    waited = 0;
    return goTo(s, target);
  };
}

export const boxTripBot: MinigameBot<BoxTripState> = {
  id: 'box-trip',
  player: (skill, seed) => (skill === 'perfect' ? perfectPlayer() : reasonablePlayer(seed)),
};
