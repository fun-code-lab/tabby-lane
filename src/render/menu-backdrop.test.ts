import { describe, expect, it } from 'vitest';
import { STREET_WIDTH } from '../art/tiles/street';
import { BASE_HEIGHT, BASE_WIDTH } from './scaling';
import { backdropFor, BACKDROPS, MENU_LEFT, MENU_RIGHT } from './menu-backdrop';

describe('menu backdrops', () => {
  it('keeps every view on the street and the cat on the field', () => {
    for (const { scroll, night, cat, pigeons } of Object.values(BACKDROPS)) {
      expect(scroll).toBeGreaterThanOrEqual(0);
      expect(scroll).toBeLessThanOrEqual(STREET_WIDTH - BASE_WIDTH);
      expect(night).toBeGreaterThanOrEqual(0);
      expect(night).toBeLessThanOrEqual(1);
      for (const at of [cat.at, ...pigeons]) {
        expect(at.x).toBeGreaterThan(0);
        expect(at.x).toBeLessThan(BASE_WIDTH);
        expect(at.y).toBeLessThan(BASE_HEIGHT);
      }
    }
  });

  it('puts the cat beside the tall menu cards', () => {
    for (const kind of ['settings', 'credits'] as const) {
      // The cat's sheet is 32 px wide, its anchor in the middle.
      const { at, scale } = BACKDROPS[kind].cat;
      const beside = at.x + 16 * scale <= MENU_LEFT || at.x - 16 * scale >= MENU_RIGHT;
      expect(beside, kind).toBe(true);
    }
  });

  it('follows the menu on top', () => {
    expect(backdropFor(['title'])).toBe('title');
    expect(backdropFor(['title', 'settings'])).toBe('settings');
    expect(backdropFor(['title', 'credits'])).toBe('credits');
    expect(backdropFor(['title', 'confirm'])).toBe('title');
    expect(backdropFor([])).toBe('title');
  });
});
