import { describe, expect, it } from 'vitest';
import {
  createSequencer,
  noteSpec,
  stepSeconds,
  STEPS_PER_PATTERN,
  track,
  type Song,
} from './sequencer';
import { climb } from './songs/climb';
import { herding } from './songs/herding';
import { platform } from './songs/platform';
import { puzzle } from './songs/puzzle';
import { quiet } from './songs/quiet';
import { stealth } from './songs/stealth';
import { streetDay } from './songs/street-day';
import { streetEvening } from './songs/street-evening';

const song: Song = {
  tempo: 120,
  instruments: { bass: { attack: 0.01, release: 0.04 }, pluck: {} },
  patterns: {
    a: [
      ...track('bass', '0 - - . . . . . . . . . . . . .'),
      ...track('pluck', '. . . . 12 . . . . . . . . . . 3'),
    ],
    b: track('bass', '-12 . . . . . . . . . . . . . . .'),
  },
  order: ['a', 'b'],
};

describe('sequencer', () => {
  it('emits the notes of a pattern on the right ticks and loops', () => {
    const sequencer = createSequencer(song);
    const run = (): string[] =>
      Array.from({ length: 2 * STEPS_PER_PATTERN }, (_, step) =>
        sequencer
          .tick()
          .map((n) => `${String(step)}:${n.instrument}${String(n.pitch)}x${String(n.length)}`),
      ).flat();
    const expected = ['0:bass0x3', '4:pluck12x1', '15:pluck3x1', '16:bass-12x1'];
    expect(run()).toEqual(expected);
    expect(run()).toEqual(expected);
  });

  it('turns a note into an instrument sound of its pitch and length', () => {
    expect(stepSeconds(song)).toBeCloseTo(0.125);
    expect(stepSeconds(song, 0.5)).toBeCloseTo(0.25);
    const spec = noteSpec(song, { instrument: 'bass', pitch: 12, length: 4 });
    expect(spec.frequency).toBeCloseTo(880);
    expect(spec.sustain).toBeCloseTo(0.45);
    expect(() => noteSpec(song, { instrument: 'oboe', pitch: 0, length: 1 })).toThrow('oboe');
    expect(() => track('bass', '0 .')).toThrow('16');
  });

  it('every song plays all its patterns with instruments it has', () => {
    for (const real of [
      streetDay,
      streetEvening,
      stealth,
      platform,
      herding,
      puzzle,
      climb,
      quiet,
    ]) {
      const sequencer = createSequencer(real);
      let notes = 0;
      for (let i = 0; i < real.order.length * STEPS_PER_PATTERN; i++) {
        for (const note of sequencer.tick()) {
          expect(() => noteSpec(real, note)).not.toThrow();
          notes += 1;
        }
      }
      expect(notes).toBeGreaterThan(20);
    }
  });
});
