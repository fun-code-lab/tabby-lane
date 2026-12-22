// The toy shop rules (`src/core/minigames/plush-shop/world.ts`) put the cat, the cans, the clerk
// and the stockroom door where the shop art (`src/art/tiles/shop.ts`) draws them, and the sprites
// have the sizes the rules need. Core may not import art, so the check lives here.
import { describe, expect, it } from 'vitest';
import { artRegistry, NO_TILE, TILE_SIZE, validateTilemap, validateTileset } from '../src/art';
import { canStand, STAND } from '../src/art/sprites/plush-shop';
import {
  COUNTER,
  LAYER_BACK,
  LAYER_MIDDLE,
  SHELF_Y,
  SHOP_FLOOR_Y,
  SHOP_HEIGHT,
  SHOP_WIDTH,
  shopMap,
  shopTiles,
  STAGE_BACK_Y,
  STAGE_FRONT_Y,
  STOCKROOM_DOOR,
} from '../src/art/tiles/shop';
import {
  CAN_STAND_H,
  CANS,
  CLERK_X,
  FLOOR_Y,
  SECTION_COUNT,
  SECTION_W,
  SHOP_H,
  SHOP_W,
  STOCKROOM_X,
} from '../src/core/minigames/plush-shop';
import { plushSpots } from '../src/render/views/plush-shop';

/** The pixel of a layer at (x, y): a character of the palette, or `.` where it is empty. */
function pixel(layer: number, x: number, y: number): string {
  const id =
    shopMap.layers[layer]?.[Math.floor(y / TILE_SIZE) * shopMap.width + Math.floor(x / TILE_SIZE)];
  if (id === undefined || id === NO_TILE) return '.';
  return shopTiles.tiles[id]?.[y % TILE_SIZE]?.charAt(x % TILE_SIZE) ?? '.';
}

describe('shop geometry', () => {
  it('is a valid map of the size of the rules, with no tile unused', () => {
    expect([SHOP_WIDTH, SHOP_HEIGHT]).toEqual([SHOP_W, SHOP_H]);
    expect(SHOP_FLOOR_Y).toBe(FLOOR_Y);
    expect(validateTileset(shopTiles)).toEqual([]);
    expect(validateTilemap(shopMap, [shopTiles])).toEqual([]);
    expect(shopMap.layers).toHaveLength(2);
    expect((shopMap.layers[LAYER_BACK] ?? []).every((id) => id >= 0)).toBe(true);
    const used = new Set(shopMap.layers.flat());
    for (let id = 0; id < shopTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain('shop');
  });

  it('draws a stage the cat walks along, deeper than the plush cats behind it', () => {
    // The bright back edge of the stage is behind the cat's line, the sill is in front of it.
    expect(STAGE_BACK_Y).toBeLessThan(FLOOR_Y);
    expect(FLOOR_Y).toBeLessThan(STAGE_FRONT_Y);
    for (const x of [8, 300, 700, 952]) {
      expect(pixel(LAYER_MIDDLE, x, STAGE_BACK_Y), `x ${String(x)}`).toBe('c');
      expect(pixel(LAYER_MIDDLE, x, FLOOR_Y), `x ${String(x)}`).not.toBe('.');
      expect(pixel(LAYER_MIDDLE, x, STAGE_FRONT_Y), `x ${String(x)}`).toBe('c');
    }
    // The plush cats of the front row stand on the stage, a little behind the cat's feet.
    for (const spot of plushSpots().filter((s) => s.row === 'front')) {
      expect(spot.y).toBeGreaterThanOrEqual(STAGE_BACK_Y);
      expect(spot.y).toBeLessThan(FLOOR_Y);
    }
    // The ones on the shelves stand on the boards.
    for (const spot of plushSpots().filter((s) => s.row !== 'front')) {
      expect(SHELF_Y).toContain(spot.y);
      expect(pixel(LAYER_BACK, spot.x, spot.y), `${String(spot.x)},${String(spot.y)}`).toBe('c');
    }
  });

  it('puts every can on a stand of the height the rules give it, on the cat\u2019s line', () => {
    expect(STAND.h).toBe(CAN_STAND_H);
    for (const can of CANS) {
      // The stand's top is at the can's feet, and the stand stands on the cat's line.
      expect(can.y + STAND.h).toBe(FLOOR_Y);
      expect(can.x).toBeGreaterThan(0);
      expect(can.x).toBeLessThan(SHOP_W);
    }
    expect(canStand.anchor.y).toBe(STAND.h + 1);
  });

  it('seats the clerk behind the counter, and puts the stockroom door where the goal is', () => {
    // She stands behind the counter, which hides her legs and is not in front of the stage.
    expect(CLERK_X).toBeGreaterThan(COUNTER.x);
    expect(CLERK_X).toBeLessThan(COUNTER.x + COUNTER.w);
    expect(COUNTER.y).toBeLessThan(STAGE_BACK_Y);
    expect(pixel(LAYER_MIDDLE, CLERK_X, COUNTER.y + 6)).not.toBe('.');
    expect(pixel(LAYER_BACK, CLERK_X, COUNTER.y + 6)).not.toBe('.');
    // The door is over the stockroom x and reaches down to the back of the stage.
    expect(STOCKROOM_DOOR.x).toBeLessThanOrEqual(STOCKROOM_X);
    expect(STOCKROOM_DOOR.x + STOCKROOM_DOOR.w).toBeGreaterThan(STOCKROOM_X);
    expect(STOCKROOM_DOOR.y + STOCKROOM_DOOR.h).toBe(STAGE_BACK_Y);
    // It is dark inside: night ink, clearly different from the wall round it.
    expect(pixel(LAYER_BACK, STOCKROOM_X, STOCKROOM_DOOR.y + 4)).toBe('1');
  });

  it('has a section of plush cats under every 64 px of the window', () => {
    expect(SECTION_COUNT * SECTION_W).toBe(SHOP_W);
    const sections = new Set(plushSpots().map((spot) => spot.section));
    expect(sections.size).toBe(SECTION_COUNT);
  });
});
