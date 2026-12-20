// The courtyard rules (`src/core/minigames/kittens/world.ts`) put the planks, the floor and the
// hazards where the courtyard art (`src/art/tiles/courtyard.ts`) draws them. Core may not import
// art, so the check lives here.
import { describe, expect, it } from 'vitest';
import { validateTilemap, validateTileset } from '../src/art/format';
import {
  CELLAR,
  COURTYARD_BENCH,
  COURTYARD_FLOOR_Y,
  COURTYARD_HEIGHT,
  COURTYARD_SHELF,
  COURTYARD_WIDTH,
  courtyardMap,
  courtyardTiles,
  GATE,
  LAYER_BACK,
  LAYER_MIDDLE,
} from '../src/art/tiles/courtyard';
import {
  BENCH,
  COURTYARD_H,
  COURTYARD_W,
  FLOOR_Y,
  HAZARD_ZONES,
  SHELF,
} from '../src/core/minigames/kittens';

describe('courtyard geometry', () => {
  it('draws the planks, the floor, the cellar stairs and the gate where the rules have them', () => {
    expect([COURTYARD_WIDTH, COURTYARD_HEIGHT]).toEqual([COURTYARD_W, COURTYARD_H]);
    expect(COURTYARD_FLOOR_Y).toBe(FLOOR_Y);
    expect(COURTYARD_BENCH).toEqual(BENCH);
    expect(COURTYARD_SHELF).toEqual(SHELF);
    expect(CELLAR).toEqual({ x: HAZARD_ZONES.edge.x, w: HAZARD_ZONES.edge.w });
    expect(GATE).toEqual({ x: HAZARD_ZONES.gate.x, w: HAZARD_ZONES.gate.w });
  });

  it('is a valid map that covers the whole courtyard', () => {
    expect(validateTileset(courtyardTiles)).toEqual([]);
    expect(validateTilemap(courtyardMap, [courtyardTiles])).toEqual([]);
    expect(courtyardMap.layers).toHaveLength(2);
    expect((courtyardMap.layers[LAYER_BACK] ?? []).every((id) => id >= 0)).toBe(true);
    expect((courtyardMap.layers[LAYER_MIDDLE] ?? []).some((id) => id >= 0)).toBe(true);
    const used = new Set(courtyardMap.layers.flat());
    for (let id = 0; id < courtyardTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
  });
});
