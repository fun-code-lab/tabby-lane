import { describe, expect, it } from 'vitest';
import { cartRunBot } from '../../../tests/support/bots/cart-run';
import { playBot } from '../../../tests/support/ladder';
import { artRegistry } from '../../art';
import { CAR_PARK_MAP_ID } from '../../art/tiles/car-park';
import { WOBBLE_LIMIT } from '../../core/balance/cart-run';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  CART_RUN_EVENT_TYPES,
  cartRun,
  createCartRun,
  tuningOf,
  type CartRunState,
} from '../../core/minigames/cart-run';
import { BASE_WIDTH } from '../scaling';
import {
  carLook,
  CART_RUN_CUES,
  catLook,
  copiesFor,
  cueFor,
  edgeWarning,
  laneAlert,
  speedLook,
  trolleyLook,
  wobbleAlpha,
  wobbleMarks,
} from './cart-run';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';

const fresh = (difficulty: 'relaxed' | 'normal' | 'challenge' = 'normal'): CartRunState =>
  createCartRun(1, difficulty);

describe('cart-run view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = CART_RUN_EVENT_TYPES.map((type) => ({ type }));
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
    for (const type of Object.keys(CART_RUN_CUES)) expect(CART_RUN_EVENT_TYPES).toContain(type);
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    // The warning is seen and heard; a wobble and a tip shake the screen.
    expect(CART_RUN_CUES.carLights.effects).toContain('exclaim');
    expect(CART_RUN_CUES.wobbled.effects).toContain('shake');
    expect(CART_RUN_CUES.tipped.effects).toContain('shake');
  });

  it('every event a real run emits has a cue', () => {
    const { inputs } = playBot(cartRun, cartRunBot, 'perfect', 'challenge', 2);
    const attempt = createAttempt(cartRun, 'challenge', 2);
    const seen = new Set<string>();
    for (const input of inputs) {
      for (const event of stepAttempt(attempt, input)) {
        seen.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    for (const type of ['carLights', 'carReversing', 'carParked', 'canCollected', 'gateReached']) {
      expect(seen.has(type), type).toBe(true);
    }
    // A trolley left to roll wobbles into things, splashes and tips.
    const idle = createAttempt(cartRun, 'normal', 5);
    while (idle.status === 'running') {
      for (const event of stepAttempt(idle, NO_INPUT)) {
        seen.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    for (const type of ['wobbled', 'setback', 'tipped']) expect(seen.has(type), type).toBe(true);
  }, 30_000);

  it('shows one mark for each wobble the trolley can take, red once it has had it', () => {
    const s = fresh();
    expect(wobbleMarks(s)).toEqual(['ok', 'ok', 'ok']);
    s.wobbles = 1;
    expect(wobbleMarks(s)).toEqual(['hit', 'ok', 'ok']);
    s.wobbles = WOBBLE_LIMIT;
    expect(wobbleMarks(s)).toEqual(['hit', 'hit', 'hit']);
    expect(wobbleMarks(s)).toHaveLength(WOBBLE_LIMIT);
  });

  it('shows the speed inside its band with a tick at the speed it rolls at by itself', () => {
    for (const difficulty of ['relaxed', 'normal', 'challenge'] as const) {
      const s = fresh(difficulty);
      const { band } = tuningOf(s);
      s.trolley.speed = band.min;
      expect(speedLook(s).fill).toBe(0);
      s.trolley.speed = band.max;
      expect(speedLook(s).fill).toBe(1);
      s.trolley.speed = band.cruise;
      const look = speedLook(s);
      expect(look.fill).toBeCloseTo(look.cruise, 10);
      expect(look.cruise).toBeGreaterThan(0);
      expect(look.cruise).toBeLessThan(1);
      // Out of the band (a puddle, a wobble) never draws outside the bar.
      s.trolley.speed = band.max + 5;
      expect(speedLook(s).fill).toBe(1);
      s.trolley.speed = 0;
      expect(speedLook(s).fill).toBe(0);
    }
  });

  it('shows a car parked, then blinking with its lane marked, then out, then parked again', () => {
    const s = fresh();
    const car = s.cars[0];
    if (car === undefined) throw new Error('the course has no car');
    expect(carLook(car)).toMatchObject({ anim: 'parked', warning: false });
    expect(laneAlert(car, 0)).toBe(0);
    car.phase = 'lights';
    expect(carLook(car)).toMatchObject({ anim: 'warn', warning: true });
    // The lane stripe blinks while the lights warn.
    expect(laneAlert(car, 0)).not.toBe(laneAlert(car, 6));
    expect(laneAlert(car, 0)).toBeGreaterThan(0);
    const bay = carLook(car).feetY;
    car.phase = 'out';
    car.depth = 1;
    expect(carLook(car)).toMatchObject({ anim: 'out', warning: false });
    expect(carLook(car).feetY).toBeGreaterThan(bay);
    expect(laneAlert(car, 0)).toBeGreaterThan(laneAlert({ ...car, depth: 0.2 }, 0));
    car.phase = 'done';
    car.depth = 0;
    expect(carLook(car)).toMatchObject({ anim: 'parked', warning: false, feetY: bay });
    expect(laneAlert(car, 0)).toBe(0);
  });

  it('marks a car whose lights are on beyond the right edge of the screen', () => {
    const s = fresh('relaxed');
    const car = s.cars[0];
    const def = s.course.cars[0];
    if (car === undefined || def === undefined) throw new Error('the course has no car');
    expect(edgeWarning(s, 0)).toBe(-1);
    car.phase = 'lights';
    // Far ahead: the triangle sits at the edge. Once the car is on the screen it is over the car.
    expect(edgeWarning(s, def.x - BASE_WIDTH - 100)).toBe(0);
    expect(edgeWarning(s, def.x - BASE_WIDTH + 100)).toBe(-1);
    car.phase = 'out';
    expect(edgeWarning(s, 0)).toBe(-1);
  });

  it('turns the wheels with the distance, rocks on a wobble and lays a tipped trolley down', () => {
    const s = fresh();
    const wheels = new Set<number>();
    for (let x = 0; x < 40; x += 5) {
      s.trolley.body.x = 36 + x;
      const look = trolleyLook(s);
      expect(look.anim).toBe('roll');
      wheels.add(look.frame);
    }
    expect(wheels.size).toBe(2);
    s.wobbleLeft = 30;
    s.steps = 0;
    expect(trolleyLook(s)).toEqual({ anim: 'tilt', frame: 0 });
    s.steps = 3;
    expect(trolleyLook(s)).toEqual({ anim: 'tilt', frame: 1 });
    // It blinks while it wobbles, and not otherwise.
    const alphas = new Set([0, 4, 8, 12].map((steps) => ((s.steps = steps), wobbleAlpha(s))));
    expect(alphas.size).toBe(2);
    s.wobbleLeft = 0;
    expect(wobbleAlpha(s)).toBe(1);
    s.phase = 'tipped';
    expect(trolleyLook(s)).toEqual({ anim: 'tipped', frame: 0 });
  });

  it('rides, ducks, hops and startles in the trolley; cheers at the gate; is thrown out when it tips', () => {
    const s = fresh();
    for (const [anim, shown] of [
      ['ride', 'ride'],
      ['crouch', 'duck'],
      ['jumpUp', 'hopUp'],
      ['fall', 'hopDown'],
    ] as const) {
      s.cat.anim = anim;
      expect(catLook(s, 'running')).toEqual({ sheet: 'cat-ride', anim: shown, thrown: false });
    }
    s.cat.anim = 'ride';
    s.wobbleLeft = 10;
    expect(catLook(s, 'running').anim).toBe('startle');
    s.wobbleLeft = 0;
    expect(catLook(s, 'cleared')).toEqual({ sheet: 'cat', anim: 'cheer', thrown: false });
    expect(catLook(s, 'failed')).toEqual({ sheet: 'cat', anim: 'fail', thrown: false });
    s.phase = 'tipped';
    expect(catLook(s, 'failed')).toEqual({ sheet: 'cat', anim: 'fail', thrown: true });
  });

  it('lays enough copies of the car park to cover the ramp at each scroll speed', () => {
    for (const difficulty of ['relaxed', 'normal', 'challenge'] as const) {
      const world = fresh(difficulty).course.gateX + 200;
      for (const parallax of [0.5, 1]) {
        const copies = copiesFor(world, parallax);
        // The last scroll shows [world - 480, world] of the camera; a layer at `parallax` shows
        // from that scroll times `parallax`.
        const farthest = (world - BASE_WIDTH) * parallax + BASE_WIDTH;
        expect(copies * BASE_WIDTH).toBeGreaterThanOrEqual(farthest);
      }
    }
  });

  it('only uses sheets and maps that exist, and has a view registered', () => {
    expect(hasView('cart-run')).toBe(true);
    expect(isPlayable('cart-run')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['cat', ['idle', 'cheer', 'fail']],
      ['cat-ride', ['ride', 'duck', 'hopUp', 'hopDown', 'startle']],
      ['rampTrolley', ['roll', 'tilt', 'tipped']],
      ['rampTrolleyBay', ['nested']],
      ['cone', ['stand']],
      ['kerb', ['block']],
      ['barrier', ['blink']],
      ['rampPuddle', ['wide', 'small']],
      ['carA', ['parked', 'warn', 'out']],
      ['carB', ['parked', 'warn', 'out']],
      ['carC', ['parked', 'warn', 'out']],
      ['carWarn', ['blink']],
      ['gate', ['check']],
      ['wobbleMark', ['ok', 'hit']],
      ['can', ['shine']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain(CAR_PARK_MAP_ID);
  });
});
