// The stealth minigames: a tiptoe in A minor, sparse, with a walking bass. It slows when a
// watcher's meter passes half (`game-audio.ts`). Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

const HUSH = track('brush', '. . . . 3 . . . . . . . 3 . . 3');

export const stealth: Song = {
  tempo: 104,
  instruments: {
    bass: { volume: 0.55, attack: 0.01, release: 0.06, shape: 1 },
    pluck: {
      volume: 0.28,
      attack: 0.003,
      release: 0.09,
      shape: 1,
      sustainVolume: 0.4,
      decay: 0.03,
    },
    lead: { volume: 0.2, attack: 0.08, release: 0.2 },
    brush: { volume: 0.12, release: 0.05, shape: 4, filter: 2000 },
  },
  patterns: {
    creep: [
      ...HUSH,
      ...track('bass', '-24 . . . -21 . . . -19 . . . -18 . . .'),
      ...track('pluck', '. . 0 . . . . . . . 3 . . . . .'),
    ],
    peek: [
      ...HUSH,
      ...track('bass', '-17 . . . -18 . . . -19 . . . -21 . . .'),
      ...track('pluck', '. . 7 . . . 6 . . . 7 . . . . .'),
      ...track('lead', '. . . . . . . . 0 - - - -1 - - -'),
    ],
  },
  order: ['creep', 'creep', 'creep', 'peek'],
};
