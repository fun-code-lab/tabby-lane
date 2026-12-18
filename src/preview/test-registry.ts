// A tiny registry used by the art preview page to prove that textures are built from data
// (P1.S2). It is never part of `artRegistry`; the real art lives in `src/art/`.

import { frameFromRows, type SpriteSheet, type TileSet } from '../art/format';

/**
 * Row 0 of the `testpat/swatch` frame is the palette characters `0 3 4 e f g v u`: eight
 * different colours, each one world pixel wide. Everything else is transparent except the
 * bottom-right pixel.
 */
export const TEST_SWATCH_ROW0 = '034efgvu';

export const testSheet: SpriteSheet = {
  id: 'testpat',
  frameW: 8,
  frameH: 8,
  anchor: { x: 4, y: 7 },
  animations: {
    swatch: {
      fps: 2,
      loop: true,
      frames: [
        frameFromRows([
          TEST_SWATCH_ROW0,
          '........',
          '..0000..',
          '..0440..',
          '..0440..',
          '..0000..',
          '........',
          '.......e',
        ]),
        frameFromRows([
          TEST_SWATCH_ROW0,
          '........',
          '..0000..',
          '..0ff0..',
          '..0ff0..',
          '..0000..',
          '........',
          '.......e',
        ]),
      ],
    },
  },
};

export const testTileset: TileSet = {
  id: 'testtiles',
  tiles: [
    frameFromRows(Array.from({ length: 16 }, () => 'q'.repeat(16))),
    frameFromRows(Array.from({ length: 16 }, (_row, y) => (y % 2 === 0 ? 'p' : 'o').repeat(16))),
  ],
};

export const testRegistry = {
  sheets: [testSheet],
  tilesets: [testTileset],
} as const;
