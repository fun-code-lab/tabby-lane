// The Travelling Box (`box-trip`, FR-10): stealth by sight in the building lobby.
import { BOX_TRIP_BALANCE } from '../../balance/box-trip';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { BoxTripState } from './step';
import { boxTripProgress, boxTripResult, boxTripTension, createBoxTrip, stepBoxTrip } from './step';

export const boxTrip: MinigameDef<BoxTripState> = {
  id: 'box-trip',
  verb: 'sneak',
  balance: BOX_TRIP_BALANCE,
  survival: false,
  create: createBoxTrip,
  step: stepBoxTrip,
  status: (s) => (s.phase === 'cleared' ? 'cleared' : 'running'),
  result: boxTripResult,
  progress: boxTripProgress,
  tension: boxTripTension,
  hash: (s) => hashData(s),
};

export * from './step';
export * from './watchers';
export * from './world';
