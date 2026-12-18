import { describe, expect, it } from 'vitest';
import { starsFor } from './stars';

const result = (cleared: boolean, cans: number, mastery: boolean) => ({
  cleared,
  cans,
  cansTotal: 3,
  mastery,
});

describe('starsFor', () => {
  it('1, 2 and 3 stars from cleared, cans and mastery', () => {
    // Not cleared: nothing, whatever else happened.
    expect(starsFor(result(false, 0, false))).toBe(0);
    expect(starsFor(result(false, 3, true))).toBe(0);
    // 1 = cleared.
    expect(starsFor(result(true, 0, false))).toBe(1);
    expect(starsFor(result(true, 2, false))).toBe(1);
    // Mastery without every can is still 1 star.
    expect(starsFor(result(true, 2, true))).toBe(1);
    // 2 = cleared with every can.
    expect(starsFor(result(true, 3, false))).toBe(2);
    // 3 = cleared with every can and mastery.
    expect(starsFor(result(true, 3, true))).toBe(3);
  });
});
