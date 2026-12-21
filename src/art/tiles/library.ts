// The library background of Quiet, Please (FR-16, FR-29): two screens (960×270) of one 16×16
// tileset and a tilemap of two layers. Each layer is painted whole on a canvas, at the pixel
// positions of the furniture, then cut into tiles; identical tiles are shared.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    wall, dim bookshelves, windows (one warm one over the radiator), pendant lamps, the
//           backrests of the chair and the armchair
//   middle  the carpet and every piece of furniture the cat stands on
//
// What a surface will cost in noise is told by how it looks, in the same way everywhere:
//   wood     bright tan lip with dark grain: tables, chairs, shelves, bookcases, the desk (medium)
//   carpet   a soft teal weave with a fuzzy top edge: the floor and the armchair (quiet)
//   metal    pale steel with glints: the radiator (loud, but the goal)
//   paper    loose white sheets lying on a ledge, a sprite (`../sprites/library.ts`) (loudest but one)
//   pile     a stack of crooked books, a sprite that wobbles on the ledges that have one (loudest)
// The librarian, the book piles, the paper stacks, the cans and the radiator's heat are sprites.
// The numbers here are checked against the rules of the minigame (`tests/library-geometry.test.ts`),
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

export const LIBRARY_WIDTH = 960;
export const LIBRARY_HEIGHT = 270;
export const LIBRARY_COLS = LIBRARY_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the screen. */
export const LIBRARY_ROWS = Math.ceil(LIBRARY_HEIGHT / TILE_SIZE);
export const LIBRARY_FLOOR_Y = 244;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

export type LibraryFurniture =
  | 'chair'
  | 'table'
  | 'pile'
  | 'stool'
  | 'bookcase'
  | 'catalogue'
  | 'shelf'
  | 'desk'
  | 'armchair'
  | 'radiator';

export interface LibraryPlatform {
  readonly id: string;
  readonly x: number;
  readonly w: number;
  /** The top of the surface: the feet line of a cat on it. */
  readonly y: number;
  readonly kind: LibraryFurniture;
}

/** Everything the cat stands on above the carpet, where the rules have it (piles are sprites). */
export const LIBRARY_PLATFORMS: readonly LibraryPlatform[] = [
  { id: 'chairA', x: 40, w: 24, y: 222, kind: 'chair' },
  { id: 'tableA', x: 72, w: 96, y: 202, kind: 'table' },
  { id: 'pileA', x: 140, w: 16, y: 178, kind: 'pile' },
  { id: 'bookcase1', x: 168, w: 64, y: 148, kind: 'bookcase' },
  { id: 'catalogue1', x: 232, w: 24, y: 180, kind: 'catalogue' },
  { id: 'bookcase2', x: 256, w: 64, y: 148, kind: 'bookcase' },
  { id: 'highShelf', x: 296, w: 40, y: 116, kind: 'shelf' },
  { id: 'shelfB', x: 320, w: 24, y: 176, kind: 'shelf' },
  { id: 'chairB', x: 320, w: 16, y: 224, kind: 'chair' },
  { id: 'tableB', x: 344, w: 88, y: 204, kind: 'table' },
  { id: 'pileB', x: 408, w: 16, y: 180, kind: 'pile' },
  { id: 'bookcase3', x: 432, w: 72, y: 156, kind: 'bookcase' },
  { id: 'catalogue2', x: 504, w: 24, y: 180, kind: 'catalogue' },
  { id: 'bookcase4', x: 528, w: 72, y: 148, kind: 'bookcase' },
  { id: 'wallShelf', x: 608, w: 40, y: 176, kind: 'shelf' },
  { id: 'stool', x: 612, w: 24, y: 222, kind: 'stool' },
  { id: 'desk', x: 656, w: 72, y: 204, kind: 'desk' },
  { id: 'deskChair', x: 736, w: 24, y: 224, kind: 'chair' },
  { id: 'armchair', x: 776, w: 48, y: 216, kind: 'armchair' },
  { id: 'radiator', x: 848, w: 56, y: 212, kind: 'radiator' },
];

/** The warm window over the radiator, and the cat's door (the cat comes in at the left). */
export const LIBRARY_WINDOW = { x: 836, y: 92, w: 80, h: 104 } as const;
/** The chair behind the desk where the librarian sits, in the back layer. */
export const LIBRARIAN_CHAIR = { x: 676, y: 176, w: 40, h: 44 } as const;

// ---------------------------------------------------------------------------------------------
// Small helpers

/** A deterministic scatter of whole numbers (no randomness: the art is data). */
function scatter(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Spine colours of the books on the bookcases the cat climbs (never the cat's own oranges). */
const SPINES = ['e', 'f', 'g', 'h', 'i', 'j', '3', '6', 'a', 'h', 'e', 'g'] as const;
/** Spine colours of the dim bookshelves on the far wall. */
const DIM_SPINES = ['l', 'm', 'n', 'o', 'p', 'r', '3', 'k', 'n', 'p'] as const;

/** Books standing side by side on a shelf board: the box (x, y, w, h), standing on its bottom. */
function paintBooks(
  p: Painter,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  colours: readonly string[],
  lively: boolean,
): void {
  let bx = x;
  let n = seed;
  while (bx < x + w) {
    n = scatter(n, bx);
    const sw = Math.min(2 + (n % 3), x + w - bx);
    const bh = h - 2 - ((n >>> 3) % 5);
    const colour = colours[(n >>> 6) % colours.length] ?? 'm';
    if (sw >= 2) {
      p.rect(bx, y + h - bh, sw, bh, colour).vline(bx + sw - 1, y + h - bh, bh, '2');
      if (lively && (n >>> 9) % 3 === 0) p.hline(bx, y + h - bh + 2, sw - 1, 'v');
      if (lively && (n >>> 11) % 4 === 0) p.hline(bx, y + h - 3, sw - 1, 'u');
    }
    bx += sw;
  }
}

/** The bright lip every surface of wood has: two light rows, a base row and the shadow. */
function woodLip(p: Painter, x: number, y: number, w: number): void {
  p.hline(x, y, w, 'c')
    .hline(x, y + 1, w, 'c')
    .hline(x, y + 2, w, 'b')
    .hline(x, y + 3, w, '2');
}

/** A plank of wood: the lip, a dark underside and a few dashes of grain. */
function plank(p: Painter, x: number, y: number, w: number, thick = 6): void {
  woodLip(p, x, y, w);
  p.rect(x, y + 4, w, thick - 3, 'm').hline(x, y + thick, w, '2');
  for (let gx = x + 3; gx + 6 < x + w; gx += 13 + (scatter(gx, y) % 6)) {
    p.hline(gx, y + 1, 5, 'b');
    p.hline(gx + 2, y + 4, 4, 'n');
  }
}

/** The top of a soft surface: a fuzzy teal edge, a woven checker and a darker underside. */
function weave(p: Painter, x: number, y: number, w: number, rowsDown: number): void {
  p.rect(x, y, w, rowsDown, 'r');
  for (let i = 0; i < w; i++) p.px(x + i, y, i % 2 === 0 ? 'g' : 'r');
  p.hline(x, y + 1, w, 'g');
  for (let row = 2; row < rowsDown; row++) {
    for (let i = 0; i < w; i++) {
      if ((i + row) % 4 === 0 && row % 2 === 0) p.px(x + i, y + row, 'g');
      else if ((i + row) % 4 === 2 && row % 2 === 1) p.px(x + i, y + row, 'o');
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The back wall

function paintWall(p: Painter): void {
  const W = LIBRARY_WIDTH;
  // Ceiling and cornice.
  p.rect(0, 0, W, 14, '2').hline(0, 14, W, 'm').hline(0, 15, W, 'k');
  // Wall: deep plum, with a panel stripe every 32 px.
  p.rect(0, 16, W, 220, 'k');
  for (let x = 0; x < W; x += 32) p.rect(x, 16, 2, 220, 'l').rect(x + 2, 16, 1, 220, '2');
  // Dado rail and the dark wooden panelling under it.
  p.hline(0, 160, W, 'n').rect(0, 161, W, 2, 'm').hline(0, 163, W, '2');
  p.rect(0, 164, W, 72, 'l');
  for (let x = 4; x < W; x += 24) p.box(x, 170, 16, 52, 'k');
  // Skirting board, and the floor under it.
  p.rect(0, 232, W, 12, 'm').hline(0, 232, W, 'n').hline(0, 243, W, '2');
  p.rect(0, LIBRARY_FLOOR_Y, W, LIBRARY_HEIGHT + 2 - LIBRARY_FLOOR_Y, '2');
}

/** A dim bookshelf on the far wall: boards of books that never compete with the way across. */
function paintFarShelf(p: Painter, x: number, y: number, w: number, h: number, seed: number): void {
  p.rect(x, y, w, h, '2').box(x, y, w, h, 'm');
  for (let by = y + 2, row = 0; by + 18 <= y + h; by += 22, row++) {
    paintBooks(p, x + 2, by, w - 4, 18, seed + row, DIM_SPINES, false);
    p.rect(x + 1, by + 18, w - 2, 2, 'n');
  }
}

/** A tall window with an arched top and dusk behind the glass. */
function paintArchWindow(p: Painter, x: number, y: number, w: number, h: number): void {
  p.rect(x - 3, y - 3, w + 6, h + 6, 'm').ellipse(x - 3, y - 3, w + 6, w + 6, 'm');
  p.rect(x, y + w / 2, w, h - w / 2, 'p').ellipse(x, y, w, w, 'p');
  // The sky darkens upwards; a thin moon.
  p.rect(x, y + h - 30, w, 30, 'o');
  p.ellipse(x + 6, y + 8, 7, 7, 'u');
  p.ellipse(x + 9, y + 7, 6, 6, 'p');
  // A cross of glazing bars and the stone sill.
  p.vline(x + w / 2 - 1, y, h, 'm').vline(x + w / 2, y, h, 'm');
  p.hline(x, y + h - 36, w, 'm').hline(x, y + h - 35, w, 'm');
  p.rect(x - 5, y + h + 1, w + 10, 4, 'n').hline(x - 5, y + h + 5, w + 10, '2');
}

/** The window over the radiator: the same shape in warm evening colours. */
function paintWarmWindow(p: Painter): void {
  const { x, y, w, h } = LIBRARY_WINDOW;
  p.rect(x, y, w, h, 'm').ellipse(x, y - 8, w, 24, 'm');
  p.rect(x + 4, y + 8, w - 8, h - 8, 'e');
  p.ellipse(x + 4, y - 4, w - 8, 24, 'e');
  // The sky from dusk down to the sunset, in bands.
  p.rect(x + 4, y + 8, w - 8, 14, 'h');
  p.rect(x + 4, y + 22, w - 8, 14, 'i');
  p.rect(x + 4, y + 36, w - 8, 18, 'e');
  p.rect(x + 4, y + 54, w - 8, 16, 'f');
  p.rect(x + 4, y + 70, w - 8, h - 74, 'v');
  // The roofs against the glow.
  p.rect(x + 4, y + h - 28, 26, 24, 'o').rect(x + 30, y + h - 20, 22, 16, 'p');
  p.rect(x + 52, y + h - 32, w - 56, 28, 'o');
  p.rect(x + 12, y + h - 22, 3, 3, 'v').rect(x + 60, y + h - 24, 3, 3, 'v');
  // Glazing bars, a sill, and the curtains tied back.
  p.vline(x + w / 2 - 1, y - 6, h + 6, 'm').vline(x + w / 2, y - 6, h + 6, 'm');
  p.hline(x + 4, y + 46, w - 8, 'm').hline(x + 4, y + 47, w - 8, 'm');
  p.rect(x - 6, y + h, w + 12, 6, 'n').hline(x - 6, y + h + 6, w + 12, '2');
  for (const cx of [x - 10, x + w - 2]) {
    p.rect(cx, y - 4, 12, 70, 'i')
      .vline(cx + 3, y - 4, 70, 'l')
      .vline(cx + 8, y - 4, 70, 'l');
    p.rect(cx + 1, y + 66, 10, 4, 'f');
  }
}

/** A hanging reading lamp over a table: a cord, a green shade and a warm bulb. */
function paintPendant(p: Painter, x: number, drop: number): void {
  p.vline(x, 16, drop - 16, '2');
  p.rect(x - 7, drop, 15, 3, 'n')
    .rect(x - 10, drop + 3, 21, 4, 'r')
    .rect(x - 12, drop + 7, 25, 2, 'g');
  p.rect(x - 4, drop + 9, 9, 3, 'v').rect(x - 2, drop + 12, 5, 2, 'f');
}

/** A framed picture of an owl, the library's guardian. */
function paintOwl(p: Painter, x: number, y: number): void {
  p.rect(x, y, 28, 32, 'n')
    .box(x, y, 28, 32, '2')
    .rect(x + 3, y + 3, 22, 26, 'o');
  p.ellipse(x + 8, y + 8, 12, 18, 'b').ellipse(x + 10, y + 13, 8, 12, 'c');
  p.ellipse(x + 6, y + 9, 6, 6, 'u').ellipse(x + 12, y + 9, 6, 6, 'u');
  p.rect(x + 8, y + 11, 2, 2, '0').rect(x + 14, y + 11, 2, 2, '0');
  p.rect(x + 11, y + 14, 3, 3, 'f');
  p.rect(x + 5, y + 24, 16, 2, 'm');
}

/** A cork notice board with a few cards pinned on it. */
function paintNoticeBoard(p: Painter, x: number, y: number): void {
  p.rect(x, y, 84, 52, 'm').rect(x + 3, y + 3, 78, 46, 'n');
  for (const [cx, cy, cw, ch, colour] of [
    [8, 8, 18, 14, 'u'],
    [32, 10, 14, 18, '9'],
    [52, 8, 20, 12, 'u'],
    [12, 28, 16, 14, '9'],
    [44, 32, 22, 12, 'u'],
  ] as const) {
    p.rect(x + cx, y + cy, cw, ch, colour).px(x + cx + 2, y + cy + 1, 'e');
    p.hline(x + cx + 3, y + cy + 5, cw - 6, '8').hline(x + cx + 3, y + cy + 8, cw - 8, '8');
  }
}

/** A wall clock, dim so that it is not mistaken for anything in play. */
function paintClock(p: Painter, x: number, y: number): void {
  p.ellipse(x, y, 24, 24, '2')
    .ellipse(x + 2, y + 2, 20, 20, 'n')
    .ellipse(x + 4, y + 4, 16, 16, 'b');
  p.vline(x + 11, y + 6, 7, '2').hline(x + 11, y + 12, 6, '2');
}

function backFrame(): Frame {
  return paintFrame(LIBRARY_WIDTH, LIBRARY_ROWS * TILE_SIZE, (p) => {
    paintWall(p);
    paintFarShelf(p, 6, 30, 96, 118, 11);
    paintFarShelf(p, 520, 24, 88, 110, 37);
    paintArchWindow(p, 196, 40, 40, 70);
    paintArchWindow(p, 464, 40, 40, 70);
    paintOwl(p, 268, 52);
    paintNoticeBoard(p, 640, 64);
    paintClock(p, 756, 52);
    paintWarmWindow(p);
    paintPendant(p, 120, 70);
    paintPendant(p, 388, 70);
    // The librarian's chair: a high back and its seat behind the desk.
    const { x, y, w, h } = LIBRARIAN_CHAIR;
    p.rect(x, y, w, h, 'm')
      .box(x, y, w, h, '2')
      .rect(x + 4, y + 4, w - 8, h - 8, 'n');
    p.rect(x + 8, y + 8, w - 16, h - 16, 'l');
    // The armchair's back, behind its cushions: a soft teal wall of fabric.
    p.ellipse(780, 174, 44, 24, 'o').rect(780, 186, 44, 32, 'o');
    p.ellipse(782, 176, 40, 22, 'r').rect(782, 186, 40, 32, 'r').ellipse(786, 180, 32, 14, 'g');
    p.rect(786, 192, 32, 12, 'g');
    for (const bx of [794, 802, 810]) p.rect(bx, 196, 2, 2, 'o');
  });
}

// ---------------------------------------------------------------------------------------------
// The carpet and the furniture

function paintFloor(p: Painter): void {
  weave(p, 0, LIBRARY_FLOOR_Y, LIBRARY_WIDTH, LIBRARY_HEIGHT + 2 - LIBRARY_FLOOR_Y);
  // A darker border stripe a little below the top edge, and fringe-like tufts at the very bottom.
  p.hline(0, LIBRARY_FLOOR_Y + 12, LIBRARY_WIDTH, 'o');
  for (let x = 0; x < LIBRARY_WIDTH; x += 48) p.rect(x + 4, LIBRARY_FLOOR_Y + 16, 20, 4, 'g');
}

function paintChair(p: Painter, x: number, y: number, w: number): void {
  const left = x < 600;
  plank(p, x, y, w, 5);
  // Legs down to the carpet and a stretcher.
  for (const lx of [x + 1, x + w - 3])
    p.rect(lx, y + 5, 2, LIBRARY_FLOOR_Y - y - 5, 'm').vline(lx, y + 5, 12, 'n');
  p.hline(x + 2, y + 14, w - 4, 'n');
  // The back is a post at one edge of the seat, up to the height of a tall cat (not a wall).
  const px = left ? x : x + w - 3;
  p.rect(px, y - 26, 3, 26, 'm')
    .vline(px, y - 26, 26, 'n')
    .rect(px - 1, y - 28, 5, 3, 'c');
}

function paintTable(p: Painter, x: number, y: number, w: number): void {
  plank(p, x, y, w, 6);
  p.rect(x + 2, y + 7, w - 4, 4, 'n').hline(x + 2, y + 11, w - 4, '2');
  for (const lx of [x + 6, x + w - 10]) {
    p.rect(lx, y + 11, 4, LIBRARY_FLOOR_Y - y - 11, 'm').vline(
      lx,
      y + 11,
      LIBRARY_FLOOR_Y - y - 11,
      'n',
    );
    p.vline(lx + 3, y + 11, LIBRARY_FLOOR_Y - y - 11, '2');
  }
  p.rect(x + 10, y + 36, w - 20, 3, 'n').hline(x + 10, y + 39, w - 20, '2');
}

function paintStool(p: Painter, x: number, y: number, w: number): void {
  plank(p, x, y, w, 4);
  // A step stool: splayed legs and a low rung.
  for (let i = 0; i < LIBRARY_FLOOR_Y - y - 4; i++) {
    const out = Math.floor(i / 6);
    p.rect(x + 1 - out, y + 4 + i, 2, 1, 'm').rect(x + w - 3 + out, y + 4 + i, 2, 1, 'm');
  }
  p.hline(x - 2, y + 11, w + 4, 'n');
}

/** A bookcase: a plank top, then boards of coloured books down to the carpet. */
function paintBookcase(p: Painter, x: number, y: number, w: number): void {
  const h = LIBRARY_FLOOR_Y - y;
  p.rect(x, y, w, h, 'm')
    .vline(x, y + 4, h - 4, '2')
    .vline(x + w - 1, y + 4, h - 4, '2');
  woodLip(p, x, y, w);
  for (let by = y + 6, row = 0; by + 20 <= LIBRARY_FLOOR_Y - 6; by += 24, row++) {
    p.rect(x + 2, by, w - 4, 20, '2');
    paintBooks(p, x + 2, by, w - 4, 20, scatter(x, by) + row, SPINES, true);
    p.rect(x + 1, by + 20, w - 2, 3, 'n').hline(x + 1, by + 23, w - 2, '2');
  }
  p.rect(x, LIBRARY_FLOOR_Y - 5, w, 5, '2');
}

/** A card catalogue: small drawers with brass handles and a label card each. */
function paintCatalogue(p: Painter, x: number, y: number, w: number): void {
  const h = LIBRARY_FLOOR_Y - y;
  p.rect(x, y, w, h, 'm');
  woodLip(p, x, y, w);
  for (let dy = y + 5; dy + 14 <= LIBRARY_FLOOR_Y - 4; dy += 15) {
    for (const dx of [x + 2, x + w / 2 + 1]) {
      p.rect(dx, dy, w / 2 - 3, 12, 'n').box(dx, dy, w / 2 - 3, 12, '2');
      p.rect(dx + 2, dy + 2, w / 2 - 7, 4, 'u').rect(dx + 3, dy + 8, w / 2 - 9, 2, 'f');
    }
  }
  p.rect(x, LIBRARY_FLOOR_Y - 4, w, 4, '2');
}

/** A wall shelf: the plank, and a bracket under each end. */
function paintShelf(p: Painter, x: number, y: number, w: number): void {
  plank(p, x, y, w, 6);
  for (const bx of [x + 4, x + w - 8]) {
    for (let i = 0; i < 8; i++) p.rect(bx, y + 7 + i, Math.max(2, 7 - i), 1, i === 0 ? '2' : 'm');
    p.vline(bx, y + 7, 9, '2');
  }
}

function paintDesk(p: Painter, x: number, y: number, w: number): void {
  const h = LIBRARY_FLOOR_Y - y;
  p.rect(x, y, w, h, 'm');
  plank(p, x - 2, y, w + 4, 6);
  p.rect(x + 2, y + 7, w - 4, h - 9, 'm');
  // Two stacks of drawers either side of the kneehole.
  for (const dx of [x + 3, x + w - 25]) {
    for (let dy = y + 9; dy + 9 <= LIBRARY_FLOOR_Y - 4; dy += 12) {
      p.rect(dx, dy, 22, 10, 'n')
        .box(dx, dy, 22, 10, '2')
        .rect(dx + 9, dy + 4, 4, 2, 'f');
    }
  }
  p.rect(x + 28, y + 9, w - 56, h - 13, '2');
  p.rect(x, LIBRARY_FLOOR_Y - 4, w, 4, '2');
}

/** An armchair: teal fabric all over, a cushion with buttons and two arms. */
function paintArmchair(p: Painter, x: number, y: number, w: number): void {
  weave(p, x, y, w, 5);
  p.rect(x, y + 5, w, LIBRARY_FLOOR_Y - y - 5, 'r').vline(x, y + 5, LIBRARY_FLOOR_Y - y - 5, 'o');
  p.vline(x + w - 1, y + 5, LIBRARY_FLOOR_Y - y - 5, 'o');
  p.rect(x + 5, y + 6, w - 10, 12, 'g').box(x + 5, y + 6, w - 10, 12, 'o');
  for (const bx of [x + 14, x + 24, x + 34]) p.rect(bx, y + 11, 2, 2, 'o');
  p.rect(x + 3, LIBRARY_FLOOR_Y - 6, 5, 6, 'm').rect(x + w - 8, LIBRARY_FLOOR_Y - 6, 5, 6, 'm');
}

/** The radiator: pale steel fins under a glinting top, and a warm red valve. */
function paintRadiator(p: Painter, x: number, y: number, w: number): void {
  p.rect(x, y, w, 4, '8')
    .hline(x, y, w, '9')
    .hline(x, y + 1, w, '9')
    .hline(x, y + 3, w, '7');
  for (let gx = x + 6; gx < x + w - 6; gx += 12) p.rect(gx, y, 4, 1, 'u');
  for (let fx = x + 2; fx + 5 <= x + w - 2; fx += 6) {
    p.rect(fx, y + 4, 5, 24, '8')
      .vline(fx, y + 4, 24, '9')
      .vline(fx + 4, y + 4, 24, '7');
  }
  p.rect(x + 2, y + 28, w - 4, 4, '7').hline(x + 2, y + 28, w - 4, '8');
  p.rect(x + 4, LIBRARY_FLOOR_Y - 4, 4, 4, '7').rect(x + w - 8, LIBRARY_FLOOR_Y - 4, 4, 4, '7');
  p.rect(x + w - 3, y + 8, 4, 5, 'e').rect(x + w - 2, y + 9, 2, 2, 'f');
}

const PAINTERS: Readonly<
  Record<LibraryFurniture, ((p: Painter, x: number, y: number, w: number) => void) | null>
> = {
  chair: paintChair,
  table: paintTable,
  pile: null,
  stool: paintStool,
  bookcase: paintBookcase,
  catalogue: paintCatalogue,
  shelf: paintShelf,
  desk: paintDesk,
  armchair: paintArmchair,
  radiator: paintRadiator,
};

function middleFrame(): Frame {
  return paintFrame(LIBRARY_WIDTH, LIBRARY_ROWS * TILE_SIZE, (p) => {
    paintFloor(p);
    for (const platform of LIBRARY_PLATFORMS) {
      PAINTERS[platform.kind]?.(p, platform.x, platform.y, platform.w);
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
  for (let row = 0; row < LIBRARY_ROWS; row++) {
    for (let col = 0; col < LIBRARY_COLS; col++) {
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

export const libraryTiles: TileSet = { id: 'library', tiles };

export const libraryMap: TileMap = {
  id: 'library',
  tileset: 'library',
  width: LIBRARY_COLS,
  height: LIBRARY_ROWS,
  layers,
};
