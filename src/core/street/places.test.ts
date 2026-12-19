import { describe, expect, it } from 'vitest';
import { MINIGAME_IDS } from '../framework/minigame';
import { PLACES, PLACE_IDS, placeById, placesOnStreet } from './places';

/** The street of the whole game: 7 screens of 480 px (SPEC §7.4). */
const FULL_STREET_W = 7 * 480;

describe('places', () => {
  it('every place of the table has a minigame id or den, a gate and a position', () => {
    expect(PLACES.map((p) => p.id)).toEqual([...PLACE_IDS]);
    for (const place of PLACES) {
      // A place opens a minigame, except the den (the alley box).
      if (place.minigame === null) expect(place.id).toBe('alley-box');
      else expect(MINIGAME_IDS).toContain(place.minigame);
      expect(Number.isInteger(place.gate)).toBe(true);
      expect(place.gate).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(place.x)).toBe(true);
      expect(place.x).toBeGreaterThan(0);
      expect(place.x).toBeLessThan(FULL_STREET_W);
    }
    // Each minigame has exactly one place; places do not overlap (their reach is 20 px).
    const minigames = PLACES.flatMap((p) => (p.minigame === null ? [] : [p.minigame]));
    expect(new Set(minigames).size).toBe(minigames.length);
    const xs = PLACES.map((p) => p.x).sort((a, b) => a - b);
    xs.slice(1).forEach((x, i) => {
      expect(x - (xs[i] ?? 0)).toBeGreaterThanOrEqual(40);
    });
  });

  it('filters the table by the length of the street', () => {
    expect(placesOnStreet(960).map((p) => p.id)).toEqual([
      'lobby-door',
      'kitchen-window',
      'manhole',
    ]);
    expect(placesOnStreet(FULL_STREET_W)).toHaveLength(PLACES.length);
    expect(placeById('lobby-door').gate).toBe(0);
    expect(() => placeById('nowhere' as never)).toThrow();
  });
});
