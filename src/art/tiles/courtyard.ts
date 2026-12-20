// The courtyard background of Kitten Daycare (FR-12, FR-29): one screen (480×270) of one 16×16
// tileset and a tilemap of two layers. Each layer is painted whole on a canvas, at the pixel
// positions of the rules, then cut into tiles; identical tiles are shared.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    a strip of sky, the roofs, the brick walls of the courtyard with their windows, the
//           cellar door on the left and the open street gate on the right
//   middle  the flagstones, the cellar stairs cut into them, the bench and the plant shelf
// The puddle, the basket and everything that moves are sprites (`../sprites/courtyard.ts`). The
// numbers here are checked against the rules of the minigame (`tests/courtyard-geometry.test.ts`),
// which art may not import.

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

export const COURTYARD_WIDTH = 480;
export const COURTYARD_HEIGHT = 270;
export const COURTYARD_COLS = COURTYARD_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the screen. */
export const COURTYARD_ROWS = Math.ceil(COURTYARD_HEIGHT / TILE_SIZE);
export const COURTYARD_FLOOR_Y = 244;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

/** The two planks the cat can jump on: `y` is the feet line of a cat on it. */
export const COURTYARD_BENCH = { x: 288, y: 224, w: 64 } as const;
export const COURTYARD_SHELF = { x: 344, y: 192, w: 48 } as const;
/** The cellar stairs down from the courtyard's edge, and the street gate. */
export const CELLAR = { x: 0, w: 24 } as const;
export const GATE = { x: 456, w: 24 } as const;

// ---------------------------------------------------------------------------------------------
// The back

function paintSkyAndRoofs(p: Painter): void {
  p.rect(0, 0, COURTYARD_WIDTH, 40, 's').rect(0, 40, COURTYARD_WIDTH, 24, 't');
  // Small clouds.
  for (const [x, y] of [
    [70, 14],
    [250, 26],
    [390, 10],
  ] as const) {
    p.ellipse(x, y, 28, 9, 'u').ellipse(x + 10, y - 4, 18, 11, 'u');
  }
  // Roofs of different heights over the walls, with chimneys.
  for (const [x, y, w] of [
    [0, 44, 104],
    [104, 56, 88],
    [192, 40, 112],
    [304, 58, 80],
    [384, 46, 96],
  ] as const) {
    p.rect(x, y, w, 64 - y, 'l')
      .hline(x, y, w, 'm')
      .hline(x, y + 1, w, '2');
    for (let tx = x + 6; tx < x + w; tx += 10) p.vline(tx, y + 3, 64 - y - 3, 'k');
    p.rect(x + w - 26, y - 10, 8, 10, 'k').hline(x + w - 28, y - 11, 12, '2');
  }
}

function paintBrickWall(p: Painter): void {
  const top = 64;
  p.rect(0, top, COURTYARD_WIDTH, COURTYARD_FLOOR_Y - top, 'k');
  for (let y = top + 7, row = 0; y < COURTYARD_FLOOR_Y; y += 8, row++) {
    p.hline(0, y, COURTYARD_WIDTH, '2');
    for (let x = row % 2 === 0 ? 4 : 12; x < COURTYARD_WIDTH; x += 16) p.vline(x, y - 7, 7, '2');
  }
  // Cornice under the roofs.
  p.rect(0, top - 2, COURTYARD_WIDTH, 4, 'm').hline(0, top + 2, COURTYARD_WIDTH, '2');
}

/** A window with a stone sill; `lit` ones glow from inside. */
function paintWindow(p: Painter, x: number, y: number, lit: boolean): void {
  p.rect(x, y, 32, 40, 'm').box(x, y, 32, 40, '2');
  p.rect(x + 3, y + 3, 26, 34, lit ? 'f' : 'o');
  if (!lit) p.rect(x + 3, y + 3, 26, 12, 'p');
  p.rect(x + 15, y + 3, 2, 34, 'm').rect(x + 3, y + 19, 26, 2, 'm');
  p.rect(x - 3, y + 40, 38, 4, 'n').hline(x - 3, y + 44, 38, '2');
}

/** A washing line across the courtyard, high above anything in play. */
function paintLaundry(p: Painter, x: number, y: number, w: number): void {
  p.hline(x, y, w, '8');
  let at = x + 10;
  for (const [cw, ch, colour] of [
    [14, 16, 'h'],
    [8, 12, 'u'],
    [18, 14, 'e'],
    [8, 10, 'g'],
  ] as const) {
    p.rect(at, y + 1, cw, ch, colour).rect(at + cw - 3, y + 1, 3, ch, 'p');
    at += cw + 8;
  }
}

/** The door down to the cellars: a dark arch with the first steps going down and away. */
function paintCellarDoor(p: Painter): void {
  const x = CELLAR.x;
  p.rect(x, 184, CELLAR.w + 10, COURTYARD_FLOOR_Y - 184, 'm');
  p.ellipse(x - 8, 184, CELLAR.w + 14, 20, '0').rect(x, 194, CELLAR.w + 6, 50, '0');
  for (let i = 0; i < 4; i++) p.rect(x, 216 + i * 7, CELLAR.w + 6 - i * 7, 2, '7');
  p.vline(CELLAR.w + 9, 188, 56, '2');
}

/** The street gate, standing open: the street beyond, and the iron leaf swung back. */
function paintGate(p: Painter): void {
  const x = GATE.x;
  p.rect(x - 8, 168, 32, 76, '8').rect(x - 8, 168, 32, 6, '9');
  // Beyond: evening sky, a house across the way and the road.
  p.rect(x - 2, 176, 26, 68, 'p').rect(x - 2, 196, 26, 30, 'o');
  p.rect(x + 4, 202, 5, 6, 'v').rect(x + 14, 202, 5, 6, 'v');
  p.rect(x - 2, 226, 26, 18, 'q').hline(x - 2, 226, 26, '7');
  for (let lx = x + 2; lx < x + 24; lx += 10) p.hline(lx, 236, 5, '9');
  // The iron leaf, folded against the left post.
  for (let bx = x - 12; bx <= x - 2; bx += 5) p.vline(bx, 182, 62, '0').vline(bx + 1, 182, 62, '7');
  p.hline(x - 13, 190, 14, '0').hline(x - 13, 232, 14, '0');
}

function backFrame(): Frame {
  return paintFrame(COURTYARD_WIDTH, COURTYARD_ROWS * TILE_SIZE, (p) => {
    paintSkyAndRoofs(p);
    paintBrickWall(p);
    for (const [x, y, lit] of [
      [32, 80, false],
      [112, 80, true],
      [192, 80, false],
      [256, 80, false],
      [336, 80, true],
      [416, 80, false],
    ] as const) {
      paintWindow(p, x, y, lit);
    }
    paintLaundry(p, 136, 66, 112);
    // A drainpipe.
    p.rect(272, 64, 6, 180, '7').vline(272, 64, 180, '8').vline(277, 64, 180, '2');
    for (let y = 92; y < 240; y += 48) p.rect(270, y, 10, 3, '8');
    paintCellarDoor(p);
    paintGate(p);
    // Below the floor line the back is only dark: the flagstones cover it.
    p.rect(0, COURTYARD_FLOOR_Y, COURTYARD_WIDTH, COURTYARD_HEIGHT - COURTYARD_FLOOR_Y + 2, '1');
  });
}

// ---------------------------------------------------------------------------------------------
// The floor and the planks

function paintFlagstones(p: Painter): void {
  const bottom = COURTYARD_ROWS * TILE_SIZE;
  p.rect(0, COURTYARD_FLOOR_Y, COURTYARD_WIDTH, bottom - COURTYARD_FLOOR_Y, 'o');
  for (let y = COURTYARD_FLOOR_Y + 2, row = 0; y < bottom; y += 10, row++) {
    for (let x = row % 2 === 0 ? 0 : -16; x < COURTYARD_WIDTH; x += 32) {
      p.rect(x, y, 30, 8, (x / 16 + row) % 3 === 0 ? 'r' : 'q').hline(x, y, 30, '7');
    }
  }
  p.hline(0, COURTYARD_FLOOR_Y, COURTYARD_WIDTH, '8').hline(
    0,
    COURTYARD_FLOOR_Y + 1,
    COURTYARD_WIDTH,
    '7',
  );
}

/** The stairwell cut into the floor at the courtyard's edge: steps going down into the dark. */
function paintStairwell(p: Painter): void {
  const { x, w } = CELLAR;
  const top = COURTYARD_FLOOR_Y + 2;
  p.rect(x, top, w, COURTYARD_ROWS * TILE_SIZE - top, '0');
  for (let i = 0; i < 4; i++) {
    const stepW = w - i * 6;
    p.rect(x, top + 3 + i * 6, stepW, 2, '7').rect(x, top + 5 + i * 6, stepW, 2, '1');
  }
  p.vline(x + w, top, 26, '8').vline(x + w + 1, top, 26, '2');
}

/** The bright lip every plank the cat can stand on has (as in the kitchen). */
function lip(p: Painter, x: number, y: number, w: number): void {
  p.hline(x, y, w, 'c')
    .hline(x, y + 1, w, 'c')
    .hline(x, y + 2, w, 'b')
    .hline(x, y + 3, w, '2');
}

function paintBench(p: Painter): void {
  const { x, y, w } = COURTYARD_BENCH;
  lip(p, x, y, w);
  p.rect(x + 2, y + 6, w - 4, 3, 'm').hline(x + 2, y + 9, w - 4, '2');
  for (const lx of [x + 5, x + w - 9]) {
    p.rect(lx, y + 4, 4, COURTYARD_FLOOR_Y - y - 4, 'm').vline(lx + 3, y + 4, 16, '2');
  }
}

function paintShelf(p: Painter): void {
  const { x, y, w } = COURTYARD_SHELF;
  lip(p, x, y, w);
  for (const bx of [x + 5, x + w - 9]) {
    for (let i = 0; i < 9; i++) p.rect(bx, y + 4 + i, Math.max(2, 9 - i), 1, i === 0 ? '2' : 'm');
  }
}

function middleFrame(): Frame {
  return paintFrame(COURTYARD_WIDTH, COURTYARD_ROWS * TILE_SIZE, (p) => {
    paintFlagstones(p);
    paintStairwell(p);
    paintShelf(p);
    paintBench(p);
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < COURTYARD_ROWS; row++) {
    for (let col = 0; col < COURTYARD_COLS; col++) {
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

export const courtyardTiles: TileSet = { id: 'courtyard', tiles };

export const courtyardMap: TileMap = {
  id: 'courtyard',
  tileset: 'courtyard',
  width: COURTYARD_COLS,
  height: COURTYARD_ROWS,
  layers,
};
