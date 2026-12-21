// Bot for Quiet, Please (SPEC §8): goes over the bookcases from waypoint to waypoint. Each move (a
// walk, a jump to the next ledge, a step off an edge) can be made upright (fast, footsteps make
// noise) or sneaking (half speed, silent; it stands up only to jump). Before a move the bot plays
// it on a copy of the state to learn how much hush it adds, and makes it only if the meter stays
// under its limit; otherwise it stands still while the meter drains, and tries again.
// - `perfect` knows the exact noise. It keeps the meter at or under half (mastery) whenever a move
//   can be made that way, and takes every can.
// - `reasonable` sees the meter as it was 12 steps ago (SPEC §8 reaction delay) and misjudges how
//   loud each move will be by a seeded factor, with a seeded risk it accepts (its "aim noise"); it
//   then hesitates 0–24 steps more before moving. When it misjudges, the librarian goes "shh!"
//   and it starts again from the last checkpoint. It skips the cans.
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import type { LedgeId, LibraryState } from '../../../src/core/minigames/library';
import { ledgeUnder, stepLibrary } from '../../../src/core/minigames/library';
import { catFeetX } from '../../../src/core/cat/controller';
import { MASTERY_HUSH } from '../../../src/core/balance/library';
import { createRng } from '../../../src/core/math/rng';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };

/** The reasonable bot hesitates 0 … this many steps more before each move. */
const HESITATE_MAX = 24;
/** The bots try a move again at most every this many steps while they wait. */
const PLAN_EVERY = 3;
/** A move played on a copy that takes longer than this has failed. */
const MOVE_LIMIT = 400;
/** Close enough to a waypoint to stop there. */
const ARRIVE_PX = 2;
/** Steps a move played on a copy goes on after arriving, while the cat slides to a stop. */
const SETTLE_STEPS = 8;
/** The highest a move may take the meter when mastery is out of reach: just under full. */
const FULL_LIMIT = 0.995;

/**
 * A place to stand on the way. `jump` says the move here is a jump towards `jump`, taken off at
 * `takeoff` (at once when absent); without it the move is a walk, off an edge if need be.
 */
export interface Waypoint {
  readonly on: LedgeId;
  readonly x: number;
  readonly jump?: 1 | -1;
  readonly takeoff?: number;
  /** Only a detour for a can: the reasonable bot leaves it out. */
  readonly can?: boolean;
}

/** The route from the door to the radiator, the cans included. */
export const ROUTE: readonly Waypoint[] = [
  { on: 'floor', x: 20 },
  { on: 'chairA', x: 52, jump: 1, takeoff: 24 },
  { on: 'tableA', x: 124, jump: 1, takeoff: 52 },
  { on: 'pileA', x: 148, jump: 1, takeoff: 124 },
  { on: 'bookcase1', x: 192, jump: 1 },
  { on: 'bookcase2', x: 288, jump: 1, takeoff: 222 },
  { on: 'highShelf', x: 320, jump: 1, takeoff: 284, can: true },
  { on: 'bookcase2', x: 272, can: true },
  { on: 'shelfB', x: 332 },
  { on: 'tableB', x: 384 },
  { on: 'chairB', x: 330, can: true },
  { on: 'tableB', x: 392, jump: 1, takeoff: 330, can: true },
  { on: 'pileB', x: 416, jump: 1, takeoff: 394 },
  { on: 'bookcase3', x: 452, jump: 1 },
  { on: 'catalogue2', x: 516, can: true },
  { on: 'bookcase4', x: 560, jump: 1, takeoff: 516, can: true },
  { on: 'bookcase4', x: 564, jump: 1, takeoff: 494 },
  { on: 'wallShelf', x: 628 },
  { on: 'desk', x: 676 },
  { on: 'deskChair', x: 748 },
  { on: 'armchair', x: 812, jump: 1 },
  { on: 'floor', x: 836, can: true },
  { on: 'radiator', x: 884, jump: 1 },
];

/** The route without the detours for cans. */
export const MAIN_ROUTE: readonly Waypoint[] = ROUTE.filter((w) => w.can !== true);

/** What the cat stands on, or `null` in the air. */
export const standingOn = (s: LibraryState): LedgeId | null => ledgeUnder(s.cat);

export function atWaypoint(s: LibraryState, w: Waypoint): boolean {
  if (s.phase === 'cleared') return true;
  return standingOn(s) === w.on && Math.abs(w.x - catFeetX(s.cat)) <= ARRIVE_PX;
}

const walk = (dir: number, sneak: boolean): GameInput =>
  dir === 0 ? NO_INPUT : { ...NO_INPUT, right: dir > 0, left: dir < 0, down: sneak };
const towards = (from: number, to: number, slack: number): number =>
  Math.abs(to - from) <= slack ? 0 : to > from ? 1 : -1;

/** The input that takes the cat towards `w`, upright or sneaking. Depends only on the state. */
export function moveInput(s: LibraryState, w: Waypoint, sneak: boolean): GameInput {
  const { cat } = s;
  const x = catFeetX(cat);
  const on = standingOn(s);
  if (on === null) {
    // In the air: steer over the target, holding jump while rising (a full jump).
    return { ...walk(towards(x, w.x, ARRIVE_PX), false), up: cat.body.vy < 0 };
  }
  if (on === w.on || w.jump === undefined) return walk(towards(x, w.x, ARRIVE_PX), sneak);
  if (w.takeoff !== undefined) {
    const dir = towards(x, w.takeoff, 1);
    if (dir !== 0) return walk(dir, sneak);
  }
  return { ...NO_INPUT, right: w.jump === 1, left: w.jump === -1, up: true, jumpPressed: true };
}

/** What playing a move on a copy gave: whether it arrived, and the highest hush on the way. */
export interface MoveTrial {
  readonly arrived: boolean;
  readonly peak: number;
}

/** The highest hush while a cat that has arrived slides to a stop (its footsteps still count). */
function settle(copy: LibraryState, peak: number): number {
  let high = peak;
  for (let i = 0; i < SETTLE_STEPS && copy.cat.body.vx !== 0; i++) {
    stepLibrary(copy, NO_INPUT);
    high = Math.max(high, copy.hush.level);
  }
  return high;
}

/** Plays the move to `w` on `copy` (changed in place). It fails on a "shh!" or a wrong landing. */
export function tryMove(copy: LibraryState, from: LedgeId, w: Waypoint, sneak: boolean): MoveTrial {
  const shushes = copy.shushes;
  let peak = copy.hush.level;
  let leftGround = false;
  for (let i = 0; i < MOVE_LIMIT; i++) {
    if (copy.phase === 'cleared') return { arrived: true, peak };
    if (atWaypoint(copy, w)) return { arrived: true, peak: settle(copy, peak) };
    stepLibrary(copy, moveInput(copy, w, sneak));
    peak = Math.max(peak, copy.hush.level);
    if (copy.shushes !== shushes) return { arrived: false, peak: 1 };
    const on = standingOn(copy);
    if (on === null) leftGround = true;
    else if (on !== w.on && (on !== from || leftGround)) return { arrived: false, peak };
  }
  return { arrived: false, peak };
}

/** The waypoint the cat should be at now: the nearest one of the route on what it stands on. */
export function homeWaypoint(s: LibraryState, route: readonly Waypoint[]): number {
  const on = standingOn(s);
  if (on === null) return -1;
  const x = catFeetX(s.cat);
  let best = -1;
  route.forEach((w, i) => {
    if (w.on !== on) return;
    const b = route[best];
    if (b === undefined || Math.abs(w.x - x) < Math.abs(b.x - x)) best = i;
  });
  return best;
}

/** A move the player decided to make: where to, and how. */
interface Decision {
  readonly target: number;
  readonly sneak: boolean;
}

/**
 * How a player decides: given the state, the route index it stands at and the next waypoint,
 * upright, sneaking, or `null` to wait.
 */
type Decide = (s: LibraryState, next: Waypoint, from: LedgeId) => boolean | null;

/** One player over `route`: `decide` chooses, `delay()` steps pass before it moves. */
function player(
  route: readonly Waypoint[],
  decide: Decide,
  delay: () => number,
): (s: LibraryState) => GameInput {
  let doing: Decision | null = null;
  let pending: Decision | null = null;
  let waiting = 0;
  let waited = 0;
  let shushes = 0;
  return (s) => {
    if (s.shushes !== shushes) {
      // "Shh!": whatever it was doing is off.
      shushes = s.shushes;
      doing = null;
      pending = null;
    }
    if (s.shush > 0) return NO_INPUT;
    if (doing !== null) {
      const goal = route[doing.target];
      if (goal !== undefined && !atWaypoint(s, goal)) {
        const on = standingOn(s);
        const prev = route[doing.target - 1];
        const lost = on !== null && on !== goal.on && on !== prev?.on;
        if (!lost) return moveInput(s, goal, doing.sneak);
      }
      doing = null;
    }
    if (standingOn(s) === null) return NO_INPUT;
    const home = homeWaypoint(s, route);
    const at = route[home];
    if (at === undefined) return NO_INPUT;
    if (!atWaypoint(s, at)) return moveInput(s, at, true);
    const next = route[home + 1];
    if (next === undefined) return NO_INPUT;
    if (pending === null) {
      if (waited++ % PLAN_EVERY !== 0) return NO_INPUT;
      const sneak = decide(s, next, at.on);
      if (sneak === null) return NO_INPUT;
      pending = { target: home + 1, sneak };
      waiting = delay();
    }
    if (waiting-- > 0) return NO_INPUT;
    doing = pending;
    pending = null;
    waited = 0;
    return moveInput(s, next, doing.sneak);
  };
}

/** The noise a move adds by itself: played on a copy with an empty meter. */
function moveNoise(s: LibraryState, next: Waypoint, from: LedgeId, sneak: boolean): MoveTrial {
  const copy = structuredClone(s);
  copy.hush.level = 0;
  copy.hush.heard = false;
  return tryMove(copy, from, next, sneak);
}

/**
 * Knowing the exact noise: upright if the move keeps the meter under the limit, else sneaking,
 * else wait. With `careful` the limit is half the meter (mastery) whenever one of the two ways can
 * stay under it; otherwise it is just under full (the fastest safe play).
 */
const exactDecide =
  (careful: boolean): Decide =>
  (s, next, from) => {
    const ways = [false, true]
      .map((sneak) => ({ sneak, alone: moveNoise(s, next, from, sneak) }))
      .filter((w) => w.alone.arrived);
    const mastery = careful && ways.some((w) => w.alone.peak <= MASTERY_HUSH);
    const limit = mastery ? MASTERY_HUSH : FULL_LIMIT;
    for (const { sneak, alone } of ways) {
      if (alone.peak > limit) continue;
      const trial = tryMove(structuredClone(s), from, next, sneak);
      if (trial.arrived && trial.peak <= limit) return sneak;
    }
    return null;
  };

/** The reasonable bot misjudges a move's noise by a factor in this range… */
const MISJUDGE: readonly [number, number] = [0.55, 1.15];
/** …and goes when the meter it saw plus that guess is at most a limit in this range. */
const RISK: readonly [number, number] = [0.8, 1];

function reasonablePlayer(seed: number): (s: LibraryState) => GameInput {
  const rng = createRng(seed).fork('library-bot');
  const roll = ([min, max]: readonly [number, number]): number => min + (max - min) * rng.next();
  const seen: number[] = [];
  let misjudge = roll(MISJUDGE);
  let risk = roll(RISK);
  const decide: Decide = (s, next, from) => {
    const level = seen[0] ?? s.hush.level;
    for (const sneak of [false, true]) {
      const alone = moveNoise(s, next, from, sneak);
      if (alone.arrived && level + alone.peak * misjudge <= risk) {
        misjudge = roll(MISJUDGE);
        risk = roll(RISK);
        return sneak;
      }
    }
    return null;
  };
  const play = player(
    MAIN_ROUTE,
    decide,
    () => REACTION_STEPS.reasonable + rng.int(0, HESITATE_MAX),
  );
  return (s) => {
    seen.push(s.hush.level);
    if (seen.length > REACTION_STEPS.reasonable + 1) seen.shift();
    return play(s);
  };
}

export const libraryBot: MinigameBot<LibraryState> = {
  id: 'library',
  player: (skill, seed) =>
    skill === 'perfect' ? player(MAIN_ROUTE, exactDecide(false), () => 0) : reasonablePlayer(seed),
};

/**
 * A perfect player that keeps the hush meter at or under half whenever it can (FR-16 mastery),
 * waiting longer for it, and takes every can: for tests of mastery and three stars.
 */
export const carefulPlayer = (): ((s: LibraryState) => GameInput) =>
  player(ROUTE, exactDecide(true), () => 0);
