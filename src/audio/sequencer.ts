// The step sequencer (SPEC §6.7), pure: a song is patterns of notes (instrument, pitch, length)
// at a tempo, and each `tick` gives the notes that start on that step. It keeps no clock; who
// plays the song decides when the next tick is (`music.ts`).
import type { ZzfxSpec } from './params';

export const STEPS_PER_PATTERN = 16;
/** A step is a sixteenth note. */
const STEPS_PER_BEAT = 4;

export interface Note {
  readonly instrument: string;
  /** Semitones from A4 (440 Hz). */
  readonly pitch: number;
  /** Length in steps. */
  readonly length: number;
}

export interface PatternNote extends Note {
  /** 0..15 within its pattern. */
  readonly step: number;
}

export interface Song {
  /** Beats per minute. */
  readonly tempo: number;
  readonly instruments: Readonly<Record<string, ZzfxSpec>>;
  readonly patterns: Readonly<Record<string, readonly PatternNote[]>>;
  /** The patterns in the order they play; then the song starts again. */
  readonly order: readonly string[];
}

/**
 * One line of a pattern, written as sixteen tokens: a pitch (semitones from A4) starts a note,
 * `-` holds the note before it for one more step, `.` is a rest.
 */
export function track(instrument: string, line: string): PatternNote[] {
  const tokens = line.trim().split(/\s+/);
  if (tokens.length !== STEPS_PER_PATTERN) {
    throw new Error(`track "${instrument}" has ${String(tokens.length)} steps, not 16`);
  }
  const notes: { instrument: string; pitch: number; length: number; step: number }[] = [];
  let open: (typeof notes)[number] | null = null;
  tokens.forEach((token, step) => {
    if (token === '.') open = null;
    else if (token === '-') {
      if (open !== null) open.length += 1;
    } else {
      const pitch = Number(token);
      if (!Number.isInteger(pitch)) throw new Error(`track "${instrument}": bad token ${token}`);
      open = { instrument, pitch, length: 1, step };
      notes.push(open);
    }
  });
  return notes;
}

/** Seconds one step lasts; a `tempoScale` below 1 slows the song. */
export const stepSeconds = (song: Pick<Song, 'tempo'>, tempoScale = 1): number =>
  60 / (song.tempo * tempoScale * STEPS_PER_BEAT);

export interface Sequencer {
  /** The notes that start on the next step, then moves on (looping at the end). */
  tick(): readonly PatternNote[];
}

export function createSequencer(song: Song): Sequencer {
  const steps: PatternNote[][] = [];
  for (const name of song.order) {
    const pattern = song.patterns[name];
    if (pattern === undefined) throw new Error(`song has no pattern "${name}"`);
    for (let step = 0; step < STEPS_PER_PATTERN; step++) {
      steps.push(pattern.filter((note) => note.step === step));
    }
  }
  let at = 0;
  return {
    tick() {
      const notes = steps[at] ?? [];
      at = steps.length === 0 ? 0 : (at + 1) % steps.length;
      return notes;
    },
  };
}

/** The instrument of `note` in `song`, at its pitch and lasting its length at the song's tempo. */
export function noteSpec(song: Pick<Song, 'tempo' | 'instruments'>, note: Note): ZzfxSpec {
  const base = song.instruments[note.instrument];
  if (base === undefined) throw new Error(`song has no instrument "${note.instrument}"`);
  const seconds = note.length * stepSeconds(song);
  return {
    ...base,
    frequency: (base.frequency ?? 440) * 2 ** (note.pitch / 12),
    sustain: Math.max(0, seconds - (base.attack ?? 0) - (base.release ?? 0.1)),
  };
}
