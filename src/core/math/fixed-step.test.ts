import { describe, expect, it } from 'vitest';
import { createFixedStep, STEP_SECONDS } from './fixed-step';

describe('fixed-step', () => {
  it('caps catch-up at 5 steps and returns alpha', () => {
    const fs = createFixedStep();
    let n = 0;
    const count = (): void => {
      n++;
    };
    const alpha = fs.advance(STEP_SECONDS * 2.5, count);
    expect(n).toBe(2);
    expect(alpha).toBeCloseTo(0.5, 6);

    n = 0;
    const capped = fs.advance(10, count);
    expect(n).toBe(5);
    expect(capped).toBeGreaterThanOrEqual(0);
    expect(capped).toBeLessThan(1);
    // The dropped time does not come back on the next frame.
    n = 0;
    fs.advance(0, count);
    expect(n).toBe(0);
  });

  it('runs exact multiples without drift and ignores negative time', () => {
    const fs = createFixedStep();
    let n = 0;
    for (let i = 0; i < 600; i++) fs.advance(STEP_SECONDS, () => n++);
    expect(n).toBe(600);
    fs.advance(-1, () => n++);
    expect(n).toBe(600);
    fs.advance(STEP_SECONDS / 2, () => n++);
    expect(fs.alpha()).toBeCloseTo(0.5, 6);
    fs.reset();
    expect(fs.alpha()).toBe(0);
  });
});
