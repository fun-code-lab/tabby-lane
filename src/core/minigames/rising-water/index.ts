// Rising Water (`rising-water`, FR-15): a timed climb up a drain shaft ahead of the rising water.
import { RISING_WATER_BALANCE } from '../../balance/rising-water';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { RisingWaterState } from './step';
import {
  createRisingWater,
  risingWaterProgress,
  risingWaterResult,
  risingWaterTension,
  stepRisingWater,
} from './step';

export const risingWater: MinigameDef<RisingWaterState> = {
  id: 'rising-water',
  verb: 'climb',
  balance: RISING_WATER_BALANCE,
  survival: false,
  create: createRisingWater,
  step: stepRisingWater,
  status: (s) => (s.phase === 'play' ? 'running' : s.phase),
  result: risingWaterResult,
  progress: risingWaterProgress,
  tension: risingWaterTension,
  hash: (s) => hashData(s),
};

export * from './step';
export * from './waves';
export * from './world';
