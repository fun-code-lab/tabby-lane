// Vet Escape, the last challenge: a hurried, anxious tune in E minor that mixes what the cat has
// learned on the way (a creeping bass from the stealth songs, a hopping pluck from the jumping
// ones and a rattling gallop from the trolley) and ends each round on a rising run. It slows when
// a watcher's meter passes half (`game-audio.ts`). Pitches are semitones from A4.
import { track, type Song } from '../sequencer';

const BEAT = track('tick', '-21 . 3 . -21 . 3 3 -21 . 3 . -21 3 3 3');

export const finale: Song = {
  tempo: 140,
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
    lead: { volume: 0.18, attack: 0.015, release: 0.09 },
    tick: { volume: 0.09, release: 0.03, shape: 4, filter: -1700 },
  },
  patterns: {
    // E minor: the bass creeps, the pluck tiptoes over it.
    creep: [
      ...BEAT,
      ...track('bass', '-17 . . -17 -17 . . . -14 . . -14 -14 . . .'),
      ...track('pluck', '. . -5 . . -2 . . . . -5 . . 0 . .'),
      ...track('lead', '. . . . 7 - . . . . . . 5 - . .'),
    ],
    // C major and B: a hop from shelf to shelf.
    hop: [
      ...BEAT,
      ...track('bass', '-21 . -9 . -21 . -9 . -22 . -10 . -22 . -10 .'),
      ...track('pluck', '. . 3 . . . 7 . . . 2 . . . 6 .'),
      ...track('lead', '10 . 14 . 12 - . . 11 . 14 . 11 - . .'),
    ],
    // The gallop: the trolley down the corridor.
    dash: [
      ...BEAT,
      ...track('bass', '-17 . -17 -17 -10 . -17 . -14 . -14 -14 -7 . -14 .'),
      ...track('pluck', '-5 -2 2 -2 -5 -2 2 5 -7 -3 0 -3 -7 -3 0 4'),
      ...track('lead', '14 - 12 - 10 - 7 - 9 - 11 - 14 - - .'),
    ],
    // A run up to the door.
    run: [
      ...BEAT,
      ...track('bass', '-17 . -17 . -14 . -14 . -10 . -10 . -5 . -5 .'),
      ...track('pluck', '-5 -3 -1 2 4 7 9 12 14 16 19 21 23 24 26 28'),
      ...track('lead', '. . . . . . . . 19 - - - 24 - - -'),
    ],
  },
  order: ['creep', 'creep', 'hop', 'hop', 'dash', 'dash', 'run'],
};
