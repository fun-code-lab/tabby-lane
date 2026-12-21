// The climbing minigames: a driving, urgent tune in E minor with a pulsing bass that climbs a step
// at a time, little rising runs on the lead and a steady tick, so that the beat is easy to feel.
// `game-audio.ts` plays it faster as the water gets close. Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

const BEAT = track('tap', '-21 . 3 . -21 . 3 3 -21 . 3 . -21 . 3 3');

export const climb: Song = {
  tempo: 120,
  instruments: {
    bass: { volume: 0.5, attack: 0.005, release: 0.06, shape: 1 },
    pluck: {
      volume: 0.24,
      attack: 0.003,
      release: 0.07,
      shape: 1,
      sustainVolume: 0.4,
      decay: 0.03,
    },
    lead: { volume: 0.18, attack: 0.02, release: 0.09 },
    tap: { volume: 0.1, release: 0.03, shape: 4, filter: -1800 },
  },
  patterns: {
    pulse: [
      ...BEAT,
      ...track('bass', '-17 . -17 . -17 . -5 . -15 . -15 . -3 . -15 .'),
      ...track('pluck', '. . -5 . . . -2 . . . -3 . . . 0 .'),
      ...track('lead', '7 . 10 . 14 - . . 12 . 10 . 7 - . .'),
    ],
    step: [
      ...BEAT,
      ...track('bass', '-14 . -14 . -14 . -2 . -17 . -17 . -5 . -17 .'),
      ...track('pluck', '. . 0 . . . 4 . . . -5 . . . -2 .'),
      ...track('lead', '10 . 14 . 17 - . . 15 . 14 . 12 - - .'),
    ],
  },
  order: ['pulse', 'pulse', 'step', 'pulse'],
};
