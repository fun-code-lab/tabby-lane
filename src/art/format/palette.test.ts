import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { PALETTE, PALETTE_CHARS, paletteEntry, paletteRole, validatePalette } from './index';

describe('palette', () => {
  it('has 32 distinct colours with roles', () => {
    expect(PALETTE).toHaveLength(32);
    expect(new Set(PALETTE.map((e) => e.hex)).size).toBe(32);
    expect(new Set(PALETTE.map((e) => e.name)).size).toBe(32);
    expect(PALETTE.map((e) => e.char).join('')).toBe(PALETTE_CHARS);
    for (const entry of PALETTE) {
      expect(entry.hex).toMatch(/^#[0-9a-f]{6}$/);
      expect(entry.role).toBeTruthy();
    }
    for (const role of [
      'outline',
      'fur',
      'skin',
      'clothes',
      'warm',
      'cool',
      'highlight',
    ] as const) {
      expect(paletteRole(role).length, role).toBeGreaterThan(0);
    }
    expect(validatePalette()).toEqual([]);
    expect(paletteEntry('.')).toBeUndefined();
    expect(paletteEntry('v')?.name).toBe('lamp');
  });

  it('keeps the contrast pairs above 3:1', () => {
    const fills = PALETTE.filter(
      (e) => ['fur', 'skin', 'clothes', 'highlight'].includes(e.role) && e.shade !== true,
    );
    const backdrops = PALETTE.filter((e) => (e.role === 'warm' || e.role === 'cool') && !e.far);
    const furFills = fills.filter((e) => e.role === 'fur');
    expect(fills.length).toBeGreaterThan(10);
    expect(backdrops.length).toBeGreaterThan(5);

    // Outline vs fill: every outline colour against every non-shade fill.
    for (const outline of paletteRole('outline')) {
      for (const fill of fills) {
        expect(
          contrastRatio(outline.hex, fill.hex),
          `${outline.name} vs ${fill.name}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
    // The cat's furs vs every near background colour of the warm and cool ranges.
    for (const fur of furFills) {
      for (const backdrop of backdrops) {
        expect(
          contrastRatio(fur.hex, backdrop.hex),
          `${fur.name} vs ${backdrop.name}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
