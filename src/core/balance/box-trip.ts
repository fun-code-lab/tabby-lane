// Every number of The Travelling Box (FR-10) that is not lobby geometry. Speeds in px/step, times
// in steps of 1/60 s, detection rates in fractions of a full meter per step. Geometry (where the
// desk, the spots and the lift stand) lives in `minigames/box-trip/world.ts` and matches the art.
import type { ConeShape } from '../stealth/cone';
import type { DetectionTuning } from '../stealth/detection';
import type { DifficultyTable } from './difficulty';

/** Steps between the start of a watcher's turn animation and the flip of its cone (PLAN P2.S7). */
export const TURN_TELEGRAPH_STEPS = 20;
/** A neighbour or courier picking up or putting down a basket or box. */
export const INTERACT_STEPS = 30;
/** The comic reaction after a catch (FR-5: at most 1 s), before the concierge comes. */
export const CAUGHT_STEPS = 40;
/**
 * The concierge hurries to a caught cat, then carries it back to the last checkpoint, slowly:
 * the walk back is the cost of a catch.
 */
export const FETCH_SPEED = 2;
export const CARRY_SPEED = 1;
/** Height of a watcher's eye (the apex of its cone) above the floor, in px. */
export const EYE_HEIGHT = 36;
/** Mastery (FR-10): never caught and cleared in at most 40 s. */
export const MASTERY_STEPS = 40 * 60;

/** Fixed (never carried) hiding spots; their number changes with the difficulty (FR-10). */
export type FixedSpotId = 'plant' | 'tallPlant' | 'pram';

/** A range of steps; each value is rolled from the attempt's seed. */
export type StepRange = readonly [min: number, max: number];

export interface ConciergeTuning {
  readonly speed: number;
  /** How long the concierge looks one way before turning (the "turn timer"). */
  readonly look: StepRange;
}

export interface WalkerTuning {
  readonly speed: number;
  /** When the walker first comes in. */
  readonly first: StepRange;
  /** Time out of the lobby between two crossings. */
  readonly pause: StepRange;
  /** Chance that a crossing moves its spot (basket or box) when it is in its place. */
  readonly moveChance: number;
}

export interface BoxTripBalance {
  readonly timeLimitSteps: number;
  readonly cone: ConeShape;
  readonly detection: DetectionTuning;
  readonly concierge: ConciergeTuning;
  readonly neighbour: WalkerTuning;
  readonly courier: WalkerTuning;
  readonly fixedSpots: readonly FixedSpotId[];
}

export const BOX_TRIP_BALANCE: DifficultyTable<BoxTripBalance> = {
  relaxed: {
    timeLimitSteps: 90 * 60,
    cone: { range: 120, nearHalf: 8, farHalf: 40 },
    detection: {
      bands: [
        { upTo: 60, fill: 1 / 45 },
        { upTo: 100, fill: 1 / 75 },
        { upTo: 120, fill: 1 / 110 },
      ],
      drain: 1 / 80,
    },
    concierge: { speed: 0.6, look: [160, 280] },
    neighbour: { speed: 0.8, first: [600, 1400], pause: [700, 1200], moveChance: 0.5 },
    courier: { speed: 1, first: [1000, 2000], pause: [800, 1400], moveChance: 0.5 },
    fixedSpots: ['plant', 'tallPlant', 'pram'],
  },
  normal: {
    timeLimitSteps: 60 * 60,
    cone: { range: 160, nearHalf: 22, farHalf: 48 },
    detection: {
      bands: [
        { upTo: 60, fill: 1 / 30 },
        { upTo: 110, fill: 1 / 50 },
        { upTo: 160, fill: 1 / 80 },
      ],
      drain: 1 / 110,
    },
    concierge: { speed: 0.75, look: [40, 90] },
    neighbour: { speed: 0.6, first: [0, 200], pause: [60, 200], moveChance: 0.5 },
    courier: { speed: 0.7, first: [100, 400], pause: [60, 200], moveChance: 0.5 },
    fixedSpots: ['plant', 'pram'],
  },
  challenge: {
    timeLimitSteps: 40 * 60,
    cone: { range: 180, nearHalf: 24, farHalf: 52 },
    detection: {
      bands: [
        { upTo: 60, fill: 0.06 },
        { upTo: 120, fill: 0.04 },
        { upTo: 180, fill: 0.025 },
      ],
      drain: 0.006,
    },
    concierge: { speed: 1.2, look: [20, 45] },
    neighbour: { speed: 0.6, first: [0, 200], pause: [60, 200], moveChance: 0.5 },
    courier: { speed: 0.7, first: [100, 400], pause: [60, 200], moveChance: 0.5 },
    fixedSpots: ['pram'],
  },
};
