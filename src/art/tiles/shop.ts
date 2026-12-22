// The toy shop window of Strike a Pose (FR-17, FR-29): two screens (960×270) of one 16×16 tileset
// and a tilemap of two layers, each painted whole on a canvas and cut into tiles (as the library).
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    the plum wallpaper, the striped awning over the window, two shelves for the plushies on
//           the wall, pictures and a clock, the stockroom door with its lit exit sign
//   middle  the counter the clerk stands behind (it hides her legs), the stage the cat walks on
//           (a wooden floor with a bright back edge) and the sill of the window at the bottom
// The plush cats, the clerk, the cans' stands and the cue are sprites. The numbers here are
// checked against the rules in `tests/shop-geometry.test.ts`, which art may not import.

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

export const SHOP_WIDTH = 960;
export const SHOP_HEIGHT = 270;
export const SHOP_COLS = SHOP_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the screen. */
export const SHOP_ROWS = Math.ceil(SHOP_HEIGHT / TILE_SIZE);

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

/** The back edge of the stage: the plush cats of the front row stand on it. */
export const STAGE_BACK_Y = 222;
/** The front edge of the stage, where the sill begins. */
export const STAGE_FRONT_Y = 250;
/** Where the cat's feet are (the rules' `FLOOR_Y`): in the middle of the stage's depth. */
export const SHOP_FLOOR_Y = 232;

/** The tops of the two wall shelves the plush cats sit on (their feet line). */
export const SHELF_Y = [112, 160] as const;

/** The counter the clerk stands behind. */
export const COUNTER = { x: 512, y: 196, w: 112 } as const;
/** The stockroom door: x centre, top and the floor it stands on. */
export const STOCKROOM_DOOR = { x: 904, y: 148, w: 48, h: STAGE_BACK_Y - 148 } as const;

// ---------------------------------------------------------------------------------------------

/** The bright lip of wood: two light rows, a base row and the shadow. */
function woodLip(p: Painter, x: number, y: number, w: number): void {
  p.hline(x, y, w, 'c')
    .hline(x, y + 1, w, 'c')
    .hline(x, y + 2, w, 'b')
    .hline(x, y + 3, w, '2');
}

function paintWall(p: Painter): void {
  const W = SHOP_WIDTH;
  p.rect(0, 0, W, 270, 'l');
  // Wallpaper stripes.
  for (let x = 0; x < W; x += 24) p.rect(x, 0, 6, STAGE_BACK_Y, 'k');
  // Dado rail and panelling down to the stage.
  p.rect(0, 190, W, 2, 'n').hline(0, 192, W, '2');
  p.rect(0, 193, W, STAGE_BACK_Y - 193, 'k');
  for (let x = 6; x < W; x += 32) p.box(x, 198, 20, 18, 'l');
}

/** The striped awning over the whole window, scalloped along its lower edge. */
function paintAwning(p: Painter): void {
  const stripes = ['e', 'u'] as const;
  for (let x = 0; x < SHOP_WIDTH; x += 16) {
    const colour = stripes[(x / 16) % 2] ?? 'e';
    p.rect(x, 0, 16, 18, colour);
    p.ellipse(x, 11, 16, 16, 'k');
    p.ellipse(x, 10, 16, 16, colour);
  }
  // The pole it hangs from.
  p.rect(0, 0, SHOP_WIDTH, 3, 'm').hline(0, 3, SHOP_WIDTH, '2');
}

/** A plank on two brackets: the shelf the plush cats sit on, its top at `y`. */
function paintShelf(p: Painter, y: number): void {
  woodLip(p, 0, y, SHOP_WIDTH);
  p.rect(0, y + 4, SHOP_WIDTH, 4, 'm').hline(0, y + 8, SHOP_WIDTH, '2');
  for (let x = 40; x < SHOP_WIDTH; x += 160) {
    for (let i = 0; i < 10; i++) p.rect(x, y + 9 + i, Math.max(2, 9 - i), 1, i === 0 ? '2' : 'n');
  }
}

/** A framed picture: a star, a heart or a moon, big enough to read at a glance. */
function paintPicture(p: Painter, x: number, y: number, kind: 'star' | 'heart' | 'moon'): void {
  p.rect(x, y, 28, 28, 'n')
    .box(x, y, 28, 28, '2')
    .rect(x + 3, y + 3, 22, 22, 'p');
  if (kind === 'star') {
    p.rect(x + 12, y + 6, 4, 16, 'f')
      .rect(x + 6, y + 12, 16, 4, 'f')
      .rect(x + 10, y + 10, 8, 8, 'v');
  } else if (kind === 'heart') {
    p.ellipse(x + 6, y + 8, 8, 8, 'e')
      .ellipse(x + 14, y + 8, 8, 8, 'e')
      .ellipse(x + 7, y + 11, 14, 12, 'e');
    p.rect(x + 11, y + 20, 6, 2, 'e');
  } else {
    p.ellipse(x + 6, y + 6, 16, 16, 'v').ellipse(x + 10, y + 5, 14, 14, 'p');
    p.px(x + 19, y + 18, 'u').px(x + 8, y + 20, 'u');
  }
}

function paintClock(p: Painter, x: number, y: number): void {
  p.ellipse(x, y, 24, 24, '2')
    .ellipse(x + 2, y + 2, 20, 20, 'u')
    .ellipse(x + 4, y + 4, 16, 16, '9');
  p.vline(x + 11, y + 5, 7, '2').hline(x + 11, y + 12, 6, '2');
}

/** The way into the stockroom: an open door with crates in the dark and a lit arrow above it. */
function paintStockroomDoor(p: Painter): void {
  const { x, y, w, h } = STOCKROOM_DOOR;
  p.rect(x - 4, y - 4, w + 8, h + 4, 'm').box(x - 4, y - 4, w + 8, h + 4, '2');
  p.rect(x, y, w, h, '1');
  // Crates stacked inside, and the glow on the floor of the stockroom.
  p.rect(x + 6, y + h - 22, 20, 22, 'n').box(x + 6, y + h - 22, 20, 22, '2');
  p.rect(x + 22, y + h - 38, 18, 16, 'm').box(x + 22, y + h - 38, 18, 16, '2');
  p.hline(x + 6, y + h - 12, 20, '2');
  p.rect(x, y + h - 3, w, 3, 'f').rect(x + 8, y + h - 3, w - 16, 3, 'v');
  // The door itself, open towards the shop.
  p.rect(x - 4, y, 5, h, 'l').vline(x + 1, y, h, '2');
  // The sign: a lit plaque with an arrow pointing right (the way out of the window).
  const sx = x - 4;
  const sy = y - 24;
  p.rect(sx, sy, w + 8, 16, '2').box(sx, sy, w + 8, 16, 'm');
  p.rect(sx + 6, sy + 7, 26, 2, 'v');
  for (let i = 0; i < 6; i++) p.vline(sx + 32 + i, sy + 3 + i, 10 - 2 * i, 'v');
}

function backFrame(): Frame {
  return paintFrame(SHOP_WIDTH, SHOP_ROWS * TILE_SIZE, (p) => {
    paintWall(p);
    for (const y of SHELF_Y) paintShelf(p, y);
    paintPicture(p, 96, 38, 'star');
    paintPicture(p, 288, 38, 'heart');
    paintClock(p, 468, 34);
    paintPicture(p, 700, 38, 'moon');
    paintStockroomDoor(p);
    paintAwning(p);
  });
}

// ---------------------------------------------------------------------------------------------
// The counter, the stage and the sill

function paintCounter(p: Painter): void {
  const { x, y, w } = COUNTER;
  const h = STAGE_BACK_Y - y;
  p.rect(x, y, w, h, 'm');
  p.rect(x - 3, y, w + 6, 5, 'b');
  woodLip(p, x - 3, y, w + 6);
  for (let px = x + 6; px < x + w - 12; px += 26) p.box(px, y + 10, 20, h - 14, 'n');
  p.rect(x, STAGE_BACK_Y - 3, w, 3, '2');
  // A cash register on the counter, with a bell beside it.
  p.rect(x + 12, y - 12, 18, 12, 'h')
    .rect(x + 14, y - 10, 14, 5, 'u')
    .hline(x + 12, y - 1, 18, 'p');
  p.ellipse(x + 78, y - 6, 12, 6, 'f').px(x + 83, y - 8, 'v');
}

function paintStage(p: Painter): void {
  const W = SHOP_WIDTH;
  // The back edge of the stage, bright against the dark wall, then boards running across it.
  woodLip(p, 0, STAGE_BACK_Y, W);
  p.rect(0, STAGE_BACK_Y + 4, W, STAGE_FRONT_Y - STAGE_BACK_Y - 4, 'n');
  for (let y = STAGE_BACK_Y + 8; y < STAGE_FRONT_Y; y += 9) p.hline(0, y, W, 'm');
  for (let x = 0; x < W; x += 64) {
    const off = (x / 64) % 2 === 0 ? 0 : 32;
    for (let y = STAGE_BACK_Y + 4; y < STAGE_FRONT_Y; y += 9) {
      p.vline(x + off + (y % 3) * 8, y, 5, 'm');
    }
  }
  // The sill: a thick wooden edge along the bottom of the window.
  woodLip(p, 0, STAGE_FRONT_Y, W);
  p.rect(0, STAGE_FRONT_Y + 4, W, SHOP_ROWS * TILE_SIZE - STAGE_FRONT_Y - 4, 'm');
  p.hline(0, STAGE_FRONT_Y + 12, W, '2');
}

function middleFrame(): Frame {
  return paintFrame(SHOP_WIDTH, SHOP_ROWS * TILE_SIZE, (p) => {
    paintCounter(p);
    paintStage(p);
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < SHOP_ROWS; row++) {
    for (let col = 0; col < SHOP_COLS; col++) {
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

export const shopTiles: TileSet = { id: 'shop', tiles };

export const shopMap: TileMap = {
  id: 'shop',
  tileset: 'shop',
  width: SHOP_COLS,
  height: SHOP_ROWS,
  layers,
};
