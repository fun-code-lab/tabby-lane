// Bot for Kitchen Chaos (SPEC §8): climbs the route from waypoint to waypoint, each one a safe
// place to wait between two hazards, and dashes to the next one when the way is clear. Both
// skills play a candidate dash on a copy of the state and commit only to one that is not hit.
// What differs is the copy they plan on.
// - `perfect` plans on the true state: the simulation is deterministic, so the dash goes exactly
//   as planned.
// - `reasonable` plans on what a player sees (SPEC §8 reaction delay): the hazards as they were
//   12 steps ago. A warning or a strike it saw is known to run its course; a quiet hazard (idle,
//   or calming down) is taken to stay quiet, since nobody can tell when a pot will fall next. Its
//   "aim noise" is a seeded hesitation before each dash, which makes the plan staler still.
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import type { HazardPhase, KitchenState, LedgeId } from '../../../src/core/minigames/kitchen';
import { catCentreX, LEDGES, stepKitchen } from '../../../src/core/minigames/kitchen';
import { createRng } from '../../../src/core/math/rng';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };

/** The bots re-plan at most every this many steps while they wait. */
const PLAN_EVERY = 3;
/** A planned dash is abandoned if it takes longer than this. */
const DASH_LIMIT = 600;
/** How many waypoints ahead a dash may go (the farthest safe one is taken). */
const LOOK_AHEAD = 2;
/** The reasonable bot waits 0 … this many steps before each dash. */
const HESITATE_MAX = 24;
/** A step count no attempt reaches: "stays quiet". */
const FOREVER = 1_000_000;
/** Close enough to a waypoint to stop there. */
const ARRIVE_PX = 2;

/** A place to wait, between two hazards; the last one is the fish. */
export interface Waypoint {
  readonly ledge: LedgeId;
  readonly x: number;
}

/**
 * The route, in order, the fish last. Each waypoint stands far enough from every hazard's zone
 * that a cat stopping there (and sliding a little) is never inside one.
 */
export const WAYPOINTS: readonly Waypoint[] = [
  { ledge: 'windowCounter', x: 40 },
  { ledge: 'windowCounter', x: 180 },
  { ledge: 'windowCounter', x: 284 },
  { ledge: 'hob', x: 416 },
  { ledge: 'hob', x: 488 },
  { ledge: 'hob', x: 558 },
  { ledge: 'shelf', x: 576 },
  { ledge: 'shelf', x: 654 },
  { ledge: 'fridge', x: 700 },
  { ledge: 'fridge', x: 820 },
  { ledge: 'cornerShelf', x: 920 },
  { ledge: 'topShelf', x: 860 },
  { ledge: 'topShelf', x: 760 },
  { ledge: 'topShelf', x: 680 },
  { ledge: 'topShelf', x: 590 },
  { ledge: 'kettleShelf', x: 510 },
  { ledge: 'kettleShelf', x: 410 },
  { ledge: 'kettleShelf', x: 320 },
  { ledge: 'farShelf', x: 184 },
];

/** Where a cat on a ledge with no waypoint goes next (by waypoint index). */
const FALLBACK: Readonly<Partial<Record<LedgeId, number>>> = {
  floorByCook: 3,
  floorByFridge: 5,
  potShelf: 5,
};

/** How the route leaves each ledge towards the fish: which way to walk, and where to jump. */
const EXITS: Readonly<Record<LedgeId, { readonly dir: 1 | -1; readonly jumpAt?: number }>> = {
  windowCounter: { dir: 1 },
  floorByCook: { dir: 1, jumpAt: 372 },
  hob: { dir: 1, jumpAt: 546 },
  potShelf: { dir: 1 },
  floorByFridge: { dir: -1, jumpAt: 604 },
  shelf: { dir: 1, jumpAt: 652 },
  fridge: { dir: 1, jumpAt: 872 },
  cornerShelf: { dir: -1, jumpAt: 912 },
  topShelf: { dir: -1, jumpAt: 580 },
  kettleShelf: { dir: -1, jumpAt: 312 },
  farShelf: { dir: -1 },
};

const LEDGE_IDS = Object.keys(LEDGES) as LedgeId[];

/** The ledge the cat stands on, or `null` in the air. */
export function ledgeOf(s: KitchenState): LedgeId | null {
  const { body } = s.cat;
  if (!body.grounded) return null;
  const feet = body.y + body.h;
  return (
    LEDGE_IDS.find((id) => {
      const l = LEDGES[id];
      return Math.abs(l.y - feet) < 0.01 && body.x < l.x + l.w && body.x + body.w > l.x;
    }) ?? null
  );
}

const walk = (dir: 1 | -1): GameInput => ({ ...NO_INPUT, right: dir === 1, left: dir === -1 });

/** The input that takes the cat towards waypoint `w` along the route. */
export function routeInput(s: KitchenState, w: Waypoint): GameInput {
  const { cat } = s;
  const ledge = ledgeOf(s);
  if (ledge === null) {
    // In the air: keep going the way it jumped, holding jump while rising (a full jump).
    return { ...walk(cat.facing), up: cat.body.vy < 0 };
  }
  const x = catCentreX(s);
  if (ledge === w.ledge) {
    const dx = w.x - x;
    return Math.abs(dx) <= ARRIVE_PX ? NO_INPUT : walk(dx > 0 ? 1 : -1);
  }
  const exit = EXITS[ledge];
  const jump = exit.jumpAt !== undefined && (exit.dir === 1 ? x >= exit.jumpAt : x <= exit.jumpAt);
  return jump ? { ...walk(exit.dir), up: true, jumpPressed: true } : walk(exit.dir);
}

/** Standing at `w`, or the minigame is cleared. */
export function atWaypoint(s: KitchenState, w: Waypoint): boolean {
  if (s.phase === 'cleared') return true;
  return ledgeOf(s) === w.ledge && Math.abs(w.x - catCentreX(s)) <= ARRIVE_PX;
}

/** The waypoint the cat is at or should head for first: the nearest one on its ledge. */
export function homeWaypoint(s: KitchenState): number {
  const ledge = ledgeOf(s);
  if (ledge === null) return -1;
  const fallback = FALLBACK[ledge];
  if (fallback !== undefined) return fallback;
  const x = catCentreX(s);
  let best = -1;
  WAYPOINTS.forEach((w, i) => {
    if (w.ledge !== ledge) return;
    const b = WAYPOINTS[best];
    if (b === undefined || Math.abs(w.x - x) < Math.abs(b.x - x)) best = i;
  });
  return best;
}

/** Plays the dash to `w` on `copy` (changed in place): true if it gets there without a hit. */
export function dashIsSafe(copy: KitchenState, w: Waypoint): boolean {
  const hits = copy.hits;
  for (let i = 0; i < DASH_LIMIT; i++) {
    if (atWaypoint(copy, w)) return true;
    stepKitchen(copy, routeInput(copy, w));
    if (copy.hits !== hits) return false;
  }
  return false;
}

/**
 * Where to go from here: the farthest of the next `LOOK_AHEAD` waypoints whose dash is safe on
 * copies made by `world`, or the home waypoint when the cat is not standing at it.
 */
function pickDash(s: KitchenState, world: () => KitchenState): number | null {
  const home = homeWaypoint(s);
  const at = WAYPOINTS[home];
  const ledge = ledgeOf(s);
  if (at === undefined || ledge === null) return null;
  const waiting = FALLBACK[ledge] === undefined && atWaypoint(s, at);
  const candidates = waiting
    ? Array.from({ length: LOOK_AHEAD }, (_, k) => home + LOOK_AHEAD - k).filter(
        (i) => i < WAYPOINTS.length,
      )
    : [home];
  return (
    candidates.find((i) => {
      const w = WAYPOINTS[i];
      return w !== undefined && dashIsSafe(world(), w);
    }) ?? null
  );
}

/** One player: plans on copies made by `believe`, hesitating `hesitation()` steps per dash. */
function player(
  believe: (s: KitchenState) => KitchenState,
  hesitation: () => number,
): (s: KitchenState) => GameInput {
  let target: number | null = null;
  let pending: number | null = null;
  let hesitate = 0;
  let waited = 0;
  let hits = 0;
  return (s) => {
    if (s.hits !== hits) {
      // Knocked back: whatever it was doing is off.
      hits = s.hits;
      target = null;
      pending = null;
    }
    if (s.stun > 0) return NO_INPUT;
    const goal = target === null ? undefined : WAYPOINTS[target];
    if (goal !== undefined && !atWaypoint(s, goal)) return routeInput(s, goal);
    target = null;
    if (ledgeOf(s) === null) return { ...walk(s.cat.facing), up: s.cat.body.vy < 0 };
    if (pending === null) {
      if (waited++ % PLAN_EVERY !== 0) return NO_INPUT;
      pending = pickDash(s, () => believe(s));
      if (pending === null) return NO_INPUT;
      hesitate = hesitation();
    }
    if (hesitate-- > 0) return NO_INPUT;
    target = pending;
    pending = null;
    waited = 0;
    const next = WAYPOINTS[target];
    return next === undefined ? NO_INPUT : routeInput(s, next);
  };
}

/** What the reasonable bot saw of a hazard. */
interface Seen {
  readonly phase: HazardPhase;
  readonly phaseStep: number;
  readonly phaseLength: number;
}

/**
 * The state as the reasonable bot imagines it: the cat as it is now, the hazards as `seen`
 * (12 steps ago). Warnings and strikes run their course; quiet hazards stay quiet.
 */
export function believedState(s: KitchenState, seen: readonly Seen[]): KitchenState {
  const copy = structuredClone(s);
  copy.hazards.forEach((h, i) => {
    const m = seen[i];
    if (m === undefined) return;
    const quiet = m.phase === 'idle' || m.phase === 'cooldown';
    h.phase = quiet ? 'idle' : m.phase;
    h.phaseStep = quiet ? 0 : m.phaseStep;
    h.phaseLength = quiet ? FOREVER : m.phaseLength;
  });
  return copy;
}

function reasonablePlayer(seed: number): (s: KitchenState) => GameInput {
  const rng = createRng(seed).fork('kitchen-bot');
  const memory: Seen[][] = [];
  const play = player(
    (s) => believedState(s, memory[0] ?? []),
    () => rng.int(0, HESITATE_MAX),
  );
  return (s) => {
    memory.push(
      s.hazards.map((h) => ({
        phase: h.phase,
        phaseStep: h.phaseStep,
        phaseLength: h.phaseLength,
      })),
    );
    if (memory.length > REACTION_STEPS.reasonable + 1) memory.shift();
    return play(s);
  };
}

export const kitchenBot: MinigameBot<KitchenState> = {
  id: 'kitchen',
  player: (skill, seed) =>
    skill === 'perfect'
      ? player(
          (s) => structuredClone(s),
          () => 0,
        )
      : reasonablePlayer(seed),
};
