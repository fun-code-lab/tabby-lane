// Every number of Rising Water (FR-15) that is not shaft geometry. Speeds in px/step, times in
// steps of 1/60 s. Geometry (ledges, pipes, where the movers go, the width of the platforms on each
// level) lives in `minigames/rising-water/world.ts`.
import type { DifficultyTable } from './difficulty';

/** What happens when the water touches the cat (FR-15). */
export type TouchRule = 'setback' | 'fail';

export interface RisingWaterBalance {
  readonly timeLimitSteps: number;
  /** Steps of calm water before the first wave's rumble. */
  readonly firstWaveSteps: number;
  /** How far the water rises in one wave ("rise height per wave"). */
  readonly riseHeight: number;
  /** Steps the water stands still after each rise ("pause length"). */
  readonly pauseSteps: number;
  /** Relaxed: a touch is a setback. Normal and Challenge: a fail, unless a lifebuoy is left. */
  readonly touch: TouchRule;
  /** Lifebuoys per attempt: each turns a touch that would fail into the setback. */
  readonly lifebuoys: number;
  /** Speed of the moving platforms and of the crate on its chain. */
  readonly platformSpeed: number;
  readonly crateSpeed: number;
  /** Steps a mover rests at each end of its way. */
  readonly moverRestSteps: number;
  /** Mastery (FR-15): cleared within this many steps, never touched by the water. */
  readonly masterySteps: number;
}

/** A rumble and ripples announce each rise for this long (FR-15). */
export const RUMBLE_STEPS = 60;
/** Each wave rises for 2 s (FR-15). */
export const RISE_STEPS = 2 * 60;
/** The water starts at the bottom of the floor. */
export const WATER_START_Y = 832;
/** The water never rises above this line (the hatch landing is always dry). */
export const WATER_TOP_Y = 152;
/** A tossed cat lands on a ledge at least this far above the water. */
export const TOSS_CLEARANCE = 40;
/** A setback costs 2 s (FR-15). */
export const TOSS_TIME_LOST_STEPS = 2 * 60;
/** Steps the cat cannot be steered after a toss: the comic reaction (FR-5: at most 1 s). */
export const TOSS_STUN_STEPS = 30;
/** The music is at its most tense when the water is this close below the cat's feet, or closer. */
export const TENSION_RANGE = 96;

export const RISING_WATER_BALANCE: DifficultyTable<RisingWaterBalance> = {
  relaxed: {
    timeLimitSteps: 50 * 60,
    firstWaveSteps: 180,
    riseHeight: 48,
    pauseSteps: 180,
    touch: 'setback',
    lifebuoys: 0,
    platformSpeed: 1.2,
    crateSpeed: 1.1,
    moverRestSteps: 30,
    masterySteps: 36 * 60,
  },
  // FR-15's waves: a 2 s rise, then 2 s still.
  normal: {
    timeLimitSteps: 50 * 60,
    firstWaveSteps: 120,
    riseHeight: 88,
    pauseSteps: 120,
    touch: 'fail',
    lifebuoys: 1,
    platformSpeed: 1.6,
    crateSpeed: 1.4,
    moverRestSteps: 18,
    masterySteps: 32 * 60,
  },
  challenge: {
    timeLimitSteps: 50 * 60,
    firstWaveSteps: 120,
    riseHeight: 96,
    pauseSteps: 110,
    touch: 'fail',
    lifebuoys: 0,
    platformSpeed: 1.6,
    crateSpeed: 1.4,
    moverRestSteps: 18,
    masterySteps: 28 * 60,
  },
};
