import { describe, expect, it } from 'vitest';
import { boxTripBot } from '../../tests/support/bots/box-trip';
import { createAttempt, hashAttempt, stepAttempt } from '../core/framework/attempt';
import { BOX_TRIP_EVENT_TYPES, boxTrip } from '../core/minigames/box-trip';
import { CAP_GOLF_EVENT_TYPES } from '../core/minigames/cap-golf';
import { HAZARD_KINDS } from '../core/balance/kitchen';
import { KITCHEN_EVENT_TYPES } from '../core/minigames/kitchen';
import { KITTENS_EVENT_TYPES } from '../core/minigames/kittens';
import { BAR_KINDS } from '../core/balance/kneading';
import { RISING_WATER_EVENT_TYPES } from '../core/minigames/rising-water';
import { KNEADING_EVENT_TYPES } from '../core/minigames/kneading';
import { LIBRARY_EVENT_TYPES } from '../core/minigames/library';
import { CART_RUN_EVENT_TYPES } from '../core/minigames/cart-run';
import { HOIST_EVENT_TYPES } from '../core/minigames/hoist';
import { MOTH_EVENT_TYPES } from '../core/minigames/moth';
import { CUSHION_STACK_EVENT_TYPES } from '../core/minigames/cushion-stack';
import { PLUSH_SHOP_EVENT_TYPES } from '../core/minigames/plush-shop';
import { STREET_EVENT_TYPES } from '../core/street/street';
import type { AudioOutput } from './output';
import { createSfxPlayer, HEARING_PX, MAX_VOICES, soundFor, SOUNDS } from './sfx';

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
    for (const type of [
      ...BOX_TRIP_EVENT_TYPES,
      ...CAP_GOLF_EVENT_TYPES,
      ...KITTENS_EVENT_TYPES,
      ...RISING_WATER_EVENT_TYPES,
      ...STREET_EVENT_TYPES,
      'timeLost',
    ]) {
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

  it('every kitchen event has a sound, the hazards one by kind, silent far away', () => {
    for (const type of KITCHEN_EVENT_TYPES) {
      for (const kind of HAZARD_KINDS) {
        const name = soundFor({ type, kind } as never);
        expect(SOUNDS[name ?? 'move'], `${type} ${kind}`).toBeDefined();
        expect(name, `${type} ${kind}`).not.toBeNull();
      }
    }
    expect(soundFor({ type: 'hazardWarn' })).toBeNull();

    const output = fakeOutput();
    const sfx = createSfxPlayer(output);
    const warn = { type: 'hazardWarn', kind: 'pot', x: 100 };
    sfx.events([warn], 100 + HEARING_PX + 1);
    expect(output.played).toBe(0);
    sfx.events([warn], 100 + HEARING_PX);
    expect(output.played).toBe(1);
    // Only hazards are left out: the player's own sounds always play.
    sfx.events([{ type: 'jumped', x: 0 } as never], 900);
    expect(output.played).toBe(2);
  });

  it('every kneading event has a sound, the start of a bar one by kind', () => {
    for (const type of KNEADING_EVENT_TYPES) {
      for (const kind of BAR_KINDS) {
        const name = soundFor({ type, kind } as never);
        expect(name, `${type} ${kind}`).not.toBeNull();
        expect(SOUNDS[name ?? 'move'], `${type} ${kind}`).toBeDefined();
      }
    }
    expect(
      new Set(BAR_KINDS.map((kind) => soundFor({ type: 'barStart', kind } as never))).size,
    ).toBe(BAR_KINDS.length);
    expect(soundFor({ type: 'barStart' })).toBeNull();
  });

  it("every library event has a sound, the librarian's three told apart", () => {
    for (const type of LIBRARY_EVENT_TYPES) {
      const name = soundFor({ type });
      expect(name, type).not.toBeNull();
      expect(SOUNDS[name ?? 'move'], type).toBeDefined();
    }
    // A noisy landing, the warning at half the meter and the "shh!" at the top sound different.
    const names = ['noise', 'heard', 'hushed'].map((type) => soundFor({ type }));
    expect(new Set(names).size).toBe(3);
  });

  it('every plush-shop event has a sound, the humming breaking off told from a look', () => {
    for (const type of PLUSH_SHOP_EVENT_TYPES) {
      const name = soundFor({ type });
      expect(name, type).not.toBeNull();
      expect(SOUNDS[name ?? 'move'], type).toBeDefined();
    }
    // The humming stopping, the clerk's glance and the suspicion sound different.
    const names = ['humStop', 'look', 'suspicion'].map((type) => soundFor({ type }));
    expect(new Set(names).size).toBe(3);
  });

  it('every cushion-stack event has a sound, the owner coming told in two steps', () => {
    for (const type of CUSHION_STACK_EVENT_TYPES) {
      const name = soundFor({ type });
      expect(name, type).not.toBeNull();
      expect(SOUNDS[name ?? 'move'], type).toBeDefined();
    }
    // A push, a refused push and the footsteps and the keys at the door sound different.
    const names = ['pushed', 'pushRefused', 'ownerFootsteps', 'ownerKeys'].map((type) =>
      soundFor({ type }),
    );
    expect(new Set(names).size).toBe(4);
  });

  it('every moth event has a sound; a catch, a leaf and the end of a chain sound apart', () => {
    for (const type of MOTH_EVENT_TYPES) {
      const name = soundFor({ type });
      expect(name, type).not.toBeNull();
      expect(SOUNDS[name ?? 'move'], type).toBeDefined();
    }
    const names = ['mothCaught', 'leafSwiped', 'comboEnded', 'goalReached'].map((type) =>
      soundFor({ type }),
    );
    expect(new Set(names).size).toBe(4);
  });

  it('every trolley event has a sound; the beeper, a wobble and a tip sound apart', () => {
    for (const type of CART_RUN_EVENT_TYPES) {
      const name = soundFor({ type });
      expect(name, type).not.toBeNull();
      expect(SOUNDS[name ?? 'move'], type).toBeDefined();
    }
    const names = ['carLights', 'carReversing', 'wobbled', 'tipped', 'splashed'].map((type) =>
      soundFor({ type }),
    );
    expect(new Set(names).size).toBe(5);
  });

  it('every hoist event has a sound; the cage, a bucket warning, its fall and a hit sound apart', () => {
    for (const type of HOIST_EVENT_TYPES) {
      const name = soundFor({ type });
      expect(name, type).not.toBeNull();
      expect(SOUNDS[name ?? 'move'], type).toBeDefined();
    }
    const names = [
      'hoistArrived',
      'hoistDeparted',
      'bucketShadow',
      'bucketFall',
      'bucketLanded',
      'hit',
    ].map((type) => soundFor({ type }));
    expect(new Set(names).size).toBe(6);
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
