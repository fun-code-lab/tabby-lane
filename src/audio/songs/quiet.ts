// Quiet, Please: a very soft tune in C major at a slow pace, music-box notes over a held pad and
// the tick of a library clock. Every instrument is far quieter than the other minigames' songs,
// so that the sounds of the cat's landings are what the player listens for. Pitches are semitones
// from A4.
import { track, type Song } from '../sequencer';

const TICK = track('tick', '. . . . 2 . . . . . . . -2 . . .');

export const quiet: Song = {
  tempo: 66,
  instruments: {
    pad: { volume: 0.1, attack: 0.3, release: 0.5, shape: 0 },
    chime: {
      volume: 0.1,
      attack: 0.004,
      release: 0.35,
      shape: 0,
      sustainVolume: 0.3,
      decay: 0.1,
    },
    tick: { volume: 0.03, release: 0.015, shape: 4, filter: 3000 },
  },
  patterns: {
    // C, then G, with a few notes dropped in the gaps.
    page: [
      ...TICK,
      ...track('pad', '-21 - - - - - - - -14 - - - - - - -'),
      ...track('chime', '. . 3 . . . 7 . . . 10 . . . . .'),
    ],
    turn: [
      ...TICK,
      ...track('pad', '-19 - - - - - - - -17 - - - - - - -'),
      ...track('chime', '. . 5 . . 3 . . 7 . . . . . . .'),
    ],
    sleep: [
      ...TICK,
      ...track('pad', '-21 - - - - - - - - - - - - - - -'),
      ...track('chime', '. . . . 10 . . . 7 . . . 3 . . .'),
    ],
  },
  order: ['page', 'turn', 'page', 'sleep'],
};
