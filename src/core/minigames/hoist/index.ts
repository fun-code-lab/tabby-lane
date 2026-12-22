// The Hoist (`hoist`, FR-21): a timed climb up a scaffold, riding the builders' hoist.
import { HOIST_BALANCE } from '../../balance/hoist';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { HoistState } from './step';
import { createHoist, hoistProgress, hoistResult, stepHoist } from './step';

export const hoist: MinigameDef<HoistState> = {
  id: 'hoist',
  verb: 'ride',
  balance: HOIST_BALANCE,
  survival: false,
  create: createHoist,
  step: stepHoist,
  status: (s) => (s.phase === 'play' ? 'running' : 'cleared'),
  result: hoistResult,
  progress: hoistProgress,
  hash: (s) => hashData(s),
};

export * from './cage';
export * from './hazards';
export * from './step';
export * from './world';
