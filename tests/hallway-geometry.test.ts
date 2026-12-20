// The hallway rules (`src/core/minigames/cap-golf/world.ts`) put the floors and the furniture where
// the hallway art (`src/art/tiles/hallway.ts`) draws them. Core may not import art, so the check
// lives here.
import { describe, expect, it } from 'vitest';
import { validateTilemap, validateTileset } from '../src/art/format';
import {
  columnHeight,
  HALL_LEVELS,
  HALL_SHAPES,
  HALLWAY_CEILING_Y,
  HALLWAY_FLOOR_Y,
  HALLWAY_HEIGHT,
  HALLWAY_WIDTH,
  hallwayMaps,
  hallwayTiles,
  LAYER_BACK,
  LAYER_MIDDLE,
} from '../src/art/tiles/hallway';
import { CEILING_Y, floorAt, FLOOR_Y, HALL_H, HALL_W, HOLES } from '../src/core/minigames/cap-golf';

describe('hallway geometry', () => {
  it('draws the floors, the rugs and the furniture of every hole where the rules have them', () => {
    expect([HALLWAY_WIDTH, HALLWAY_HEIGHT]).toEqual([HALL_W, HALL_H]);
    expect(HALLWAY_FLOOR_Y).toBe(FLOOR_Y);
    expect(HALLWAY_CEILING_Y).toBe(CEILING_Y);
    for (const level of HALL_LEVELS) {
      const shapes = HOLES[level].map(({ floor, furniture: f }) => ({
        floor,
        furniture: { kind: f.kind, x: f.x, w: f.w, top: f.top, gap: f.gap },
      }));
      expect(HALL_SHAPES[level], level).toEqual(shapes);
    }
  });

  it('paints every column of the floor within a pixel of the rules, ramps too', () => {
    for (const level of HALL_LEVELS) {
      HOLES[level].forEach((hole, i) => {
        const shape = HALL_SHAPES[level][i];
        for (let x = 0; x < HALL_W; x++) {
          const drawn = columnHeight(shape?.floor ?? [], x);
          expect(Math.abs(drawn - floorAt(hole.floor, x + 0.5))).toBeLessThanOrEqual(0.5);
        }
      });
    }
  });

  it('is nine valid maps: a full wall behind each floor, and no tile unused', () => {
    expect(validateTileset(hallwayTiles)).toEqual([]);
    expect(hallwayMaps).toHaveLength(9);
    for (const map of hallwayMaps) {
      expect(validateTilemap(map, [hallwayTiles]), map.id).toEqual([]);
      expect(map.layers).toHaveLength(2);
      expect((map.layers[LAYER_BACK] ?? []).every((id) => id >= 0)).toBe(true);
      expect((map.layers[LAYER_MIDDLE] ?? []).some((id) => id >= 0)).toBe(true);
    }
    const used = new Set(hallwayMaps.flatMap((map) => map.layers.flat()));
    for (let id = 0; id < hallwayTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
  });
});
