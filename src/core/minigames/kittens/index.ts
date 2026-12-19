// Kitten Daycare (`kittens`, FR-12): herd wandering kittens into the basket until the time is up.
import { KITTENS_BALANCE } from '../../balance/kittens';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { KittensState } from './step';
import { createKittens, kittensResult, stepKittens } from './step';

export const kittens: MinigameDef<KittensState> = {
  id: 'kittens',
  verb: 'herd',
  balance: KITTENS_BALANCE,
  survival: true,
  create: createKittens,
  step: stepKittens,
  status: (s) => (s.phase === 'failed' ? 'failed' : 'running'),
  result: kittensResult,
  hash: (s) => hashData(s),
};

export * from './kittens';
export * from './step';
export * from './world';
