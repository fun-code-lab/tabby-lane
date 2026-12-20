// Every number of Biscuit Making (FR-13). Times in steps of 1/60 s. The chart (bars and beats) is
// built from these numbers and the attempt's seed by `minigames/kneading/chart.ts`.
import type { DifficultyTable } from './difficulty';

/**
 * The bars of a chart (FR-13): `breath` four even beats; `sigh` two beats and a pause; `snore`
 * four beats with a quick double on the third; `drift` four beats while the tempo moves to a new
 * one.
 */
export type BarKind = 'breath' | 'sigh' | 'snore' | 'drift';
export const BAR_KINDS: readonly BarKind[] = ['breath', 'sigh', 'snore', 'drift'];
/** The bars that may carry a dream bubble (FR-13: "on harder bars"). */
export const HARD_BARS: readonly BarKind[] = ['snore', 'drift'];

/** A range of steps; each value is rolled from the attempt's seed. */
export type StepRange = readonly [min: number, max: number];

export interface KneadingBalance {
  readonly timeLimitSteps: number;
  /** Steps of breathing before the first beat. */
  readonly leadInSteps: number;
  /** The last bar ends by this step (the chart must end before the time does). */
  readonly chartSteps: number;
  /** Steps between two beats ("tempo range"): the first tempo and every drift are rolled in it. */
  readonly interval: StepRange;
  /** A drift moves the tempo by at least this many steps per beat. */
  readonly driftMin: number;
  /** A press this close to its beat (in steps, either side) is perfect. */
  readonly perfectWindow: number;
  /** A press this close to its beat is good; further away it does not count ("hit window"). */
  readonly goodWindow: number;
  /** No two beats are closer than this (a snore's double beat included). */
  readonly minGap: number;
  /** How often each kind of bar is picked ("pattern complexity"); the first bar is a breath. */
  readonly barWeights: Readonly<Record<BarKind, number>>;
  /** Stir added by a missed beat or a wrong paw (a full meter is 1). */
  readonly stirPerMiss: number;
  /** Stir added by a press with no beat in its window. */
  readonly stirPerStray: number;
}

/** Clear (FR-13): the chart ends with the owner asleep and at least this share of beats hit. */
export const CLEAR_HIT_PERCENT = 70;
/** Mastery (FR-13): at least this share of beats hit. */
export const MASTERY_HIT_PERCENT = 95;
/** Purr for a perfect and for a good hit (the score of an attempt). */
export const PURR_PERFECT = 2;
export const PURR_GOOD = 1;
/** The owner stirs (shown, not a rule) once the meter passes this level. */
export const STIR_WARN = 0.5;
/** Dream bubbles (cans, FR-8 and FR-13): one bar each, the first starting after these shares of the chart. */
export const BUBBLE_MARKS: readonly number[] = [0.2, 0.45, 0.7];

const SECONDS = 60;

export const KNEADING_BALANCE: DifficultyTable<KneadingBalance> = {
  relaxed: {
    timeLimitSteps: 40 * SECONDS,
    leadInSteps: 90,
    chartSteps: 38 * SECONDS,
    interval: [48, 56],
    driftMin: 4,
    perfectWindow: 4,
    goodWindow: 10,
    minGap: 24,
    barWeights: { breath: 6, sigh: 2, snore: 1, drift: 1 },
    stirPerMiss: 0.08,
    stirPerStray: 0.03,
  },
  normal: {
    timeLimitSteps: 40 * SECONDS,
    leadInSteps: 90,
    chartSteps: 38 * SECONDS,
    interval: [38, 52],
    driftMin: 6,
    perfectWindow: 3,
    goodWindow: 7,
    minGap: 18,
    barWeights: { breath: 3, sigh: 2, snore: 2, drift: 2 },
    stirPerMiss: 0.15,
    stirPerStray: 0.05,
  },
  // Challenge is harder by its narrower window, faster and wider tempo range and busier bars; its
  // stir per miss stays at Normal's, because with more there a reasonable player would hardly ever
  // clear it (DECISIONS #50).
  challenge: {
    timeLimitSteps: 40 * SECONDS,
    leadInSteps: 90,
    chartSteps: 38 * SECONDS,
    interval: [30, 48],
    driftMin: 8,
    perfectWindow: 2,
    goodWindow: 6,
    minGap: 14,
    barWeights: { breath: 2, sigh: 2, snore: 3, drift: 3 },
    stirPerMiss: 0.15,
    stirPerStray: 0.04,
  },
};
