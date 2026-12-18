import { describe, expect, it } from 'vitest';
import { clampScroll, followScroll, parallaxScroll } from './camera';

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
});
