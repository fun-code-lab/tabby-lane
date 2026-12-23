// The ending: a slow, warm waltz-like tune in C major for the sunset in the alley, a soft bass on
// the root and fifth, a music-box pluck rocking over it and a lead that sings the way home.
// Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

export const ending: Song = {
  tempo: 76,
  instruments: {
    bass: { volume: 0.4, attack: 0.02, release: 0.2, shape: 0 },
    box: {
      volume: 0.2,
      attack: 0.002,
      release: 0.35,
      shape: 0,
      sustainVolume: 0.3,
      decay: 0.1,
    },
    lead: { volume: 0.17, attack: 0.06, release: 0.35 },
    tick: { volume: 0.04, release: 0.03, shape: 4, filter: -1500 },
  },
  patterns: {
    home: [
      ...track('tick', '3 . . . 3 . . . 3 . . . 3 . . .'),
      ...track('bass', '-21 . . . . . -14 . . . . . -17 . . .'),
      ...track('box', '. 3 7 10 . 7 3 7 . 3 7 10 . 7 3 7'),
      ...track('lead', '15 - - - 12 - - - 10 - - - 12 - - -'),
    ],
    wave: [
      ...track('tick', '3 . . . 3 . . . 3 . . . 3 . . .'),
      ...track('bass', '-19 . . . . . -12 . . . . . -21 . . .'),
      ...track('box', '. 2 5 9 . 5 2 5 . 3 7 10 . 7 3 7'),
      ...track('lead', '14 - - - 10 - - - 12 - 15 - 12 - - -'),
    ],
    rest: [
      ...track('tick', '3 . . . 3 . . . 3 . . . 3 . . .'),
      ...track('bass', '-21 . . . . . -14 . . . . . -21 . . .'),
      ...track('box', '. 3 7 10 . 7 3 7 . 3 7 10 15 - - -'),
      ...track('lead', '. . . . . . . . . . . . . . . .'),
    ],
  },
  order: ['home', 'wave', 'home', 'rest'],
};
