// The living rooms of Cushion Tower (FR-18, FR-29): one screen (480×270) per level, seen from the
// side, all in one 16×16 tileset with a tilemap of two layers each: `living-room-reading-corner`,
// `living-room-living-room` and `living-room-big-sofa`.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    the wallpaper, windows, pictures, a clock, a dim bookcase, the owner's front door and the
//           backs of the sofa and the armchair
//   middle  the wooden floor with its rug and every piece of furniture the cat and the bodies stand
//           on (their tops are the feet lines of the rules)
//
// The furniture is wood and fabric in the dim wall colours and has no outline; the things that can
// be pushed (`../sprites/cushion-stack.ts`) are bright and outlined, so the two are never confused.
// The owner's footsteps and keys, the cans, the treat, the bodies and the ball are sprites. The
// numbers here are checked against the rules in `tests/living-room-geometry.test.ts`, which art may
// not import.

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

export const ROOM_WIDTH = 480;
export const ROOM_HEIGHT = 270;
export const ROOM_COLS = ROOM_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the screen. */
export const ROOM_ROWS = Math.ceil(ROOM_HEIGHT / TILE_SIZE);
export const ROOM_FLOOR_Y = 244;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

export const ROOM_IDS = ['reading-corner', 'living-room', 'big-sofa'] as const;
export type RoomId = (typeof ROOM_IDS)[number];

/** The id of the tilemap of room `id`. */
export const roomMapId = (id: RoomId): string => `living-room-${id}`;

export type FurnitureKind =
  'sofa' | 'armchair' | 'cabinet' | 'dresser' | 'table' | 'bookcase' | 'shelf' | 'piano' | 'tv';

export interface RoomFurniture {
  readonly kind: FurnitureKind;
  readonly x: number;
  readonly w: number;
  /** The top of the piece: the feet line of what stands on it. */
  readonly y: number;
  readonly h: number;
}

const piece = (kind: FurnitureKind, x: number, w: number, y: number, h: number): RoomFurniture => ({
  kind,
  x,
  w,
  y,
  h,
});
const standing = (kind: FurnitureKind, x: number, w: number, h: number): RoomFurniture =>
  piece(kind, x, w, ROOM_FLOOR_Y - h, h);
const shelf = (x: number, w: number, y: number): RoomFurniture => piece('shelf', x, w, y, 8);
const top = (kind: FurnitureKind, x: number, w: number, y: number): RoomFurniture =>
  piece(kind, x, w, y, 8);

/** The furniture of each room, where the rules have it (`layouts.ts`). */
export const ROOM_FURNITURE: Readonly<Record<RoomId, readonly RoomFurniture[]>> = {
  'reading-corner': [
    standing('armchair', 0, 128, 28),
    shelf(0, 32, 176),
    shelf(208, 64, 180),
    shelf(224, 32, 148),
  ],
  'living-room': [
    top('table', 64, 80, 212),
    shelf(32, 32, 168),
    standing('cabinet', 224, 64, 68),
    shelf(352, 80, 136),
  ],
  'big-sofa': [
    top('table', 48, 96, 208),
    standing('sofa', 192, 96, 24),
    shelf(224, 64, 164),
    standing('armchair', 352, 64, 36),
    shelf(352, 64, 124),
  ],
};

/** The owner's front door in each room: the left edge, over the floor, and its size. */
export const DOOR_SIZE = { w: 32, h: 64 } as const;
export const OWNER_DOOR: Readonly<Record<RoomId, { readonly x: number; readonly y: number }>> = {
  'reading-corner': { x: 416, y: ROOM_FLOOR_Y - DOOR_SIZE.h },
  'living-room': { x: 432, y: ROOM_FLOOR_Y - DOOR_SIZE.h },
  'big-sofa': { x: 432, y: ROOM_FLOOR_Y - DOOR_SIZE.h },
};

/** Where the door's lock is: the keys hang from here. */
export const doorLock = (id: RoomId): { x: number; y: number } => ({
  x: OWNER_DOOR[id].x + 6,
  y: OWNER_DOOR[id].y + 34,
});

// ---------------------------------------------------------------------------------------------
// Small helpers

/** A deterministic scatter of whole numbers (no randomness: the art is data). */
function scatter(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The bright lip every wooden surface has: two light rows, a base row and the shadow. */
function woodLip(p: Painter, x: number, y: number, w: number): void {
  p.hline(x, y, w, 'c')
    .hline(x, y + 1, w, 'c')
    .hline(x, y + 2, w, 'b')
    .hline(x, y + 3, w, '2');
}

/** A plank of wood: the lip, a dark underside and a few dashes of grain. */
function plank(p: Painter, x: number, y: number, w: number, thick: number): void {
  woodLip(p, x, y, w);
  p.rect(x, y + 4, w, Math.max(0, thick - 3), 'm').hline(x, y + thick, w, '2');
  for (let gx = x + 3; gx + 6 < x + w; gx += 13 + (scatter(gx, y) % 6)) {
    p.hline(gx, y + 1, 5, 'b');
    p.hline(gx + 2, y + 4, 4, 'n');
  }
}

/** Spine colours of the dim bookcase on the wall (nothing bright: they are scenery). */
const DIM_SPINES = ['l', 'm', 'n', 'o', 'p', 'r', 'k', 'n', 'p'] as const;

// ---------------------------------------------------------------------------------------------
// The back wall

function paintWall(p: Painter): void {
  const W = ROOM_WIDTH;
  // Ceiling and cornice.
  p.rect(0, 0, W, 12, '2').hline(0, 12, W, 'm').hline(0, 13, W, 'k');
  // Wallpaper: deep plum with a stripe every 24 px.
  p.rect(0, 14, W, 218, 'k');
  // The floor under the back wall: the middle layer paints the boards over it.
  p.rect(0, ROOM_FLOOR_Y, W, ROOM_ROWS * TILE_SIZE - ROOM_FLOOR_Y, '2');
  for (let x = 0; x < W; x += 24) p.rect(x, 14, 2, 218, 'l').rect(x + 2, 14, 1, 218, '2');
  // Little diamonds between the stripes.
  for (let x = 12; x < W; x += 24) {
    for (let y = 30; y < 190; y += 40) p.rect(x, y, 2, 2, 'l');
  }
  // Dado rail and the panelling under it.
  p.hline(0, 194, W, 'n').rect(0, 195, W, 2, 'm').hline(0, 197, W, '2');
  p.rect(0, 198, W, 34, 'l');
  for (let x = 4; x < W; x += 32) p.box(x, 202, 24, 24, 'k');
  // Skirting board.
  p.rect(0, 232, W, 12, 'm').hline(0, 232, W, 'n').hline(0, 243, W, '2');
}

function paintWindow(p: Painter, x: number, y: number, w: number, h: number): void {
  p.rect(x - 3, y - 3, w + 6, h + 6, 'm');
  p.rect(x, y, w, h, 'p').rect(x, y + h - 22, w, 22, 'o');
  p.ellipse(x + 6, y + 6, 8, 8, 'u').ellipse(x + 9, y + 5, 7, 7, 'p');
  // Rooftops against the sky.
  p.rect(x, y + h - 14, 18, 14, 'o').rect(x + 18, y + h - 10, 14, 10, 'o');
  p.rect(x + 4, y + h - 10, 3, 3, 'f');
  // Glazing bars, sill, and curtains tied back.
  p.vline(x + w / 2 - 1, y, h, 'm')
    .vline(x + w / 2, y, h, 'm')
    .hline(x, y + h / 2, w, 'm');
  p.rect(x - 6, y + h + 3, w + 12, 4, 'n').hline(x - 6, y + h + 7, w + 12, '2');
  for (const cx of [x - 12, x + w + 2]) {
    p.rect(cx, y - 6, 10, h + 14, 'i')
      .vline(cx + 3, y - 6, h + 14, 'l')
      .vline(cx + 7, y - 6, h + 14, 'l');
  }
  p.rect(x - 14, y - 8, w + 28, 3, 'n');
}

function paintPicture(p: Painter, x: number, y: number, w: number, h: number, hills: string): void {
  p.rect(x, y, w, h, 'n')
    .box(x, y, w, h, '2')
    .rect(x + 3, y + 3, w - 6, h - 6, 'p');
  p.rect(x + 3, y + h - 12, w - 6, 9, hills);
  p.ellipse(x + 6, y + 6, 8, 5, hills);
  p.px(x + w - 8, y + 7, 'f');
}

function paintClock(p: Painter, x: number, y: number): void {
  p.ellipse(x, y, 20, 20, '2')
    .ellipse(x + 2, y + 2, 16, 16, 'n')
    .ellipse(x + 4, y + 4, 12, 12, 'b');
  p.vline(x + 9, y + 5, 5, '2').hline(x + 9, y + 9, 4, '2');
}

/** A bookcase on the far wall, dim: boards of muted books, as scenery. */
function paintFarCase(p: Painter, x: number, y: number, w: number, h: number, seed: number): void {
  p.rect(x, y, w, h, '2').box(x, y, w, h, 'm');
  for (let by = y + 2, row = 0; by + 14 <= y + h; by += 18, row++) {
    let bx = x + 2;
    let n = seed + row;
    while (bx < x + w - 2) {
      n = scatter(n, bx);
      const sw = Math.min(2 + (n % 3), x + w - 2 - bx);
      const bh = 12 - ((n >>> 3) % 4);
      p.rect(bx, by + 14 - bh, sw, bh, DIM_SPINES[(n >>> 6) % DIM_SPINES.length] ?? 'm');
      bx += sw;
    }
    p.rect(x + 1, by + 14, w - 2, 2, 'n');
  }
}

/** The owner's front door: a frame, a panelled slab and a handle. */
function paintDoor(p: Painter, x: number, y: number): void {
  const { w, h } = DOOR_SIZE;
  p.rect(x - 3, y - 3, w + 6, h + 3, 'm').hline(x - 3, y - 3, w + 6, 'n');
  p.rect(x, y, w, h, 'n');
  p.box(x + 4, y + 5, w - 8, 22, 'm').box(x + 4, y + 31, w - 8, 28, 'm');
  p.rect(x + 5, y + 6, w - 10, 1, 'b').rect(x + 5, y + 32, w - 10, 1, 'b');
  // A keyhole plate and its lock, where the keys will hang.
  p.rect(x + 4, y + 33, 5, 6, 'f').rect(x + 6, y + 35, 1, 2, '2');
  // A small window of frosted glass over the panels.
  p.rect(x + w - 12, y + 9, 5, 10, 'p');
  // The doormat in the floor layer; here, the threshold.
  p.rect(x - 3, ROOM_FLOOR_Y - 2, w + 6, 2, 'm');
}

/** The back of a sofa or an armchair, behind its seat: a soft wall of fabric with buttons. */
function paintFabricBack(p: Painter, f: RoomFurniture): void {
  const high = f.kind === 'armchair' ? 26 : 22;
  const x = f.x + 3;
  const w = f.w - 6;
  p.rect(x, f.y - high, w, high, 'o');
  p.rect(x + 2, f.y - high + 2, w - 4, high - 2, 'p');
  p.hline(x + 1, f.y - high - 1, w - 2, 'o');
  for (let bx = x + 12; bx < x + w - 6; bx += 16) {
    for (let by = f.y - high + 8; by < f.y - 2; by += 10) p.rect(bx, by, 2, 2, 'o');
  }
}

// Which decorations each room hangs on its back wall.
function decorate(p: Painter, id: RoomId): void {
  if (id === 'reading-corner') {
    paintWindow(p, 148, 46, 52, 72);
    paintFarCase(p, 300, 40, 92, 126, 21);
    paintPicture(p, 24, 70, 40, 30, 'r');
    paintClock(p, 440, 56);
  } else if (id === 'living-room') {
    paintWindow(p, 120, 44, 56, 72);
    paintPicture(p, 262, 56, 44, 34, 'q');
    paintClock(p, 440, 56);
    paintPicture(p, 24, 80, 34, 28, 'r');
  } else {
    paintWindow(p, 108, 40, 52, 72);
    paintPicture(p, 320, 44, 24, 30, 'q');
    paintPicture(p, 206, 56, 30, 24, 'r');
    paintClock(p, 440, 56);
  }
}

function backFrame(id: RoomId): Frame {
  return paintFrame(ROOM_WIDTH, ROOM_ROWS * TILE_SIZE, (p) => {
    paintWall(p);
    decorate(p, id);
    for (const f of ROOM_FURNITURE[id]) {
      if (f.kind === 'sofa' || f.kind === 'armchair') paintFabricBack(p, f);
    }
    const door = OWNER_DOOR[id];
    paintDoor(p, door.x, door.y);
  });
}

// ---------------------------------------------------------------------------------------------
// The floor and the furniture

function paintFloor(p: Painter, id: RoomId): void {
  const W = ROOM_WIDTH;
  const rows = ROOM_ROWS * TILE_SIZE - ROOM_FLOOR_Y;
  p.rect(0, ROOM_FLOOR_Y, W, rows, 'n').hline(0, ROOM_FLOOR_Y, W, 'm');
  // Boards: a seam every 8 px along the room and a staggered end every few boards.
  for (let y = ROOM_FLOOR_Y + 8; y < ROOM_FLOOR_Y + rows; y += 8) p.hline(0, y, W, 'm');
  for (let y = ROOM_FLOOR_Y; y < ROOM_FLOOR_Y + rows; y += 8) {
    const offset = scatter(y, 7) % 60;
    for (let x = offset; x < W; x += 60) p.vline(x, y, 8, 'm');
  }
  // A rug along the front of the floor, with a fringe.
  const x0 = id === 'reading-corner' ? 200 : 140;
  const w = 200;
  p.rect(x0, ROOM_FLOOR_Y + 5, w, 18, 'o').box(x0, ROOM_FLOOR_Y + 5, w, 18, 'p');
  p.rect(x0 + 4, ROOM_FLOOR_Y + 9, w - 8, 10, 'r');
  for (let x = x0 + 10; x < x0 + w - 10; x += 16) p.rect(x, ROOM_FLOOR_Y + 12, 8, 4, 'g');
  for (let x = x0; x < x0 + w; x += 4) p.px(x, ROOM_FLOOR_Y + 23, 'p');
}

/** A seat of fabric: the top lip, seams between the cushions, two arms and four feet. */
function paintFabric(p: Painter, f: RoomFurniture): void {
  const { x, y, w, h } = f;
  p.rect(x, y, w, h, 'r');
  p.hline(x, y, w, 'g')
    .hline(x, y + 1, w, 'g')
    .hline(x, y + 2, w, 'r');
  for (let sx = x + 32; sx < x + w - 8; sx += 32) p.vline(sx, y + 3, h - 8, 'o');
  // Arms at the ends, a little darker, and the shadowed front.
  p.rect(x, y + 2, 5, h - 6, 'o').rect(x + w - 5, y + 2, 5, h - 6, 'o');
  p.hline(x, y, 5, 'r').hline(x + w - 5, y, 5, 'r');
  p.rect(x, y + h - 4, w, 4, '2');
  for (const fx of [x + 3, x + w - 8]) p.rect(fx, y + h - 4, 5, 4, 'm');
}

/** A cabinet: a wooden lip, two doors with brass knobs, and a dark base. */
function paintCabinet(p: Painter, f: RoomFurniture): void {
  const { x, y, w, h } = f;
  p.rect(x, y, w, h, 'm');
  woodLip(p, x, y, w);
  const half = w / 2;
  for (const dx of [x + 3, x + half + 1]) {
    p.rect(dx, y + 7, half - 4, h - 16, 'n').box(dx, y + 7, half - 4, h - 16, '2');
    p.rect(dx + 3, y + 10, half - 10, h - 22, 'm');
  }
  p.rect(x + half - 6, y + h / 2 - 2, 3, 5, 'f').rect(x + half + 3, y + h / 2 - 2, 3, 5, 'f');
  p.rect(x, y + h - 6, w, 6, '2');
}

/** A table top: a plank on an apron, and four legs down to the floor. */
function paintTable(p: Painter, f: RoomFurniture): void {
  const { x, y, w } = f;
  plank(p, x, y, w, 7);
  p.rect(x + 3, y + 8, w - 6, 4, 'n').hline(x + 3, y + 12, w - 6, '2');
  for (const lx of [x + 5, x + w - 9]) {
    const len = ROOM_FLOOR_Y - y - 12;
    p.rect(lx, y + 12, 4, len, 'm')
      .vline(lx, y + 12, len, 'n')
      .vline(lx + 3, y + 12, len, '2');
  }
  // A low shelf between the legs.
  p.rect(x + 9, ROOM_FLOOR_Y - 14, w - 18, 3, 'n').hline(x + 9, ROOM_FLOOR_Y - 11, w - 18, '2');
}

/** A shelf on the wall: the plank, and a bracket under each end. */
function paintShelf(p: Painter, f: RoomFurniture): void {
  const { x, y, w } = f;
  plank(p, x, y, w, 6);
  for (const bx of [x + 3, x + w - 8]) {
    for (let i = 0; i < 8; i++) p.rect(bx, y + 7 + i, Math.max(2, 7 - i), 1, i === 0 ? '2' : 'm');
  }
}

function paintFurniture(p: Painter, f: RoomFurniture): void {
  switch (f.kind) {
    case 'sofa':
    case 'armchair':
      paintFabric(p, f);
      return;
    case 'table':
      paintTable(p, f);
      return;
    case 'shelf':
      paintShelf(p, f);
      return;
    // No room has a dresser, a bookcase, a piano or a television; they are cabinets to the eye.
    case 'cabinet':
    case 'dresser':
    case 'bookcase':
    case 'piano':
    case 'tv':
      paintCabinet(p, f);
  }
}

function middleFrame(id: RoomId): Frame {
  return paintFrame(ROOM_WIDTH, ROOM_ROWS * TILE_SIZE, (p) => {
    paintFloor(p, id);
    for (const f of ROOM_FURNITURE[id]) paintFurniture(p, f);
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < ROOM_ROWS; row++) {
    for (let col = 0; col < ROOM_COLS; col++) {
      const tile = cropFrame(layer, col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      if (opaqueCount(tile) === 0) {
        out.push(NO_TILE);
        continue;
      }
      const key = tile.join('/');
      let tileId = ids.get(key);
      if (tileId === undefined) {
        tileId = tiles.length;
        tiles.push(tile);
        ids.set(key, tileId);
      }
      out.push(tileId);
    }
  }
  return out;
}

export const livingRoomTiles: TileSet = { id: 'living-room', tiles };

export const livingRoomMaps: readonly TileMap[] = ROOM_IDS.map((id) => ({
  id: roomMapId(id),
  tileset: 'living-room',
  width: ROOM_COLS,
  height: ROOM_ROWS,
  layers: [slice(backFrame(id)), slice(middleFrame(id))],
}));
