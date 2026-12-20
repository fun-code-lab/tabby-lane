// The herding minigames: an easy, skipping tune in F major, light on its feet, with a walking bass
// and little answering calls like a mother cat's. Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

const BEAT = track('tap', '-21 . . 3 -21 . 3 . -21 . . 3 -21 . 3 .');

export const herding: Song = {
  tempo: 108,
  instruments: {
    bass: { volume: 0.45, attack: 0.008, release: 0.08, shape: 1 },
    pluck: {
      volume: 0.22,
      attack: 0.004,
      release: 0.09,
      shape: 1,
      sustainVolume: 0.4,
      decay: 0.04,
    },
    lead: { volume: 0.18, attack: 0.03, release: 0.12 },
    tap: { volume: 0.08, release: 0.03, shape: 4, filter: -1800 },
  },
  patterns: {
    trot: [
      ...BEAT,
      ...track('bass', '-28 . . . -21 . . . -23 . . . -21 . . .'),
      ...track('pluck', '. . -4 . . . -1 . . . -4 . . . 0 .'),
      ...track('lead', '8 - . 8 12 - 8 . 10 - . 7 8 - - .'),
    ],
    call: [
      ...BEAT,
      ...track('bass', '-26 . . . -19 . . . -28 . . . -21 . . .'),
      ...track('pluck', '. . -2 . . . 1 . . . -4 . . . -1 .'),
      ...track('lead', '13 . 12 . 10 - - . . . 15 . 12 - - .'),
    ],
  },
  order: ['trot', 'trot', 'call', 'trot'],
};
