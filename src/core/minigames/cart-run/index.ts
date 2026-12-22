// Trolley Dash (`cart-run`, FR-20): ride a shopping trolley down the supermarket car park ramp to
// the gate, hopping cones and kerbs, ducking under barriers and braking for reversing cars.
import { CART_RUN_BALANCE } from '../../balance/cart-run';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { CartRunState } from './step';
import { cartRunProgress, cartRunResult, createCartRun, stepCartRun } from './step';

/** The course and the ramp follow from seed and difficulty, so they are left out of the hash. */
export const hashCartRun = (s: CartRunState): string =>
  hashData({ ...s, course: undefined, solids: undefined });

export const cartRun: MinigameDef<CartRunState> = {
  id: 'cart-run',
  verb: 'dash',
  balance: CART_RUN_BALANCE,
  survival: false,
  create: createCartRun,
  step: stepCartRun,
  status: (s) => (s.phase === 'cleared' ? 'cleared' : s.phase === 'tipped' ? 'failed' : 'running'),
  result: cartRunResult,
  progress: cartRunProgress,
  hash: hashCartRun,
  focusX: (s) => s.trolley.body.x + s.trolley.body.w / 2,
};

export * from './course';
export * from './step';
export * from './world';
