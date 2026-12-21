// The street at night (P4.S1): a slow, quiet walk in A minor under the lamps. Pitches are
// semitones from A4. Slower than the evening tune, with a soft lead and a brush-like beat.
import { track, type Song } from '../sequencer';

const BEAT = track('tap', '-21 . . . . . . . -21 . . . . . 3 .');

export const streetNight: Song = {
  tempo: 66,
  instruments: {
    bass: { volume: 0.5, attack: 0.02, release: 0.14, shape: 1 },
    pluck: { volume: 0.26, attack: 0.005, release: 0.2, shape: 1, sustainVolume: 0.4, decay: 0.08 },
    lead: { volume: 0.18, attack: 0.12, release: 0.3 },
    tap: { volume: 0.07, release: 0.05, shape: 4, filter: -2000 },
  },
  patterns: {
    am: [
      ...BEAT,
      ...track('bass', '-24 - - . . . -17 . -24 - - . . . -17 .'),
      ...track('pluck', '. . 0 . . . 3 . . . 7 . . . 3 .'),
      ...track('lead', '7 - - - - - 3 - 0 - - - - - . .'),
    ],
    f: [
      ...BEAT,
      ...track('bass', '-28 - - . . . -21 . -28 - - . . . -21 .'),
      ...track('pluck', '. . -4 . . . 0 . . . 3 . . . 0 .'),
      ...track('lead', '5 - - - - - 3 - 0 - - - - - . .'),
    ],
    dm: [
      ...BEAT,
      ...track('bass', '-31 - - . . . -24 . -31 - - . . . -24 .'),
      ...track('pluck', '. . -7 . . . -4 . . . 0 . . . -4 .'),
      ...track('lead', '2 - - - - - 0 - -4 - - - - - . .'),
    ],
    e: [
      ...BEAT,
      ...track('bass', '-29 - - . . . -22 . -29 - - . . . -22 .'),
      ...track('pluck', '. . -5 . . . -1 . . . 2 . . . -1 .'),
      ...track('lead', '4 - - - - - 2 - -1 - - - - - 0 .'),
    ],
  },
  order: ['am', 'f', 'dm', 'e'],
};
