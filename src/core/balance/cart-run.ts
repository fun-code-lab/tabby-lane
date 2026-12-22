// Every number of Trolley Dash (FR-20) that is not course geometry. Speeds in px/step, times in
// steps of 1/60 s, lengths in px. Geometry (the trolley, the obstacles' sizes, the segments the
// course is built from) lives in `minigames/cart-run/world.ts` and `course.ts`; the trolley's
// push, brake, roll and hop are the cat's `ride` mode (`balance/cat.ts`).
import type { SpeedBand } from './cat';
import type { DifficultyTable } from './difficulty';

/** A range; each value is rolled from the attempt's seed. */
export type Range = readonly [min: number, max: number];

/** The kinds of segment a course is built from (`minigames/cart-run/course.ts`). */
export const SEGMENT_KINDS = [
  'cone',
  'kerb',
  'barrier',
  'puddle',
  'car',
  'cones',
  'kerbBarrier',
  'barrierCone',
  'puddleKerb',
] as const;
export type SegmentKind = (typeof SEGMENT_KINDS)[number];

export interface CartRunBalance {
  readonly timeLimitSteps: number;
  /** "Speed band": the slowest, the rolling and the fastest speed of the trolley. */
  readonly band: SpeedBand;
  /** The course's segments start within this many px of the start of the ramp. */
  readonly courseLength: number;
  /** "Obstacle density": empty ramp between two segments. */
  readonly gap: Range;
  /** "Obstacle density": between the two obstacles of one segment (edge to edge). */
  readonly comboSpacing: number;
  /** How often each kind of segment is picked (0: never on this level). */
  readonly weights: Readonly<Record<SegmentKind, number>>;
  /** "Warning time": a reversing car shows its reverse lights this long before it moves (FR-20). */
  readonly warningSteps: number;
  /** A car stays out in the lane this long before it pulls back into its bay. */
  readonly carOutSteps: number;
  /**
   * The lights come on early enough that a trolley rolling at the cruising speed which starts
   * braking within this many steps of them still reaches the car after it has pulled back in (and
   * a trolley at the top of the band, if it brakes at once).
   */
  readonly reactSteps: number;
  /** Up to this many steps more than `reactSteps` (rolled per car). */
  readonly carSlack: number;
}

/** The third wobble tips the trolley (FR-20). */
export const WOBBLE_LIMIT = 3;
/** After a wobble the cat holds on for this long (no control, no new wobble; FR-5: ≤ 1 s). */
export const WOBBLE_STEPS = 40;
/** A car backs out of its bay (or pulls back into it) in this many steps; it blocks the lane while
 * it is at least half way out. */
export const CAR_REVERSE_STEPS = 24;
/** Speed lost per step while the trolley's wheels roll through a puddle. */
export const PUDDLE_DRAG = 0.15;

const SECONDS = 60;

// Tuned with the bots (DECISIONS #66).
export const CART_RUN_BALANCE: DifficultyTable<CartRunBalance> = {
  relaxed: {
    timeLimitSteps: 45 * SECONDS,
    band: { min: 2.2, cruise: 2.6, max: 2.8 },
    courseLength: 3700,
    gap: [220, 340],
    comboSpacing: 160,
    weights: {
      cone: 3,
      kerb: 3,
      barrier: 2,
      puddle: 2,
      car: 1.5,
      cones: 1,
      kerbBarrier: 0,
      barrierCone: 0,
      puddleKerb: 0,
    },
    warningSteps: 90,
    carOutSteps: 50,
    reactSteps: 40,
    carSlack: 12,
  },
  normal: {
    timeLimitSteps: 45 * SECONDS,
    band: { min: 1.8, cruise: 2.4, max: 3.2 },
    courseLength: 4200,
    gap: [140, 230],
    comboSpacing: 136,
    weights: {
      cone: 2,
      kerb: 2,
      barrier: 2,
      puddle: 1.5,
      car: 2,
      cones: 1.5,
      kerbBarrier: 1,
      barrierCone: 1,
      puddleKerb: 1,
    },
    warningSteps: 60,
    carOutSteps: 60,
    reactSteps: 16,
    carSlack: 10,
  },
  challenge: {
    timeLimitSteps: 45 * SECONDS,
    band: { min: 1.6, cruise: 2.4, max: 3.6 },
    courseLength: 4700,
    gap: [120, 180],
    comboSpacing: 120,
    weights: {
      cone: 1.5,
      kerb: 1.5,
      barrier: 1.5,
      puddle: 1,
      car: 3,
      cones: 2,
      kerbBarrier: 1.5,
      barrierCone: 1.5,
      puddleKerb: 1.5,
    },
    warningSteps: 40,
    carOutSteps: 60,
    reactSteps: 12,
    carSlack: 8,
  },
};
