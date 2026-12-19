// Kitchen Chaos (`kitchen`, FR-11): a platform route through the kitchen, past announced hazards.
import { KITCHEN_BALANCE } from '../../balance/kitchen';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { KitchenState } from './step';
import { catCentreX, createKitchen, kitchenProgress, kitchenResult, stepKitchen } from './step';

export const kitchen: MinigameDef<KitchenState> = {
  id: 'kitchen',
  verb: 'jump',
  balance: KITCHEN_BALANCE,
  survival: false,
  create: createKitchen,
  step: stepKitchen,
  status: (s) => (s.phase === 'cleared' ? 'cleared' : 'running'),
  result: kitchenResult,
  progress: kitchenProgress,
  focusX: catCentreX,
  hash: (s) => hashData(s),
};

export * from './hazards';
export * from './step';
export * from './world';
