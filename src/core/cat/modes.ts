// Movement modes of the cat (SPEC §6.4). Each mode is a set of numbers from `balance/cat.ts`.
// `ride` is added by the minigame that needs it.
import type { MoveTuning } from '../balance/cat';
import { CARRY_MOVE, CLIMB_MOVE, PLATFORM_MOVE, SNEAK_MOVE } from '../balance/cat';

export const CAT_MODES = ['platform', 'sneak', 'carry', 'climb'] as const;
export type CatMode = (typeof CAT_MODES)[number];

/** Modes a minigame may choose for the standing cat (`sneak` is what crouching switches to). */
export type StandingMode = Exclude<CatMode, 'sneak'>;

const TUNING: Readonly<Record<CatMode, MoveTuning>> = {
  platform: PLATFORM_MOVE,
  sneak: SNEAK_MOVE,
  carry: CARRY_MOVE,
  climb: CLIMB_MOVE,
};

export const modeTuning = (mode: CatMode): MoveTuning => TUNING[mode];

/** The mode in use this step: crouching always sneaks, else the minigame's standing mode. */
export const activeMode = (base: StandingMode, crouched: boolean): CatMode =>
  crouched ? 'sneak' : base;
