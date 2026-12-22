// Moth and Lamp: a quick, light chase in A minor at night, a skipping bass under a fluttering
// arpeggio that never quite settles, like the moths round the lamp. Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

const BEAT = track('tap', '-21 . 3 . -21 . 3 3 -21 . 3 . -21 3 3 .');

export const nightChase: Song = {
  tempo: 138,
  instruments: {
    bass: { volume: 0.4, attack: 0.006, release: 0.07, shape: 1 },
    flit: {
      volume: 0.2,
      attack: 0.003,
      release: 0.06,
      shape: 0,
      sustainVolume: 0.35,
      decay: 0.025,
    },
    lead: { volume: 0.15, attack: 0.03, release: 0.1 },
    tap: { volume: 0.07, release: 0.03, shape: 4, filter: -1800 },
  },
  patterns: {
    // A minor, then a lift to C: the arpeggio climbs and flutters back down.
    circle: [
      ...BEAT,
      ...track('bass', '-24 . . -24 . . -12 . -24 . . -24 . . -12 .'),
      ...track('flit', '0 3 7 12 7 3 0 3 7 12 15 12 7 3 7 12'),
      ...track('lead', '. . . . 19 - . . 17 - . . 15 - . .'),
    ],
    swoop: [
      ...BEAT,
      ...track('bass', '-21 . . -21 . . -9 . -21 . . -21 . . -9 .'),
      ...track('flit', '3 7 10 15 10 7 3 7 10 15 19 15 10 7 10 15'),
      ...track('lead', '22 - . . 19 - . . 15 - 17 - 19 - - .'),
    ],
    dive: [
      ...BEAT,
      ...track('bass', '-26 . . -26 . . -14 . -24 . . -24 . . -12 .'),
      ...track('flit', '-2 2 5 10 5 2 -2 2 0 3 7 12 7 3 0 3'),
      ...track('lead', '. . 14 - . . 12 - . . 10 - 7 - . .'),
    ],
  },
  order: ['circle', 'circle', 'swoop', 'dive'],
};
