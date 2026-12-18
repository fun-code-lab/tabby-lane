import { describe, expect, it } from 'vitest';
import { EASE_IN_OUT, EASE_OUT, sampleTable } from './tables';

describe('tables', () => {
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
