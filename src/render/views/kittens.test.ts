import { describe, expect, it } from 'vitest';
import { kittensBot } from '../../../tests/support/bots/kittens';
import { artRegistry } from '../../art';
import { KITTENS_BALANCE, LOST_AWAY_STEPS } from '../../core/balance/kittens';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  BASKET,
  COURTYARD_W,
  createKittens,
  FLOOR_Y,
  HAZARD_ZONES,
  kittens,
  KITTENS_EVENT_TYPES,
} from '../../core/minigames/kittens';
import type { Kitten } from '../../core/minigames/kittens';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';
import {
  alertFor,
  basketSpot,
  carriedAt,
  catLook,
  cueFor,
  fleeAt,
  kittenSheet,
  KITTENS_CUES,
  LEAP_WARNING_STEPS,
  lossTags,
  URGENT_STEPS,
} from './kittens';

const kitten = (over: Partial<Kitten>): Kitten => {
  const [first] = createKittens(1, 'normal').kittens;
  if (first === undefined) throw new Error('no kitten');
  return { ...first, mode: 'wander', x: 240, ...over };
};

describe('kittens view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = KITTENS_EVENT_TYPES.map((type) => ({ type }));
    for (const status of ['cleared', 'failed', 'quit']) {
      events.push({ type: 'attemptEnded', status } as SimEvent);
    }
    for (const event of events) {
      const found = cueFor(event);
      const what = JSON.stringify(event);
      expect(found, what).not.toBeNull();
      expect((found?.effects.length ?? 0) > 0 || found?.sound != null, what).toBe(true);
      for (const effect of found?.effects ?? []) expect(EFFECT_CUES).toContain(effect);
    }
    // A cue exists only for an event that can happen, and an unknown event has none.
    for (const type of Object.keys(KITTENS_CUES)) expect(KITTENS_EVENT_TYPES).toContain(type);
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    expect(KITTENS_CUES.kittenCurious.effects).toContain('exclaim');
    expect(KITTENS_CUES.kittenLost.effects).toEqual(expect.arrayContaining(['puff', 'shake']));
  });

  it('every event a real attempt emits has a cue', () => {
    const seen = new Set<string>();
    // A player who plays well, and one who never does anything.
    const bot = kittensBot.player('perfect', 2);
    for (const input of [bot, () => NO_INPUT]) {
      const attempt = createAttempt(kittens, 'normal', 2);
      while (attempt.status === 'running') {
        for (const event of stepAttempt(attempt, input(attempt.state))) {
          seen.add(event.type);
          expect(cueFor(event), event.type).not.toBeNull();
        }
      }
    }
    for (const type of ['kittenCurious', 'kittenPicked', 'kittenRescued', 'kittenLost']) {
      expect(seen.has(type), type).toBe(true);
    }
  });

  it('warns over a kitten walking into a hazard, urgently when it is close', () => {
    const speed = KITTENS_BALANCE.normal.kittenSpeed;
    const gate = HAZARD_ZONES.gate;
    const close = speed * URGENT_STEPS;
    expect(alertFor(kitten({ threat: 'gate', x: gate.x - close - 1 }), speed)).toEqual({
      hazard: 'gate',
      urgent: false,
      direction: 1,
    });
    expect(alertFor(kitten({ threat: 'gate', x: gate.x - close }), speed)?.urgent).toBe(true);
    const edge = HAZARD_ZONES.edge;
    expect(alertFor(kitten({ threat: 'edge', x: edge.x + edge.w + 1 }), speed)).toEqual({
      hazard: 'edge',
      urgent: true,
      direction: -1,
    });
    expect(alertFor(kitten({ threat: null }), speed)).toBeNull();
    for (const mode of ['sniff', 'carried', 'basket', 'lost'] as const) {
      expect(alertFor(kitten({ mode, threat: 'gate' }), speed), mode).toBeNull();
    }
  });

  it('warns for every kitten a whole second or more before it is lost', () => {
    for (const difficulty of ['relaxed', 'normal', 'challenge'] as const) {
      const attempt = createAttempt(kittens, difficulty, 4);
      const speed = KITTENS_BALANCE[difficulty].kittenSpeed;
      const warned = new Map<number, number>();
      let losses = 0;
      while (attempt.status === 'running') {
        for (const k of attempt.state.kittens) {
          if (alertFor(k, speed) === null) {
            if (k.mode !== 'lost') warned.delete(k.id);
          } else warned.set(k.id, (warned.get(k.id) ?? 0) + 1);
        }
        for (const event of stepAttempt(attempt, NO_INPUT)) {
          if (event.type !== 'kittenLost') continue;
          losses++;
          const { kitten: id } = event as Extract<SimEvent, { type: string }> & { kitten: number };
          expect(warned.get(id) ?? 0, `${difficulty} kitten ${String(id)}`).toBeGreaterThan(60);
        }
      }
      expect(losses, difficulty).toBeGreaterThan(0);
    }
  });

  it('shows the cat carrying, cheering, failing, or as the rules have it', () => {
    const s = createKittens(1, 'normal');
    expect(catLook(s, 'running')).toEqual({ sheet: 'cat', anim: 'idle' });
    s.carrying = 0;
    for (const anim of ['idle', 'walk'] as const) {
      s.cat.anim = anim;
      expect(catLook(s, 'running')).toEqual({ sheet: 'cat-carry', anim });
    }
    s.cat.anim = 'jumpUp';
    expect(catLook(s, 'running')).toEqual({ sheet: 'cat', anim: 'jumpUp' });
    expect(catLook(s, 'cleared')).toEqual({ sheet: 'cat', anim: 'cheer' });
    expect(catLook(s, 'failed')).toEqual({ sheet: 'cat', anim: 'fail' });
  });

  it('hangs the carried kitten in front of the cat, whichever way it faces', () => {
    expect(carriedAt(100, FLOOR_Y, 1, 'idle').x).toBeGreaterThan(100);
    expect(carriedAt(100, FLOOR_Y, -1, 'idle').x).toBeLessThan(100);
    // Lower when the head is, higher in the air.
    expect(carriedAt(100, FLOOR_Y, 1, 'sneak').y).toBeGreaterThan(FLOOR_Y);
    expect(carriedAt(100, FLOOR_Y, 1, 'jumpUp').y).toBeLessThan(FLOOR_Y - 2);
  });

  it('keeps a kitten in the basket and bounces it just before it leaps out', () => {
    const calm = basketSpot(kitten({ mode: 'basket', timer: LEAP_WARNING_STEPS + 1 }));
    expect(calm.x).toBeGreaterThan(BASKET.x);
    expect(calm.x).toBeLessThan(BASKET.x + BASKET.w);
    const ys = new Set(
      Array.from(
        { length: LEAP_WARNING_STEPS },
        (_, i) => basketSpot(kitten({ mode: 'basket', timer: i + 1 })).y,
      ),
    );
    expect(ys.size).toBe(2);
  });

  it('runs a lost kitten off the scene well before the neighbour brings it back', () => {
    for (const hazard of ['edge', 'puddle', 'gate'] as const) {
      const from = HAZARD_ZONES[hazard].x + HAZARD_ZONES[hazard].w / 2;
      expect(fleeAt(hazard, from, 0), hazard).toMatchObject({ x: from, y: FLOOR_Y });
      let steps = 0;
      while (fleeAt(hazard, from, steps) !== null) {
        const at = fleeAt(hazard, from, steps);
        expect(at?.x, hazard).toBeLessThan(COURTYARD_W + 16);
        steps++;
      }
      expect(steps, hazard).toBeGreaterThan(20);
      expect(steps, hazard).toBeLessThan(LOST_AWAY_STEPS);
    }
  });

  it('shows one tag per kitten that may still be lost, crossed out as they go', () => {
    expect(lossTags(KITTENS_BALANCE.relaxed.lostAllowed, 1)).toEqual([true, false, false]);
    expect(lossTags(KITTENS_BALANCE.challenge.lostAllowed, 0)).toEqual([false]);
    expect(lossTags(KITTENS_BALANCE.challenge.lostAllowed, 1)).toEqual([true]);
  });

  it('only uses sheets that exist and has a view registered', () => {
    expect(hasView('kittens')).toBe(true);
    expect(isPlayable('kittens')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const kittenAnimations = ['idle', 'walk', 'sniff', 'carried', 'lost'];
    const required: [string, string[]][] = [
      ...[0, 1, 2].map((id): [string, string[]] => [kittenSheet(id), kittenAnimations]),
      ['cat', ['idle', 'walk', 'sneak', 'jumpUp', 'fall', 'land', 'crouch', 'fail', 'cheer']],
      ['cat-carry', ['idle', 'walk']],
      ['basket', ['back', 'front']],
      ['puddle', ['ripple']],
      ['flowerPot', ['still']],
      ['flowerBed', ['still']],
      ['yarn', ['still']],
      ['wateringCan', ['still']],
      ['alert', ['warn', 'urgent']],
      ['chevron', ['right', 'down']],
      ['kittenTag', ['safe', 'lost']],
      ['can', ['shine']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    expect(new Set([0, 1, 2].map(kittenSheet)).size).toBe(3);
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain('courtyard');
  });
});
