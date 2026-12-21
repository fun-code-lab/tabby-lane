// Quiet, Please (`library`, FR-16): stealth by noise, over the bookcases to the warm radiator.
import { LIBRARY_BALANCE } from '../../balance/library';
import type { MinigameDef } from '../../framework/minigame';
import { hashData } from '../../math/hash';
import type { LibraryState } from './step';
import {
  catCentreX,
  createLibrary,
  libraryProgress,
  libraryResult,
  libraryTension,
  stepLibrary,
} from './step';

export const library: MinigameDef<LibraryState> = {
  id: 'library',
  verb: 'hush',
  balance: LIBRARY_BALANCE,
  survival: false,
  create: createLibrary,
  step: stepLibrary,
  status: (s) => (s.phase === 'cleared' ? 'cleared' : 'running'),
  result: libraryResult,
  progress: libraryProgress,
  tension: libraryTension,
  focusX: catCentreX,
  hash: (s) => hashData(s),
};

export * from './step';
export * from './world';
