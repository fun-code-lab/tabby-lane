import { describe, expect, it } from 'vitest';
import {
  clampScroll,
  followScroll,
  parallaxScroll,
  SHAFT_LOOK_UP,
  SHAFT_WATER_MARGIN,
  shaftScroll,
} from './camera';

describe('camera', () => {
  it('stays in whole pixels, clamped to the world, with a still middle zone', () => {
    // Clamped to the lobby.
    expect(clampScroll(-30, 480, 960)).toBe(0);
    expect(clampScroll(700, 480, 960)).toBe(480);
    expect(clampScroll(12.4, 480, 960)).toBe(12);
    // A world narrower than the view is centred.
    expect(clampScroll(0, 480, 400)).toBe(-40);

    // Inside the dead zone nothing moves; outside it follows just enough.
    expect(followScroll(100, 340, 480, 960)).toBe(100);
    const right = followScroll(100, 500, 480, 960);
    expect(right).toBeGreaterThan(100);
    expect(Number.isInteger(right)).toBe(true);
    expect(followScroll(300, 20, 480, 960)).toBeLessThan(300);
    // The cat at the far end of the lobby: the camera stops at the edge.
    expect(followScroll(0, 950, 480, 960)).toBeLessThanOrEqual(480);
    expect(followScroll(480, 5, 480, 960)).toBeGreaterThanOrEqual(0);
    // The target stays inside the view after following.
    for (const x of [10, 200, 480, 700, 940]) {
      const scroll = followScroll(0, x, 480, 960);
      expect(x).toBeGreaterThanOrEqual(scroll);
      expect(x).toBeLessThanOrEqual(scroll + 480);
    }
    expect(parallaxScroll(101, 0.85)).toBe(86);
  });

  it('keeps the cat, the ledge above it and the waterline on the screen in a shaft', () => {
    const view = 270;
    const world = 832;
    // The start: the cat on the floor, the water under the world.
    expect(shaftScroll(0, 816, 832, view, world)).toBe(world - view);
    // Whatever the cat and the water do, the cat has room above and its feet are in view; the
    // water is in view whenever it is near enough for both to fit.
    for (let feet = 104; feet <= 816; feet += 24) {
      for (let water = 152; water <= 832; water += 20) {
        for (const from of [0, 300, world - view]) {
          const top = shaftScroll(from, feet, water, view, world);
          expect(Number.isInteger(top)).toBe(true);
          expect(top).toBeGreaterThanOrEqual(0);
          expect(top).toBeLessThanOrEqual(world - view);
          const room = Math.min(SHAFT_LOOK_UP, feet);
          expect(feet - top, `cat ${String(feet)} water ${String(water)}`).toBeGreaterThanOrEqual(
            room,
          );
          expect(feet).toBeLessThan(top + view);
          if (water > feet && water - feet <= view - SHAFT_LOOK_UP - SHAFT_WATER_MARGIN) {
            // The line is in view, with its margin unless the world ends there.
            const edge = Math.min(world, top + view - SHAFT_WATER_MARGIN);
            expect(water, `cat ${String(feet)} water ${String(water)}`).toBeLessThanOrEqual(
              water === world ? world : edge,
            );
          }
        }
      }
    }
    // Water touching the cat's feet: still the ledge above and the line in view.
    const top = shaftScroll(300, 500, 500, view, world);
    expect(500 - top).toBeGreaterThanOrEqual(SHAFT_LOOK_UP);
    expect(500 + SHAFT_WATER_MARGIN).toBeLessThanOrEqual(top + view);
  });
});
