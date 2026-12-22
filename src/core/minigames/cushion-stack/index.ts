// Cushion Tower (`cushion-stack`, FR-18): push and stack cushions, a basket and a stool to climb to
// the treat on the high shelf before the owner comes home.
import { CUSHION_STACK_BALANCE } from '../../balance/cushion-stack';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { CushionStackState } from './step';
import {
  createCushionStack,
  cushionStackProgress,
  cushionStackResult,
  stepCushionStack,
} from './step';

export const cushionStack: MinigameDef<CushionStackState> = {
  id: 'cushion-stack',
  verb: 'stack',
  balance: CUSHION_STACK_BALANCE,
  survival: false,
  create: createCushionStack,
  step: stepCushionStack,
  status: (s) => (s.phase === 'cleared' ? 'cleared' : 'running'),
  result: cushionStackResult,
  progress: cushionStackProgress,
  hash: (s) => hashData(s),
};

export * from './ball';
export * from './layouts';
export * from './step';
