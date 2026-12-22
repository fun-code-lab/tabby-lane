// Movement modes of the cat (SPEC §6.4). Each mode is a set of numbers from `balance/cat.ts`.
import type { MoveTuning } from '../balance/cat';
import { CARRY_MOVE, CLIMB_MOVE, PLATFORM_MOVE, RIDE_MOVE, SNEAK_MOVE } from '../balance/cat';

export const CAT_MODES = ['platform', 'sneak', 'carry', 'climb', 'ride'] as const;
export type CatMode = (typeof CAT_MODES)[number];

/** Modes a minigame may choose for the standing cat (`sneak` is what crouching switches to). */
export type StandingMode = Exclude<CatMode, 'sneak'>;

const TUNING: Readonly<Record<CatMode, MoveTuning>> = {
  platform: PLATFORM_MOVE,
  sneak: SNEAK_MOVE,
  carry: CARRY_MOVE,
  climb: CLIMB_MOVE,
  ride: RIDE_MOVE,
};

export const modeTuning = (mode: CatMode): MoveTuning => TUNING[mode];

/**
 * The mode in use this step: crouching always sneaks, else the minigame's standing mode. A riding
 * cat that ducks stays in `ride` (it ducks into the vehicle, `stepRider`).
 */
export const activeMode = (base: StandingMode, crouched: boolean): CatMode =>
  crouched && base !== 'ride' ? 'sneak' : base;
