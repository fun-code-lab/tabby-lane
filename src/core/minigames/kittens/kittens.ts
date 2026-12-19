// The kittens of Kitten Daycare (FR-12). A kitten wanders from one point of interest to the next:
// harmless spots, where it sniffs for a while, and hazards, where it is lost. Each choice is rolled
// from the seed per kitten and choice (`fork('kitten<i>:<n>')`), weighting every hazard by the
// level's curiosity and every harmless spot by 1, so where a kitten goes never depends on the cat.
// The cat only interrupts it: picked up, carried, dropped in the basket or put down somewhere.
import type { HazardId, KittensBalance, StepRange } from '../../balance/kittens';
import { HOP_OUT_PX, LOST_AWAY_STEPS } from '../../balance/kittens';
import type { Facing } from '../../cat/controller';
import type { Rect } from '../../math/rect';
import { createRng } from '../../math/rng';
import {
  BASKET_X,
  COURTYARD_W,
  FLOOR_Y,
  HAZARD_ZONES,
  hazardX,
  inHazard,
  KITTEN_H,
  KITTEN_W,
  MAX_KITTENS,
  SPOTS,
} from './world';

/**
 * `wander`: walking to its target. `sniff`: at a harmless spot. `carried`: in the cat's mouth.
 * `basket`: rescued, for a while. `lost`: it reached a hazard and ran off to a neighbour, who brings
 * it back to the basket after `LOST_AWAY_STEPS` (the loss still counts).
 */
export type KittenMode = 'wander' | 'sniff' | 'carried' | 'basket' | 'lost';

export interface Kitten {
  readonly id: number;
  mode: KittenMode;
  /** Feet: centre of the bottom of its box. */
  x: number;
  y: number;
  facing: Facing;
  /** Where it is heading (an x on the floor) and what is there: a spot or a hazard id. */
  targetX: number;
  target: string;
  /** The hazard it will reach first on its way, if any: what the view warns about. */
  threat: HazardId | null;
  /** Steps left of sniffing, of the stay in the basket, or away at the neighbour's. */
  timer: number;
  /** How long it will sniff when it gets there (rolled with the choice). */
  sniffSteps: number;
  /** Choices made so far (feeds the rolls). */
  choices: number;
  /** Stays in the basket so far (feeds the rolls). */
  stays: number;
  /** The hazard it was lost to, while it is away. */
  lostTo: HazardId | null;
}

export type KittenEvent =
  | {
      readonly type: 'kittenCurious';
      readonly kitten: number;
      readonly hazard: HazardId;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'kittenSniff';
      readonly kitten: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'kittenHopOut';
      readonly kitten: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'kittenReturned';
      readonly kitten: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'kittenLost';
      readonly kitten: number;
      readonly hazard: HazardId;
      readonly x: number;
      readonly y: number;
    };

const roll = (seed: number, label: string, [min, max]: StepRange): number =>
  createRng(seed).fork(label).int(min, max);

const isSteps = (n: number, min: number): boolean => Number.isInteger(n) && n >= min;

/** Throws on a broken balance entry. */
export function checkKittensTuning(t: KittensBalance): void {
  const problems: string[] = [];
  if (!isSteps(t.kittens, 1) || t.kittens > MAX_KITTENS) problems.push('kittens');
  if (!isSteps(t.lostAllowed, 0)) problems.push('lostAllowed');
  if (!(t.kittenSpeed > 0)) problems.push('kittenSpeed');
  if (!(t.curiosity >= 0)) problems.push('curiosity');
  for (const [name, [min, max]] of [
    ['sniff', t.sniff],
    ['basket', t.basket],
    ['firstOut', t.firstOut],
  ] as const) {
    if (!isSteps(min, 1) || !isSteps(max, min)) problems.push(name);
  }
  if (t.hazards.length === 0 || new Set(t.hazards).size !== t.hazards.length) {
    problems.push('hazards');
  }
  if (problems.length > 0) throw new Error(`kittens: bad tuning (${problems.join(', ')})`);
}

/** A kitten's box. */
export const kittenRect = (k: Kitten): Rect => ({
  x: k.x - KITTEN_W / 2,
  y: k.y - KITTEN_H,
  w: KITTEN_W,
  h: KITTEN_H,
});

/** The first hazard of the level a kitten walking from `from` to `to` steps into, if any. */
export function threatOnWay(
  hazards: readonly HazardId[],
  from: number,
  to: number,
): HazardId | null {
  let first: HazardId | null = null;
  let firstAt = 0;
  for (const id of hazards) {
    const { x, w } = HAZARD_ZONES[id];
    // Walking right it passes over (from, to]; walking left over [to, from).
    const onWay = to > from ? x + w > from && x <= to : x < from && x + w > to;
    if (!onWay) continue;
    const at = to > from ? x - from : from - (x + w);
    if (first === null || at < firstAt) {
      first = id;
      firstAt = at;
    }
  }
  return first;
}

/**
 * Every kitten starts in the basket and climbs out after a rolled while (`firstOut`), so they
 * come out one by one.
 */
export function createKitten(id: number, seed: number, t: KittensBalance): Kitten {
  return {
    id,
    mode: 'basket',
    x: BASKET_X,
    y: FLOOR_Y,
    facing: 1,
    targetX: BASKET_X,
    target: '',
    threat: null,
    timer: roll(seed, `kitten${String(id)}:first`, t.firstOut),
    sniffSteps: 0,
    choices: 0,
    stays: 0,
    lostTo: null,
  };
}

/**
 * Picks where to go next: every harmless spot weighs 1, every hazard of the level `curiosity`;
 * never the place it stands at. Returns the `kittenCurious` event when the way leads to a hazard.
 */
export function choose(k: Kitten, seed: number, t: KittensBalance): KittenEvent | null {
  const rng = createRng(seed).fork(`kitten${String(k.id)}:${String(k.choices)}`);
  k.choices++;
  const here = (x: number): boolean => Math.abs(x - k.x) < 1;
  const options: { readonly id: string; readonly x: number; readonly weight: number }[] = [
    ...SPOTS.filter((s) => !here(s.x)).map((s) => ({ id: s.id, x: s.x, weight: 1 })),
    ...t.hazards.map((id) => ({ id, x: hazardX(id), weight: t.curiosity })),
  ].filter((o) => o.weight > 0);
  const total = options.reduce((sum, o) => sum + o.weight, 0);
  let pick = rng.next() * total;
  let chosen = options[options.length - 1];
  for (const o of options) {
    if (pick < o.weight) {
      chosen = o;
      break;
    }
    pick -= o.weight;
  }
  k.sniffSteps = rng.int(t.sniff[0], t.sniff[1]);
  if (chosen === undefined) return null;
  k.mode = 'wander';
  k.target = chosen.id;
  k.targetX = chosen.x;
  if (chosen.x !== k.x) k.facing = chosen.x > k.x ? 1 : -1;
  k.threat = threatOnWay(t.hazards, k.x, chosen.x);
  return k.threat === null
    ? null
    : { type: 'kittenCurious', kitten: k.id, hazard: k.threat, x: k.x, y: k.y };
}

/** The hazard of the level `x` is in, if any. */
export const hazardAt = (hazards: readonly HazardId[], x: number): HazardId | null =>
  hazards.find((id) => inHazard(id, x)) ?? null;

function lose(k: Kitten, hazard: HazardId): KittenEvent {
  k.mode = 'lost';
  k.lostTo = hazard;
  k.threat = null;
  k.timer = LOST_AWAY_STEPS;
  return { type: 'kittenLost', kitten: k.id, hazard, x: k.x, y: k.y };
}

/**
 * Sets a kitten down on the floor at `x`. Out of the basket it picks where to go next; put down by
 * the cat (`rechoose` false) it carries on to where it was going (so putting a kitten down only
 * moves it: it cannot make it change its mind).
 */
export function setDown(
  k: Kitten,
  x: number,
  seed: number,
  t: KittensBalance,
  rechoose: boolean,
): KittenEvent[] {
  k.x = Math.min(COURTYARD_W - KITTEN_W / 2, Math.max(KITTEN_W / 2, x));
  k.y = FLOOR_Y;
  const hazard = hazardAt(t.hazards, k.x);
  if (hazard !== null) return [lose(k, hazard)];
  if (rechoose) {
    const curious = choose(k, seed, t);
    return curious === null ? [] : [curious];
  }
  k.mode = 'wander';
  if (k.targetX !== k.x) k.facing = k.targetX > k.x ? 1 : -1;
  k.threat = threatOnWay(t.hazards, k.x, k.targetX);
  return k.threat === null
    ? []
    : [{ type: 'kittenCurious', kitten: k.id, hazard: k.threat, x: k.x, y: k.y }];
}

/** Puts a kitten in the basket for a rolled while. */
export function putInBasket(k: Kitten, seed: number, t: KittensBalance): void {
  k.mode = 'basket';
  k.x = BASKET_X;
  k.y = FLOOR_Y;
  k.threat = null;
  k.timer = roll(seed, `kitten${String(k.id)}:basket${String(k.stays)}`, t.basket);
  k.stays++;
}

/** Advances a kitten that is not carried by one step. Returns what happened. */
export function stepKitten(k: Kitten, seed: number, t: KittensBalance): KittenEvent[] {
  switch (k.mode) {
    case 'carried':
      return [];
    case 'lost': {
      if (--k.timer > 0) return [];
      // The neighbour brings it back and puts it in the basket.
      k.lostTo = null;
      putInBasket(k, seed, t);
      return [{ type: 'kittenReturned', kitten: k.id, x: k.x, y: k.y }];
    }
    case 'basket': {
      if (--k.timer > 0) return [];
      // Out it leaps, to a side and a distance rolled with the stay.
      const rng = createRng(seed).fork(`kitten${String(k.id)}:out${String(k.stays)}`);
      k.facing = rng.int(0, 1) === 0 ? -1 : 1;
      const x = BASKET_X + k.facing * rng.int(HOP_OUT_PX[0], HOP_OUT_PX[1]);
      const events: KittenEvent[] = [{ type: 'kittenHopOut', kitten: k.id, x, y: FLOOR_Y }];
      events.push(...setDown(k, x, seed, t, true));
      return events;
    }
    case 'sniff': {
      if (--k.timer > 0) return [];
      const curious = choose(k, seed, t);
      return curious === null ? [] : [curious];
    }
    case 'wander': {
      const dx = k.targetX - k.x;
      if (Math.abs(dx) <= t.kittenSpeed) k.x = k.targetX;
      else k.x += dx > 0 ? t.kittenSpeed : -t.kittenSpeed;
      const hazard = hazardAt(t.hazards, k.x);
      if (hazard !== null) return [lose(k, hazard)];
      if (k.x !== k.targetX) return [];
      k.mode = 'sniff';
      k.timer = k.sniffSteps;
      return [{ type: 'kittenSniff', kitten: k.id, x: k.x, y: k.y }];
    }
  }
}
