import { describe, expect, it } from 'vitest';
import { boxTripBot } from '../../tests/support/bots/box-trip';
import { createAttempt, hashAttempt, stepAttempt } from '../core/framework/attempt';
import { BOX_TRIP_EVENT_TYPES, boxTrip } from '../core/minigames/box-trip';
import { STREET_EVENT_TYPES } from '../core/street/street';
import type { AudioOutput } from './output';
import { createSfxPlayer, MAX_VOICES, soundFor, SOUNDS } from './sfx';

/** A running output that only counts, with a clock the test moves. */
function fakeOutput(): AudioOutput & { clock: number; played: number; running: boolean } {
  return {
    clock: 0,
    played: 0,
    running: true,
    state: 'running',
    now() {
      return this.clock;
    },
    play() {
      this.played += 1;
      return 1;
    },
    stopMusic: () => undefined,
    setVolumes: () => undefined,
    unlock: () => undefined,
    suspend: () => undefined,
    resume: () => undefined,
  };
}

describe('sfx', () => {
  it('every event type has a sound; at most 8 at once', () => {
    for (const type of [...BOX_TRIP_EVENT_TYPES, ...STREET_EVENT_TYPES, 'timeLost']) {
      const name = soundFor({ type });
      expect(name, type).not.toBeNull();
      expect(SOUNDS[name ?? 'move'], type).toBeDefined();
    }
    for (const status of ['cleared', 'failed', 'quit']) {
      expect(soundFor({ type: 'attemptEnded', status } as never), status).not.toBeNull();
    }
    expect(soundFor({ type: 'toString' })).toBeNull();

    const output = fakeOutput();
    const sfx = createSfxPlayer(output);
    for (let i = 0; i < MAX_VOICES; i++) expect(sfx.play('can')).toBe(true);
    expect(MAX_VOICES).toBe(8);
    expect(sfx.play('can')).toBe(false);
    expect(output.played).toBe(8);
    output.clock = 1.01; // the voices have ended
    expect(sfx.play('can')).toBe(true);

    // One step that says the same thing twice plays it once; a silent output plays nothing.
    output.clock = 3;
    output.played = 0;
    sfx.events([{ type: 'setback' }, { type: 'timeLost' }]);
    expect(output.played).toBe(1);
    output.running = false;
    expect(sfx.play('can')).toBe(false);
  });

  it('the simulation hash is the same with sound on or off', () => {
    const play = (sound: boolean): { hash: string; played: number } => {
      const output = fakeOutput();
      const sfx = createSfxPlayer(output);
      const attempt = createAttempt(boxTrip, 'normal', 7);
      const bot = boxTripBot.player('reasonable', 7);
      while (attempt.status === 'running') {
        const events = stepAttempt(attempt, bot(attempt.state));
        output.clock += 1 / 60;
        if (sound) sfx.events(events);
      }
      return { hash: hashAttempt(attempt), played: output.played };
    };
    const on = play(true);
    const off = play(false);
    expect(on.played).toBeGreaterThan(0);
    expect(off.played).toBe(0);
    expect(on.hash).toBe(off.hash);
  });
});
