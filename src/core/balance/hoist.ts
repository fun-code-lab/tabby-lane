// Every number of The Hoist (FR-21) that is not building-site geometry. Speeds in px/step, times in
// steps of 1/60 s. Geometry (decks, ladders, the shaft, where each plank hangs and each bucket
// falls on each level) lives in `minigames/hoist/world.ts`.
import type { DifficultyTable } from './difficulty';

/** A range of steps; each value is rolled from the attempt's seed. */
export type StepRange = readonly [min: number, max: number];

export interface HoistBalance {
  readonly timeLimitSteps: number;
  /** Speed of the cage between two floors. With the stops it sets the hoist cycle (FR-21). */
  readonly hoistSpeed: number;
  /** Steps the cage stands still at each floor ("stop length"). */
  readonly stopSteps: number;
  /** Steps of one whole swing of a plank, there and back. */
  readonly plankPeriod: number;
  /** How far a plank swings each way from hanging straight down, in turns (1 = a full circle). */
  readonly plankSwing: number;
  /** Steps a bucket's shadow shows on the deck before the bucket falls (the announcement). */
  readonly bucketWarnSteps: number;
  /** Idle steps between two drops at a bucket spot, rolled per drop ("hazard frequency"). */
  readonly bucketGap: StepRange;
  /** Idle steps before a spot's first drop. */
  readonly bucketFirst: StepRange;
  /** Mastery (FR-21): cleared within this many steps, the time lost to hits counted in. */
  readonly masterySteps: number;
}

/** A hit costs 2 s, as in Kitchen Chaos (FR-11). */
export const HIT_TIME_LOST_STEPS = 2 * 60;
/** Knock-back of a hit: the cat is thrown away from what hit it, and up. */
export const KNOCK_SPEED_X = 2.4;
export const KNOCK_SPEED_Y = 3;
/** Steps the cat cannot be steered after a hit: the comic reaction (FR-5: at most 1 s). */
export const STUN_STEPS = 24;
/** Steps after a hit during which nothing can hit the cat again. */
export const INVULNERABLE_STEPS = 60;
/** A falling bucket gains this much speed per step (the cat's gravity). */
export const BUCKET_GRAVITY = 0.4;
/** Steps a bucket lies on the deck after landing (harmless) before it is cleared away. */
export const BUCKET_LIE_STEPS = 40;

export const HOIST_BALANCE: DifficultyTable<HoistBalance> = {
  relaxed: {
    timeLimitSteps: 60 * 60,
    hoistSpeed: 2,
    stopSteps: 56,
    plankPeriod: 260,
    plankSwing: 1 / 5,
    bucketWarnSteps: 75,
    bucketGap: [240, 420],
    bucketFirst: [60, 360],
    masterySteps: 42 * 60,
  },
  normal: {
    timeLimitSteps: 60 * 60,
    hoistSpeed: 1.1,
    stopSteps: 24,
    plankPeriod: 196,
    plankSwing: 1 / 5,
    bucketWarnSteps: 50,
    bucketGap: [110, 240],
    bucketFirst: [0, 240],
    masterySteps: 40 * 60,
  },
  challenge: {
    timeLimitSteps: 60 * 60,
    hoistSpeed: 1,
    stopSteps: 20,
    plankPeriod: 190,
    plankSwing: 1 / 5,
    bucketWarnSteps: 40,
    bucketGap: [90, 200],
    bucketFirst: [0, 180],
    masterySteps: 38 * 60,
  },
};
