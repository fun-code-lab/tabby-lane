// Every number of Quiet, Please (FR-16) that is not library geometry. Noise as fractions of a full
// hush meter, times in steps of 1/60 s. Geometry (shelves, tables, piles, where paper may lie)
// lives in `minigames/library/world.ts`; the fall-height factor and the footstep factor are shared
// with every noise minigame (`balance/stealth.ts`).
import type { DifficultyTable } from './difficulty';

/** What the cat can land on in the library (FR-16: wood, carpet, paper stack, wobbly book pile). */
export type LibrarySurface = 'carpet' | 'wood' | 'metal' | 'paper' | 'pile';
export const LIBRARY_SURFACES: readonly LibrarySurface[] = [
  'carpet',
  'wood',
  'metal',
  'paper',
  'pile',
];

export interface LibraryBalance {
  readonly timeLimitSteps: number;
  /** Noise of a landing on each surface before the fall-height factor ("noise per surface"). */
  readonly noise: Readonly<Record<LibrarySurface, number>>;
  /** Hush drained per step ("drain rate"). */
  readonly drain: number;
  /** How many of the paper slots get a paper stack, rolled from the seed ("noisy surfaces"). */
  readonly paperStacks: number;
  /** How many of the book piles (in `PILES` order) wobble; the others are steady stacks (wood). */
  readonly wobblyPiles: number;
}

/**
 * Steps of the librarian's "shh!" (FR-5: a comic reaction of at most 1 s): the cat freezes, then
 * is put back at the last checkpoint with the hush meter empty.
 */
export const SHUSH_STEPS = 50;
/** Mastery (FR-16): the hush meter never above half. */
export const MASTERY_HUSH = 0.5;

export const LIBRARY_BALANCE: DifficultyTable<LibraryBalance> = {
  relaxed: {
    timeLimitSteps: 60 * 60,
    noise: { carpet: 0.05, wood: 0.15, metal: 0.18, paper: 0.3, pile: 0.4 },
    drain: 0.0024,
    paperStacks: 2,
    wobblyPiles: 0,
  },
  normal: {
    timeLimitSteps: 60 * 60,
    noise: { carpet: 0.15, wood: 0.45, metal: 0.54, paper: 0.96, pile: 1.26 },
    drain: 0.0018,
    paperStacks: 4,
    wobblyPiles: 1,
  },
  challenge: {
    timeLimitSteps: 60 * 60,
    noise: { carpet: 0.16, wood: 0.49, metal: 0.58, paper: 1.04, pile: 1.3 },
    drain: 0.0017,
    paperStacks: 6,
    wobblyPiles: 2,
  },
};
