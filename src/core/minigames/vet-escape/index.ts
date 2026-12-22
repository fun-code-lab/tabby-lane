// Vet Escape (`vet-escape`, FR-22): the final challenge, every verb. Sneak through the waiting
// room, jump across the storeroom's shelves while boxes fall, then ride a trolley down the corridor
// to the front door. A failure restarts only the section it happened in.
import { VET_ESCAPE_BALANCE } from '../../balance/vet-escape';
import type { MinigameDef } from '../../framework/minigame';
import type { VetEscapeState } from './step';
import {
  createVetEscape,
  hashVetEscape,
  stepVetEscape,
  vetEscapeFocusX,
  vetEscapeProgress,
  vetEscapeResult,
  vetEscapeTension,
} from './step';

export const vetEscape: MinigameDef<VetEscapeState> = {
  id: 'vet-escape',
  verb: 'all',
  balance: VET_ESCAPE_BALANCE,
  survival: false,
  create: createVetEscape,
  step: stepVetEscape,
  // Only the time limit fails an attempt: a failure in a section restarts that section.
  status: (s) => (s.phase === 'cleared' ? 'cleared' : 'running'),
  result: vetEscapeResult,
  progress: vetEscapeProgress,
  tension: vetEscapeTension,
  hash: hashVetEscape,
  focusX: vetEscapeFocusX,
};

export * from './corridor';
export * from './step';
export * from './storeroom';
export * from './waiting';
export * from './world';
