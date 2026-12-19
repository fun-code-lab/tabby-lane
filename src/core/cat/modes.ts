// Movement modes of the cat (SPEC §6.4). Each mode is a set of numbers from `balance/cat.ts`.
// `climb` and `ride` are added by the minigames that need them.
import type { MoveTuning } from '../balance/cat';
import { CARRY_MOVE, PLATFORM_MOVE, SNEAK_MOVE } from '../balance/cat';

export const CAT_MODES = ['platform', 'sneak', 'carry'] as const;
export type CatMode = (typeof CAT_MODES)[number];

/** Modes a minigame may choose for the standing cat (`sneak` is what crouching switches to). */
export type StandingMode = Exclude<CatMode, 'sneak'>;

const TUNING: Readonly<Record<CatMode, MoveTuning>> = {
  platform: PLATFORM_MOVE,
  sneak: SNEAK_MOVE,
  carry: CARRY_MOVE,
};

export const modeTuning = (mode: CatMode): MoveTuning => TUNING[mode];

/** The mode in use this step: crouching always sneaks, else the minigame's standing mode. */
export const activeMode = (base: StandingMode, crouched: boolean): CatMode =>
  crouched ? 'sneak' : base;
