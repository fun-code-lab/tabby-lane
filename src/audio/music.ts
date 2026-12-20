// Plays a song through the output: each frame it schedules the notes of the next fraction of a
// second on the audio clock, so frame jitter is not heard.
import type { AudioOutput } from './output';
import { zz } from './params';
import { createSequencer, noteSpec, stepSeconds, type Sequencer, type Song } from './sequencer';
import { STEPS_PER_SECOND, type Track } from './songs/kneading';

/** How far ahead notes are scheduled, in seconds. */
export const LOOKAHEAD = 0.15;

export interface MusicPlayer {
  /** The song playing, or `null`. */
  readonly song: Song | null;
  /** Call every frame with what should sound now; a new song starts from its beginning. */
  update(song: Song | null, tempoScale?: number): void;
}

/** The audio clock may drift this far from the simulation before the track is lined up again. */
export const MAX_DRIFT = 0.05;

export interface TrackPlayer {
  readonly track: Track | null;
  /**
   * Call every frame with the track to follow and the simulation's step. Notes are scheduled a
   * lookahead before their step; while the step stands still (a pause) nothing new is scheduled.
   */
  update(track: Track | null, step: number): void;
}

/**
 * Plays a track whose notes are placed in simulation steps (`songs/kneading.ts`): the
 * simulation's step is the clock, the audio clock only spaces the notes within the lookahead.
 */
export function createTrackPlayer(output: AudioOutput): TrackPlayer {
  let current: Track | null = null;
  let next = 0;
  let last = 0;
  /** Audio time of simulation step 0, or `null` before the first note is placed. */
  let origin: number | null = null;

  return {
    get track() {
      return current;
    },
    update(track, step) {
      // Another track, or the same one restarted: silence what was scheduled and begin again.
      if (track !== current || step < last) {
        if (current !== null) output.stopMusic();
        current = track;
        next = 0;
        origin = null;
      }
      last = step;
      if (current === null || !output.running) return;
      const now = output.now();
      const from = now - step / STEPS_PER_SECOND;
      // Frames jitter around the step: keep a steady origin unless the two really parted.
      if (origin === null || Math.abs(from - origin) > MAX_DRIFT) origin = from;
      const horizon = step + LOOKAHEAD * STEPS_PER_SECOND;
      for (; next < current.notes.length; next++) {
        const timed = current.notes[next];
        if (timed === undefined || timed.at > horizon) break;
        // A note whose moment has passed (a jump of many steps) is not played late.
        if (timed.at < step - LOOKAHEAD * STEPS_PER_SECOND) continue;
        const at = Math.max(now, origin + timed.at / STEPS_PER_SECOND);
        output.play(zz(noteSpec(current, timed.note)), 'music', at);
      }
    },
  };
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
