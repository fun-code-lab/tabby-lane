// The music of Biscuit Making is written from the chart and played in simulation steps (FR-13).
import { describe, expect, it } from 'vitest';
import { KNEADING_BALANCE } from '../../core/balance/kneading';
import { buildChart } from '../../core/minigames/kneading';
import { createTrackPlayer, LOOKAHEAD } from '../music';
import type { AudioOutput } from '../output';
import { noteSpec, stepSeconds } from '../sequencer';
import { kneadingTrack, STEPS_PER_SECOND } from './kneading';

const LEVELS = ['relaxed', 'normal', 'challenge'] as const;

/** A running output with a clock the test moves; it keeps when each note was asked for. */
function fakeOutput(): AudioOutput & { clock: number; times: number[]; stops: number } {
  return {
    clock: 10,
    times: [],
    stops: 0,
    running: true,
    state: 'running',
    now() {
      return this.clock;
    },
    play(_sound, _bus, when) {
      this.times.push(when);
      return 0.1;
    },
    stopMusic() {
      this.stops += 1;
    },
    setVolumes: () => undefined,
    unlock: () => undefined,
    suspend: () => undefined,
    resume: () => undefined,
  };
}

describe('kneading song', () => {
  it('music notes land on chart beats', () => {
    for (const difficulty of LEVELS) {
      for (const seed of [1, 2, 11]) {
        const chart = buildChart(seed, KNEADING_BALANCE[difficulty]);
        const track = kneadingTrack(chart);
        const beats = chart.beats.map((beat) => beat.step);
        // Every note starts on a beat of the chart, in order, and every beat is heard.
        const starts = track.notes.map((timed) => timed.at);
        expect(starts).toEqual([...starts].sort((a, b) => a - b));
        expect([...new Set(starts)]).toEqual(beats);
        const heard = track.notes.filter((t) => t.note.instrument === 'beat').map((t) => t.at);
        expect(heard).toEqual(beats);
        // A melody note never runs into the next beat.
        for (const { at, note } of track.notes) {
          if (note.instrument === 'pad') continue;
          const next = beats.find((step) => step > at) ?? chart.end;
          expect(at + note.length, `${difficulty} step ${String(at)}`).toBeLessThanOrEqual(next);
          expect(() => noteSpec(track, note)).not.toThrow();
        }
      }
    }
  });

  it('a note lasts its simulation steps, whatever the tempo of the chart', () => {
    const track = kneadingTrack(buildChart(1, KNEADING_BALANCE.normal));
    expect(stepSeconds(track)).toBeCloseTo(1 / STEPS_PER_SECOND);
  });

  it('is played by the simulation step, each beat at its own moment', () => {
    const chart = buildChart(3, KNEADING_BALANCE.normal);
    const track = kneadingTrack(chart);
    const output = fakeOutput();
    const player = createTrackPlayer(output);
    const start = output.clock;
    // Real time and the simulation go on together, a step per frame.
    for (let step = 0; step <= chart.end; step++) {
      output.clock = start + step / STEPS_PER_SECOND;
      player.update(track, step);
    }
    expect(output.times).toHaveLength(track.notes.length);
    track.notes.forEach((timed, i) => {
      expect(output.times[i]).toBeCloseTo(start + timed.at / STEPS_PER_SECOND, 6);
    });
    expect(output.stops).toBe(0);
  });

  it('waits while the simulation stands still and starts over after a restart', () => {
    const track = kneadingTrack(buildChart(3, KNEADING_BALANCE.normal));
    const first = track.notes[0]?.at ?? 0;
    const output = fakeOutput();
    const player = createTrackPlayer(output);
    const lead = first - Math.floor(LOOKAHEAD * STEPS_PER_SECOND);
    player.update(track, lead);
    const scheduled = output.times.length;
    expect(scheduled).toBeGreaterThan(0);
    // A pause: the audio clock runs on, the step does not, and nothing more is scheduled.
    for (let frame = 0; frame < 300; frame++) {
      output.clock += 1 / STEPS_PER_SECOND;
      player.update(track, lead);
    }
    expect(output.times).toHaveLength(scheduled);
    // Back at step 0: what was scheduled is silenced and the first beat is played again.
    player.update(track, 0);
    expect(output.stops).toBe(1);
    player.update(track, lead);
    expect(output.times.length).toBe(2 * scheduled);
    player.update(null, 0);
    expect(output.stops).toBe(2);
  });

  it('does not play late the notes a jump of many steps left behind', () => {
    const chart = buildChart(3, KNEADING_BALANCE.normal);
    const track = kneadingTrack(chart);
    const output = fakeOutput();
    createTrackPlayer(output).update(track, chart.end);
    expect(output.times).toHaveLength(0);
  });
});
