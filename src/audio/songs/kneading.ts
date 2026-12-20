// The music of Biscuit Making (FR-13): a slow lullaby written from the attempt's chart, so that
// every note starts on a beat of it. Unlike the other songs it has no tempo of its own: its notes
// are placed in simulation steps and played as the simulation reaches them (`music.ts`,
// `createTrackPlayer`) — the music follows the simulation, never the reverse. Pitches are
// semitones from A4.
import type { BarKind } from '../../core/balance/kneading';
import type { Chart } from '../../core/minigames/kneading';
import type { ZzfxSpec } from '../params';
import type { Note } from '../sequencer';

/** Simulation steps in a second. */
export const STEPS_PER_SECOND = 60;
/** The tempo at which one sequencer step (a sixteenth) lasts one simulation step. */
export const STEP_TEMPO = STEPS_PER_SECOND * 15;

export interface TimedNote {
  /** The simulation step it starts on. */
  readonly at: number;
  readonly note: Note;
}

export interface Track {
  /** Always `STEP_TEMPO`: it gives a note its length in seconds (`noteSpec`). */
  readonly tempo: number;
  readonly instruments: Readonly<Record<string, ZzfxSpec>>;
  /** In order of `at`; `length` of each note is in simulation steps. */
  readonly notes: readonly TimedNote[];
}

const INSTRUMENTS: Readonly<Record<string, ZzfxSpec>> = {
  // The heartbeat: heard on every beat.
  beat: { volume: 0.5, attack: 0.005, release: 0.08, shape: 1, filter: -900 },
  box: { volume: 0.2, attack: 0.008, release: 0.14 },
  pad: { volume: 0.14, attack: 0.12, release: 0.3 },
};

/** The bass of each bar in turn (F, D minor, B flat, C), and the melody over each. */
const HARMONY: readonly (readonly [bass: number, ...melody: number[]])[] = [
  [-16, 8, 12, 15, 12],
  [-19, 8, 5, 12, 8],
  [-23, 5, 8, 13, 8],
  [-21, 7, 10, 15, 3],
];

/** A snore answers lower; the second note of its double is an octave above the first. */
const SHIFT: Readonly<Record<BarKind, number>> = { breath: 0, sigh: 0, snore: -5, drift: 2 };

/** A note lasts to the next beat, but no longer than this. */
const MAX_NOTE_STEPS = 40;
const BEAT_NOTE_STEPS = 6;

export function kneadingTrack(chart: Chart): Track {
  const notes: TimedNote[] = [];
  const add = (at: number, instrument: string, pitch: number, length: number): void => {
    notes.push({ at, note: { instrument, pitch, length } });
  };
  for (const bar of chart.bars) {
    const [bass, ...melody] = HARMONY[bar.index % HARMONY.length] ?? [-16, 8];
    bar.beats.forEach((index, k) => {
      const beat = chart.beats[index];
      if (beat === undefined) return;
      const next = chart.beats[index + 1]?.step ?? bar.end;
      const length = Math.min(MAX_NOTE_STEPS, next - beat.step);
      if (k === 0) add(beat.step, 'pad', bass, length * 2);
      add(beat.step, 'beat', bass - (beat.double ? 0 : 12), BEAT_NOTE_STEPS);
      const pitch = melody[k % melody.length] ?? 8;
      add(beat.step, 'box', pitch + SHIFT[bar.kind] + (beat.double ? 12 : 0), length);
    });
  }
  return { tempo: STEP_TEMPO, instruments: INSTRUMENTS, notes };
}
