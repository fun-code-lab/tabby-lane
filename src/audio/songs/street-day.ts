// The street by day: an easy stroll in C major. Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

const BEAT = track('tap', '-21 . . . 3 . . . -21 . . . 3 . . 3');

export const streetDay: Song = {
  tempo: 96,
  instruments: {
    bass: { volume: 0.55, attack: 0.01, release: 0.08, shape: 1 },
    pluck: { volume: 0.3, attack: 0.005, release: 0.12, shape: 1, sustainVolume: 0.5, decay: 0.05 },
    lead: { volume: 0.25, attack: 0.04, release: 0.12 },
    tap: { volume: 0.15, release: 0.04, shape: 4, filter: -1800 },
  },
  patterns: {
    c: [
      ...BEAT,
      ...track('bass', '-33 - . . -26 . . . -33 - . . -26 . . .'),
      ...track('pluck', '. . -9 . . . -5 . . . -9 . . . -2 .'),
      ...track('lead', '3 - - - 7 - 10 - 7 - - - . . . .'),
    ],
    f: [
      ...BEAT,
      ...track('bass', '-28 - . . -21 . . . -28 - . . -21 . . .'),
      ...track('pluck', '. . -4 . . . 0 . . . -4 . . . 3 .'),
      ...track('lead', '8 - - - 7 - 3 - 0 - - - . . . .'),
    ],
    g: [
      ...BEAT,
      ...track('bass', '-26 - . . -19 . . . -26 - . . -22 . . .'),
      ...track('pluck', '. . -2 . . . 2 . . . -2 . . . 5 .'),
      ...track('lead', '5 - - - 2 - 5 - 3 - - - - - . .'),
    ],
  },
  order: ['c', 'f', 'c', 'g'],
};
