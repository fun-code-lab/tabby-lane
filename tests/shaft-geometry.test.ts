// The shaft rules (`src/core/minigames/rising-water/world.ts`) put the ledges, the pipes, the ladder
// and the hatch where the shaft art (`src/art/tiles/shaft.ts`) draws them. Core may not import art,
// so the check lives here.
import { describe, expect, it } from 'vitest';
import { artRegistry } from '../src/art';
import { TRANSPARENT, validateTilemap, validateTileset } from '../src/art/format';
import {
  shaftPlatform,
  PLATFORM_THICKNESS,
  PLATFORM_WIDTHS,
  shaftCrate,
} from '../src/art/sprites/shaft';
import {
  CLIMB_SHAPES,
  HATCH_SHAPE,
  LAYER_BACK,
  LAYER_MIDDLE,
  LEDGE_SHAPES,
  SHAFT_HEIGHT,
  SHAFT_LEDGE_H,
  SHAFT_WALL_LEFT,
  SHAFT_WALL_RIGHT,
  SHAFT_WIDTH,
  shaftMap,
  shaftTiles,
} from '../src/art/tiles/shaft';
import {
  CLIMBABLES,
  CRATE_W,
  HATCH,
  LEDGE_H,
  LEDGE_IDS,
  LEDGES,
  MOVER_W,
  SHAFT_H,
  SHAFT_W,
  WALL_LEFT,
  WALL_RIGHT,
} from '../src/core/minigames/rising-water';

/** The character painted at (x, y) of a layer of the shaft, `.` where there is no tile. */
function paintedAt(layer: number, x: number, y: number): string {
  const id = shaftMap.layers[layer]?.[Math.floor(y / 16) * shaftMap.width + Math.floor(x / 16)];
  if (id === undefined || id < 0) return TRANSPARENT;
  return shaftTiles.tiles[id]?.[y % 16]?.charAt(x % 16) ?? TRANSPARENT;
}

describe('shaft geometry', () => {
  it('is as big as the rules say, with the walls where they are', () => {
    expect([SHAFT_WIDTH, SHAFT_HEIGHT]).toEqual([SHAFT_W, SHAFT_H]);
    expect([SHAFT_WALL_LEFT, SHAFT_WALL_RIGHT]).toEqual([WALL_LEFT, WALL_RIGHT]);
    expect(SHAFT_LEDGE_H).toBe(LEDGE_H);
    expect(PLATFORM_THICKNESS).toBe(LEDGE_H);
  });

  it('draws every ledge, in the order of the rules, with their kind and place', () => {
    expect(LEDGE_SHAPES).toHaveLength(LEDGE_IDS.length);
    LEDGE_IDS.forEach((id, i) => {
      const ledge = LEDGES[id];
      const shape = LEDGE_SHAPES[i];
      const kind = id === 'floor' ? 'floor' : ledge.oneWay ? 'grate' : 'brick';
      expect(shape, id).toEqual({ kind, x: ledge.x, w: ledge.w, y: ledge.y });
    });
  });

  it('paints the top of each ledge on its row and the air above it empty', () => {
    for (const shape of LEDGE_SHAPES) {
      for (let x = shape.x; x < shape.x + shape.w; x++) {
        expect(
          paintedAt(LAYER_MIDDLE, x, shape.y),
          `${shape.kind} ${String(shape.y)} at ${String(x)}`,
        ).not.toBe(TRANSPARENT);
        // Nothing of the ledge is painted above it (a pipe or the hatch stands on it).
        const standsOn =
          CLIMB_SHAPES.some((c) => x >= c.x - 2 && x < c.x + c.w + 2) ||
          (x >= HATCH.x - 4 && x < HATCH.x + HATCH.w + 4);
        if (standsOn) continue;
        expect(
          paintedAt(LAYER_MIDDLE, x, shape.y - 1),
          `above ${String(shape.y)} at ${String(x)}`,
        ).toBe(TRANSPARENT);
      }
    }
  });

  it('puts the pipes, the ladder and the hatch where the rules grab and finish', () => {
    expect(CLIMB_SHAPES).toEqual(
      CLIMBABLES.map((c) => ({ kind: c.kind, x: c.x, y: c.y, w: c.w, h: c.h })),
    );
    for (const c of CLIMB_SHAPES) {
      for (const y of [c.y + 6, c.y + c.h - 1]) {
        expect(paintedAt(LAYER_MIDDLE, c.x + 1, y), `${c.kind} at ${String(y)}`).not.toBe(
          TRANSPARENT,
        );
      }
    }
    expect(HATCH_SHAPE).toEqual(HATCH);
    expect(paintedAt(LAYER_MIDDLE, HATCH.x + HATCH.w / 2 + 3, HATCH.y + 10)).toBe('u');
  });

  it('draws the moving pieces as wide as the rules make them', () => {
    expect([...PLATFORM_WIDTHS].sort()).toEqual(Object.values(MOVER_W).sort());
    for (const w of PLATFORM_WIDTHS) {
      const frame = shaftPlatform.animations[`w${String(w)}`]?.frames[0];
      const row = frame?.[shaftPlatform.anchor.y] ?? '';
      // The solid plank starts at the anchor and is `w` wide, its outline one pixel to each side.
      expect(
        row.slice(shaftPlatform.anchor.x, shaftPlatform.anchor.x + w).includes(TRANSPARENT),
        `w${String(w)}`,
      ).toBe(false);
      expect(row.charAt(shaftPlatform.anchor.x + w)).toBe('2');
      expect(row.charAt(shaftPlatform.anchor.x - 1)).toBe('2');
    }
    expect(shaftCrate.frameW).toBe(CRATE_W + 2);
  });

  it('is a valid map: the wall fills the whole back, and no tile is unused', () => {
    expect(validateTileset(shaftTiles)).toEqual([]);
    expect(validateTilemap(shaftMap, [shaftTiles])).toEqual([]);
    expect(artRegistry.tilemaps).toContain(shaftMap);
    expect(shaftMap.layers).toHaveLength(2);
    expect((shaftMap.layers[LAYER_BACK] ?? []).every((id) => id >= 0)).toBe(true);
    const used = new Set(shaftMap.layers.flat());
    for (let id = 0; id < shaftTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
  });
});
