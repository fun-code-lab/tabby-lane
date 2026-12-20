// Bot for Bottle-Cap Golf (SPEC §8): a search over side × angle × power. From where the cap rests,
// every swat it could make (both sides, the five angles, every length of holding action up to a
// full bar) is played on the cap alone (`simulateShot`, which follows the minigame's own order of
// work), and the results are kept per cap position (the same position always gives the same
// results, so the tee is searched once per level and hole). Lay-up spots are searched only as far
// as the choice needs (see `canHoleFrom` and `runAbove`): the choice is the same as with every
// swat from every spot played, at a fraction of the cost.
// - `perfect` takes a swat that holes the cap, going for the can when it can stay within par; with
//   none, a swat to a spot from which one holes it. Before swatting it plays the whole stroke on a
//   copy of the state, dog included, and waits while the dog would spoil it.
// - `reasonable` waits 12 steps (SPEC §8 reaction), aims at the middle of the widest run of
//   holding lengths that hole the cap (with none of at least two, it lays up to the spot with the
//   widest run), misjudges the power it needs and releases with a timing error (its aim noise,
//   both seeded). It ignores the dog.
import { AIM_ANGLES } from '../../../src/core/balance/cap-golf';
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import type { Rng } from '../../../src/core/math/rng';
import { createRng } from '../../../src/core/math/rng';
import type {
  CapGolfState,
  Course,
  Facing,
  ShotOutcome,
} from '../../../src/core/minigames/cap-golf';
import {
  courseOf,
  gapCentre,
  powerAfter,
  simulateShot,
  stepCapGolf,
  tuningOf,
} from '../../../src/core/minigames/cap-golf';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };
/**
 * The reasonable bot misjudges the power a swat needs by up to this share of it, either way (two
 * uniform rolls added): a player's judgement, the same on every level.
 */
export const JUDGE_SPREAD = 0.3;
/**
 * It then releases up to this many steps early or late (two uniform rolls added): on a faster
 * power bar the same timing error is a larger error of power.
 */
export const RELEASE_SPREAD = 3;
/** The reasonable bot goes for the hole only with a run of at least this many holding lengths. */
export const MIN_RUN = 2;
/** How many of the closest resting spots a lay-up looks at. */
const LAYUP_SPOTS = 24;
/** The perfect bot waits this long when the dog would spoil every stroke it found. */
const DOG_WAIT = 6;
/** A copy played this long without the cap resting means something is wrong. */
const VERIFY_LIMIT = 3000;

export interface Shot {
  readonly facing: Facing;
  readonly angle: number;
  /** Steps of holding action, the press included. */
  readonly hold: number;
  readonly outcome: ShotOutcome;
}

/** A run of consecutive holding lengths that all hole the cap, with the same side and angle. */
export interface Run {
  readonly shots: readonly Shot[];
}

const FACINGS: readonly Facing[] = [1, -1];

/** Holding lengths worth trying: up to a full bar (longer ones come back down to the same powers). */
export const maxHold = (powerSpeed: number): number => Math.ceil(1 / powerSpeed);

/**
 * What is known of the swats from one resting spot: each outcome once played (indexed side, then
 * angle, then holding length, the order of `shotTable`), the whole table once built and the
 * longest holing run once known.
 */
interface Spot {
  readonly course: Course;
  readonly x: number;
  readonly y: number;
  readonly speed: number;
  readonly holds: number;
  readonly outcomes: (ShotOutcome | undefined)[];
  table?: readonly Shot[];
  best?: number;
}

const spots = new Map<string, Spot>();

/** The spot a cap resting at `x`, `y` on the hole being played swats from (cached). */
function spotOf(s: CapGolfState, x: number, y: number): Spot {
  const key = `${s.difficulty}|${String(s.hole)}|${String(x)}|${String(y)}`;
  const cached = spots.get(key);
  if (cached !== undefined) return cached;
  const speed = tuningOf(s).powerSpeed;
  const spot: Spot = { course: courseOf(s), x, y, speed, holds: maxHold(speed), outcomes: [] };
  spots.set(key, spot);
  return spot;
}

/** The outcome of one swat from `spot` (`side` indexes `FACINGS`), played once. */
function outcomeOf(spot: Spot, side: number, angle: number, hold: number): ShotOutcome {
  const i = (side * AIM_ANGLES.length + angle) * spot.holds + hold - 1;
  const known = spot.outcomes[i];
  if (known !== undefined) return known;
  const facing = FACINGS[side] ?? 1;
  const outcome = simulateShot(
    spot.course,
    spot.x,
    spot.y,
    facing,
    angle,
    powerAfter(hold, spot.speed),
  );
  spot.outcomes[i] = outcome;
  return outcome;
}

/** Every swat from a cap resting at `x`, `y` on the hole being played (cached). */
export function shotTable(s: CapGolfState, x: number, y: number): readonly Shot[] {
  const spot = spotOf(s, x, y);
  if (spot.table !== undefined) return spot.table;
  const shots: Shot[] = [];
  FACINGS.forEach((facing, side) => {
    for (let angle = 0; angle < AIM_ANGLES.length; angle++) {
      for (let hold = 1; hold <= spot.holds; hold++) {
        shots.push({ facing, angle, hold, outcome: outcomeOf(spot, side, angle, hold) });
      }
    }
  });
  spot.table = shots;
  return shots;
}

/** The runs of holing shots in a table. */
export function holingRuns(shots: readonly Shot[]): Run[] {
  const runs: Run[] = [];
  let current: Shot[] = [];
  let prev: Shot | undefined;
  for (const shot of shots) {
    const continues =
      prev !== undefined &&
      prev.outcome.holed &&
      prev.facing === shot.facing &&
      prev.angle === shot.angle &&
      prev.hold + 1 === shot.hold;
    if (!continues && current.length > 0) {
      runs.push({ shots: current });
      current = [];
    }
    if (shot.outcome.holed) current.push(shot);
    prev = shot;
  }
  if (current.length > 0) runs.push({ shots: current });
  return runs;
}

/** The longest run of holing shots from a cap resting at `x`, `y` (0: it cannot be holed). */
export function bestRunFrom(s: CapGolfState, x: number, y: number): number {
  const spot = spotOf(s, x, y);
  if (spot.best !== undefined) return spot.best;
  const best = Math.max(0, ...holingRuns(shotTable(s, x, y)).map((r) => r.shots.length));
  spot.best = best;
  return best;
}

/**
 * Whether any swat holes the cap from `x`, `y` (the same as `bestRunFrom(...) > 0`), playing
 * swats in table order only until one does.
 */
export function canHoleFrom(s: CapGolfState, x: number, y: number): boolean {
  const spot = spotOf(s, x, y);
  if (spot.best !== undefined) return spot.best > 0;
  for (let side = 0; side < FACINGS.length; side++) {
    for (let angle = 0; angle < AIM_ANGLES.length; angle++) {
      for (let hold = 1; hold <= spot.holds; hold++) {
        if (outcomeOf(spot, side, angle, hold).holed) return true;
      }
    }
  }
  spot.best = 0;
  return false;
}

/**
 * The longest holing run from `x`, `y` when it is longer than `floor` (exactly
 * `bestRunFrom(...)`), else some number no larger than `floor`. A run longer than `floor` holds
 * a multiple of `floor + 1` among its holding lengths, so only those are played first, and the
 * runs through the ones that hole are measured.
 */
export function runAbove(s: CapGolfState, x: number, y: number, floor: number): number {
  const spot = spotOf(s, x, y);
  if (spot.best !== undefined) return spot.best;
  if (floor < 1) return bestRunFrom(s, x, y);
  const stride = floor + 1;
  let best = 0;
  for (let side = 0; side < FACINGS.length; side++) {
    for (let angle = 0; angle < AIM_ANGLES.length; angle++) {
      const holed = (hold: number): boolean => outcomeOf(spot, side, angle, hold).holed;
      for (let hold = stride; hold <= spot.holds; hold += stride) {
        if (!holed(hold)) continue;
        let lo = hold;
        while (lo > 1 && holed(lo - 1)) lo--;
        let hi = hold;
        while (hi < spot.holds && holed(hi + 1)) hi++;
        best = Math.max(best, hi - lo + 1);
        // The next run starts after this one: skip the multiples inside it.
        while (hold + stride <= hi) hold += stride;
      }
    }
  }
  return best;
}

/**
 * The first of the widest runs of holing shots from `x`, `y` in table order (as a scan of
 * `holingRuns` keeping a run only when it is wider than the widest so far), or `undefined` when
 * nothing holes. Each side and angle is first played only at the multiples of the widest run so
 * far plus one, the only holding lengths a wider run cannot miss.
 */
export function widestRun(
  s: CapGolfState,
  x: number,
  y: number,
): { first: Shot; length: number } | undefined {
  const spot = spotOf(s, x, y);
  let found: { first: Shot; length: number } | undefined;
  let best = 0;
  for (let side = 0; side < FACINGS.length; side++) {
    for (let angle = 0; angle < AIM_ANGLES.length; angle++) {
      const holed = (hold: number): boolean => outcomeOf(spot, side, angle, hold).holed;
      const stride = best + 1;
      for (let hold = stride; hold <= spot.holds; hold += stride) {
        if (!holed(hold)) continue;
        let lo = hold;
        while (lo > 1 && holed(lo - 1)) lo--;
        let hi = hold;
        while (hi < spot.holds && holed(hi + 1)) hi++;
        if (hi - lo + 1 > best) {
          best = hi - lo + 1;
          const facing = FACINGS[side] ?? 1;
          found = {
            first: { facing, angle, hold: lo, outcome: outcomeOf(spot, side, angle, lo) },
            length: best,
          };
        }
        while (hold + stride <= hi) hold += stride;
      }
    }
  }
  return found;
}

/** How far a resting spot is from the hole: along the floor, and much farther on another level. */
function distanceToHole(course: Course, o: ShotOutcome): number {
  const level = Math.abs(o.y - course.gap.y) < 1e-6 ? 0 : 200;
  return Math.abs(o.x - gapCentre(course)) + level;
}

/** The inputs that turn the cat, set the angle, hold action `hold` steps and release. */
export function strokeInputs(s: CapGolfState, shot: Shot): GameInput[] {
  const inputs: GameInput[] = [];
  if (shot.facing !== s.facing) {
    inputs.push({ ...NO_INPUT, left: shot.facing === -1, right: shot.facing === 1 });
  }
  for (let a = s.angle; a < shot.angle; a++) {
    inputs.push({ ...NO_INPUT, up: true, jumpPressed: true }, NO_INPUT);
  }
  for (let a = s.angle; a > shot.angle; a--) inputs.push({ ...NO_INPUT, down: true }, NO_INPUT);
  for (let i = 0; i < shot.hold; i++) {
    inputs.push({ ...NO_INPUT, action: true, actionPressed: i === 0 });
  }
  inputs.push(NO_INPUT);
  return inputs;
}

/**
 * Plays `inputs` and then nothing on a copy of the state until the cap rests or is holed. Returns
 * whether it was holed and where it rests.
 */
export function playStroke(
  s: CapGolfState,
  inputs: readonly GameInput[],
): { holed: boolean; x: number; y: number } {
  const copy = structuredClone(s);
  let holed = false;
  const step = (input: GameInput): void => {
    for (const e of stepCapGolf(copy, input)) if (e.type === 'capHoled') holed = true;
  };
  for (const input of inputs) step(input);
  for (let i = 0; i < VERIFY_LIMIT && copy.phase === 'roll'; i++) step(NO_INPUT);
  return { holed, x: copy.cap.x, y: copy.cap.y };
}

/** Lay-ups: swats to the closest resting spots (the can first while it is left), closest first. */
function layups(s: CapGolfState, shots: readonly Shot[]): Shot[] {
  const course = courseOf(s);
  const seen = new Set<string>();
  const picked: Shot[] = [];
  const canFirst = s.cans[s.hole] === false;
  const order = [...shots]
    .filter((shot) => !shot.outcome.holed)
    .sort(
      (a, b) =>
        (canFirst ? Number(b.outcome.can) - Number(a.outcome.can) : 0) ||
        distanceToHole(course, a.outcome) - distanceToHole(course, b.outcome),
    );
  for (const shot of order) {
    const key = `${String(shot.outcome.x)}|${String(shot.outcome.y)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(shot);
    if (picked.length >= LAYUP_SPOTS) break;
  }
  return picked;
}

/** Whether the whole stroke, played on a copy with the dog, ends as the cap-alone plan said. */
function goesAsPlanned(s: CapGolfState, shot: Shot): boolean {
  const played = playStroke(s, strokeInputs(s, shot));
  if (shot.outcome.holed) return played.holed;
  return !played.holed && played.x === shot.outcome.x && played.y === shot.outcome.y;
}

/**
 * The perfect bot's stroke, or `null` to wait (the dog would spoil every one it found). In order:
 * a swat that holes the cap through the can; with a stroke to spare under par, a swat through the
 * can to a spot from which it can be holed; any swat that holes it; a lay-up.
 */
function perfectStroke(s: CapGolfState): GameInput[] | null {
  const shots = shotTable(s, s.cap.x, s.cap.y);
  const canLeft = s.cans[s.hole] === false;
  const spare = (s.strokes[s.hole] ?? 0) + 2 <= (tuningOf(s).par[s.hole] ?? 0);
  const holing = shots
    .filter((shot) => shot.outcome.holed)
    .sort((a, b) => a.hold - b.hold || a.outcome.steps - b.outcome.steps);
  const pick = (candidates: readonly Shot[]): GameInput[] | null => {
    const shot = candidates.find((c) => goesAsPlanned(s, c));
    return shot === undefined ? null : strokeInputs(s, shot);
  };
  /** The first lay-up (filtered) to a spot it can hole from that goes as planned. */
  const pickLayup = (keep: (shot: Shot) => boolean): GameInput[] | null => {
    const shot = layups(s, shots).find(
      (c) => keep(c) && canHoleFrom(s, c.outcome.x, c.outcome.y) && goesAsPlanned(s, c),
    );
    return shot === undefined ? null : strokeInputs(s, shot);
  };
  if (canLeft) {
    const through = pick(holing.filter((shot) => shot.outcome.can));
    if (through !== null) return through;
    if (spare) {
      const stroke = pickLayup((shot) => shot.outcome.can);
      if (stroke !== null) return stroke;
    }
  }
  const hole = pick(holing);
  if (hole !== null || holing.length > 0) return hole;
  return pickLayup(() => true);
}

/** A roll in [-spread, spread], most likely near 0 (two uniform rolls added). */
const noise = (rng: Rng, spread: number): number =>
  Math.round((rng.next() + rng.next() - 1) * spread);

/** The reasonable bot's stroke: the middle of the widest holing run, or the best lay-up. */
function reasonableStroke(s: CapGolfState, rng: Rng): GameInput[] {
  const widest = widestRun(s, s.cap.x, s.cap.y);
  let target: Shot | undefined;
  if (widest !== undefined) {
    const middle = widest.first.hold + ((widest.length - 1) >> 1);
    const spot = spotOf(s, s.cap.x, s.cap.y);
    const side = FACINGS.indexOf(widest.first.facing);
    target = {
      ...widest.first,
      hold: middle,
      outcome: outcomeOf(spot, side, widest.first.angle, middle),
    };
  }
  if (widest === undefined || widest.length < MIN_RUN) {
    const shots = shotTable(s, s.cap.x, s.cap.y);
    let layupRun = -1;
    for (const shot of layups(s, shots)) {
      const run = runAbove(s, shot.outcome.x, shot.outcome.y, layupRun);
      if (run > layupRun) {
        layupRun = run;
        target = shot;
      }
    }
  }
  if (target === undefined) throw new Error('cap-golf bot: no stroke at all');
  const speed = tuningOf(s).powerSpeed;
  const judged =
    powerAfter(target.hold, speed) * (1 + (rng.next() + rng.next() - 1) * JUDGE_SPREAD);
  const meant = Math.max(1, Math.round(Math.min(1, judged) / speed));
  const hold = Math.max(1, meant + noise(rng, RELEASE_SPREAD));
  return strokeInputs(s, { ...target, hold });
}

export const capGolfBot: MinigameBot<CapGolfState> = {
  id: 'cap-golf',
  player(skill: BotSkill, seed: number) {
    const rng = createRng(seed).fork(`cap-golf-bot:${skill}`);
    let queue: GameInput[] = [];
    let readyAt = -1;
    return (s: CapGolfState): GameInput => {
      if (s.phase !== 'aim' && s.phase !== 'charge') {
        // Rolling, walking or between holes (or the dog nudged the cap): start afresh.
        queue = [];
        readyAt = -1;
        return NO_INPUT;
      }
      const next = queue.shift();
      if (next !== undefined) return next;
      if (s.phase === 'charge') return NO_INPUT;
      if (readyAt < 0) readyAt = s.steps + REACTION_STEPS[skill];
      if (s.steps < readyAt) return NO_INPUT;
      const stroke = skill === 'perfect' ? perfectStroke(s) : reasonableStroke(s, rng);
      if (stroke === null) {
        readyAt = s.steps + DOG_WAIT;
        return NO_INPUT;
      }
      queue = stroke;
      return queue.shift() ?? NO_INPUT;
    };
  },
};
