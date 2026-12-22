import { describe, expect, it } from 'vitest';
import { PLACE_REACH, SCREEN_W, STREET_SCREENS, STREET_W } from '../balance/street';
import { MINIGAME_IDS } from '../framework/minigame';
import { AREAS, PLACES, PLACE_IDS, placeById, placesOnStreet, type PlaceId } from './places';

/** The street of the whole game: 7 screens of 480 px (SPEC §7.4). */
const FULL_STREET_W = 7 * 480;
/** The street of the MVP build (P3): 4 screens. */
const MVP_STREET_W = 4 * SCREEN_W;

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

  it('MVP places sit in order without overlap and inside 4 screens', () => {
    const inOrder = [
      'lobby-door',
      'alley-box',
      'kitchen-window',
      'hallway-cat-flap',
      'manhole',
      'courtyard-gate',
      'bedroom-window',
    ] as const;
    expect(
      placesOnStreet(MVP_STREET_W)
        .map((p) => p.id)
        .sort(),
    ).toEqual([...inOrder].sort());
    const xs = inOrder.map((id) => placeById(id).x);
    xs.forEach((x, i) => {
      expect(x - PLACE_REACH).toBeGreaterThanOrEqual(0);
      expect(x + PLACE_REACH).toBeLessThanOrEqual(MVP_STREET_W);
      // Left to right, and the reach of one never touches the next.
      if (i > 0) expect(x - (xs[i - 1] ?? 0)).toBeGreaterThan(2 * PLACE_REACH);
    });
    // Every one of the four screens has a place.
    expect(new Set(xs.map((x) => Math.floor(x / SCREEN_W)))).toEqual(new Set([0, 1, 2, 3]));
  });

  it('filters the table by the length of the street', () => {
    expect(placesOnStreet(960).map((p) => p.id)).toEqual([
      'lobby-door',
      'kitchen-window',
      'manhole',
      'hallway-cat-flap',
      'alley-box',
    ]);
    // Every place, the den's alley box included (P5.S2 built it).
    expect(placesOnStreet(FULL_STREET_W).map((p) => p.id)).toEqual(PLACES.map((p) => p.id));
    expect(placeById('lobby-door').gate).toBe(0);
    expect(() => placeById('nowhere' as never)).toThrow();
  });

  it('all places sit in order without overlap within 7 screens', () => {
    expect(STREET_SCREENS).toBe(7);
    expect(STREET_W).toBe(FULL_STREET_W);
    // West to east, as the street is drawn (PLAN P4.S1): the vet clinic is at the very end.
    const inOrder: readonly PlaceId[] = [
      'lobby-door',
      'alley-box',
      'kitchen-window',
      'hallway-cat-flap',
      'manhole',
      'courtyard-gate',
      'bedroom-window',
      'library-door',
      'toy-shop-window',
      'living-room-window',
      'car-park-ramp',
      'building-site-fence',
      'street-lamp',
      'vet-clinic-door',
    ];
    expect([...placesOnStreet(STREET_W)].sort((a, b) => a.x - b.x).map((p) => p.id)).toEqual(
      inOrder,
    );
    const xs = inOrder.map((id) => placeById(id).x);
    xs.forEach((x, i) => {
      expect(x - PLACE_REACH).toBeGreaterThanOrEqual(0);
      expect(x + PLACE_REACH).toBeLessThanOrEqual(STREET_W);
      // The reaches of two neighbours never touch, and the street keeps its order.
      if (i > 0) expect(x - (xs[i - 1] ?? 0)).toBeGreaterThan(2 * PLACE_REACH);
    });
    // Every one of the seven screens has a place, and the vet clinic is on the last one.
    expect(new Set(xs.map((x) => Math.floor(x / SCREEN_W)))).toEqual(
      new Set([0, 1, 2, 3, 4, 5, 6]),
    );
    expect(Math.floor(placeById('vet-clinic-door').x / SCREEN_W)).toBe(STREET_SCREENS - 1);
    // The den's box is in the alley of the first screen, open from the start (FR-23).
    expect(placeById('alley-box').x).toBeLessThan(SCREEN_W);
    expect(placeById('alley-box').gate).toBe(0);
    expect(placesOnStreet(STREET_W).some((p) => p.id === 'alley-box')).toBe(true);
  });

  it('every place has an area, and the areas run from west to east', () => {
    const lastX = new Map<string, number>();
    const firstX = new Map<string, number>();
    for (const place of PLACES) {
      expect(AREAS).toContain(place.area);
      lastX.set(place.area, Math.max(lastX.get(place.area) ?? 0, place.x));
      firstX.set(place.area, Math.min(firstX.get(place.area) ?? Infinity, place.x));
    }
    // Areas are contiguous stretches: the next one starts after the previous one ends.
    AREAS.slice(1).forEach((area, i) => {
      const before = AREAS[i] ?? area;
      expect(firstX.get(area) ?? 0, area).toBeGreaterThan(lastX.get(before) ?? Infinity);
    });
  });
});
