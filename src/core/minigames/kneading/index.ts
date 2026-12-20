// Biscuit Making (`kneading`, FR-13): knead the sleeping owner's belly in time with their
// breathing, alternating paws, without waking them.
import { KNEADING_BALANCE } from '../../balance/kneading';
import type { MinigameDef } from '../../framework/minigame';
import type { KneadingState } from './step';
import {
  createKneading,
  hashKneading,
  kneadingProgress,
  kneadingResult,
  stepKneading,
} from './step';

export const kneading: MinigameDef<KneadingState> = {
  id: 'kneading',
  verb: 'rhythm',
  balance: KNEADING_BALANCE,
  survival: false,
  create: createKneading,
  step: stepKneading,
  status: (s) => (s.phase === 'play' ? 'running' : s.phase),
  result: kneadingResult,
  progress: kneadingProgress,
  tension: (s) => s.stir,
  hash: hashKneading,
};

export * from './chart';
export * from './step';
