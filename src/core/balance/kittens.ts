// Every number of Kitten Daycare (FR-12) that is not courtyard geometry. Speeds in px/step, times
// in steps of 1/60 s. Geometry (the basket, the hazards, the spots kittens like) lives in
// `minigames/kittens/world.ts`.
import type { DifficultyTable } from './difficulty';

/** The hazards of FR-12: the courtyard edge, a puddle and the street gate. */
export type HazardId = 'edge' | 'puddle' | 'gate';
export const HAZARD_IDS: readonly HazardId[] = ['edge', 'puddle', 'gate'];

/** A range of steps; each value is rolled from the attempt's seed. */
export type StepRange = readonly [min: number, max: number];

export interface KittensBalance {
  readonly timeLimitSteps: number;
  /** Kittens in the courtyard (FR-12: three, four on Challenge). */
  readonly kittens: number;
  /** Kittens that may be lost; one more is a fail (FR-12: Relaxed 2, Normal 1, Challenge 0). */
  readonly lostAllowed: number;
  /** Walking speed of a kitten. */
  readonly kittenSpeed: number;
  /**
   * How much a kitten likes a hazard: when it picks where to go next, each hazard weighs this much
   * and each harmless spot weighs 1.
   */
  readonly curiosity: number;
  /** How long a kitten sniffs at a harmless spot before it picks the next one. */
  readonly sniff: StepRange;
  /** How long a kitten stays in the basket before it climbs out again. */
  readonly basket: StepRange;
  /** Every kitten starts in the basket and climbs out after this long (one by one). */
  readonly firstOut: StepRange;
  /** The hazards in the courtyard on this level ("number of hazards"). */
  readonly hazards: readonly HazardId[];
}

/** Mastery (FR-12): no kitten lost and at least this many rescues. */
export const MASTERY_RESCUES = 8;
/**
 * The cat picks up a kitten whose box overlaps the cat's hitbox widened by this much on each
 * side (it reaches out with its mouth).
 */
export const PICK_REACH = 6;
/** The cat drops a kitten in the basket when its hitbox overlaps the basket widened by this much. */
export const DROP_REACH = 4;
/**
 * A kitten leaps out of the basket and lands this far (rolled) to its left or right: out of reach
 * of a cat waiting by the basket.
 */
export const HOP_OUT_PX: StepRange = [40, 64];

/**
 * A lost kitten runs off to a neighbour, who brings it back to the basket after this long: the
 * courtyard never empties, so one loss does not make the rest easier.
 */
export const LOST_AWAY_STEPS = 300;

const SECONDS = 60;

export const KITTENS_BALANCE: DifficultyTable<KittensBalance> = {
  relaxed: {
    timeLimitSteps: 45 * SECONDS,
    kittens: 3,
    lostAllowed: 2,
    kittenSpeed: 0.35,
    curiosity: 1,
    sniff: [90, 240],
    basket: [540, 780],
    firstOut: [30, 360],
    hazards: ['edge', 'gate'],
  },
  normal: {
    timeLimitSteps: 45 * SECONDS,
    kittens: 3,
    lostAllowed: 1,
    kittenSpeed: 0.56,
    curiosity: 3,
    sniff: [60, 180],
    basket: [240, 360],
    firstOut: [20, 300],
    hazards: ['edge', 'puddle', 'gate'],
  },
  // A fourth kitten and no loss allowed make Challenge the hardest level; its kittens are a little
  // slower and stay longer in the basket than on Normal, so that every seed can still be cleared
  // (FR-7: a perfect bot clears every seed). DECISIONS #48.
  challenge: {
    timeLimitSteps: 45 * SECONDS,
    kittens: 4,
    lostAllowed: 0,
    kittenSpeed: 0.5,
    curiosity: 3,
    sniff: [45, 150],
    basket: [330, 450],
    firstOut: [10, 240],
    hazards: ['edge', 'puddle', 'gate'],
  },
};
