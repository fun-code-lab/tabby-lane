// Every number of Kitchen Chaos (FR-11) that is not kitchen geometry. Speeds in px/step, times in
// steps of 1/60 s. Geometry (counters, shelves, where each hazard falls, swings or blows) lives in
// `minigames/kitchen/world.ts`.
import type { DifficultyTable } from './difficulty';

/** The four hazards of FR-11. */
export type HazardKind = 'pot' | 'pan' | 'steam' | 'broom';
export const HAZARD_KINDS: readonly HazardKind[] = ['pot', 'pan', 'steam', 'broom'];

/** A range of steps; each value is rolled from the attempt's seed. */
export type StepRange = readonly [min: number, max: number];

/**
 * The cycle of one kind of hazard: `idle` (a rolled `gap`) → `warn` (the telegraph: a pot's
 * shadow, a pan swinging in, a hob's glow and hiss, the cook's wind-up) → `active` (it can hit)
 * → `cooldown` (harmless: shards, the pan swinging out, the last wisps, the broom coming back).
 */
export interface HazardTuning {
  readonly warnSteps: number;
  readonly activeSteps: number;
  readonly cooldownSteps: number;
  /** Idle time between two cycles ("hazard frequency"). A pan swings steadily: min = max. */
  readonly gap: StepRange;
  /** Idle time before the first cycle. */
  readonly first: StepRange;
}

export interface KitchenBalance {
  readonly timeLimitSteps: number;
  readonly hazards: Readonly<Record<HazardKind, HazardTuning>>;
  /** How far the cook's broom sweeps along the floor, from the cook's feet ("broom reach"). */
  readonly broomReach: number;
}

/** A hit costs 2 s (FR-11). */
export const HIT_TIME_LOST_STEPS = 2 * 60;
/** Knock-back of a hit: the cat is thrown back the way it came (to the left) and up. */
export const KNOCK_SPEED_X = 2.4;
export const KNOCK_SPEED_Y = 3;
/** Steps the cat cannot be steered after a hit: the comic reaction (FR-5: at most 1 s). */
export const STUN_STEPS = 24;
/** Steps after a hit during which nothing can hit the cat again. */
export const INVULNERABLE_STEPS = 60;
/** Mastery (FR-11): no hits and cleared in at most 30 s. */
export const MASTERY_STEPS = 30 * 60;

export const KITCHEN_BALANCE: DifficultyTable<KitchenBalance> = {
  relaxed: {
    timeLimitSteps: 60 * 60,
    hazards: {
      pot: { warnSteps: 70, activeSteps: 12, cooldownSteps: 30, gap: [140, 320], first: [60, 320] },
      pan: { warnSteps: 36, activeSteps: 14, cooldownSteps: 30, gap: [70, 70], first: [0, 150] },
      steam: {
        warnSteps: 60,
        activeSteps: 36,
        cooldownSteps: 12,
        gap: [120, 260],
        first: [60, 260],
      },
      broom: {
        warnSteps: 46,
        activeSteps: 22,
        cooldownSteps: 20,
        gap: [140, 300],
        first: [60, 300],
      },
    },
    broomReach: 56,
  },
  // The warning times of FR-11: pot shadow 45, steam 40, broom wind-up 30 steps.
  normal: {
    timeLimitSteps: 45 * 60,
    hazards: {
      pot: { warnSteps: 45, activeSteps: 14, cooldownSteps: 30, gap: [15, 80], first: [0, 200] },
      pan: { warnSteps: 24, activeSteps: 18, cooldownSteps: 24, gap: [12, 12], first: [0, 104] },
      steam: { warnSteps: 40, activeSteps: 52, cooldownSteps: 12, gap: [15, 75], first: [0, 160] },
      broom: { warnSteps: 30, activeSteps: 24, cooldownSteps: 20, gap: [25, 95], first: [0, 180] },
    },
    broomReach: 72,
  },
  challenge: {
    timeLimitSteps: 36 * 60,
    hazards: {
      pot: { warnSteps: 34, activeSteps: 14, cooldownSteps: 24, gap: [15, 70], first: [0, 150] },
      pan: { warnSteps: 18, activeSteps: 18, cooldownSteps: 20, gap: [10, 10], first: [0, 84] },
      steam: { warnSteps: 30, activeSteps: 52, cooldownSteps: 10, gap: [15, 70], first: [0, 120] },
      broom: { warnSteps: 22, activeSteps: 26, cooldownSteps: 16, gap: [25, 90], first: [0, 140] },
    },
    broomReach: 92,
  },
};
