// The street rules (`src/core/street`, `src/core/balance/street.ts`) stand where the street art of
// P2.S10 (`src/art/tiles/street.ts`) draws things. Core may not import art, so the check lives
// here, as for the lobby (`box-trip-geometry.test.ts`).
import { describe, expect, it } from 'vitest';
import {
  SIDEWALK_TOP,
  STREET_FRONTS,
  STREET_HEIGHT,
  STREET_PROPS,
  STREET_WIDTH,
  STREET_WINDOWS,
  WALK_Y,
} from '../src/art/tiles/street';
import {
  GROUND_Y,
  LIT_WINDOWS,
  PIGEON_LINES,
  PIGEON_LINE_MIN,
  PIGEON_LINE_STEP,
  PLACE_REACH,
  START_X,
  STREET_H,
  STREET_W,
} from '../src/core/balance/street';
import { placesOnStreet } from '../src/core/street/places';

describe('street geometry', () => {
  it('matches the street art: size, pavement, places, windows', () => {
    expect([STREET_W, STREET_H]).toEqual([STREET_WIDTH, STREET_HEIGHT]);
    expect(GROUND_Y).toBe(WALK_Y);
    expect(LIT_WINDOWS).toBe(STREET_WINDOWS.length);

    // The art draws exactly the places this street has, at the same x.
    const places = placesOnStreet(STREET_W);
    const drawn = new Map(STREET_FRONTS.map((f) => [f.place, f.x]));
    expect(drawn).toEqual(new Map(places.map((p) => [p.id, p.x])));
    expect(STREET_FRONTS).toHaveLength(places.length);

    // The cat starts left of the first place and out of its reach.
    expect(START_X).toBeLessThan((places[0]?.x ?? 0) - PLACE_REACH);
  });

  it('the pigeons stand on the pavement and the furniture against the buildings', () => {
    for (let line = 0; line < PIGEON_LINES; line++) {
      const y = PIGEON_LINE_MIN + PIGEON_LINE_STEP * line;
      expect(y).toBeGreaterThan(SIDEWALK_TOP);
      // Above the kerb, which starts 16 px under the last pavement row.
      expect(y).toBeLessThan(SIDEWALK_TOP + 3 * 16 + 4);
    }
    for (const prop of STREET_PROPS) expect(prop.y).toBeLessThan(GROUND_Y);
  });
});
