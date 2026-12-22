// The music of Strike a Pose is written from the clerk's timer and played in simulation steps
// (FR-17): the humming stops on the step her warning begins.
import { describe, expect, it } from 'vitest';
import { byDifficulty } from '../../core/balance/difficulty';
import type { Difficulty } from '../../core/balance/difficulty';
import { PLUSH_SHOP_BALANCE } from '../../core/balance/plush-shop';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import { NO_INPUT } from '../../core/game-input';
import { clerkSchedule, plushShop } from '../../core/minigames/plush-shop';
import { createTrackPlayer, LOOKAHEAD } from '../music';
import type { AudioOutput } from '../output';
import { noteSpec, stepSeconds } from '../sequencer';
import { STEPS_PER_SECOND } from './kneading';
import { HUM, MIN_HUM_STEPS, shopTrack, TICK_STEPS } from './shop';

const LEVELS: readonly Difficulty[] = ['relaxed', 'normal', 'challenge'];
const SEEDS = [1, 2, 7, 11, 40];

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

describe('shop song', () => {
  it('the humming stops exactly at the warning step', () => {
    for (const difficulty of LEVELS) {
      for (const seed of SEEDS) {
        const tuning = byDifficulty(PLUSH_SHOP_BALANCE, difficulty);
        const track = shopTrack(seed, difficulty);
        const hums = track.notes.filter((timed) => timed.note.instrument === HUM);
        // The step each humStop event of a real attempt (nobody at the controls) happens on.
        const attempt = createAttempt(plushShop, difficulty, seed);
        const stops: number[] = [];
        const lastLook = tuning.timeLimitSteps - 1;
        for (let i = 0; i < lastLook && stops.length < 6; i++) {
          for (const event of stepAttempt(attempt, NO_INPUT)) {
            if (event.type === 'humStop') stops.push(attempt.state.steps);
          }
          if (attempt.status !== 'running') break;
        }
        expect(stops.length, `${difficulty} ${String(seed)}`).toBeGreaterThanOrEqual(1);
        const slots = clerkSchedule(seed, tuning, tuning.timeLimitSteps);
        stops.forEach((stop, look) => {
          const slot = slots[look];
          const where = `${difficulty} seed ${String(seed)} look ${String(look)}`;
          expect(slot?.humStop, where).toBe(stop);
          const before = hums.filter((h) => h.at >= (slot?.humStart ?? 0) && h.at < stop);
          expect(before.length, where).toBeGreaterThan(0);
          // The last hum note ends on the warning step, and none starts or sounds after it.
          const ends = before.map((h) => h.at + h.note.length);
          expect(Math.max(...ends), where).toBe(stop);
          const after = hums.filter((h) => h.at >= stop && h.at < (slot?.lookEnd ?? 0));
          expect(after, where).toEqual([]);
          // Nothing but the clock is heard from the warning to the end of the look.
          const watching = track.notes.filter((t) => t.at >= stop && t.at < (slot?.lookEnd ?? 0));
          expect(new Set(watching.map((t) => t.note.instrument)), where).toEqual(new Set(['tick']));
        });
      }
    }
  });

  it('hums again as soon as she has turned back, and keeps to its steps', () => {
    for (const difficulty of LEVELS) {
      const tuning = byDifficulty(PLUSH_SHOP_BALANCE, difficulty);
      const track = shopTrack(3, difficulty);
      const slots = clerkSchedule(3, tuning, tuning.timeLimitSteps);
      for (const slot of slots) {
        const first = track.notes.find((t) => t.note.instrument === HUM && t.at >= slot.humStart);
        expect(first?.at).toBe(slot.humStart);
      }
      // In order, whole steps, notes long enough to be heard, and the clock ticks while she watches.
      const starts = track.notes.map((t) => t.at);
      expect(starts).toEqual([...starts].sort((a, b) => a - b));
      for (const { at, note } of track.notes) {
        expect(Number.isInteger(at) && Number.isInteger(note.length)).toBe(true);
        if (note.instrument !== 'tick') expect(note.length).toBeGreaterThanOrEqual(MIN_HUM_STEPS);
        expect(() => noteSpec(track, note)).not.toThrow();
      }
      const slot = slots[0];
      const ticks = track.notes.filter(
        (t) => t.note.instrument === 'tick' && t.at < (slot?.lookEnd ?? 0),
      );
      expect(ticks.map((t) => t.at)).toEqual(
        Array.from(
          { length: Math.ceil(((slot?.lookEnd ?? 0) - (slot?.humStop ?? 0)) / TICK_STEPS) },
          (_v, i) => (slot?.humStop ?? 0) + i * TICK_STEPS,
        ),
      );
    }
    expect(stepSeconds(shopTrack(1, 'normal'))).toBeCloseTo(1 / STEPS_PER_SECOND);
  });

  it('covers the whole time limit, and the same seed gives the same song', () => {
    for (const difficulty of LEVELS) {
      const track = shopTrack(5, difficulty);
      const last = track.notes[track.notes.length - 1];
      expect(last?.at ?? 0).toBeGreaterThan(
        byDifficulty(PLUSH_SHOP_BALANCE, difficulty).timeLimitSteps,
      );
      expect(shopTrack(5, difficulty)).toEqual(track);
    }
    expect(shopTrack(5, 'normal')).not.toEqual(shopTrack(6, 'normal'));
  });

  it('is played by the simulation step, each note at its own moment', () => {
    const track = shopTrack(3, 'normal');
    const output = fakeOutput();
    const player = createTrackPlayer(output);
    const start = output.clock;
    const end = 900;
    for (let step = 0; step <= end; step++) {
      output.clock = start + step / STEPS_PER_SECOND;
      player.update(track, step);
    }
    const due = track.notes.filter((timed) => timed.at <= end - Math.floor(LOOKAHEAD * 60));
    expect(output.times.length).toBeGreaterThanOrEqual(due.length);
    due.forEach((timed, i) => {
      expect(output.times[i]).toBeCloseTo(start + timed.at / STEPS_PER_SECOND, 6);
    });
  });
});
