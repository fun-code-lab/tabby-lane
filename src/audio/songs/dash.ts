// Trolley Dash: a fast, driving run in D minor, a galloping bass under a rattling pluck and a
// bright lead that keeps climbing, like wheels on a concrete ramp. Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

const BEAT = track('tick', '-21 3 . 3 -21 3 . 3 -21 3 . 3 -21 3 3 3');

export const dash: Song = {
  tempo: 164,
  instruments: {
    bass: { volume: 0.45, attack: 0.004, release: 0.05, shape: 1 },
    rattle: {
      volume: 0.17,
      attack: 0.002,
      release: 0.045,
      shape: 1,
      sustainVolume: 0.35,
      decay: 0.02,
    },
    lead: { volume: 0.17, attack: 0.012, release: 0.08 },
    tick: { volume: 0.08, release: 0.025, shape: 4, filter: -1600 },
  },
  patterns: {
    // D minor: a galloping root and fifth, the pluck running up the chord and back.
    roll: [
      ...BEAT,
      ...track('bass', '-19 . -19 -19 -12 . -19 . -19 . -19 -19 -12 . -17 .'),
      ...track('rattle', '-7 -4 0 -4 -7 -4 0 3 -7 -4 0 -4 -2 1 5 1'),
      ...track('lead', '. . 5 - 3 - 0 - . . 5 - 8 - 7 -'),
    ],
    swerve: [
      ...BEAT,
      ...track('bass', '-17 . -17 -17 -10 . -17 . -22 . -22 -22 -15 . -22 .'),
      ...track('rattle', '-5 -2 2 -2 -5 -2 2 5 -10 -7 -3 -7 -10 -7 -3 0'),
      ...track('lead', '9 - 7 - 5 - . . 3 - 5 - 7 - - .'),
    ],
    gate: [
      ...BEAT,
      ...track('bass', '-19 . -19 -19 -12 . -19 . -14 . -14 -14 -7 . -14 .'),
      ...track('rattle', '-7 -4 0 -4 -7 -4 0 3 -2 1 5 1 -2 1 5 8'),
      ...track('lead', '12 - 10 - 8 - 5 - 7 - 8 - 12 - - .'),
    ],
  },
  order: ['roll', 'roll', 'swerve', 'roll', 'gate'],
};
