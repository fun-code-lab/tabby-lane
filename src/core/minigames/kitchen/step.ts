// The rules of Kitchen Chaos (FR-11), one step at a time. The cat climbs from the window counter
// to the fish on the far shelf. Every hazard announces itself before it can hit; a hit is a
// setback: the cat is knocked back, cannot be steered for a moment, and 2 s are lost.
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { KitchenBalance } from '../../balance/kitchen';
import {
  HIT_TIME_LOST_STEPS,
  INVULNERABLE_STEPS,
  KITCHEN_BALANCE,
  KNOCK_SPEED_X,
  KNOCK_SPEED_Y,
  MASTERY_STEPS,
  STUN_STEPS,
} from '../../balance/kitchen';
import type { Cat, CatEvent, Facing } from '../../cat/controller';
import { catFeetX, catFeetY, createCat, stepCat } from '../../cat/controller';
import type { CanCollectedEvent, SetbackEvent, TimeLostEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import type { Rect } from '../../math/rect';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { Hazard, HazardEvent } from './hazards';
import { checkKitchenTuning, createHazard, stepHazard } from './hazards';
import type { HazardDef } from './world';
import {
  CANS,
  canRect,
  FISH,
  FISH_X,
  HAZARDS,
  hazardZone,
  HIGH_ROUTE_Y,
  SOLIDS,
  START_X,
  START_Y,
  TURN_X,
} from './world';

export type Phase = 'play' | 'cleared';

export interface KitchenState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  cat: Cat;
  /** One per `HAZARDS` entry, in the same order. */
  hazards: Hazard[];
  /** One flag per can of `CANS`. */
  cans: boolean[];
  /** Times hit in this attempt. */
  hits: number;
  /** Steps left of the knock-back: the cat cannot be steered. */
  stun: number;
  /** Steps left during which nothing can hit the cat again. */
  invulnerable: number;
}

export type KitchenEvent =
  | CatEvent
  | HazardEvent
  | SetbackEvent
  | TimeLostEvent
  | CanCollectedEvent
  | {
      readonly type: 'hit';
      readonly id: string;
      readonly kind: Hazard['kind'];
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'fishReached'; readonly x: number; readonly y: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const KITCHEN_EVENT_TYPES: readonly KitchenEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'hazardWarn',
  'hazardStrike',
  'hazardCalm',
  'hit',
  'setback',
  'timeLost',
  'canCollected',
  'fishReached',
];

export const tuningOf = (s: KitchenState): KitchenBalance =>
  byDifficulty(KITCHEN_BALANCE, s.difficulty);

export function createKitchen(seed: number, difficulty: Difficulty): KitchenState {
  const tuning = byDifficulty(KITCHEN_BALANCE, difficulty);
  checkKitchenTuning(tuning);
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    cat: createCat(START_X, START_Y, SOLIDS, { facing: 1 }),
    hazards: HAZARDS.map((def) => createHazard(def, seed, tuning)),
    cans: CANS.map(() => false),
    hits: 0,
    stun: 0,
    invulnerable: 0,
  };
}

export function hazardDef(id: string): HazardDef {
  const def = HAZARDS.find((h) => h.id === id);
  if (def === undefined) throw new Error(`kitchen: no hazard "${id}"`);
  return def;
}

export function hazardById(s: KitchenState, id: string): Hazard {
  const h = s.hazards.find((x) => x.id === id);
  if (h === undefined) throw new Error(`kitchen: no hazard "${id}"`);
  return h;
}

/** The box hazard `id` hits while it is active, on this attempt's difficulty. */
export const zoneOf = (s: KitchenState, id: string): Rect =>
  hazardZone(hazardDef(id), tuningOf(s).broomReach);

/** The first active hazard (in `HAZARDS` order) whose zone overlaps the cat, if any. */
function hitBy(s: KitchenState): Hazard | null {
  const rect = bodyRect(s.cat.body);
  return s.hazards.find((h) => h.phase === 'active' && overlaps(rect, zoneOf(s, h.id))) ?? null;
}

/**
 * Which way a hit throws the cat: the broom sweeps towards the window (left); anything else
 * throws it away from the middle of what hit it, so a cat walking into a hazard is thrown back
 * the way it came. Dead centre: against the way it faces.
 */
export function knockDirection(s: KitchenState, by: Hazard): Facing {
  if (by.kind === 'broom') return -1;
  const zone = zoneOf(s, by.id);
  const dx = catFeetX(s.cat) - (zone.x + zone.w / 2);
  if (dx === 0) return s.cat.facing === 1 ? -1 : 1;
  return dx > 0 ? 1 : -1;
}

/** A hit: knock-back and up, a stun, and 2 s lost (FR-11). The cat faces what hit it. */
function knockBack(s: KitchenState, by: Hazard, events: KitchenEvent[]): void {
  const { cat } = s;
  const dir = knockDirection(s, by);
  s.hits++;
  cat.body.vx = dir * KNOCK_SPEED_X;
  cat.body.vy = -KNOCK_SPEED_Y;
  // Thrown off its feet: the next step brakes as in the air, not as on the ground.
  cat.body.grounded = false;
  cat.rising = false;
  cat.jumpAge = null;
  cat.facing = dir === 1 ? -1 : 1;
  s.stun = STUN_STEPS;
  s.invulnerable = INVULNERABLE_STEPS;
  const at = { x: catFeetX(cat), y: catFeetY(cat) };
  events.push(
    { type: 'hit', id: by.id, kind: by.kind, ...at },
    { type: 'setback', ...at },
    { type: 'timeLost', steps: HIT_TIME_LOST_STEPS },
  );
}

/** Cans and the fish, after the cat has moved. */
function collect(s: KitchenState, events: KitchenEvent[]): void {
  const rect = bodyRect(s.cat.body);
  CANS.forEach((can, index) => {
    if (!s.cans[index] && overlaps(rect, canRect(can))) {
      s.cans[index] = true;
      events.push({ type: 'canCollected', index, x: can.x, y: can.y });
    }
  });
  if (overlaps(rect, FISH)) {
    s.phase = 'cleared';
    events.push({ type: 'fishReached', x: catFeetX(s.cat), y: catFeetY(s.cat) });
  }
}

export function stepKitchen(s: KitchenState, input: GameInput): KitchenEvent[] {
  const events: KitchenEvent[] = [];
  if (s.phase === 'cleared') return events;
  s.steps++;
  const tuning = tuningOf(s);
  s.hazards.forEach((h, i) => {
    const def = HAZARDS[i];
    if (def === undefined) return;
    const event = stepHazard(h, def, tuning, s.seed);
    if (event !== null) events.push(event);
  });

  const steered = s.stun === 0;
  if (s.stun > 0) s.stun--;
  if (s.invulnerable > 0) s.invulnerable--;
  events.push(...stepCat(s.cat, steered ? input : NO_INPUT, SOLIDS));

  if (s.invulnerable === 0) {
    const by = hitBy(s);
    if (by !== null) knockBack(s, by, events);
  }
  collect(s, events);
  return events;
}

export const catCentreX = (s: KitchenState): number => catFeetX(s.cat);

export function kitchenResult(s: KitchenState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: CANS.length,
    mastery: cleared && s.hits === 0 && s.steps <= MASTERY_STEPS,
    steps: s.steps,
    score: s.hits,
  };
}

/**
 * How far the cat is along the switchback, from the window to the fish (the HUD's goal bar): along
 * the low route to the turn, then back along the high route.
 */
export function kitchenProgress(s: KitchenState): number {
  if (s.phase === 'cleared') return 1;
  const x = catFeetX(s.cat);
  const low = TURN_X - START_X;
  const along = catFeetY(s.cat) > HIGH_ROUTE_Y ? x - START_X : low + (TURN_X - x);
  return Math.min(1, Math.max(0, along / (low + TURN_X - FISH_X)));
}
