import { describe, expect, it } from 'vitest';
import { contrastRatio, luminance } from './contrast';

describe('contrast', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 6);
    expect(contrastRatio('#336699', '#336699')).toBeCloseTo(1, 10);
    expect(luminance('#808080')).toBeCloseTo(0.2159, 4);
    expect(luminance('#ff0000')).toBeCloseTo(0.2126, 6);
    expect(luminance('#e07b2a')).toBeCloseTo(0.3018, 4);
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });
});
