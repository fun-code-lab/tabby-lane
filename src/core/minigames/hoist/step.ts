// The rules of The Hoist (FR-21), one step at a time. The cat climbs the scaffold to the end of the
// top deck before the time runs out. The hoist cage stops at every floor from deck 1 to deck 6:
// riding it skips floors, and missing it costs the wait for its next stop (or the ladders).
// Planks swing and buckets fall (announced by their shadow); a hit is a setback, as in Kitchen
// Chaos: the cat is knocked back, cannot be steered for a moment, and 2 s are lost.
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { HoistBalance } from '../../balance/hoist';
import {
  HIT_TIME_LOST_STEPS,
  HOIST_BALANCE,
  INVULNERABLE_STEPS,
  KNOCK_SPEED_X,
  KNOCK_SPEED_Y,
  STUN_STEPS,
} from '../../balance/hoist';
import type { Cat, ClimberEvent, Facing } from '../../cat/controller';
import { catFeetX, catFeetY, createCat, releaseGrip, stepClimber } from '../../cat/controller';
import type { CanCollectedEvent, SetbackEvent, TimeLostEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import type { Rect } from '../../math/rect';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { Platform } from '../../physics/platforms';
import { isRiding, movePlatformTo, withPlatforms } from '../../physics/platforms';
import type { Solids } from '../../physics/solids';
import type { CageAt, CageSchedule } from './cage';
import { cageAt, checkCageTuning, createCageSchedule } from './cage';
import type { Bucket, BucketEvent, Plank } from './hazards';
import {
  bucketHitRect,
  checkHazardTuning,
  createBucket,
  createPlank,
  plankRect,
  stepBucket,
  stepPlank,
} from './hazards';
import type { Layout } from './world';
import {
  CAGE_W,
  CAGE_X,
  CANS,
  canRect,
  DECK_H,
  deckY,
  GOAL,
  GROUND_Y,
  LADDERS,
  layoutFor,
  SOLIDS,
  START_X,
  START_Y,
  TOP_FLOOR,
} from './world';

export type Phase = 'play' | 'cleared';

export type HazardKind = 'plank' | 'bucket';

export interface HoistState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  cat: Cat;
  /** How the hoist runs on this attempt (its start in the cycle is rolled from the seed). */
  readonly schedule: CageSchedule;
  /** The cage floor as a moving one-way platform. */
  cage: Platform;
  /** Where the cage is in its cycle now. */
  hoist: CageAt;
  /** Whether the cat stood on the cage after the last step. */
  riding: boolean;
  /** One per plank of the level's layout, in the same order. */
  planks: Plank[];
  /** One per bucket spot of the level's layout, in the same order. */
  buckets: Bucket[];
  /** Times hit in this attempt. */
  hits: number;
  /** Steps taken off the clock by hits (counted in for mastery). */
  timeLostSteps: number;
  /** Steps left of the knock-back: the cat cannot be steered. */
  stun: number;
  /** Steps left during which nothing can hit the cat again. */
  invulnerable: number;
  /** One flag per can of `CANS`. */
  cans: boolean[];
}

export type HoistEvent =
  | ClimberEvent
  | SetbackEvent
  | TimeLostEvent
  | CanCollectedEvent
  | BucketEvent
  /** The cage comes to a stop at a floor, or leaves it going up or down. */
  | {
      readonly type: 'hoistArrived';
      readonly floor: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'hoistDeparted';
      readonly floor: number;
      readonly dir: 'up' | 'down';
      readonly x: number;
      readonly y: number;
    }
  /** The cat comes to stand on the cage, or steps off it onto a deck. */
  | { readonly type: 'boarded'; readonly x: number; readonly y: number }
  | { readonly type: 'alighted'; readonly x: number; readonly y: number }
  | {
      readonly type: 'hit';
      readonly kind: HazardKind;
      readonly id: string;
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'topReached'; readonly x: number; readonly y: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const HOIST_EVENT_TYPES: readonly HoistEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'grabbed',
  'letGo',
  'hoistArrived',
  'hoistDeparted',
  'boarded',
  'alighted',
  'bucketShadow',
  'bucketFall',
  'bucketLanded',
  'hit',
  'setback',
  'timeLost',
  'canCollected',
  'topReached',
];

export const tuningOf = (s: HoistState): HoistBalance => byDifficulty(HOIST_BALANCE, s.difficulty);
export const layoutOf = (s: HoistState): Layout => layoutFor(s.difficulty);

export function checkHoistTuning(t: HoistBalance): void {
  if (!Number.isInteger(t.timeLimitSteps) || t.timeLimitSteps <= 0) {
    throw new Error('hoist: timeLimitSteps must be a positive integer');
  }
  if (!Number.isInteger(t.masterySteps) || t.masterySteps <= 0) {
    throw new Error('hoist: masterySteps must be a positive integer');
  }
  checkCageTuning(t);
  checkHazardTuning(t);
}

const cagePlatform = (at: CageAt): Platform => ({
  x: CAGE_X,
  y: at.y,
  w: CAGE_W,
  h: DECK_H,
  surface: 'metal',
  dx: 0,
  dy: 0,
});

export function createHoist(seed: number, difficulty: Difficulty): HoistState {
  const tuning = byDifficulty(HOIST_BALANCE, difficulty);
  checkHoistTuning(tuning);
  const layout = layoutFor(difficulty);
  const schedule = createCageSchedule(tuning, seed);
  const hoist = cageAt(schedule, 0);
  const cage = cagePlatform(hoist);
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    cat: createCat(START_X, START_Y, withPlatforms(SOLIDS, [cage]), {
      facing: 1,
      baseMode: 'climb',
    }),
    schedule,
    cage,
    hoist,
    riding: false,
    planks: layout.planks.map((def) => createPlank(def, tuning, seed)),
    buckets: layout.buckets.map((def) => createBucket(def, tuning, seed)),
    hits: 0,
    timeLostSteps: 0,
    stun: 0,
    invulnerable: 0,
    cans: CANS.map(() => false),
  };
}

/** The static solids plus the cage where it is now. */
export const solidsOf = (s: HoistState): Solids => withPlatforms(SOLIDS, [s.cage]);

/** The cat stands on the cage floor now. */
export const onCage = (s: HoistState): boolean => isRiding(s.cat.body, s.cage);

function stepHazards(s: HoistState, events: HoistEvent[]): void {
  const tuning = tuningOf(s);
  const layout = layoutOf(s);
  s.planks.forEach((p, i) => {
    const def = layout.planks[i];
    if (def !== undefined) stepPlank(p, def, tuning, s.steps);
  });
  s.buckets.forEach((b, i) => {
    const def = layout.buckets[i];
    if (def === undefined) return;
    const e = stepBucket(b, def, tuning, s.seed);
    if (e !== null) events.push(e);
  });
}

function stepCage(s: HoistState, events: HoistEvent[]): void {
  const before = s.hoist;
  const at = cageAt(s.schedule, s.steps);
  s.hoist = at;
  movePlatformTo(s.cage, { x: CAGE_X, y: at.y }, [s.cat.body], SOLIDS);
  const where = { x: CAGE_X + CAGE_W / 2, y: at.y };
  if (at.motion === 'stopped' && before.motion !== 'stopped') {
    events.push({ type: 'hoistArrived', floor: at.floor, ...where });
  } else if (at.motion !== 'stopped' && before.motion === 'stopped') {
    events.push({ type: 'hoistDeparted', floor: before.floor, dir: at.motion, ...where });
  }
}

interface Hazard {
  readonly kind: HazardKind;
  readonly id: string;
  readonly rect: Rect;
}

/** Every hazard that can hit now, planks first, in layout order. */
export function activeHazards(s: HoistState): Hazard[] {
  const layout = layoutOf(s);
  const out: Hazard[] = s.planks.map((p) => ({ kind: 'plank', id: p.id, rect: plankRect(p) }));
  s.buckets.forEach((b, i) => {
    const def = layout.buckets[i];
    const rect = def === undefined ? null : bucketHitRect(b, def);
    if (rect !== null) out.push({ kind: 'bucket', id: b.id, rect });
  });
  return out;
}

/** The first hazard (planks first) overlapping the cat, if any. */
export function hitBy(s: HoistState): Hazard | null {
  const rect = bodyRect(s.cat.body);
  return activeHazards(s).find((h) => overlaps(rect, h.rect)) ?? null;
}

/**
 * Which way a hit throws the cat: away from the middle of what hit it, so a cat walking into a
 * hazard is thrown back the way it came. Dead centre: against the way it faces.
 */
export function knockDirection(s: HoistState, by: Hazard): Facing {
  const dx = catFeetX(s.cat) - (by.rect.x + by.rect.w / 2);
  if (dx === 0) return s.cat.facing === 1 ? -1 : 1;
  return dx > 0 ? 1 : -1;
}

/** A hit: knock-back and up, a stun, and 2 s lost. The cat faces what hit it. */
function knockBack(s: HoistState, by: Hazard, events: HoistEvent[]): void {
  const { cat } = s;
  const dir = knockDirection(s, by);
  if (cat.grip !== undefined) releaseGrip(cat);
  s.hits++;
  s.timeLostSteps += HIT_TIME_LOST_STEPS;
  cat.body.vx = dir * KNOCK_SPEED_X;
  cat.body.vy = -KNOCK_SPEED_Y;
  cat.body.grounded = false;
  cat.body.ground = null;
  cat.rising = false;
  cat.jumpAge = null;
  cat.facing = dir === 1 ? -1 : 1;
  s.stun = STUN_STEPS;
  s.invulnerable = INVULNERABLE_STEPS;
  const at = { x: catFeetX(cat), y: catFeetY(cat) };
  events.push(
    { type: 'hit', kind: by.kind, id: by.id, ...at },
    { type: 'setback', ...at },
    { type: 'timeLost', steps: HIT_TIME_LOST_STEPS },
  );
}

function stepRiding(s: HoistState, events: HoistEvent[]): void {
  const now = onCage(s);
  const at = { x: catFeetX(s.cat), y: catFeetY(s.cat) };
  if (now && !s.riding) events.push({ type: 'boarded', ...at });
  else if (!now && s.riding && s.cat.body.grounded) events.push({ type: 'alighted', ...at });
  s.riding = now;
}

/** Cans and the goal, after the cat has moved. */
function collect(s: HoistState, events: HoistEvent[]): void {
  const rect = bodyRect(s.cat.body);
  CANS.forEach((can, index) => {
    if (!s.cans[index] && overlaps(rect, canRect(can))) {
      s.cans[index] = true;
      events.push({ type: 'canCollected', index, x: can.x, y: can.y });
    }
  });
  if (overlaps(rect, GOAL)) {
    s.phase = 'cleared';
    events.push({ type: 'topReached', x: catFeetX(s.cat), y: catFeetY(s.cat) });
  }
}

export function stepHoist(s: HoistState, input: GameInput): HoistEvent[] {
  const events: HoistEvent[] = [];
  if (s.phase !== 'play') return events;
  s.steps++;
  stepHazards(s, events);
  stepCage(s, events);

  const steered = s.stun === 0;
  if (s.stun > 0) s.stun--;
  if (s.invulnerable > 0) s.invulnerable--;
  events.push(...stepClimber(s.cat, steered ? input : NO_INPUT, solidsOf(s), LADDERS));
  stepRiding(s, events);

  if (s.invulnerable === 0) {
    const by = hitBy(s);
    if (by !== null) knockBack(s, by, events);
  }
  collect(s, events);
  return events;
}

/** The floor the cat's feet are on or just above (0 the ground … 7 the top deck). */
export function floorOf(s: HoistState): number {
  const feet = catFeetY(s.cat);
  let floor = 0;
  for (let f = 1; f <= TOP_FLOOR; f++) if (feet <= deckY(f) + 1e-6) floor = f;
  return floor;
}

export function hoistResult(s: HoistState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: CANS.length,
    mastery: cleared && s.steps + s.timeLostSteps <= tuningOf(s).masterySteps,
    steps: s.steps,
    score: s.hits,
  };
}

/** How far up the site the cat is, from the ground (0) to the top deck (1): the HUD's goal bar. */
export function hoistProgress(s: HoistState): number {
  if (s.phase === 'cleared') return 1;
  const climbed = (GROUND_Y - catFeetY(s.cat)) / (GROUND_Y - deckY(TOP_FLOOR));
  return Math.min(1, Math.max(0, climbed));
}
