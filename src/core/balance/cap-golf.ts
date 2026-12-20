// Every number of Bottle-Cap Golf (FR-14) that is not hallway geometry. Speeds in px/step,
// accelerations in px/step², times in steps of 1/60 s. The three hole layouts of each level live in
// `minigames/cap-golf/world.ts`.
import type { Vec2 } from '../math/vec';
import type { DifficultyTable } from './difficulty';

/** A range of steps; each value is rolled from the attempt's seed. */
export type StepRange = readonly [min: number, max: number];

export interface CapGolfBalance {
  readonly timeLimitSteps: number;
  /** Par of each of the three holes; the clear allows their sum plus `allowance` strokes. */
  readonly par: readonly [number, number, number];
  /** Strokes over par still allowed (FR-14: Relaxed +6, Normal +3, Challenge +1). */
  readonly allowance: number;
  /** How far the power bar moves per step while action is held (0 to 1 and back). */
  readonly powerSpeed: number;
  /** Steps before the dog first crosses the hallway. */
  readonly dogFirst: StepRange;
  /** Steps between the end of one crossing and the start of the next ("dog frequency"). */
  readonly dogGap: StepRange;
}

/**
 * The five aim angles (FR-14) as constant unit vectors for a swat to the right (y grows downwards,
 * so rising angles have a negative y): 0°, 15°, 30°, 45° and 60° above the floor. Computed
 * offline: no trigonometry at run time (NFR-1). A swat to the left mirrors x.
 */
export const AIM_ANGLES: readonly Vec2[] = [
  { x: 1, y: 0 },
  { x: 0.9659258263, y: -0.2588190451 },
  { x: 0.8660254038, y: -0.5 },
  { x: 0.7071067812, y: -0.7071067812 },
  { x: 0.5, y: -0.8660254038 },
];

/** Swat speed at the bottom and at the top of the power bar; it grows linearly in between. */
export const SHOT_SPEED_MIN = 1.2;
export const SHOT_SPEED_MAX = 8.5;

/** The cap's gravity and fastest fall. */
export const CAP_GRAVITY = 0.25;
export const CAP_MAX_FALL = 8;

/** What the cap can rest or slide on. */
export type CapSurface = 'tile' | 'carpet' | 'fabric' | 'metal' | 'wood';

/** Speed lost per step while sliding on each surface (tiles slide, rugs brake). */
export const CAP_FRICTION: Readonly<Record<CapSurface, number>> = {
  tile: 0.05,
  carpet: 0.12,
  fabric: 0.2,
  metal: 0.06,
  wood: 0.08,
};

/** Share of the vertical speed kept when the cap bounces off each surface. */
export const FLOOR_RESTITUTION: Readonly<Record<CapSurface, number>> = {
  tile: 0.4,
  carpet: 0.1,
  fabric: 0.1,
  metal: 0.45,
  wood: 0.3,
};

/**
 * Share of the speed kept in a bounce off a wall, a riser, a piece of furniture or the ceiling:
 * both components are scaled, so the angle is mirrored.
 */
export const WALL_RESTITUTION = 0.6;

/** A landing whose bounce would rise slower than this settles on the floor instead. */
export const BOUNCE_MIN = 1;

/** A cap sliding under the furniture at this speed or slower stays there: the hole. */
export const CAPTURE_SPEED = 0.45;

/** A cap still moving after this many steps is stopped where it is (never reached in play). */
export const MAX_ROLL_STEPS = 900;

/** The cat walks to the cap at this speed and stands this far behind it to swat. */
export const CAT_WALK_SPEED = 2;
export const CAT_STAND_DX = 14;

/** Steps between holing a cap and the next hole's tee. */
export const HOLE_PAUSE_STEPS = 60;

/** The dog: walking speed, how long it sniffs a resting cap, and how long its nudge takes. */
export const DOG_SPEED = 1.2;
export const DOG_SNIFF_STEPS = 40;
export const DOG_NUDGE_STEPS = 12;
/** Speed the dog's nudge gives the cap, along the dog's way. */
export const NUDGE_SPEED = 3;

const SECONDS = 60;

export const CAP_GOLF_BALANCE: DifficultyTable<CapGolfBalance> = {
  relaxed: {
    timeLimitSteps: 60 * SECONDS,
    par: [2, 2, 2],
    allowance: 6,
    powerSpeed: 0.016,
    dogFirst: [900, 1500],
    dogGap: [1200, 1800],
  },
  normal: {
    timeLimitSteps: 60 * SECONDS,
    par: [2, 2, 2],
    allowance: 3,
    powerSpeed: 0.03,
    dogFirst: [240, 480],
    dogGap: [300, 600],
  },
  challenge: {
    timeLimitSteps: 60 * SECONDS,
    par: [2, 2, 2],
    allowance: 1,
    powerSpeed: 0.04,
    dogFirst: [200, 400],
    dogGap: [200, 450],
  },
};
