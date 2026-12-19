// Plays a song through the output: each frame it schedules the notes of the next fraction of a
// second on the audio clock, so frame jitter is not heard.
import type { AudioOutput } from './output';
import { zz } from './params';
import { createSequencer, noteSpec, stepSeconds, type Sequencer, type Song } from './sequencer';

/** How far ahead notes are scheduled, in seconds. */
export const LOOKAHEAD = 0.15;

export interface MusicPlayer {
  /** The song playing, or `null`. */
  readonly song: Song | null;
  /** Call every frame with what should sound now; a new song starts from its beginning. */
  update(song: Song | null, tempoScale?: number): void;
}

export function createMusicPlayer(output: AudioOutput): MusicPlayer {
  let current: Song | null = null;
  let sequencer: Sequencer | null = null;
  let next = 0;

  return {
    get song() {
      return current;
    },
    update(song, tempoScale = 1) {
      if (song !== current) {
        output.stopMusic();
        current = song;
        sequencer = null;
      }
      if (current === null || !output.running) return;
      const now = output.now();
      // A new song, or a stall longer than the lookahead: go on from now, not in a burst.
      if (sequencer === null) {
        sequencer = createSequencer(current);
        next = now;
      } else if (next < now) {
        next = now;
      }
      while (next < now + LOOKAHEAD) {
        for (const note of sequencer.tick()) {
          output.play(zz(noteSpec(current, note)), 'music', next);
        }
        next += stepSeconds(current, tempoScale);
      }
    },
  };
}
