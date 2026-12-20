// The view of Biscuit Making places the owner and the cat where the bedroom's art has its bed
// (`src/art/tiles/bedroom.ts`). Art may not import the renderer, so the check lives here.
import { describe, expect, it } from 'vitest';
import { validateTilemap, validateTileset } from '../src/art/format';
import { CHEST_AT } from '../src/art/rigs/breathing';
import {
  BED,
  BEDROOM_HEIGHT,
  BEDROOM_WIDTH,
  bedroomMap,
  bedroomTiles,
  LAYER_BACK,
  LAYER_MIDDLE,
} from '../src/art/tiles/bedroom';
import { BASE_HEIGHT, BASE_WIDTH } from '../src/render/scaling';
import { CAT_AT, SCALE, SLEEPER_AT } from '../src/render/views/kneading';

describe('bedroom geometry', () => {
  it('fills the screen at twice its size and puts the owner on the mattress', () => {
    expect([BEDROOM_WIDTH * SCALE, BEDROOM_HEIGHT * SCALE]).toEqual([BASE_WIDTH, BASE_HEIGHT]);
    expect(SLEEPER_AT.y).toBe(BED.top);
    expect(SLEEPER_AT.x).toBeGreaterThan(BED.x);
    expect(SLEEPER_AT.x).toBeLessThan(BED.x + BED.w);
    // The cat sits over the chest.
    expect(CAT_AT.x).toBe(SLEEPER_AT.x + CHEST_AT.x);
    expect(CAT_AT.y).toBeLessThan(SLEEPER_AT.y);
  });

  it('is a valid map that covers the whole bedroom', () => {
    expect(validateTileset(bedroomTiles)).toEqual([]);
    expect(validateTilemap(bedroomMap, [bedroomTiles])).toEqual([]);
    expect(bedroomMap.layers).toHaveLength(2);
    expect((bedroomMap.layers[LAYER_BACK] ?? []).every((id) => id >= 0)).toBe(true);
    expect((bedroomMap.layers[LAYER_MIDDLE] ?? []).some((id) => id >= 0)).toBe(true);
    const used = new Set(bedroomMap.layers.flat());
    for (let id = 0; id < bedroomTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
  });
});
