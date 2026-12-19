// Bot for Kitten Daycare (SPEC §8): fetches one kitten at a time and carries it to the basket.
// What differs between the skills is how the next kitten is chosen.
// - `perfect` knows the future (the simulation is deterministic). For every kitten it could fetch
//   next, including one still in the basket (it waits for it to leap out), it plays out on a copy
//   of the state that fetch, every second and third fetch after it, then always the most urgent
//   kitten, and takes the first fetch of a plan that loses nobody (or loses fewest, latest).
// - `reasonable` judges what a player sees (SPEC §8 reaction delay): the kittens as they were 12
//   steps ago, also when it grabs (a grab where the kitten was may miss, and trying again takes
//   another reaction). A kitten walking towards a hazard is urgent by how far it still has to go;
//   the others can wait. Its aim noise, from a seeded generator: a hesitation before each fetch
//   and, now and then, going for the nearest kitten instead of the most urgent one.
import { PLATFORM_MOVE } from '../../../src/core/balance/cat';
import { catFeetX } from '../../../src/core/cat/controller';
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import { overlaps } from '../../../src/core/math/rect';
import { createRng } from '../../../src/core/math/rng';
import type { Kitten, KittensState } from '../../../src/core/minigames/kittens';
import {
  advanceKittens,
  atBasket,
  BASKET_X,
  FLOOR_Y,
  HAZARD_ZONES,
  KITTEN_H,
  KITTEN_W,
  kittensInReach,
  reachRect,
  stepKittens,
  tuningOf,
} from '../../../src/core/minigames/kittens';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };

/** A fetch that takes longer than this is given up (in planning). */
const FETCH_LIMIT = 900;
/** How far ahead the perfect bot plays each candidate plan. */
const ROLLOUT_STEPS = 900;
/** How far ahead the perfect bot looks for losses. */
const FORECAST_STEPS = 1200;
/** Close enough to a spot to stop walking. */
const ARRIVE_PX = 2;
/** The reasonable bot waits 0 … this many steps before each fetch. */
const HESITATE_MAX = 24;
/** Chance that the reasonable bot goes for the nearest kitten instead of the most urgent one. */
const DISTRACTED = 0.25;
/** Urgency added to a kitten that is not heading for a hazard (it may still turn towards one). */
const CALM_STEPS = 600;

const walk = (dir: number): GameInput => ({ ...NO_INPUT, right: dir > 0, left: dir < 0 });
const PRESS: GameInput = { ...NO_INPUT, action: true, actionPressed: true };

/** Walks the cat towards `x`; no input once there. */
export function towards(s: KittensState, x: number): GameInput {
  const dx = x - catFeetX(s.cat);
  return Math.abs(dx) <= ARRIVE_PX ? NO_INPUT : walk(dx);
}

const isFree = (k: Kitten): boolean => k.mode === 'wander' || k.mode === 'sniff';
/** Free, or in the basket and about to come out again: what the perfect bot may plan for. */
const isFetchable = (k: Kitten): boolean => isFree(k) || k.mode === 'basket';

/**
 * The input that fetches kitten `id`: walk to it and pick it up, then carry it to the basket and
 * drop it there. For a kitten in the basket: wait by the basket for it.
 */
export function fetchInput(s: KittensState, id: number): GameInput {
  if (s.carrying !== null) return atBasket(s) ? PRESS : towards(s, BASKET_X);
  const k = s.kittens[id];
  if (k?.mode === 'basket') return towards(s, BASKET_X);
  if (k === undefined || !isFree(k)) return NO_INPUT;
  if (kittensInReach(s).some((n) => n.id === id)) return PRESS;
  const dx = k.x - catFeetX(s.cat);
  return walk(dx === 0 ? s.cat.facing : dx);
}

/** What would happen to each kitten if nobody touched it. */
export interface Forecast {
  /** Steps from now to its first loss (Infinity: not within the forecast). */
  readonly lost: readonly number[];
  /** Where a kitten in the basket will land when it leaps out (else where it is). */
  readonly outX: readonly number[];
}

export function forecast(s: KittensState): Forecast {
  const copy = structuredClone(s);
  copy.carrying = null;
  const lost = copy.kittens.map(() => Infinity);
  const outX = copy.kittens.map((k) => k.x);
  const landed = copy.kittens.map((k) => k.mode !== 'basket');
  for (let step = 1; step <= FORECAST_STEPS; step++) {
    for (const e of advanceKittens(copy)) {
      if (e.type === 'kittenLost' && lost[e.kitten] === Infinity) lost[e.kitten] = step;
      if (e.type === 'kittenHopOut' && landed[e.kitten] === false) {
        landed[e.kitten] = true;
        outX[e.kitten] = e.x;
      }
    }
  }
  return { lost, outX };
}

/**
 * Kittens the perfect bot may fetch next, most urgent first: by slack (the step it would be lost
 * minus the steps the cat needs to walk to it, or to where it will land if it is in the basket),
 * then free before in the basket, then nearest.
 */
export function byUrgency(s: KittensState, f: Forecast): Kitten[] {
  const x = catFeetX(s.cat);
  const reach = (k: Kitten): number =>
    Math.abs((isFree(k) ? k.x : (f.outX[k.id] ?? k.x)) - x) / PLATFORM_MOVE.walkSpeed;
  const slack = (k: Kitten): number => {
    const lost = f.lost[k.id] ?? Infinity;
    return lost === Infinity ? Infinity : lost - reach(k);
  };
  const order = (a: number, b: number): number => (a === b ? 0 : a < b ? -1 : 1);
  return s.kittens
    .filter(isFetchable)
    .sort(
      (a, b) =>
        order(slack(a), slack(b)) ||
        Number(isFree(b)) - Number(isFree(a)) ||
        Math.abs(a.x - x) - Math.abs(b.x - x),
    );
}

/** How a plan played out: kittens lost, and the step of the first loss (Infinity: none). */
export interface Outcome {
  readonly lost: number;
  readonly firstLoss: number;
}

/** Fewer kittens lost, or as many but later (re-planning may still save them). */
const better = (a: Outcome, b: Outcome): boolean =>
  a.lost < b.lost || (a.lost === b.lost && a.firstLoss > b.firstLoss);

/**
 * Plays the fetches of `plan` (kitten ids) on a copy of `s`, in order, then always fetches the most
 * urgent kitten next, for `ROLLOUT_STEPS`.
 */
export function playOut(s: KittensState, plan: readonly number[]): Outcome {
  const copy = structuredClone(s);
  const queue = [...plan];
  let target = queue.shift();
  let held = false;
  let used = 0;
  let firstLoss = Infinity;
  for (let t = 1; t <= ROLLOUT_STEPS && target !== undefined && copy.phase !== 'failed'; t++) {
    stepKittens(copy, fetchInput(copy, target));
    if (copy.lost > s.lost && firstLoss === Infinity) firstLoss = t;
    if (copy.carrying !== null) held = true;
    const k = copy.kittens[target];
    const done = held && copy.carrying === null;
    if (done || k === undefined || k.mode === 'lost' || ++used > FETCH_LIMIT) {
      held = false;
      used = 0;
      target = queue.shift() ?? byUrgency(copy, forecast(copy))[0]?.id;
    }
  }
  return { lost: copy.lost - s.lost, firstLoss };
}

/**
 * The perfect bot's next fetch (a kitten in the basket means: wait for it to come out), or `null`
 * when no kitten can be fetched. The most urgent kittens are tried first.
 */
export function perfectChoice(s: KittensState): number | null {
  const order = byUrgency(s, forecast(s)).map((k) => k.id);
  let best: number | null = null;
  let bestOutcome: Outcome = { lost: Infinity, firstLoss: -Infinity };
  for (const first of order) {
    const seconds = order.filter((id) => id !== first);
    const plans =
      seconds.length === 0
        ? [[first]]
        : seconds.flatMap((second) =>
            order.filter((id) => id !== second).map((third) => [first, second, third]),
          );
    for (const plan of plans) {
      const outcome = playOut(s, plan);
      if (better(outcome, bestOutcome)) {
        best = first;
        bestOutcome = outcome;
      }
      if (outcome.lost === 0) return first;
    }
  }
  return best;
}

/** Which kittens are free, in the basket, carried or lost: the perfect bot re-plans when it changes. */
const situation = (s: KittensState): string =>
  s.kittens.map((k) => (isFree(k) ? 'f' : k.mode.charAt(0))).join('');

/**
 * The perfect player keeps its choice until a kitten leaps out of the basket, is picked up,
 * rescued or lost: the simulation is deterministic, so in between the fetch goes as it was played
 * out.
 */
function perfectPlayer(): (s: KittensState) => GameInput {
  let target: number | null = null;
  let seen = '';
  return (s) => {
    if (s.carrying !== null) return fetchInput(s, s.carrying);
    const now = situation(s);
    if (now !== seen) {
      target = perfectChoice(s);
      seen = now;
    }
    return target === null ? towards(s, BASKET_X) : fetchInput(s, target);
  };
}

/** What the reasonable bot saw of a kitten. */
interface Seen {
  readonly id: number;
  readonly mode: Kitten['mode'];
  readonly x: number;
  /** The near edge of the hazard it was heading for, if any. */
  readonly threatAt: number | null;
}

/** Steps until a seen kitten reaches the hazard it is heading for, or a calm guess. */
function urgency(k: Seen, speed: number): number {
  if (k.threatAt === null) {
    const nearest = Math.min(
      ...Object.values(HAZARD_ZONES).map((z) =>
        Math.min(Math.abs(z.x - k.x), Math.abs(z.x + z.w - k.x)),
      ),
    );
    return CALM_STEPS + nearest / speed;
  }
  return Math.abs(k.threatAt - k.x) / speed;
}

const seenFree = (k: Seen): boolean => k.mode === 'wander' || k.mode === 'sniff';

function reasonablePlayer(seed: number): (s: KittensState) => GameInput {
  const rng = createRng(seed).fork('kittens-bot');
  const memory: Seen[][] = [];
  let target: number | null = null;
  let hesitate = 0;
  let retry = 0;
  return (s) => {
    const speed = tuningOf(s).kittenSpeed;
    memory.push(
      s.kittens.map((k) => {
        const zone = k.threat === null ? null : HAZARD_ZONES[k.threat];
        const threatAt = zone === null ? null : k.x < zone.x ? zone.x : zone.x + zone.w;
        return { id: k.id, mode: k.mode, x: k.x, threatAt };
      }),
    );
    if (memory.length > REACTION_STEPS.reasonable + 1) memory.shift();
    const seen = memory[0] ?? [];

    if (s.carrying !== null) {
      target = null;
      return fetchInput(s, s.carrying);
    }
    const current = target === null ? undefined : seen[target];
    if (current === undefined || !seenFree(current)) {
      const free = seen.filter(seenFree);
      if (free.length === 0) {
        target = null;
        return towards(s, BASKET_X);
      }
      const urgent = [...free].sort((a, b) => urgency(a, speed) - urgency(b, speed));
      const x = catFeetX(s.cat);
      const nearest = [...free].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
      const pick = rng.next() < DISTRACTED ? nearest[0] : urgent[0];
      target = pick?.id ?? null;
      hesitate = rng.int(0, HESITATE_MAX);
    }
    if (hesitate > 0) {
      hesitate--;
      return NO_INPUT;
    }
    const k = target === null ? undefined : seen[target];
    if (k === undefined) return NO_INPUT;
    // It grabs where it saw the kitten; a grab that misses takes another reaction to try again.
    if (retry > 0) retry--;
    const seenBox = { x: k.x - KITTEN_W / 2, y: FLOOR_Y - KITTEN_H, w: KITTEN_W, h: KITTEN_H };
    if (retry === 0 && overlaps(reachRect(s), seenBox)) {
      retry = REACTION_STEPS.reasonable;
      return PRESS;
    }
    return towards(s, k.x);
  };
}

export const kittensBot: MinigameBot<KittensState> = {
  id: 'kittens',
  player: (skill, seed) => (skill === 'perfect' ? perfectPlayer() : reasonablePlayer(seed)),
};
