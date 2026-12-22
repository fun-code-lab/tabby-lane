// Bot for Moth and Lamp (SPEC §8). Both skills plan the same way: they foresee where the moths
// will be, try short jump programs on a copy of the cat ("walk this way for d steps, jump, steer
// this way in the air") and play the one that touches a moth soonest. When no program touches
// one, the cat moves to the furniture (or the stretch of pavement) under which moths will fly most.
// - `perfect` knows the future: the flight does not depend on the cat, so it plays it out exactly.
// - `reasonable` judges what a player sees (SPEC §8 reaction delay): the moths as they were 12
//   steps ago, each guessed to go on round the loop it was flying (a player reads the loops) but
//   not where it will wander off to, nor its jitter. Its aim noise, from a seeded generator: each
//   jump is taken a few steps early or late, and a falling leaf is taken for a moth now and then
//   (decoys, FR-19).
import { CAT_HEIGHT, PLATFORM_MOVE } from '../../../src/core/balance/cat';
import type { MothBalance } from '../../../src/core/balance/moth';
import type { Cat } from '../../../src/core/cat/controller';
import { catFeetX, catFeetY, stepCat } from '../../../src/core/cat/controller';
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import type { Rect } from '../../../src/core/math/rect';
import { overlaps } from '../../../src/core/math/rect';
import type { Rng } from '../../../src/core/math/rng';
import { createRng } from '../../../src/core/math/rng';
import type { Flight, MothState, Perch } from '../../../src/core/minigames/moth';
import {
  advanceFlight,
  advanceLeaves,
  advanceMoth,
  GROUND_Y,
  LAMP_AREA,
  leafRect,
  mothRect,
  PERCHES,
  SOLIDS,
  tuningOf,
} from '../../../src/core/minigames/moth';
import { bodyRect } from '../../../src/core/physics/body';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };

/** Steps of flight foreseen for a plan. */
const HORIZON = 180;
/** Steps walked (or waited) before a jump, in the programs tried. */
const WALKS = [0, 1, 3, 6, 10, 15, 21, 28, 36];
/** Steps waited in place before planning again when the cat already stands where it wants. */
const WAIT_STEPS = 10;
/** A program ends this many steps after its jump if the cat has not landed. */
const MAX_AIR = 60;
/** Steps walked towards a spot before planning again when no catch is in sight. */
const MOVE_STEPS = 6;
/** How far beside a spot (in x) and above its standing head (in y) a moth counts as in reach. */
const REACH_X = 44;
const REACH_UP = 40;
/** Stretches of pavement the bot may wait on, every this many px. */
const GROUND_STATION_PX = 40;

/** Reasonable bot: a jump taken up to this many steps early or late. */
const TIMING_NOISE = 8;
/** Reasonable bot: chance that a falling leaf is taken for a moth. */
const LEAF_CONFUSION = 0.35;

/** Copies made in every plan: a cat's fields are plain values but for its body. */
const copyCat = (cat: Cat): Cat => ({ ...cat, body: { ...cat.body } });
const copyFlight = (flight: Flight): Flight => ({
  ...flight,
  moths: flight.moths.map((m) => ({ ...m, leg: { ...m.leg } })),
  leaves: flight.leaves.map((l) => ({ ...l })),
});

/** Something in the air at one future step: its box, and whether it is a moth. */
interface Target {
  readonly rect: Rect;
  readonly key: string;
}

/** Where each thing in the air will be after 1, 2 … `HORIZON` steps. */
type Forecast = readonly (readonly Target[])[];

/** A walk, a jump and a steer in the air, as one input per step. */
interface Program {
  readonly inputs: readonly GameInput[];
  /** Steps walked before the jump (programs are tried in this order). */
  readonly walk: number;
}

const input = (dir: number, up: boolean, pressed: boolean): GameInput => ({
  ...NO_INPUT,
  left: dir < 0,
  right: dir > 0,
  up,
  jumpPressed: pressed,
});

/** Jump programs from a standing cat (`lastUp`: jump is still held, so it must be let go first). */
function groundPrograms(lastUp: boolean): Program[] {
  const programs: Program[] = [];
  for (const walk of WALKS.filter((w) => !lastUp || w > 0)) {
    for (const dir of walk === 0 ? [0] : [-1, 0, 1]) {
      for (const steer of [-1, 0, 1]) {
        const inputs: GameInput[] = [];
        for (let i = 0; i < walk; i++) inputs.push(input(dir, false, false));
        inputs.push(input(steer, true, true));
        for (let i = 1; i < MAX_AIR; i++) inputs.push(input(steer, true, false));
        programs.push({ inputs, walk });
      }
    }
  }
  return programs;
}

const GROUND_PROGRAMS = groundPrograms(false);
const GROUND_PROGRAMS_HELD = groundPrograms(true);
/** From the air: steer one way (or none) until landing, keeping jump held. */
const AIR_PROGRAMS: Program[] = [-1, 0, 1].map((steer) => ({
  inputs: Array.from({ length: MAX_AIR }, () => input(steer, true, false)),
  walk: 0,
}));

/** Plays `program` on a copy of `cat`; the first step (1-based) it touches a target, or 0. */
function firstTouch(cat: Cat, program: Program, forecast: Forecast, limit: number): number {
  const copy = copyCat(cat);
  let wasAirborne = !cat.body.grounded;
  const steps = Math.min(program.inputs.length, forecast.length, limit);
  for (let k = 1; k <= steps; k++) {
    stepCat(copy, program.inputs[k - 1] ?? NO_INPUT, SOLIDS);
    if (copy.body.grounded) {
      if (wasAirborne) return 0;
      continue;
    }
    wasAirborne = true;
    const rect = bodyRect(copy.body);
    if ((forecast[k - 1] ?? []).some((t) => overlaps(rect, t.rect))) return k;
  }
  return 0;
}

/** Highest a jump lifts the top of the cat's box above its standing top (a full jump rises 39 px). */
const JUMP_RISE = 42;

/**
 * Whether anything foreseen could be touched at all: a jump from where the cat stands (walking
 * never takes it higher) reaches `JUMP_RISE` above its head, and it moves at most its walking
 * speed sideways.
 */
function inReach(cat: Cat, forecast: Forecast): boolean {
  const top = cat.body.y + cat.body.h - CAT_HEIGHT - JUMP_RISE;
  const x = catFeetX(cat);
  return forecast.some((targets, i) =>
    targets.some((t) => {
      const reach = PLATFORM_MOVE.walkSpeed * (i + 1) + 20;
      return t.rect.y + t.rect.h > top && Math.abs(t.rect.x + t.rect.w / 2 - x) <= reach;
    }),
  );
}

/** The program that touches a target soonest, cut at that step; `null` if none does. */
function bestCatch(cat: Cat, lastUp: boolean, forecast: Forecast): GameInput[] | null {
  const programs = cat.body.grounded
    ? lastUp
      ? GROUND_PROGRAMS_HELD
      : GROUND_PROGRAMS
    : AIR_PROGRAMS;
  if (!inReach(cat, forecast)) return null;
  let best: { program: Program; k: number } | null = null;
  for (const program of programs) {
    if (best !== null && program.walk + 1 >= best.k) break;
    const k = firstTouch(cat, program, forecast, best === null ? Infinity : best.k - 1);
    if (k > 0 && (best === null || k < best.k)) best = { program, k };
  }
  return best === null ? null : best.program.inputs.slice(0, best.k);
}

/** A place to wait: a piece of furniture, or a stretch of pavement round `x`. */
interface Spot {
  readonly perch: Perch | null;
  readonly x: number;
  /** Feet line. */
  readonly y: number;
}

const SPOTS: readonly Spot[] = [
  ...PERCHES.map((perch) => ({ perch, x: perch.x + perch.w / 2, y: perch.y })),
  ...Array.from({ length: Math.floor(LAMP_AREA.w / GROUND_STATION_PX) + 1 }, (_, i) => ({
    perch: null,
    x: LAMP_AREA.x + i * GROUND_STATION_PX,
    y: GROUND_Y,
  })),
];

/** How many foreseen moth positions a spot reaches (every 4th step), less the walk to it. */
function spotScore(spot: Spot, forecast: Forecast, from: number): number {
  const top = spot.y - CAT_HEIGHT - REACH_UP;
  const left = spot.perch === null ? spot.x - GROUND_STATION_PX / 2 : spot.perch.x;
  const right = spot.perch === null ? spot.x + GROUND_STATION_PX / 2 : spot.perch.x + spot.perch.w;
  let score = 0;
  for (let k = 0; k < forecast.length; k += 4) {
    for (const t of forecast[k] ?? []) {
      const cx = t.rect.x + t.rect.w / 2;
      const bottom = t.rect.y + t.rect.h;
      if (bottom > top && cx > left - REACH_X && cx < right + REACH_X) score++;
    }
  }
  return score - Math.abs(spot.x - from) / 40;
}

/** Whether the cat stands on `spot`. */
function standsOn(cat: Cat, spot: Spot): boolean {
  if (!cat.body.grounded || Math.abs(catFeetY(cat) - spot.y) > 0.5) return false;
  if (spot.perch === null) return Math.abs(catFeetX(cat) - spot.x) <= GROUND_STATION_PX / 2;
  const x = catFeetX(cat);
  return x >= spot.perch.x - 4 && x <= spot.perch.x + spot.perch.w + 4;
}

/** The furniture the cat must stand on before it can jump onto `perch` (the postbox: the bins). */
function stepping(perch: Perch): Perch | null {
  return perch.id === 'postbox' ? (PERCHES.find((p) => p.id === 'binsRight') ?? null) : null;
}

/** A jump program that lands the cat on `perch`, or `null`. */
function jumpOnto(cat: Cat, lastUp: boolean, perch: Perch): GameInput[] | null {
  const programs = lastUp ? GROUND_PROGRAMS_HELD : GROUND_PROGRAMS;
  const centre = perch.x + perch.w / 2;
  for (const program of programs) {
    const copy = copyCat(cat);
    let airborne = false;
    for (let k = 1; k <= program.inputs.length; k++) {
      const base = program.inputs[k - 1] ?? NO_INPUT;
      // In the air, steer for the middle of the furniture instead of the program's steer.
      const steer = airborne ? Math.sign(centre - catFeetX(copy)) : 0;
      stepCat(copy, airborne ? input(steer, base.up, false) : base, SOLIDS);
      if (!copy.body.grounded) {
        airborne = true;
        continue;
      }
      if (!airborne) continue;
      const x = catFeetX(copy);
      if (Math.abs(catFeetY(copy) - perch.y) < 0.5 && x >= perch.x && x <= perch.x + perch.w) {
        return replayed(cat, program, centre, k);
      }
      break;
    }
  }
  return null;
}

/** The inputs `jumpOnto` played for `program` up to step `k`, steering as it did. */
function replayed(cat: Cat, program: Program, centre: number, k: number): GameInput[] {
  const copy = copyCat(cat);
  const out: GameInput[] = [];
  let airborne = false;
  for (let i = 0; i < k; i++) {
    const base = program.inputs[i] ?? NO_INPUT;
    const step = airborne ? input(Math.sign(centre - catFeetX(copy)), base.up, false) : base;
    out.push(step);
    stepCat(copy, step, SOLIDS);
    if (!copy.body.grounded) airborne = true;
  }
  return out;
}

const walkTo = (cat: Cat, x: number): GameInput[] => {
  const dx = x - catFeetX(cat);
  const dir = Math.abs(dx) <= 2 ? 0 : Math.sign(dx);
  return Array.from({ length: MOVE_STEPS }, () => input(dir, false, false));
};

/** Inputs that take the cat towards the best spot to wait on, for a few steps. */
function reposition(cat: Cat, lastUp: boolean, forecast: Forecast): GameInput[] {
  if (!cat.body.grounded) return AIR_PROGRAMS[1]?.inputs.slice(0, 1) ?? [NO_INPUT];
  const x = catFeetX(cat);
  let best: Spot | undefined;
  let bestScore = -Infinity;
  for (const spot of SPOTS) {
    const score = spotScore(spot, forecast, x) + (standsOn(cat, spot) ? 2 : 0);
    if (score > bestScore) {
      best = spot;
      bestScore = score;
    }
  }
  if (best === undefined || standsOn(cat, best)) {
    return Array.from({ length: WAIT_STEPS }, () => input(0, false, false));
  }
  const target = best.perch;
  if (target === null) {
    // Down to the pavement: walk off whatever the cat is on.
    return walkTo(cat, best.x);
  }
  const via = stepping(target);
  const goal = via !== null && !standsOn(cat, spotOf(via)) ? via : target;
  return jumpOnto(cat, lastUp, goal) ?? walkTo(cat, goal.x + goal.w / 2);
}

const spotOf = (perch: Perch): Spot => ({ perch, x: perch.x + perch.w / 2, y: perch.y });

/** Where moths (and, `withLeaf`, the leaves it picks) will be, playing `flight` forward. */
function forecastOf(
  flight: Flight,
  seed: number,
  t: MothBalance,
  ahead: number,
  steady: boolean,
  withLeaf: (id: number) => boolean,
): Forecast {
  const copy = copyFlight(flight);
  const known = new Set(copy.moths.filter((m) => m.flying).map((m) => `${m.slot}:${m.gen}`));
  const leaves = new Set(copy.leaves.map((l) => l.id).filter(withLeaf));
  if (steady) {
    for (const m of copy.moths) Object.assign(m, { jx: 0, jy: 0, jtx: 0, jty: 0 });
  }
  const out: Target[][] = [];
  for (let k = 1; k <= ahead; k++) {
    if (steady) {
      for (const m of copy.moths) advanceMoth(m, seed, t, [], true);
      advanceLeaves(copy, seed, t);
    } else {
      advanceFlight(copy, seed, t);
    }
    const now: Target[] = [];
    for (const m of copy.moths) {
      const key = `${m.slot}:${m.gen}`;
      if (m.flying && known.has(key)) now.push({ rect: mothRect(m), key });
    }
    for (const l of copy.leaves) {
      if (leaves.has(l.id)) now.push({ rect: leafRect(l), key: `leaf:${l.id}` });
    }
    out.push(now);
  }
  return out;
}

function plan(cat: Cat, lastUp: boolean, forecast: Forecast): GameInput[] {
  return bestCatch(cat, lastUp, forecast) ?? reposition(cat, lastUp, forecast);
}

function perfectPlayer(): (s: MothState) => GameInput {
  let queue: GameInput[] = [];
  let lastUp = false;
  return (s) => {
    if (queue.length === 0) {
      const forecast = forecastOf(s.flight, s.seed, tuningOf(s), HORIZON, false, () => false);
      queue = plan(s.cat, lastUp, forecast);
    }
    const next = queue.shift() ?? NO_INPUT;
    lastUp = next.up;
    return next;
  };
}

/** The reasonable bot's plan, its jump moved a few steps early or late. */
function shifted(inputs: GameInput[], rng: Rng): GameInput[] {
  const jump = inputs.findIndex((i) => i.jumpPressed);
  if (jump < 0) return inputs;
  const shift = rng.int(-TIMING_NOISE, TIMING_NOISE);
  const walk = inputs.slice(0, jump);
  const air = inputs.slice(jump);
  if (shift < 0) return [...walk.slice(0, Math.max(0, walk.length + shift)), ...air];
  const pause = walk.at(-1) ?? input(0, false, false);
  return [...walk, ...Array.from({ length: shift }, () => pause), ...air];
}

function reasonablePlayer(seed: number): (s: MothState) => GameInput {
  const rng = createRng(seed).fork('moth-bot');
  const seen: Flight[] = [];
  const confused = new Map<number, boolean>();
  let queue: GameInput[] = [];
  let lastUp = false;
  return (s) => {
    seen.push(copyFlight(s.flight));
    if (seen.length > REACTION_STEPS.reasonable + 1) seen.shift();
    if (queue.length === 0) {
      const old = seen[0] ?? s.flight;
      const lag = seen.length - 1;
      for (const l of old.leaves) {
        if (!confused.has(l.id)) confused.set(l.id, rng.next() < LEAF_CONFUSION);
      }
      const t = tuningOf(s);
      const ahead = forecastOf(
        old,
        s.seed,
        t,
        lag + HORIZON,
        true,
        (id) => confused.get(id) ?? false,
      );
      const forecast = ahead.slice(lag);
      const caught = bestCatch(s.cat, lastUp, forecast);
      queue = caught === null ? reposition(s.cat, lastUp, forecast) : shifted(caught, rng);
    }
    const next = queue.shift() ?? NO_INPUT;
    lastUp = next.up;
    return next;
  };
}

export const mothBot: MinigameBot<MothState> = {
  id: 'moth',
  player: (skill, seed) => (skill === 'perfect' ? perfectPlayer() : reasonablePlayer(seed)),
};
