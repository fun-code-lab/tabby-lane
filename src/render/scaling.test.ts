import { describe, expect, it } from 'vitest';
import { BASE_HEIGHT, BASE_WIDTH, computeFieldLayout } from './scaling';

describe('computeFieldLayout', () => {
  it('picks the largest integer scale and centres the field', () => {
    expect(computeFieldLayout(1920, 1080)).toEqual({
      scale: 4,
      width: 1920,
      height: 1080,
      offsetX: 0,
      offsetY: 0,
    });
    expect(computeFieldLayout(1366, 768)).toEqual({
      scale: 2,
      width: 960,
      height: 540,
      offsetX: 203,
      offsetY: 114,
    });
    expect(computeFieldLayout(800, 400)).toEqual({
      scale: 1,
      width: BASE_WIDTH,
      height: BASE_HEIGHT,
      offsetX: 160,
      offsetY: 65,
    });
  });

  it('is limited by the tighter axis', () => {
    expect(computeFieldLayout(4000, 600).scale).toBe(2);
    expect(computeFieldLayout(600, 4000).scale).toBe(1);
  });

  it('never goes below 1, even when the viewport is smaller than the field', () => {
    const layout = computeFieldLayout(300, 100);
    expect(layout.scale).toBe(1);
    expect(layout.offsetX).toBeLessThan(0);
  });

  it('survives a degenerate viewport', () => {
    expect(computeFieldLayout(0, 0).scale).toBe(1);
    expect(computeFieldLayout(Number.NaN, 500).scale).toBe(1);
  });
});
