// Every number of Moth and Lamp (FR-19) that is not street geometry. Speeds in px/step, times in
// steps of 1/60 s. Geometry (the lamp, the furniture, the loops the moths fly) lives in
// `minigames/moth/world.ts`.
import type { DifficultyTable } from './difficulty';

/** A range; each value is rolled from the attempt's seed. */
export type Range = readonly [min: number, max: number];

export interface MothBalance {
  readonly timeLimitSteps: number;
  /** Catches needed by the end of the time (FR-19: Relaxed 5, Normal 8, Challenge 11). */
  readonly catchTarget: number;
  /** Moths in the air at once ("number of moths at once"); a caught one is replaced. */
  readonly moths: number;
  /** Speed of a moth along its path ("moth speed"). */
  readonly mothSpeed: number;
  /** A moth's jitter wanders within this many px of its path, on each axis (erratic flight). */
  readonly jitter: number;
  /** Laps a moth flies on one loop before it leaves for another. */
  readonly laps: Range;
  /** Steps before a caught moth is replaced by a new one flying in from the dark. */
  readonly respawnSteps: Range;
  /** Steps between two falling leaves ("decoys"); `null`: no leaves on this level. */
  readonly leafEvery: Range | null;
  /** Falling speed of a leaf. */
  readonly leafFall: number;
}

/** Catches less than this many steps apart chain a combo (FR-19: 3 s). */
export const COMBO_STEPS = 3 * 60;
/** Mastery (FR-19): this many catches, or a combo of `MASTERY_COMBO`. */
export const MASTERY_CATCHES = 14;
export const MASTERY_COMBO = 5;

/** Fastest change of a moth's jitter offset on each axis, per step. */
export const JITTER_SPEED = 0.75;
/** A moth picks a new jitter offset to wander towards every this many steps. */
export const JITTER_STEPS = 16;

/** A leaf sways this many px to each side of the line it falls along. */
export const LEAF_SWAY = 10;
/** Circle-table samples (of 64) a leaf's sway advances per step: a full sway in 128 steps. */
export const LEAF_SWAY_RATE = 0.5;

const SECONDS = 60;

// Tuned with the bots (DECISIONS #64). Challenge's busier sky (a third moth, faster, more leaves)
// goes with its higher target: the reasonable bot catches about as many moths on every level, so
// the target and the decoys decide the clear rate.
export const MOTH_BALANCE: DifficultyTable<MothBalance> = {
  relaxed: {
    timeLimitSteps: 45 * SECONDS,
    catchTarget: 5,
    moths: 2,
    mothSpeed: 0.7,
    jitter: 2,
    laps: [1, 2],
    respawnSteps: [40, 80],
    leafEvery: null,
    leafFall: 0.5,
  },
  normal: {
    timeLimitSteps: 45 * SECONDS,
    catchTarget: 8,
    moths: 2,
    mothSpeed: 1.2,
    jitter: 6,
    laps: [0.75, 1.75],
    respawnSteps: [40, 80],
    leafEvery: [30, 60],
    leafFall: 0.6,
  },
  challenge: {
    timeLimitSteps: 45 * SECONDS,
    catchTarget: 11,
    moths: 3,
    mothSpeed: 1.6,
    jitter: 10,
    laps: [0.5, 1.5],
    respawnSteps: [40, 80],
    leafEvery: [15, 30],
    leafFall: 0.8,
  },
};
