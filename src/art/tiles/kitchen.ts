// The kitchen background of Kitchen Chaos (FR-11, FR-29): two screens (960×270) of one 16×16
// tileset and a tilemap of two layers. Each layer is painted whole on a canvas, at the pixel
// positions of the platforms, then cut into tiles; identical tiles are shared.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    wall, backsplash tiles, the window the cat comes in through, a few dim decorations
//   middle  the floor and everything the cat stands on: counters, the hob, the fridge, the tall
//           cupboard and the shelves
// Every surface the cat can stand on has the same bright two-pixel lip, so it reads as a ledge;
// nothing else in the background has it. Hazards, the cook, the fish and the cans are sprites
// (`../sprites/kitchen.ts`). The numbers here are checked against the rules of the minigame
// (`tests/kitchen-geometry.test.ts`), which art may not import.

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

export const KITCHEN_WIDTH = 960;
export const KITCHEN_HEIGHT = 270;
export const KITCHEN_COLS = KITCHEN_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the screen. */
export const KITCHEN_ROWS = Math.ceil(KITCHEN_HEIGHT / TILE_SIZE);
export const KITCHEN_FLOOR_Y = 244;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

export type KitchenSurface = 'counter' | 'hob' | 'shelf' | 'fridge';

export interface KitchenPlatform {
  readonly id: string;
  readonly x: number;
  readonly w: number;
  /** The top of the surface: the feet line of a cat on it. */
  readonly y: number;
  readonly kind: KitchenSurface;
}

/** Everything the cat stands on above the floor, where the rules have it. */
export const KITCHEN_PLATFORMS: readonly KitchenPlatform[] = [
  { id: 'windowCounter', x: 0, w: 304, y: 212, kind: 'counter' },
  { id: 'hob', x: 400, w: 176, y: 212, kind: 'hob' },
  { id: 'potShelf', x: 464, w: 48, y: 180, kind: 'shelf' },
  { id: 'shelf', x: 560, w: 112, y: 180, kind: 'shelf' },
  { id: 'fridge', x: 680, w: 280, y: 148, kind: 'fridge' },
  { id: 'cornerShelf', x: 896, w: 64, y: 116, kind: 'shelf' },
  { id: 'topShelf', x: 568, w: 312, y: 84, kind: 'shelf' },
  { id: 'kettleShelf', x: 296, w: 256, y: 84, kind: 'shelf' },
  { id: 'farShelf', x: 160, w: 128, y: 52, kind: 'shelf' },
];

/** Where the burners of the hob are (centres); the steam jets blow up from them. */
export const HOB_BURNERS = [448, 528] as const;
/** The window on the left wall: the cat has just climbed in through it. */
export const KITCHEN_WINDOW = { x: 16, y: 128, w: 64, h: 72 } as const;

// ---------------------------------------------------------------------------------------------
// The back wall

function paintWall(p: Painter): void {
  // Ceiling and cornice.
  p.rect(0, 0, KITCHEN_WIDTH, 14, '2').hline(0, 14, KITCHEN_WIDTH, 'm');
  p.hline(0, 15, KITCHEN_WIDTH, 'k');
  // Upper wall: warm paper with a thin stripe.
  p.rect(0, 16, KITCHEN_WIDTH, 96, 'k');
  for (let x = 6; x < KITCHEN_WIDTH; x += 16) p.rect(x, 16, 2, 96, 'l');
  // A dado rail, then the tiled splashback down to the floor.
  p.hline(0, 112, KITCHEN_WIDTH, 'n').rect(0, 113, KITCHEN_WIDTH, 2, 'm');
  p.hline(0, 115, KITCHEN_WIDTH, '2');
  p.rect(0, 116, KITCHEN_WIDTH, KITCHEN_FLOOR_Y - 116, 'r');
  for (let y = 128; y < KITCHEN_FLOOR_Y; y += 16) p.hline(0, y, KITCHEN_WIDTH, 'o');
  for (let y = 116, row = 0; y < KITCHEN_FLOOR_Y; y += 16, row++) {
    for (let x = row % 2 === 0 ? 0 : 8; x < KITCHEN_WIDTH; x += 16) {
      p.vline(x, y, Math.min(12, KITCHEN_FLOOR_Y - y), 'o');
    }
  }
  p.rect(0, KITCHEN_FLOOR_Y, KITCHEN_WIDTH, KITCHEN_HEIGHT - KITCHEN_FLOOR_Y, '2');
}

/** The open window: an evening sky over the roofs, the sash pushed up. */
function paintWindow(p: Painter): void {
  const { x, y, w, h } = KITCHEN_WINDOW;
  p.rect(x, y, w, h, 'm').box(x, y, w, h, '2');
  p.hline(x + 1, y + 1, w - 2, 'n').vline(x + 1, y + 1, h - 2, 'n');
  const gx = x + 5;
  const gy = y + 5;
  const gw = w - 10;
  const gh = h - 12;
  p.rect(gx, gy, gw, gh, 'p').rect(gx, gy, gw, 16, 'o');
  // Roofs with a few lit windows.
  p.rect(gx, gy + 40, 18, gh - 40, '1').rect(gx + 18, gy + 30, 16, gh - 30, 'o');
  p.rect(gx + 34, gy + 44, gw - 34, gh - 44, '1').rect(gx + 22, gy + 24, 6, 6, 'o');
  for (const [wx, wy] of [
    [4, 46],
    [10, 52],
    [23, 36],
    [28, 46],
    [40, 50],
    [46, 50],
  ] as const) {
    p.rect(gx + wx, gy + wy, 3, 3, 'v');
  }
  // The moon, a sash bar at the top (the window is open) and the sill.
  p.ellipse(gx + 38, gy + 6, 9, 9, 'u').rect(gx, gy + 14, gw, 3, 'm');
  p.rect(x - 4, y + h - 7, w + 8, 4, 'n').hline(x - 4, y + h - 3, w + 8, '2');
  // Curtains tied back at both sides.
  for (const cx of [x - 6, x + w - 2]) {
    p.rect(cx, y - 2, 8, 34, 'e')
      .vline(cx + 2, y - 2, 34, '3')
      .vline(cx + 5, y - 2, 34, '3');
    p.rect(cx + 1, y + 32, 6, 3, 'f').rect(cx + 2, y + 35, 4, 14, 'e');
  }
  p.rect(x - 8, y - 5, w + 16, 3, 'n');
}

/** A kitchen clock: dim, so that it is not mistaken for anything in play. */
function paintClock(p: Painter, x: number, y: number): void {
  p.ellipse(x, y, 24, 24, '2')
    .ellipse(x + 2, y + 2, 20, 20, 'n')
    .ellipse(x + 4, y + 4, 16, 16, 'b');
  p.vline(x + 11, y + 6, 7, '2').hline(x + 11, y + 12, 6, '2');
}

/** A rail with spoons and a whisk hanging from it, in dull wood colours. */
function paintUtensils(p: Painter, x: number, y: number): void {
  p.hline(x, y, 64, 'n').hline(x, y + 1, 64, '2');
  for (let i = 0; i < 4; i++) {
    const ux = x + 8 + i * 16;
    p.vline(ux, y + 2, 4, '2').vline(ux + 1, y + 2, 4, '2');
    p.vline(ux, y + 6, 10, 'n').vline(ux + 1, y + 6, 10, 'n');
    if (i % 2 === 0) p.ellipse(ux - 2, y + 15, 6, 8, 'n');
    else p.rect(ux - 2, y + 16, 6, 6, 'n').vline(ux, y + 17, 5, 'l');
  }
}

/** A framed picture of a fish: what the cat is after. */
function paintFishPicture(p: Painter, x: number, y: number): void {
  p.rect(x, y, 32, 24, 'n')
    .box(x, y, 32, 24, '2')
    .rect(x + 3, y + 3, 26, 18, 'r');
  p.ellipse(x + 8, y + 8, 14, 8, 'b')
    .rect(x + 21, y + 8, 4, 8, 'b')
    .rect(x + 11, y + 10, 2, 2, '2');
}

function backFrame(): Frame {
  return paintFrame(KITCHEN_WIDTH, KITCHEN_ROWS * TILE_SIZE, (p) => {
    paintWall(p);
    paintWindow(p);
    paintClock(p, 96, 56);
    paintUtensils(p, 320, 120);
    paintUtensils(p, 784, 120);
    paintFishPicture(p, 232, 112);
    paintFishPicture(p, 896, 40);
  });
}

// ---------------------------------------------------------------------------------------------
// The floor and the platforms

/** The bright lip every surface the cat can stand on has. */
function lip(p: Painter, x: number, y: number, w: number, light: string, base: string): void {
  p.hline(x, y, w, light)
    .hline(x, y + 1, w, light)
    .hline(x, y + 2, w, base);
  p.hline(x, y + 3, w, '2');
}

function paintFloor(p: Painter): void {
  for (let y = KITCHEN_FLOOR_Y; y < KITCHEN_HEIGHT + 2; y += 8) {
    for (let x = 0; x < KITCHEN_WIDTH; x += 16) {
      const dark = (x / 16 + (y - KITCHEN_FLOOR_Y) / 8) % 2 === 0;
      p.rect(x, y, 16, 8, dark ? 'n' : 'm').vline(x + 15, y, 8, 'k');
      p.hline(x, y + 7, 16, 'k');
    }
  }
  p.hline(0, KITCHEN_FLOOR_Y, KITCHEN_WIDTH, 'b').hline(0, KITCHEN_FLOOR_Y + 1, KITCHEN_WIDTH, '2');
}

/** A cabinet door with a raised panel and a brass handle. */
function door(p: Painter, x: number, y: number, w: number, h: number): void {
  p.rect(x, y, w, h, 'm').box(x, y, w, h, '2');
  p.hline(x + 1, y + 1, w - 2, 'n').vline(x + 1, y + 1, h - 2, 'n');
  if (h >= 14) p.box(x + 4, y + 4, w - 8, h - 8, 'l');
  p.rect(x + w - 8, y + Math.floor(h / 2) - 2, 2, 4, 'f');
}

/** A wooden counter: a worktop over cabinet doors down to the floor. */
function paintCounter(p: Painter, x: number, y: number, w: number): void {
  const h = KITCHEN_FLOOR_Y - y;
  p.rect(x, y, w, h, 'l');
  lip(p, x, y, w, 'c', 'b');
  const count = Math.max(1, Math.floor(w / 38));
  const step = Math.floor(w / count);
  for (let i = 0; i < count; i++) door(p, x + i * step + 2, y + 6, step - 4, h - 9);
  p.hline(x, KITCHEN_FLOOR_Y - 2, w, '2').hline(x, KITCHEN_FLOOR_Y - 1, w, '2');
  p.vline(x + w - 1, y + 4, h - 4, '2');
}

/** The hob: a steel top with two black burners, knobs and the oven underneath. */
function paintHob(p: Painter, x: number, y: number, w: number): void {
  const h = KITCHEN_FLOOR_Y - y;
  p.rect(x, y, w, h, '7');
  lip(p, x, y, w, '9', '8');
  p.hline(x, y + 9, w, '2');
  for (const burner of HOB_BURNERS) {
    // The grate lies on the top, flush with the surface.
    p.rect(burner - 10, y, 20, 3, '0')
      .hline(burner - 7, y, 4, '7')
      .hline(burner + 3, y, 4, '7');
  }
  for (let kx = x + 16; kx < x + w - 8; kx += 24) p.rect(kx, y + 5, 4, 3, '2');
  // The oven door with its window and rail.
  p.box(x + 56, y + 11, 64, h - 13, '2').rect(x + 64, y + 17, 48, h - 22, '0');
  p.rect(x + 64, y + 13, 48, 2, '9');
  door(p, x + 4, y + 11, 48, h - 14);
  door(p, x + 124, y + 11, 48, h - 14);
  p.hline(x, KITCHEN_FLOOR_Y - 1, w, '2');
}

/** A wooden plank with a bracket under each end. */
function paintShelf(p: Painter, x: number, y: number, w: number): void {
  lip(p, x, y, w, 'c', 'b');
  p.rect(x, y + 4, w, 3, 'm').hline(x, y + 7, w, '2');
  for (const bx of [x + 6, x + w - 10]) {
    for (let i = 0; i < 8; i++) p.rect(bx, y + 8 + i, Math.max(2, 8 - i), 1, i === 0 ? '2' : 'm');
    p.vline(bx, y + 8, 10, '2');
  }
}

/** The fridge (680–776) and the tall cupboard beside it (776–960): one flat top. */
function paintFridge(p: Painter, x: number, y: number, w: number): void {
  const h = KITCHEN_FLOOR_Y - y;
  const FRIDGE_W = 96;
  p.rect(x, y, FRIDGE_W, h, '7');
  p.rect(x + 2, y + 6, FRIDGE_W - 4, 30, '8').rect(x + 2, y + 40, FRIDGE_W - 4, h - 44, '8');
  p.vline(x + FRIDGE_W - 6, y + 6, 30, '7').vline(x + FRIDGE_W - 6, y + 40, h - 44, '7');
  p.rect(x + 8, y + 16, 3, 14, '2').rect(x + 8, y + 46, 3, 22, '2');
  // Magnets and a child's drawing.
  p.rect(x + 34, y + 52, 26, 20, '9')
    .rect(x + 38, y + 62, 8, 6, 'e')
    .rect(x + 48, y + 58, 6, 10, 'h');
  p.rect(x + 45, y + 50, 4, 4, 'f')
    .rect(x + 70, y + 20, 5, 5, 'g')
    .rect(x + 58, y + 24, 5, 5, 'e');
  const cx = x + FRIDGE_W;
  const cw = w - FRIDGE_W;
  p.rect(cx, y, cw, h, 'l');
  const count = 4;
  const step = Math.floor(cw / count);
  for (let i = 0; i < count; i++) {
    door(p, cx + i * step + 2, y + 7, step - 4, 44);
    door(p, cx + i * step + 2, y + 53, step - 4, h - 57);
  }
  lip(p, x, y, w, '9', '8');
  p.vline(x, y + 4, h - 4, '2').vline(cx - 1, y + 4, h - 4, '2');
  p.hline(x, KITCHEN_FLOOR_Y - 2, w, '2').hline(x, KITCHEN_FLOOR_Y - 1, w, '2');
}

const PAINTERS: Readonly<
  Record<KitchenSurface, (p: Painter, x: number, y: number, w: number) => void>
> = { counter: paintCounter, hob: paintHob, shelf: paintShelf, fridge: paintFridge };

function middleFrame(): Frame {
  return paintFrame(KITCHEN_WIDTH, KITCHEN_ROWS * TILE_SIZE, (p) => {
    paintFloor(p);
    for (const platform of KITCHEN_PLATFORMS) {
      PAINTERS[platform.kind](p, platform.x, platform.y, platform.w);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < KITCHEN_ROWS; row++) {
    for (let col = 0; col < KITCHEN_COLS; col++) {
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

export const kitchenTiles: TileSet = { id: 'kitchen', tiles };

export const kitchenMap: TileMap = {
  id: 'kitchen',
  tileset: 'kitchen',
  width: KITCHEN_COLS,
  height: KITCHEN_ROWS,
  layers,
};
