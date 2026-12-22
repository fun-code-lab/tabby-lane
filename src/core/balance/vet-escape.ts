// Every number of Vet Escape (FR-22) that is not room geometry. Speeds in px/step, times in steps
// of 1/60 s, detection rates in fractions of a full meter per step, lengths in px. Geometry (the
// waiting room, the storeroom's shelves, the corridor's obstacles) lives in
// `minigames/vet-escape/world.ts`; the trolley's push, brake, roll and hop are the cat's `ride`
// mode (`balance/cat.ts`).
import type { SpeedBand } from './cat';
import type { DifficultyTable } from './difficulty';
import type { ConeShape } from '../stealth/cone';
import type { DetectionTuning } from '../stealth/detection';

/** A range; each value is rolled from the attempt's seed. */
export type Range = readonly [min: number, max: number];

/** The waiting room's watchers that look one way, then the other (FR-22: stealth by sight). */
export interface LookerTuning {
  readonly cone: ConeShape;
  /** How long one look lasts, the turn telegraph included (rolled per look). */
  readonly look: Range;
}

/** The rabbit in its carrier looks one way only; it dozes off and wakes up again. */
export interface RabbitTuning {
  readonly cone: ConeShape;
  /** How long it stays awake, the telegraph of its next doze not included (rolled). */
  readonly awake: Range;
  /** How long it dozes, the telegraph of waking up included (rolled). */
  readonly dozing: Range;
}

/** Shelves of the storeroom that boxes can fall onto (`world.ts`, `SHELVES`). */
export type BoxShelfId = 'a' | 'b' | 'c' | 'd';

/** The kinds of segment the corridor is built from (`minigames/vet-escape/corridor.ts`). */
export const CORRIDOR_SEGMENT_KINDS = [
  'bucket',
  'sign',
  'lamp',
  'buckets',
  'lampSign',
  'signLamp',
] as const;
export type CorridorSegmentKind = (typeof CORRIDOR_SEGMENT_KINDS)[number];

export interface VetEscapeBalance {
  readonly timeLimitSteps: number;
  /** Mastery (FR-22): never caught and cleared within this many steps. */
  readonly masterySteps: number;

  // Section 1: the waiting room.
  readonly detection: DetectionTuning;
  readonly parrot: LookerTuning;
  readonly receptionist: LookerTuning;
  readonly rabbit: RabbitTuning;

  // Section 2: the storeroom.
  /** Shelves that boxes fall onto (the others stay quiet). */
  readonly boxShelves: readonly BoxShelfId[];
  /** Steps a box wobbles on the top shelf before it falls (the announcement). */
  readonly boxWarnSteps: number;
  /** Idle steps before a shelf's first box, and between two boxes (rolled per box). */
  readonly boxFirst: Range;
  readonly boxGap: Range;

  // Section 3: the corridor.
  readonly band: SpeedBand;
  /** The corridor's segments start within this many px of its run-in. */
  readonly courseLength: number;
  /** Empty floor between two segments (rolled). */
  readonly gap: Range;
  /** Between the two obstacles of one segment (edge to edge). */
  readonly comboSpacing: number;
  /** How often each kind of segment is picked (0: never on this level). */
  readonly weights: Readonly<Record<CorridorSegmentKind, number>>;
}

/** The comic reaction after a catch (FR-5: at most 1 s), before the section starts again. */
export const CAUGHT_STEPS = 50;
/** Steps between the start of a watcher's turn animation and the flip of its cone. */
export const TURN_TELEGRAPH_STEPS = 20;
/** The rabbit's ears go up this many steps before it wakes (its cone comes back after them). */
export const RABBIT_STIR_STEPS = 24;
/** A falling box gains this much speed per step (the cat's gravity). */
export const BOX_GRAVITY = 0.4;
/** Steps a box lies on its shelf after it lands (harmless) before it is gone. */
export const BOX_LIE_STEPS = 40;

const SECONDS = 60;

// Tuned with the bots (DECISIONS #72).
export const VET_ESCAPE_BALANCE: DifficultyTable<VetEscapeBalance> = {
  relaxed: {
    timeLimitSteps: 150 * SECONDS,
    masterySteps: 60 * SECONDS,
    detection: {
      bands: [
        { upTo: 60, fill: 1 / 45 },
        { upTo: 110, fill: 1 / 75 },
        { upTo: 200, fill: 1 / 110 },
      ],
      drain: 1 / 80,
    },
    parrot: { cone: { range: 96, nearHalf: 20, farHalf: 36 }, look: [150, 240] },
    receptionist: { cone: { range: 150, nearHalf: 26, farHalf: 48 }, look: [160, 260] },
    rabbit: {
      cone: { range: 80, nearHalf: 6, farHalf: 22 },
      awake: [120, 200],
      dozing: [200, 320],
    },
    boxShelves: ['b', 'd'],
    boxWarnSteps: 70,
    boxFirst: [60, 240],
    boxGap: [240, 400],
    band: { min: 2, cruise: 2.4, max: 2.8 },
    courseLength: 1800,
    gap: [220, 320],
    comboSpacing: 160,
    weights: { bucket: 3, sign: 3, lamp: 2, buckets: 0, lampSign: 0, signLamp: 0 },
  },
  normal: {
    timeLimitSteps: 120 * SECONDS,
    masterySteps: 55 * SECONDS,
    detection: {
      bands: [
        { upTo: 60, fill: 0.05 },
        { upTo: 120, fill: 0.03 },
        { upTo: 220, fill: 0.02 },
      ],
      drain: 0.006,
    },
    parrot: { cone: { range: 116, nearHalf: 23, farHalf: 41 }, look: [50, 110] },
    receptionist: { cone: { range: 200, nearHalf: 29, farHalf: 53 }, look: [55, 110] },
    rabbit: {
      cone: { range: 100, nearHalf: 6, farHalf: 25 },
      awake: [130, 230],
      dozing: [100, 180],
    },
    boxShelves: ['a', 'b', 'c', 'd'],
    boxWarnSteps: 50,
    boxFirst: [0, 200],
    boxGap: [100, 200],
    band: { min: 1.8, cruise: 2.4, max: 3.2 },
    courseLength: 2600,
    gap: [125, 195],
    comboSpacing: 136,
    weights: { bucket: 2, sign: 2, lamp: 2, buckets: 1, lampSign: 1, signLamp: 1 },
  },
  challenge: {
    timeLimitSteps: 120 * SECONDS,
    masterySteps: 50 * SECONDS,
    detection: {
      bands: [
        { upTo: 60, fill: 0.052 },
        { upTo: 120, fill: 0.032 },
        { upTo: 220, fill: 0.021 },
      ],
      drain: 0.006,
    },
    parrot: { cone: { range: 122, nearHalf: 24, farHalf: 42 }, look: [50, 105] },
    receptionist: { cone: { range: 210, nearHalf: 30, farHalf: 54 }, look: [55, 105] },
    rabbit: {
      cone: { range: 106, nearHalf: 6, farHalf: 26 },
      awake: [140, 240],
      dozing: [90, 160],
    },
    boxShelves: ['a', 'b', 'c', 'd'],
    boxWarnSteps: 40,
    boxFirst: [0, 160],
    boxGap: [90, 200],
    band: { min: 1.6, cruise: 2.4, max: 3.6 },
    courseLength: 2800,
    gap: [110, 170],
    comboSpacing: 120,
    weights: { bucket: 1.5, sign: 1.5, lamp: 1.5, buckets: 2, lampSign: 1.5, signLamp: 1.5 },
  },
};
