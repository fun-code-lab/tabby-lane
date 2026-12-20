// Bottle-Cap Golf (`cap-golf`, FR-14): swat a bottle cap along the hallway floor into the gap
// under the furniture, three holes in a row, within par plus the level's allowance.
import { CAP_GOLF_BALANCE } from '../../balance/cap-golf';
import type { MinigameDef } from '../../framework/minigame';
import type { CapGolfState } from './step';
import { capGolfProgress, capGolfResult, createCapGolf, hashCapGolf, stepCapGolf } from './step';

export const capGolf: MinigameDef<CapGolfState> = {
  id: 'cap-golf',
  verb: 'aim',
  balance: CAP_GOLF_BALANCE,
  survival: false,
  create: createCapGolf,
  step: stepCapGolf,
  status: (s) => (s.phase === 'cleared' ? 'cleared' : s.phase === 'failed' ? 'failed' : 'running'),
  result: capGolfResult,
  progress: capGolfProgress,
  hash: hashCapGolf,
};

export * from './cap';
export * from './dog';
export * from './step';
export * from './world';
