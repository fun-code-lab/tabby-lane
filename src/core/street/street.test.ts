import { describe, expect, it } from 'vitest';
import { gameInputs } from '../../../tests/support/game-input';
import { script } from '../../../tests/support/script';
import { GROUND_Y, PIGEON_MARGIN, START_X, STREET_W } from '../balance/street';
import { catFeetX, catFeetY } from '../cat/controller';
import { NO_INPUT, type GameInput } from '../game-input';
import { placeById } from './places';
import type { StreetEvent, StreetState } from './street';
import { STREET_EVENT_TYPES, createStreet, hashStreet, stepStreet } from './street';

function run(state: StreetState, inputs: readonly GameInput[]): StreetEvent[][] {
  return inputs.map((input) => stepStreet(state, input));
}

const types = (events: readonly StreetEvent[][]): string[] => events.flat().map((e) => e.type);
const press = (): GameInput => ({ ...NO_INPUT, actionPressed: true, action: true });

/** Walks right until the cat's feet are at `x` (holding right, one step too many is fine). */
function walkTo(state: StreetState, x: number): void {
  let guard = 0;
  while (catFeetX(state.cat) < x && guard++ < 2000) stepStreet(state, { ...NO_INPUT, right: true });
  // Let it stop.
  run(state, gameInputs(script().wait(20)));
}

describe('street', () => {
  it('action at a place emits enterPlace; nowhere else', () => {
    const state = createStreet({ seed: 1 });
    // At the start (48) no place is within reach: action does nothing.
    expect(state.nearPlace).toBeNull();
    expect(types([stepStreet(state, press())])).not.toContain('enterPlace');
    run(state, gameInputs(script().wait(10)));

    // At the lobby door it does, once per press, and says which place.
    walkTo(state, placeById('lobby-door').x);
    expect(state.nearPlace).toBe('lobby-door');
    const events = stepStreet(state, press());
    const enter = events.filter((e) => e.type === 'enterPlace');
    expect(enter).toEqual([
      { type: 'enterPlace', place: 'lobby-door', x: 144, y: catFeetY(state.cat) },
    ]);
    // Held action is not a new press.
    expect(types([stepStreet(state, { ...NO_INPUT, action: true })])).not.toContain('enterPlace');

    // Between the doors, nothing.
    walkTo(state, 300);
    expect(state.nearPlace).toBeNull();
    expect(types([stepStreet(state, press())])).not.toContain('enterPlace');

    // Locked places ask too: the card, not the street, tells the player they are locked.
    walkTo(state, placeById('kitchen-window').x);
    expect(stepStreet(state, press()).map((e) => e.type)).toContain('enterPlace');
    walkTo(state, placeById('manhole').x);
    const last = stepStreet(state, press()).find((e) => e.type === 'enterPlace');
    expect(last).toMatchObject({ place: 'manhole' });
  });

  it('the cat cannot leave the street bounds', () => {
    const state = createStreet({ seed: 2 });
    // Run left into the wall, then all the way right and jump against the far wall.
    run(state, gameInputs(script().hold('left', 120)));
    expect(state.cat.body.x).toBeGreaterThanOrEqual(0);
    run(state, gameInputs(script().hold('right', STREET_W)));
    run(state, gameInputs(script().hold(['right', 'jump'], 120)));
    run(state, gameInputs(script().hold('right', 60)));
    expect(state.cat.body.x + state.cat.body.w).toBeLessThanOrEqual(STREET_W);
    expect(catFeetY(state.cat)).toBe(GROUND_Y);
    // A long random-ish walk never gets out either.
    for (let i = 0; i < 3000; i++) {
      const phase = Math.floor(i / 37) % 4;
      stepStreet(state, {
        ...NO_INPUT,
        left: phase === 0,
        right: phase !== 0,
        up: i % 50 < 12,
        jumpPressed: i % 50 === 0,
      });
      expect(state.cat.body.x).toBeGreaterThanOrEqual(0);
      expect(state.cat.body.x + state.cat.body.w).toBeLessThanOrEqual(STREET_W);
    }
  });

  it('puts the cat in front of the place it came out of', () => {
    const state = createStreet({ seed: 1, at: 'kitchen-window' });
    expect(catFeetX(state.cat)).toBe(placeById('kitchen-window').x);
    expect(state.nearPlace).toBe('kitchen-window');
    // A place that is not on a shorter street falls back to the start.
    const missing = createStreet({ seed: 1, at: 'vet-clinic-door', width: 1920 });
    expect(catFeetX(missing.cat)).toBe(START_X);
    expect(createStreet({ seed: 1, at: null }).cat.body.x).toBe(
      createStreet({ seed: 1 }).cat.body.x,
    );
  });

  it('has no hazards: nothing ever ends, hurts or resets the cat', () => {
    const state = createStreet({ seed: 3 });
    const events = run(
      state,
      gameInputs(
        script()
          .hold('right', 300)
          .tap('jump', 30)
          .tap('action')
          .hold('down', 20)
          .hold('left', 300),
      ),
    );
    const known = new Set<string>(STREET_EVENT_TYPES);
    for (const type of types(events)) expect(known.has(type)).toBe(true);
    expect(state.cat.body.grounded).toBe(true);
  });

  it('pigeons hop off as the cat approaches and land away from it', () => {
    const state = createStreet({ seed: 4 });
    const home = state.pigeons.map((p) => p.x);
    expect(state.pigeons.every((p) => p.phase === 'peck')).toBe(true);
    const events = run(state, gameInputs(script().hold('right', 600)));
    const flew = events.flat().filter((e) => e.type === 'pigeonFlew');
    expect(flew.length).toBeGreaterThan(0);
    run(state, gameInputs(script().wait(60)));
    expect(state.pigeons.every((p) => p.phase === 'peck' && p.lift === 0)).toBe(true);
    for (const pigeon of state.pigeons) {
      expect(pigeon.x).toBeGreaterThanOrEqual(PIGEON_MARGIN);
      expect(pigeon.x).toBeLessThanOrEqual(STREET_W - PIGEON_MARGIN);
    }
    // Somebody moved.
    expect(state.pigeons.map((p) => p.x)).not.toEqual(home);
  });

  it('is deterministic: the same seed and inputs give the same hash, another seed does not', () => {
    const inputs = gameInputs(
      script().hold('right', 200).tap('jump', 20).hold('right', 100).wait(900),
    );
    const a = createStreet({ seed: 7 });
    const b = createStreet({ seed: 7 });
    const c = createStreet({ seed: 8 });
    run(a, inputs);
    run(b, inputs);
    run(c, inputs);
    expect(hashStreet(a)).toBe(hashStreet(b));
    expect(hashStreet(a)).not.toBe(hashStreet(c));
    expect(hashStreet(createStreet({ seed: 7 }))).not.toBe(hashStreet(a));
  });

  it('windows switch their lights over time', () => {
    const state = createStreet({ seed: 5 });
    const before = state.windows.map((w) => w.lit);
    run(state, gameInputs(script().wait(3000)));
    expect(state.windows.map((w) => w.lit)).not.toEqual(before);
    expect(state.steps).toBe(3000);
  });
});
