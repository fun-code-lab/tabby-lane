// The hazards of The Hoist (FR-21), as data. Neither ever depends on the cat: every phase and
// every idle gap is rolled from the seed (NFR-1, FR-9), so the player can read them ahead.
//
// - Planks hang from the deck above on two ropes and swing to and fro like a swing seat, level all
//   the time. At the bottom of the swing they pass at head height (a standing cat is hit, a
//   crouching one passes under); towards the ends of the swing they rise over the cat. Their
//   motion is their warning: a plank is always in sight and always swings the same way.
// - Buckets fall from the deck above onto a spot. Each drop is announced by the bucket's shadow on
//   the deck for `bucketWarnSteps` (`shadow`); then it falls (`falling`, the only phase in which it
//   hits), lies on the deck (`lying`, harmless) and is gone (`idle`) until the next drop.
import type { HoistBalance, StepRange } from '../../balance/hoist';
import { BUCKET_GRAVITY, BUCKET_LIE_STEPS } from '../../balance/hoist';
import type { Rect } from '../../math/rect';
import { createRng } from '../../math/rng';
import { CIRCLE_STEPS, circleCos, circleSin } from '../../math/tables';
import type { BucketDef, PlankDef } from './world';
import { DECK_H, deckY, FLOOR_GAP } from './world';

/** A plank: 32×6 px. */
export const PLANK_W = 32;
export const PLANK_H = 6;
/** At the bottom of its swing, a plank's underside is this far above the deck. */
export const PLANK_CLEARANCE = 11;
/** A bucket: 12×12 px. */
export const BUCKET_SIZE = 12;

/** The ropes hang from the underside of the deck above (or the crane's beam over the top deck). */
export const pivotY = (floor: number): number => deckY(floor) - FLOOR_GAP + DECK_H;
/** From the pivot to the top of the plank. */
export const ROPE = FLOOR_GAP - DECK_H - PLANK_CLEARANCE - PLANK_H;

/** sin and cos of `turns` (1 = a full circle), read from the circle table between samples. */
function sinCos(turns: number): { readonly sin: number; readonly cos: number } {
  const k = turns * CIRCLE_STEPS;
  const i = Math.floor(k);
  const f = k - i;
  return {
    sin: circleSin(i) + (circleSin(i + 1) - circleSin(i)) * f,
    cos: circleCos(i) + (circleCos(i + 1) - circleCos(i)) * f,
  };
}

export interface Plank {
  readonly id: string;
  readonly floor: number;
  /** Where in its swing the plank is at step 0 (an integer, rolled from the seed). */
  readonly phase: number;
  /** Its box now. */
  x: number;
  y: number;
  /** How far it moved sideways in the last step. */
  dx: number;
}

/** The plank's angle from hanging straight down at step `t`, in turns. */
export function plankAngle(p: Plank, tuning: HoistBalance, t: number): number {
  const u = (t + p.phase) / tuning.plankPeriod;
  return tuning.plankSwing * sinCos(u - Math.floor(u)).sin;
}

/** The plank's box at step `t`. */
export function plankBoxAt(p: Plank, def: PlankDef, tuning: HoistBalance, t: number): Rect {
  const { sin, cos } = sinCos(plankAngle(p, tuning, t));
  return {
    x: def.x + ROPE * sin - PLANK_W / 2,
    y: pivotY(def.floor) + ROPE * cos,
    w: PLANK_W,
    h: PLANK_H,
  };
}

export function createPlank(def: PlankDef, tuning: HoistBalance, seed: number): Plank {
  const phase = createRng(seed)
    .fork(`hoist:${def.id}`)
    .int(0, tuning.plankPeriod - 1);
  const p: Plank = { id: def.id, floor: def.floor, phase, x: 0, y: 0, dx: 0 };
  const box = plankBoxAt(p, def, tuning, 0);
  p.x = box.x;
  p.y = box.y;
  return p;
}

export function stepPlank(p: Plank, def: PlankDef, tuning: HoistBalance, t: number): void {
  const box = plankBoxAt(p, def, tuning, t);
  p.dx = box.x - p.x;
  p.x = box.x;
  p.y = box.y;
}

export const plankRect = (p: Plank): Rect => ({ x: p.x, y: p.y, w: PLANK_W, h: PLANK_H });

export type BucketPhase = 'idle' | 'shadow' | 'falling' | 'lying';

export interface Bucket {
  readonly id: string;
  readonly floor: number;
  phase: BucketPhase;
  /** Steps spent in the current phase (1 on its first step). */
  phaseStep: number;
  /** How long the current phase lasts (`falling`: until it lands). */
  phaseLength: number;
  /** Drops started so far (feeds the rolls of the idle gaps). */
  drops: number;
  /** Top of the bucket's box (falling and lying) and its speed. */
  y: number;
  vy: number;
}

export type BucketEvent =
  | {
      readonly type: 'bucketShadow';
      readonly id: string;
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'bucketFall'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly type: 'bucketLanded'; readonly id: string; readonly x: number; readonly y: number };

/** Where a bucket starts its fall: just under the deck above (the top of its box). */
export const bucketFromY = (floor: number): number => pivotY(floor);
/** Top of a bucket lying on its deck. */
export const bucketRestY = (floor: number): number => deckY(floor) - BUCKET_SIZE;

const roll = (seed: number, label: string, [min, max]: StepRange): number =>
  createRng(seed).fork(label).int(min, max);

const isSteps = (n: number, min: number): boolean => Number.isInteger(n) && n >= min;

/** Throws on a broken balance entry: a bucket must cast its shadow for at least one step. */
export function checkHazardTuning(t: HoistBalance): void {
  const ranges = [t.bucketGap, t.bucketFirst];
  const ok =
    isSteps(t.bucketWarnSteps, 1) &&
    ranges.every(([min, max]) => isSteps(min, 0) && isSteps(max, min)) &&
    isSteps(t.plankPeriod, 2) &&
    t.plankSwing > 0 &&
    t.plankSwing < 1 / 4;
  if (!ok) throw new Error('hoist: bad hazard tuning');
}

export function createBucket(def: BucketDef, tuning: HoistBalance, seed: number): Bucket {
  return {
    id: def.id,
    floor: def.floor,
    phase: 'idle',
    phaseStep: 0,
    phaseLength: roll(seed, `hoist:${def.id}:first`, tuning.bucketFirst),
    drops: 0,
    y: bucketFromY(def.floor),
    vy: 0,
  };
}

/** Advances a bucket by one step; returns the event of a phase it entered, if any. */
export function stepBucket(
  b: Bucket,
  def: BucketDef,
  tuning: HoistBalance,
  seed: number,
): BucketEvent | null {
  b.phaseStep++;
  if (b.phase === 'falling') {
    b.vy += BUCKET_GRAVITY;
    b.y = Math.min(bucketRestY(def.floor), b.y + b.vy);
    if (b.y < bucketRestY(def.floor)) return null;
    b.phase = 'lying';
    b.phaseStep = 1;
    b.phaseLength = BUCKET_LIE_STEPS;
    b.vy = 0;
    return { type: 'bucketLanded', id: b.id, x: def.x, y: deckY(def.floor) };
  }
  if (b.phaseStep <= b.phaseLength) return null;
  b.phaseStep = 1;
  if (b.phase === 'idle') {
    b.drops++;
    b.phase = 'shadow';
    b.phaseLength = tuning.bucketWarnSteps;
    return { type: 'bucketShadow', id: b.id, x: def.x, y: deckY(def.floor) };
  }
  if (b.phase === 'shadow') {
    b.phase = 'falling';
    b.phaseLength = 0;
    b.y = bucketFromY(def.floor);
    b.vy = 0;
    return { type: 'bucketFall', id: b.id, x: def.x, y: b.y + BUCKET_SIZE };
  }
  // Lying: cleared away; idle until the next drop.
  b.phase = 'idle';
  b.phaseLength = roll(seed, `hoist:${def.id}:${b.drops}`, tuning.bucketGap);
  b.y = bucketFromY(def.floor);
  if (b.phaseLength === 0) return stepBucket(b, def, tuning, seed);
  return null;
}

/** The box a falling bucket hits with, or `null` when it cannot hit. */
export function bucketHitRect(b: Bucket, def: BucketDef): Rect | null {
  if (b.phase !== 'falling') return null;
  return { x: def.x - BUCKET_SIZE / 2, y: b.y, w: BUCKET_SIZE, h: BUCKET_SIZE };
}
