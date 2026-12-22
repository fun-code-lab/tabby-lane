// The Moth and Lamp rules (`src/core/minigames/moth/world.ts`) put the lamp, the furniture and the
// ground where the night street (`src/art/tiles/night-lamp.ts`) draws them. Core may not import
// art, so the check lives here.
import { describe, expect, it } from 'vitest';
import { artRegistry, NO_TILE, TILE_SIZE, validateTilemap, validateTileset } from '../src/art';
import { STREET_LAMPS } from '../src/art/tiles/street';
import {
  LAMP_BULB,
  LAYER_BACK,
  LAYER_MIDDLE,
  NIGHT_FURNITURE,
  NIGHT_GROUND_Y,
  NIGHT_HEIGHT,
  NIGHT_WIDTH,
  nightLampMap,
  nightLampTiles,
} from '../src/art/tiles/night-lamp';
import { GROUND_Y, LAMP, NIGHT_H, NIGHT_W, PERCHES } from '../src/core/minigames/moth';

/** The pixel of a layer at (x, y): a character of the palette, or `.` when empty. */
function pixel(layer: number, x: number, y: number): string {
  const tile =
    nightLampMap.layers[layer]?.[
      Math.floor(y / TILE_SIZE) * nightLampMap.width + Math.floor(x / TILE_SIZE)
    ];
  if (tile === undefined || tile === NO_TILE) return '.';
  return nightLampTiles.tiles[tile]?.[y % TILE_SIZE]?.charAt(x % TILE_SIZE) ?? '.';
}

describe('night lamp geometry', () => {
  it('draws the screen of the rules: its size, the ground and the lamp', () => {
    expect([NIGHT_WIDTH, NIGHT_HEIGHT, NIGHT_GROUND_Y]).toEqual([NIGHT_W, NIGHT_H, GROUND_Y]);
    expect(LAMP_BULB).toEqual(LAMP);
    // The bulb is where the street's own lamp head has it (the screen is drawn from the street).
    expect(STREET_LAMPS.some((lamp) => lamp.y === LAMP.y)).toBe(true);
  });

  it('puts the furniture under every one-way top of the rules', () => {
    const drawn = NIGHT_FURNITURE.map(({ x, y, w }) => ({ x, y, w })).sort((a, b) => a.x - b.x);
    const rules = PERCHES.map(({ x, y, w }) => ({ x, y, w })).sort((a, b) => a.x - b.x);
    expect(drawn).toEqual(rules);
    // Something is painted along the top of each piece and nothing is painted just above its middle.
    for (const f of NIGHT_FURNITURE) {
      const mid = f.x + Math.floor(f.w / 2);
      expect(pixel(LAYER_MIDDLE, mid, f.y + 1), f.kind).not.toBe('.');
      expect(pixel(LAYER_MIDDLE, f.x + 1, f.y - 20), f.kind).toBe('.');
    }
  });

  it('paints the pavement from the ground down and a lit bulb at the lamp', () => {
    for (const x of [0, 100, 239, 479]) {
      expect(pixel(LAYER_MIDDLE, x, NIGHT_GROUND_Y + 5), String(x)).not.toBe('.');
    }
    expect(pixel(LAYER_MIDDLE, LAMP.x, LAMP.y)).toMatch(/[uv]/);
  });

  it('is a valid map of a full sky and a middle layer, with no tile unused', () => {
    expect(validateTileset(nightLampTiles)).toEqual([]);
    expect(validateTilemap(nightLampMap, [nightLampTiles])).toEqual([]);
    expect(nightLampMap.layers).toHaveLength(2);
    expect((nightLampMap.layers[LAYER_BACK] ?? []).every((id) => id >= 0)).toBe(true);
    const used = new Set(nightLampMap.layers.flat());
    for (let id = 0; id < nightLampTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
    expect(artRegistry.tilemaps).toContain(nightLampMap);
    expect(artRegistry.tilesets).toContain(nightLampTiles);
  });

  it('keeps the night dark: only the lamp and its glass are pale', () => {
    // No palette pixel of the sky layer is white or lamp-yellow except a few stars.
    let pale = 0;
    for (let y = 100; y < NIGHT_GROUND_Y; y++) {
      for (let x = 0; x < NIGHT_W; x++) {
        if (/[uv]/.test(pixel(LAYER_BACK, x, y))) pale++;
      }
    }
    // The lit windows are the only pale things behind the street; they are few.
    expect(pale).toBeLessThan(400);
  });
});
