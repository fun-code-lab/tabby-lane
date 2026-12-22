// The Hoist rules (`src/core/minigames/hoist/world.ts`, `hazards.ts`, `cage.ts`) put the decks, the
// ladders, the blocks, the shaft and the moving pieces where the building site and its sprites
// (`src/art/tiles/building-site.ts`, `src/art/sprites/building-site.ts`) draw them. Core may not
// import art, so the check lives here.
import { describe, expect, it } from 'vitest';
import {
  artRegistry,
  frameBounds,
  NO_TILE,
  TILE_SIZE,
  validateTilemap,
  validateTileset,
  type Frame,
} from '../src/art';
import {
  BUCKET,
  CAGE,
  CAGE_FLOOR_ROW,
  hoistCage,
  LAMP,
  PLANK,
  siteBucket,
  swingPlank,
} from '../src/art/sprites/building-site';
import {
  buildingSiteMap,
  buildingSiteTiles,
  LAYER_MIDDLE,
  SITE_BLOCKS,
  SITE_DECK_H,
  SITE_FLOOR_GAP,
  SITE_GROUND_Y,
  SITE_HEIGHT,
  SITE_LADDER_W,
  SITE_LADDER_X,
  SITE_MAST_X,
  SITE_SHAFT_W,
  SITE_SHAFT_X,
  SITE_STOP_FLOORS,
  SITE_TOP_FLOOR,
  SITE_WALL_LEFT,
  SITE_WIDTH,
  siteDeckY,
} from '../src/art/tiles/building-site';
import { DIFFICULTIES } from '../src/core/balance/difficulty';
import {
  BLOCKS,
  BUCKET_SIZE,
  CAGE_W,
  CAGE_X,
  DECK_H,
  deckY,
  FLOOR_GAP,
  GROUND_Y,
  HOIST_FLOORS,
  LADDER_W,
  LADDER_X,
  LADDERS,
  MAST_X,
  PLANK_H,
  PLANK_W,
  SHAFT_W,
  SHAFT_X,
  SITE_H,
  SITE_W,
  TOP_FLOOR,
  WALL_LEFT,
  blockTop,
  createHoist,
} from '../src/core/minigames/hoist';

/** The pixel of a layer at (x, y): a character of the palette, or `.` when empty. */
function pixel(layer: number, x: number, y: number): string {
  const tile =
    buildingSiteMap.layers[layer]?.[
      Math.floor(y / TILE_SIZE) * buildingSiteMap.width + Math.floor(x / TILE_SIZE)
    ];
  if (tile === undefined || tile === NO_TILE) return '.';
  return buildingSiteTiles.tiles[tile]?.[y % TILE_SIZE]?.charAt(x % TILE_SIZE) ?? '.';
}

const frameOf = (sheet: { animations: Record<string, { frames: readonly Frame[] }> }): Frame => {
  const frame = Object.values(sheet.animations)[0]?.frames[0];
  if (frame === undefined) throw new Error('no frame');
  return frame;
};

describe('building site geometry', () => {
  it('is as big as the rules say, with the wall, the shaft and the mast where they are', () => {
    expect([SITE_WIDTH, SITE_HEIGHT]).toEqual([SITE_W, SITE_H]);
    expect(buildingSiteMap.width * TILE_SIZE).toBe(SITE_W);
    expect(buildingSiteMap.height * TILE_SIZE).toBe(SITE_H);
    expect(SITE_GROUND_Y).toBe(GROUND_Y);
    expect(SITE_FLOOR_GAP).toBe(FLOOR_GAP);
    expect(SITE_DECK_H).toBe(DECK_H);
    expect(SITE_TOP_FLOOR).toBe(TOP_FLOOR);
    expect([SITE_WALL_LEFT, SITE_SHAFT_X, SITE_SHAFT_W, SITE_MAST_X]).toEqual([
      WALL_LEFT,
      SHAFT_X,
      SHAFT_W,
      MAST_X,
    ]);
    for (let floor = 0; floor <= TOP_FLOOR; floor++) expect(siteDeckY(floor)).toBe(deckY(floor));
    expect(SITE_STOP_FLOORS).toEqual(HOIST_FLOORS);
  });

  it('paints the top of every deck on its row, from the wall to the shaft, and none inside it', () => {
    for (let floor = 1; floor <= TOP_FLOOR; floor++) {
      const y = deckY(floor);
      for (let x = WALL_LEFT; x < SHAFT_X; x += 7) {
        expect(pixel(LAYER_MIDDLE, x, y), `deck ${String(floor)} at ${String(x)}`).not.toBe('.');
        expect(pixel(LAYER_MIDDLE, x, y + DECK_H - 1)).not.toBe('.');
      }
      // The cage runs where the deck ends: nothing of the scenery is its floor.
      for (const x of [SHAFT_X + 8, SHAFT_X + 30, SHAFT_X + 50]) {
        expect(pixel(LAYER_MIDDLE, x, y), `shaft at ${String(x)}`).toBe('.');
      }
    }
    // The ground is painted all along, and the cat's line above it is bare.
    for (const x of [20, 240, 470]) {
      expect(pixel(LAYER_MIDDLE, x, GROUND_Y)).not.toBe('.');
      expect(pixel(LAYER_MIDDLE, x, GROUND_Y + 8)).not.toBe('.');
    }
  });

  it('draws every ladder where the rules have it, rails over its whole height', () => {
    expect(SITE_LADDER_W).toBe(LADDER_W);
    expect(SITE_LADDER_X).toEqual(LADDER_X);
    LADDERS.forEach((ladder, k) => {
      for (let y = ladder.y; y < ladder.y + ladder.h; y += 3) {
        expect(pixel(LAYER_MIDDLE, ladder.x, y), `ladder ${String(k)} left at ${String(y)}`).toBe(
          'f',
        );
        expect(pixel(LAYER_MIDDLE, ladder.x + ladder.w - 1, y), `right at ${String(y)}`).toBe('f');
      }
    });
  });

  it('paints the blocks as whole rectangles on their floors', () => {
    expect(SITE_BLOCKS).toEqual(
      BLOCKS.map((b) => ({ id: b.id, floor: b.floor, x: b.x, w: b.w, h: b.h })),
    );
    for (const block of BLOCKS) {
      for (let y = blockTop(block); y < blockTop(block) + block.h; y++) {
        for (let x = block.x; x < block.x + block.w; x++) {
          expect(pixel(LAYER_MIDDLE, x, y), `${block.id} at ${String(x)},${String(y)}`).not.toBe(
            '.',
          );
        }
      }
    }
  });

  it('draws the mast and a numbered plate at every stop of the hoist', () => {
    const plates = new Set<string>();
    for (const floor of HOIST_FLOORS) {
      let plate = '';
      for (let y = deckY(floor) - 30; y < deckY(floor) - 16; y++) {
        for (let x = SITE_MAST_X + 4; x < SITE_MAST_X + 16; x++) plate += pixel(LAYER_MIDDLE, x, y);
      }
      expect(plate.includes('u'), `plate ${String(floor)}`).toBe(true);
      plates.add(plate);
    }
    expect(plates.size).toBe(HOIST_FLOORS.length);
    for (const y of [10, 400, 900]) {
      expect(pixel(LAYER_MIDDLE, SITE_MAST_X + 10, y)).not.toBe('.');
    }
  });

  it('draws the cage the size of the rules, its floor on the anchor row', () => {
    expect(CAGE.w).toBe(CAGE_W);
    expect(CAGE_X).toBe(SITE_SHAFT_X);
    expect(CAGE.floor).toBe(DECK_H);
    expect(hoistCage.anchor).toEqual({ x: 1, y: CAGE_FLOOR_ROW });
    for (const animation of Object.values(hoistCage.animations)) {
      for (const frame of animation.frames) {
        const bounds = frameBounds(frame);
        expect(bounds && bounds.right - bounds.left + 1).toBe(CAGE.w + 2);
        // The outline's last row is under the floor; the floor's top row is the anchor row.
        expect(bounds && bounds.bottom - CAGE_FLOOR_ROW).toBe(CAGE.floor);
        // The floor is a continuous surface of stripes.
        const row = frame[CAGE_FLOOR_ROW] ?? '';
        expect(row.slice(1, CAGE.w + 1).includes('.')).toBe(false);
      }
    }
    expect(LAMP.w).toBeGreaterThan(0);
  });

  it('draws planks and buckets at the size the rules hit with', () => {
    expect(PLANK).toEqual({ w: PLANK_W, h: PLANK_H });
    expect(BUCKET).toEqual({ w: BUCKET_SIZE, h: BUCKET_SIZE });
    const plank = frameBounds(frameOf(swingPlank));
    expect(plank && [plank.right - plank.left + 1, plank.bottom - plank.top + 1]).toEqual([
      PLANK_W + 2,
      PLANK_H + 2,
    ]);
    expect(swingPlank.anchor).toEqual({ x: 1, y: 1 });
    // A bucket's box sits under its streaks; the anchor is the top-left of the box.
    const lying = siteBucket.animations.lie?.frames[0] ?? [];
    const bounds = frameBounds(lying);
    expect(bounds?.bottom).toBe(siteBucket.anchor.y + BUCKET_SIZE);
    expect(bounds && bounds.right - bounds.left + 1).toBeLessThanOrEqual(BUCKET_SIZE + 2);
  });

  it('is a valid tileset and tilemap, registered, with every level placing hazards on decks', () => {
    expect(validateTileset(buildingSiteTiles)).toEqual([]);
    expect(validateTilemap(buildingSiteMap, [buildingSiteTiles])).toEqual([]);
    expect(artRegistry.tilemaps).toContain(buildingSiteMap);
    for (const difficulty of DIFFICULTIES) {
      const state = createHoist(1, difficulty);
      expect(state.planks.length).toBeGreaterThan(0);
      for (const plank of state.planks) {
        expect(plank.floor).toBeGreaterThanOrEqual(1);
        expect(plank.floor).toBeLessThanOrEqual(TOP_FLOOR);
      }
      for (const bucket of state.buckets) {
        expect(pixel(LAYER_MIDDLE, 240, deckY(bucket.floor)), bucket.id).not.toBe('.');
      }
    }
  });
});
