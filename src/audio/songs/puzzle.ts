// The aiming minigames: an unhurried, curious tune in D minor with a tiptoeing bass, short
// plucked notes and rests to think in. Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

const BEAT = track('tap', '-21 . . . 3 . . . -21 . . 3 3 . . .');

export const puzzle: Song = {
  tempo: 92,
  instruments: {
    bass: { volume: 0.42, attack: 0.008, release: 0.09, shape: 1 },
    pluck: {
      volume: 0.22,
      attack: 0.003,
      release: 0.08,
      shape: 1,
      sustainVolume: 0.35,
      decay: 0.03,
    },
    lead: { volume: 0.16, attack: 0.04, release: 0.14 },
    tap: { volume: 0.07, release: 0.03, shape: 4, filter: -1800 },
  },
  patterns: {
    ponder: [
      ...BEAT,
      ...track('bass', '-31 . . . -24 . . . -28 . . . -26 . . .'),
      ...track('pluck', '. . -4 . . . 0 . . . -7 . . . -2 .'),
      ...track('lead', '5 - . 8 . . 12 - . . . . 10 - 8 .'),
    ],
    idea: [
      ...BEAT,
      ...track('bass', '-26 . . . -19 . . . -24 . . . -24 . . .'),
      ...track('pluck', '. . 1 . . . 5 . . . -5 . . . -1 .'),
      ...track('lead', '13 - . 12 . . 8 - . . 7 - 8 - - .'),
    ],
  },
  order: ['ponder', 'ponder', 'idea', 'ponder'],
};
