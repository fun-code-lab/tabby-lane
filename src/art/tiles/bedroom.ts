// The bedroom background of Biscuit Making (FR-13, FR-29): a close-up of 240×135 that the view
// draws at twice the size, as one tileset and a tilemap of two layers, painted whole and cut into
// tiles (identical tiles are shared).
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    the night wall with its paper, the window and the moon, the curtains and a picture
//   middle  the floorboards, the rug, the bed with its pillow, and the bedside table with its lamp
// The owner, the cat and everything that moves are sprites (`../sprites/bedroom.ts`).

import {
  cropFrame,
  NO_TILE,
  opaqueCount,
  paintFrame,
  TILE_SIZE,
  type Frame,
  type Painter,
  type TileMap,
  type TileSet,
} from '../format';

export const BEDROOM_WIDTH = 240;
export const BEDROOM_HEIGHT = 135;
export const BEDROOM_COLS = BEDROOM_WIDTH / TILE_SIZE;
/** 9 rows of 16 px = 144 ≥ 135: the last pixel rows are cropped by the screen. */
export const BEDROOM_ROWS = Math.ceil(BEDROOM_HEIGHT / TILE_SIZE);
export const BEDROOM_FLOOR_Y = 122;
/** The top of the mattress, where the sleeper's back rests, and the bed's ends. */
export const BED = { x: 80, w: 92, top: 100 } as const;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

// ---------------------------------------------------------------------------------------------
// The back

function paintWall(p: Painter): void {
  p.rect(0, 0, BEDROOM_WIDTH, BEDROOM_HEIGHT + 9, 'o');
  for (let x = 6; x < BEDROOM_WIDTH; x += 20) p.rect(x, 0, 6, BEDROOM_FLOOR_Y, '1');
  for (let x = 16; x < BEDROOM_WIDTH; x += 20) {
    for (let y = 8; y < BEDROOM_FLOOR_Y - 8; y += 14) p.rect(x, y, 2, 2, 'p');
  }
  p.rect(0, BEDROOM_FLOOR_Y - 5, BEDROOM_WIDTH, 5, 'r').hline(
    0,
    BEDROOM_FLOOR_Y - 5,
    BEDROOM_WIDTH,
    'p',
  );
}

function paintWindow(p: Painter): void {
  const x = 182;
  const y = 30;
  p.rect(x - 3, y - 3, 42, 50, 'm').box(x - 3, y - 3, 42, 50, '2');
  p.rect(x, y, 36, 44, '1');
  // The moon and a few stars.
  p.ellipse(x + 20, y + 6, 11, 11, 'u').ellipse(x + 24, y + 4, 9, 9, '1');
  for (const [sx, sy] of [
    [6, 8],
    [12, 30],
    [28, 26],
    [5, 39],
  ] as const) {
    p.rect(x + sx, y + sy, 1, 1, '9');
  }
  p.vline(x + 17, y, 44, 'm').hline(x, y + 21, 36, 'm');
  // Curtains, drawn back.
  for (const cx of [x - 12, x + 38]) {
    p.rect(cx, y - 6, 11, 58, 'l')
      .vline(cx + 3, y - 6, 58, 'k')
      .vline(cx + 8, y - 6, 58, 'k');
  }
  p.rect(x - 16, y - 9, 68, 3, 'n');
}

function paintPicture(p: Painter): void {
  p.rect(34, 46, 30, 22, 'm').box(34, 46, 30, 22, '2');
  p.rect(37, 49, 24, 16, 'p').ellipse(40, 56, 18, 14, 'r').rect(37, 61, 24, 4, 'r');
  p.rect(52, 52, 4, 4, '6');
}

function backFrame(): Frame {
  return paintFrame(BEDROOM_WIDTH, BEDROOM_ROWS * TILE_SIZE, (p) => {
    paintWall(p);
    paintWindow(p);
    paintPicture(p);
    // Below the floor line the back is only dark: the boards cover it.
    p.rect(0, BEDROOM_FLOOR_Y, BEDROOM_WIDTH, BEDROOM_ROWS * TILE_SIZE - BEDROOM_FLOOR_Y, '1');
  });
}

// ---------------------------------------------------------------------------------------------
// The floor and the furniture

function paintFloor(p: Painter): void {
  const bottom = BEDROOM_ROWS * TILE_SIZE;
  p.rect(0, BEDROOM_FLOOR_Y, BEDROOM_WIDTH, bottom - BEDROOM_FLOOR_Y, 'n');
  p.hline(0, BEDROOM_FLOOR_Y, BEDROOM_WIDTH, 'm');
  for (let y = BEDROOM_FLOOR_Y + 6; y < bottom; y += 7) p.hline(0, y, BEDROOM_WIDTH, 'm');
  // A rug beside the bed.
  p.rect(52, 127, 140, 6, 'k').hline(52, 127, 140, 'l').hline(56, 130, 132, 'l');
}

function paintBed(p: Painter): void {
  const { x, w, top } = BED;
  const right = x + w;
  // Headboard and footboard.
  p.rect(x - 6, top - 26, 7, BEDROOM_FLOOR_Y - top + 30, 'm').vline(x, top - 26, 52, '2');
  p.rect(x - 7, top - 29, 9, 4, 'n');
  p.rect(right, top - 10, 6, BEDROOM_FLOOR_Y - top + 14, 'm').vline(right + 5, top - 10, 36, '2');
  p.rect(right - 1, top - 13, 8, 4, 'n');
  // Mattress, bedspread and the frame under them.
  p.rect(x + 1, top, w - 1, 4, '8').hline(x + 1, top, w - 1, '9');
  p.rect(x + 1, top + 4, w - 1, 12, 'l').hline(x + 1, top + 4, w - 1, 'k');
  for (let sx = x + 8; sx < right - 4; sx += 12) p.rect(sx, top + 6, 4, 10, 'k');
  p.rect(x + 1, top + 16, w - 1, 3, 'm').hline(x + 1, top + 18, w - 1, '2');
  // The pillow, under the sleeper's head.
  p.ellipse(x + 8, top - 6, 30, 10, 'u').hline(x + 12, top + 1, 22, '9');
}

function paintBedsideTable(p: Painter): void {
  const x = 38;
  p.rect(x, 102, 26, 3, 'n')
    .rect(x + 2, 105, 22, 17, 'm')
    .hline(x + 2, 112, 22, '2');
  p.rect(x + 11, 108, 4, 2, 'f');
  // The lamp, turned low.
  p.rect(x + 11, 92, 3, 10, '7').rect(x + 8, 101, 9, 1, '7');
  for (let i = 0; i < 9; i++) p.hline(x + 8 - Math.floor(i / 2), 83 + i, 9 + i - (i % 2), 'f');
  p.hline(x + 5, 92, 15, 'v');
}

function middleFrame(): Frame {
  return paintFrame(BEDROOM_WIDTH, BEDROOM_ROWS * TILE_SIZE, (p) => {
    paintFloor(p);
    paintBedsideTable(p);
    paintBed(p);
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < BEDROOM_ROWS; row++) {
    for (let col = 0; col < BEDROOM_COLS; col++) {
      const tile = cropFrame(layer, col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      if (opaqueCount(tile) === 0) {
        out.push(NO_TILE);
        continue;
      }
      const key = tile.join('/');
      let id = ids.get(key);
      if (id === undefined) {
        id = tiles.length;
        tiles.push(tile);
        ids.set(key, id);
      }
      out.push(id);
    }
  }
  return out;
}

const layers = [slice(backFrame()), slice(middleFrame())];

export const bedroomTiles: TileSet = { id: 'bedroom', tiles };

export const bedroomMap: TileMap = {
  id: 'bedroom',
  tileset: 'bedroom',
  width: BEDROOM_COLS,
  height: BEDROOM_ROWS,
  layers,
};
