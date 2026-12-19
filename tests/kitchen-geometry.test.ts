// The kitchen rules (`src/core/minigames/kitchen/world.ts`) put the platforms where the kitchen
// art (`src/art/tiles/kitchen.ts`) draws them. Core may not import art, so the check lives here.
import { describe, expect, it } from 'vitest';
import {
  HOB_BURNERS,
  KITCHEN_FLOOR_Y,
  KITCHEN_HEIGHT,
  KITCHEN_PLATFORMS,
  KITCHEN_WIDTH,
  KITCHEN_WINDOW,
  kitchenMap,
  kitchenTiles,
  LAYER_BACK,
  LAYER_MIDDLE,
} from '../src/art/tiles/kitchen';
import { validateTilemap, validateTileset } from '../src/art/format';
import {
  FLOOR_Y,
  HAZARDS,
  KITCHEN_H,
  KITCHEN_W,
  LEDGES,
  START_X,
  START_Y,
} from '../src/core/minigames/kitchen';

describe('kitchen geometry', () => {
  it('draws every platform of the rules where the cat stands on it', () => {
    expect([KITCHEN_WIDTH, KITCHEN_HEIGHT]).toEqual([KITCHEN_W, KITCHEN_H]);
    expect(KITCHEN_FLOOR_Y).toBe(FLOOR_Y);
    const solid = Object.values(LEDGES).filter((ledge) => ledge.y < FLOOR_Y);
    const drawn = KITCHEN_PLATFORMS.map(({ id, x, w, y }) => `${id} ${x} ${w} ${y}`).sort();
    expect(drawn).toEqual(solid.map(({ id, x, w, y }) => `${id} ${x} ${w} ${y}`).sort());
    // One-way planks are the shelves; counters and the fridge stand on the floor.
    for (const platform of KITCHEN_PLATFORMS) {
      const ledge = solid.find((candidate) => candidate.id === platform.id);
      expect(platform.kind === 'shelf', platform.id).toBe(ledge?.oneWay);
    }
    const hob = HAZARDS.filter((h) => h.kind === 'steam' && h.y === LEDGES.hob.y);
    expect([...HOB_BURNERS]).toEqual(hob.map((h) => h.x));
    // The cat starts inside the window it has just come through.
    expect(START_X).toBeGreaterThan(KITCHEN_WINDOW.x);
    expect(START_X).toBeLessThan(KITCHEN_WINDOW.x + KITCHEN_WINDOW.w);
    expect(KITCHEN_WINDOW.y).toBeLessThan(START_Y);
  });

  it('is a valid map that covers the whole room', () => {
    expect(validateTileset(kitchenTiles)).toEqual([]);
    expect(validateTilemap(kitchenMap, [kitchenTiles])).toEqual([]);
    expect(kitchenMap.layers).toHaveLength(2);
    expect((kitchenMap.layers[LAYER_BACK] ?? []).every((id) => id >= 0)).toBe(true);
    expect((kitchenMap.layers[LAYER_MIDDLE] ?? []).some((id) => id >= 0)).toBe(true);
    const used = new Set(kitchenMap.layers.flat());
    for (let id = 0; id < kitchenTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
  });
});
