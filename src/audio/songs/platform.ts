// The jumping minigames: a quick, bouncy tune in G major with a hopping bass and short plucked
// notes. Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

const BEAT = track('tap', '-21 . 3 . -21 . 3 . -21 . 3 . -21 . 3 3');

export const platform: Song = {
  tempo: 128,
  instruments: {
    bass: { volume: 0.5, attack: 0.005, release: 0.05, shape: 1 },
    pluck: {
      volume: 0.25,
      attack: 0.003,
      release: 0.07,
      shape: 1,
      sustainVolume: 0.4,
      decay: 0.03,
    },
    lead: { volume: 0.2, attack: 0.02, release: 0.08 },
    tap: { volume: 0.11, release: 0.03, shape: 4, filter: -1800 },
  },
  patterns: {
    hop: [
      ...BEAT,
      ...track('bass', '-26 . -14 . -26 . -14 . -21 . -9 . -21 . -9 .'),
      ...track('pluck', '. . -2 . . . 2 . . . 3 . . . 0 .'),
      ...track('lead', '10 . 14 . 17 - . . 15 . 12 . 8 - . .'),
    ],
    skip: [
      ...BEAT,
      ...track('bass', '-19 . -7 . -19 . -7 . -24 . -12 . -24 . -12 .'),
      ...track('pluck', '. . 5 . . . 9 . . . 0 . . . 4 .'),
      ...track('lead', '17 . 15 . 14 . 12 . 10 - - - . . . .'),
    ],
  },
  order: ['hop', 'hop', 'skip', 'hop'],
};
