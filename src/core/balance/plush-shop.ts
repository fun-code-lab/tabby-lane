// Every number of Strike a Pose (FR-17) that is not shop-window geometry. Times in steps of 1/60 s.
// Geometry (the window, the plush sections, the stands with cans, the stockroom door) lives in
// `minigames/plush-shop/world.ts`; the cat walks with the shared `PLATFORM_MOVE` numbers.
import type { DifficultyTable } from './difficulty';

export interface PlushShopBalance {
  readonly timeLimitSteps: number;
  /** How long the clerk hums with her back to the window before each look ("how often she turns"). */
  readonly humSteps: readonly [min: number, max: number];
  /** Steps between the humming stopping and the clerk looking ("warning time"). */
  readonly warningSteps: number;
  /** Steps from the start of a look by which the cat must hold the cued pose ("pose window"). */
  readonly poseWindowSteps: number;
  /** How long each look lasts, pose window included. */
  readonly lookSteps: number;
}

/** Suspicion that gets the cat caught (FR-17: "3 = caught = fail"), on every level. */
export const SUSPICION_LIMIT = 3;
/** Steps the cat must keep pawing at a can on a stand to knock it down (a can is collected). */
export const CAN_PAW_STEPS = 24;
/** A can can be pawed when the cat's centre is this close to it. */
export const CAN_REACH = 8;

export const PLUSH_SHOP_BALANCE: DifficultyTable<PlushShopBalance> = {
  relaxed: {
    timeLimitSteps: 50 * 60,
    humSteps: [240, 400],
    warningSteps: 72,
    poseWindowSteps: 48,
    lookSteps: 100,
  },
  normal: {
    timeLimitSteps: 50 * 60,
    humSteps: [70, 130],
    warningSteps: 32,
    poseWindowSteps: 28,
    lookSteps: 100,
  },
  challenge: {
    timeLimitSteps: 50 * 60,
    humSteps: [60, 120],
    warningSteps: 30,
    poseWindowSteps: 25,
    lookSteps: 100,
  },
};
