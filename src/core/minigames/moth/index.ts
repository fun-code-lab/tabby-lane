// Moth and Lamp (`moth`, FR-19): catch moths fluttering round a street lamp at night by jumping
// into them from the furniture; falling leaves are decoys.
import { MOTH_BALANCE } from '../../balance/moth';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { MothState } from './step';
import { createMothGame, mothProgress, mothResult, stepMoth } from './step';

export const moth: MinigameDef<MothState> = {
  id: 'moth',
  verb: 'chase',
  balance: MOTH_BALANCE,
  survival: false,
  create: createMothGame,
  step: stepMoth,
  status: (s) => (s.phase === 'cleared' ? 'cleared' : 'running'),
  result: mothResult,
  progress: mothProgress,
  hash: (s) => hashData(s),
};

export * from './flight';
export * from './step';
export * from './world';
