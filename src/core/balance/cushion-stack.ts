// Every number of Cushion Tower (FR-18) that is not living-room geometry. Speeds in px/step, times
// in steps of 1/60 s. The three hand-made rooms, their furniture, bodies and par pushes live in
// `minigames/cushion-stack/layouts.ts`; each level names the room it plays.
import type { FallTuning } from '../physics/push';
import type { DifficultyTable } from './difficulty';

/** The rooms of `layouts.ts`, one per level (FR-18: "one hand-made layout per difficulty"). */
export type CushionLayoutId = 'reading-corner' | 'living-room' | 'big-sofa';

export interface CushionStackBalance {
  /** Time until the owner is back (FR-18: "before the owner returns"). */
  readonly timeLimitSteps: number;
  /** The room of this level. */
  readonly layout: CushionLayoutId;
}

/** What can be pushed and stacked (FR-18: cushions, a basket and a stool). */
export type BodyKind = 'cushion' | 'basket' | 'stool';

/**
 * Speed of one push of each kind, so the cat that pushes goes as slow: the stool is heavy and slow
 * (FR-18), the basket is in between and a cushion is light. Each speed divides the 16 px cell into
 * whole steps' worth of exact binary fractions, so a push ends exactly on the grid.
 */
export const PUSH_SPEED: Readonly<Record<BodyKind, number>> = {
  cushion: 1.25,
  basket: 1,
  stool: 0.5,
};

/** How pushed bodies fall off a ledge (the cat's own gravity and fastest fall). */
export const BODY_FALL: FallTuning = { gravity: 0.4, maxFall: 6 };

/** The ball (FR-18: "a ball rolls and cannot be stacked"). */
export interface BallTuning {
  /** Speed a kick from the cat gives it. */
  readonly kickSpeed: number;
  /** Speed a body pushed into it gives it. */
  readonly bumpSpeed: number;
  /** Speed lost per step while it rolls on something. */
  readonly friction: number;
  /** Share of its speed kept when it bounces off a wall or a body. */
  readonly restitution: number;
  /** Below this speed it stops (or, on top of a body, rolls off). */
  readonly stopSpeed: number;
  /** Speed at which it rolls off the top of a body it came to rest on. */
  readonly rollOffSpeed: number;
  readonly gravity: number;
  readonly maxFall: number;
}

export const BALL: BallTuning = {
  kickSpeed: 3,
  bumpSpeed: 2,
  friction: 0.04,
  restitution: 0.6,
  stopSpeed: 0.15,
  rollOffSpeed: 0.6,
  gravity: 0.3,
  maxFall: 6,
};

/** The owner's footsteps are heard this many steps before the time runs out (a telegraph)… */
export const OWNER_FOOTSTEPS_STEPS = 10 * 60;
/** …and the keys turn in the door this many steps before. */
export const OWNER_KEYS_STEPS = 3 * 60;

export const CUSHION_STACK_BALANCE: DifficultyTable<CushionStackBalance> = {
  relaxed: { timeLimitSteps: 90 * 60, layout: 'reading-corner' },
  normal: { timeLimitSteps: 60 * 60, layout: 'living-room' },
  challenge: { timeLimitSteps: 60 * 60, layout: 'big-sofa' },
};
