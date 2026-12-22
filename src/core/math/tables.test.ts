import { describe, expect, it } from 'vitest';
import {
  CIRCLE_COS,
  CIRCLE_STEPS,
  circleCos,
  circleSin,
  EASE_IN_OUT,
  EASE_OUT,
  sampleTable,
} from './tables';

describe('tables', () => {
  it('the circle table is one turn of a unit circle', () => {
    expect(CIRCLE_COS).toHaveLength(CIRCLE_STEPS);
    for (let k = 0; k < CIRCLE_STEPS; k++) {
      const c = circleCos(k);
      const s = circleSin(k);
      expect(Math.abs(c * c + s * s - 1)).toBeLessThan(1e-5);
      // Symmetries of the circle: cos(−θ) = cos θ, sin(θ + half turn) = −sin θ.
      expect(circleCos(-k)).toBe(c);
      expect(circleSin(k + CIRCLE_STEPS / 2)).toBeCloseTo(-s, 6);
    }
    expect([circleCos(0), circleSin(0)]).toEqual([1, 0]);
    expect([circleCos(16), circleSin(16)]).toEqual([0, 1]);
    expect([circleCos(32), circleSin(48)]).toEqual([-1, -1]);
    expect(circleCos(64 * 3 + 8)).toBe(circleCos(8));
    expect(circleSin(-16)).toBe(-1);
  });

  it('samples with interpolation and clamps t', () => {
    expect(sampleTable(EASE_IN_OUT, 0)).toBe(0);
    expect(sampleTable(EASE_IN_OUT, 1)).toBe(1);
    expect(sampleTable(EASE_IN_OUT, 0.5)).toBe(0.5);
    expect(sampleTable(EASE_IN_OUT, -3)).toBe(0);
    expect(sampleTable(EASE_IN_OUT, 7)).toBe(1);
    expect(sampleTable([0, 10], 0.25)).toBe(2.5);
    expect(sampleTable([4], 0.7)).toBe(4);
    expect(() => sampleTable([], 0.5)).toThrow();
    for (const t of [EASE_IN_OUT, EASE_OUT]) {
      for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThanOrEqual(t[i - 1] ?? 0);
    }
  });
});
