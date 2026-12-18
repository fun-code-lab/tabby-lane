import { describe, expect, it } from 'vitest';
import { frameFromRows, hexToRgb, NO_TILE, PALETTE, type SpriteSheet } from '../art/format';
import {
  animationKey,
  frameName,
  frameToRgba,
  packSheet,
  packTilemapLayer,
  packTileset,
  tilemapLayerKey,
  tilemapPlacements,
} from './textures';

function pixel(data: Uint8ClampedArray, width: number, x: number, y: number): number[] {
  const at = (y * width + x) * 4;
  return [...data.subarray(at, at + 4)];
}

describe('textures from data', () => {
  it('converts a frame to RGBA exactly', () => {
    // Every palette character in one row, then a transparent row.
    const row = PALETTE.map((entry) => entry.char).join('');
    const frame = frameFromRows([row, '.'.repeat(32)]);
    const data = frameToRgba(frame, 32, 2);
    expect(data).toHaveLength(32 * 2 * 4);
    PALETTE.forEach((entry, x) => {
      expect(pixel(data, 32, x, 0), entry.name).toEqual([...hexToRgb(entry.hex), 255]);
    });
    for (let x = 0; x < 32; x++) expect(pixel(data, 32, x, 1)).toEqual([0, 0, 0, 0]);
  });

  it('treats a short row as transparent and rejects an illegal character', () => {
    expect(pixel(frameToRgba(frameFromRows(['0']), 3, 1), 3, 2, 0)).toEqual([0, 0, 0, 0]);
    expect(() => frameToRgba(frameFromRows(['0x']), 2, 1)).toThrow(/illegal character "x".*col 1/);
  });

  it('packs a sheet with one row per animation and named frames', () => {
    const sheet: SpriteSheet = {
      id: 's',
      frameW: 2,
      frameH: 2,
      anchor: { x: 0, y: 1 },
      animations: {
        a: {
          fps: 1,
          loop: true,
          frames: [frameFromRows(['0.', '.v']), frameFromRows(['4.', '..'])],
        },
        b: { fps: 1, loop: false, frames: [frameFromRows(['..', 'u.'])] },
      },
    };
    const atlas = packSheet(sheet);
    expect([atlas.width, atlas.height]).toEqual([4, 4]);
    expect(atlas.cells).toEqual([
      { name: 'a/0', x: 0, y: 0, w: 2, h: 2 },
      { name: 'a/1', x: 2, y: 0, w: 2, h: 2 },
      { name: 'b/0', x: 0, y: 2, w: 2, h: 2 },
    ]);
    expect(frameName('a', 1)).toBe('a/1');
    expect(animationKey('s', 'a')).toBe('s/a');
    // a/0 pixel (1,1) is lamp; b/0 pixel (0,1) is white at (0,3); a/1 (0,0) is fur at (2,0).
    expect(pixel(atlas.data, 4, 1, 1)).toEqual([...hexToRgb('#ffd75a'), 255]);
    expect(pixel(atlas.data, 4, 0, 3)).toEqual([...hexToRgb('#fff6e0'), 255]);
    expect(pixel(atlas.data, 4, 2, 0)).toEqual([...hexToRgb('#e07b2a'), 255]);
    // Unused cell of row b stays transparent.
    expect(pixel(atlas.data, 4, 3, 3)).toEqual([0, 0, 0, 0]);
  });

  it('packs a tileset in a grid and lists tilemap tiles back to front', () => {
    const tile = frameFromRows(Array.from({ length: 16 }, () => 'q'.repeat(16)));
    const atlas = packTileset({ id: 't', tiles: Array.from({ length: 18 }, () => tile) });
    expect([atlas.width, atlas.height]).toEqual([16 * 16, 32]);
    expect(atlas.cells[17]).toEqual({ name: 17, x: 16, y: 16, w: 16, h: 16 });

    const placements = tilemapPlacements({
      id: 'm',
      tileset: 't',
      width: 2,
      height: 2,
      layers: [
        [0, NO_TILE, 1, 1],
        [NO_TILE, 2, NO_TILE, NO_TILE],
      ],
    });
    expect(placements).toEqual([
      { layer: 0, col: 0, row: 0, tile: 0 },
      { layer: 0, col: 0, row: 1, tile: 1 },
      { layer: 0, col: 1, row: 1, tile: 1 },
      { layer: 1, col: 1, row: 0, tile: 2 },
    ]);
  });

  it('packs a tilemap layer into one image, leaving empty cells transparent', () => {
    const tileset = {
      id: 'ts',
      tiles: [
        frameFromRows(Array.from({ length: 16 }, () => '4'.repeat(16))),
        frameFromRows(Array.from({ length: 16 }, () => 'v'.repeat(16))),
      ],
    };
    const map = { id: 'm', tileset: 'ts', width: 2, height: 2, layers: [[0, NO_TILE, NO_TILE, 1]] };
    const image = packTilemapLayer(map, tileset, 0);
    expect([image.width, image.height]).toEqual([32, 32]);
    expect(pixel(image.data, 32, 0, 0)).toEqual([...hexToRgb('#e07b2a'), 255]);
    expect(pixel(image.data, 32, 16, 0)).toEqual([0, 0, 0, 0]);
    expect(pixel(image.data, 32, 16, 16)).toEqual([...hexToRgb('#ffd75a'), 255]);
    expect(tilemapLayerKey('m', 2)).toBe('m/layer2');
    expect(() => packTilemapLayer(map, tileset, 3)).toThrow(/no layer 3/);
    expect(() => packTilemapLayer({ ...map, layers: [[7, 0, 0, 0]] }, tileset, 0)).toThrow(
      /unknown tile 7/,
    );
  });
});
