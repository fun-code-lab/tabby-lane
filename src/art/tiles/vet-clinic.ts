// The vet clinic of Vet Escape (FR-22, FR-29): three places that share one 16×16 tileset, each a
// tilemap of two layers painted whole on a canvas and cut into tiles (as the shop and the car park).
//
//   vet-waiting    960×270 · the waiting room: wall with windows, posters and a clock, the exam-room
//                  door on the left (where the cat starts) and the storeroom door on the right
//                  (where it goes), a linoleum floor. The furniture, the counter and the watchers
//                  are sprites (`../sprites/vet-clinic.ts`).
//   vet-storeroom  528×270 · the warehouse: a high shelf along the wall (the boxes wait on it), the
//                  doorstep, four shelving units and the landing by the far door as in the rules'
//                  `SHELVES`, and a floor that is hatched and taped off: the floor is caught.
//   vet-corridor   480×270 · one screen that repeats sideways (the corridor is far longer): ceiling
//                  lights, doors every 160 px, a hand rail, the linoleum and its chevrons.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    the wall and what hangs on it (the corridor scrolls it slower than the trolley)
//   middle  what the cat or the trolley stands on and what it passes behind
//
// The geometry is checked against the rules in `tests/vet-clinic-geometry.test.ts`, which art may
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

export const VET_ROWS = Math.ceil(270 / TILE_SIZE);
/** The line the feet of everything stand on (the rules' `FLOOR_Y`). */
export const VET_FLOOR_Y = 244;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

export const VET_WAITING_ID = 'vet-waiting';
export const VET_STOREROOM_ID = 'vet-storeroom';
export const VET_CORRIDOR_ID = 'vet-corridor';

export const WAITING_WIDTH = 960;
export const STOREROOM_WIDTH = 528;
export const CORRIDOR_WIDTH = 480;

/** Where the wall ends and the floor begins. */
export const WALL_FOOT_Y = 214;
/** The exam-room door (the cat comes out of it) and the storeroom door (the way on). */
export const EXAM_DOOR = { x: 4, y: 150, w: 36 } as const;
export const STOREROOM_DOOR = { x: 916, y: 150, w: 36 } as const;

/** Storeroom: the high shelf the boxes wait on (its board's top is the boxes' feet) and the doors. */
export const HIGH_SHELF_Y = 70;
export const STOREROOM_ENTRY_DOOR = { x: 2, y: 120, w: 32 } as const;
export const STOREROOM_EXIT_DOOR = { x: 478, y: 112, w: 36 } as const;
/** Storeroom shelves, as the rules have them (checked in the geometry test). */
export const SHELF_UNITS = [
  { x: 0, w: 40, top: 196 },
  { x: 68, w: 64, top: 184 },
  { x: 160, w: 64, top: 204 },
  { x: 252, w: 64, top: 180 },
  { x: 344, w: 64, top: 196 },
  { x: 436, w: 84, top: 188 },
] as const;
/** Height of the lip of a shelf top: two rows, the lamp-yellow one over the mustard one. */
export const SHELF_LIP = 2;
/** Where the hatched, taped floor begins in the storeroom. */
export const TAPE_Y = 244;

/** Corridor: the ceiling's underside and the repeating features (every 480 px). */
export const CORRIDOR_CEILING_Y = 40;
export const CORRIDOR_DOOR_EVERY = 160;
export const CORRIDOR_LIGHT_EVERY = 120;

// ---------------------------------------------------------------------------------------------
// Shared pieces

const HEIGHT = VET_ROWS * TILE_SIZE;

/** The pavement-grey lino, its edge lip and the dark face under it. */
function paintFloor(p: Painter, w: number): void {
  p.rect(0, WALL_FOOT_Y, w, VET_FLOOR_Y - WALL_FOOT_Y, 'q');
  p.rect(0, WALL_FOOT_Y, w, 3, 'p');
  for (let row = 0; row < 2; row++) {
    const y = WALL_FOOT_Y + 3 + row * 14;
    for (let x = row % 2 === 0 ? 0 : 16; x < w; x += 32) p.rect(x, y, 16, 14, 'r');
  }
  p.hline(0, VET_FLOOR_Y, w, 'h');
  p.rect(0, VET_FLOOR_Y + 1, w, HEIGHT - VET_FLOOR_Y - 1, 'o');
  p.hline(0, VET_FLOOR_Y + 1, w, 'r');
  for (let x = 0; x < w; x += 24) p.vline(x, VET_FLOOR_Y + 2, 26, 'p');
}

/** A window: a dark frame, sky-blue glass with blinds and two glints, and a sill. */
function paintWindow(p: Painter, x: number, y: number): void {
  p.rect(x, y, 40, 44, 'o').rect(x + 3, y + 3, 34, 34, 'h');
  for (let row = 0; row < 8; row++) p.hline(x + 3, y + 3 + row * 4, 34, 'r');
  p.rect(x + 3, y + 22, 34, 15, 'h')
    .hline(x + 6, y + 26, 8, 'u')
    .hline(x + 8, y + 29, 4, 'u');
  p.vline(x + 20, y + 3, 34, 'o').rect(x - 2, y + 40, 44, 4, 'p');
}

/** A poster: a bright card with a pet's head (two ears, a face) on it. */
function paintPoster(p: Painter, x: number, y: number, card: string, pet: string): void {
  p.rect(x, y, 24, 32, card).box(x, y, 24, 32, 'o');
  p.rect(x + 5, y + 6, 4, 6, pet)
    .rect(x + 15, y + 6, 4, 6, pet)
    .ellipse(x + 5, y + 9, 14, 12, pet);
  p.rect(x + 9, y + 14, 2, 2, 'o')
    .rect(x + 13, y + 14, 2, 2, 'o')
    .rect(x + 11, y + 17, 2, 2, 'e');
  p.hline(x + 4, y + 25, 16, 'u').hline(x + 7, y + 28, 10, 'u');
}

/** A clock: white face with two hands. */
function paintClock(p: Painter, x: number, y: number): void {
  p.ellipse(x, y, 22, 22, 'o').ellipse(x + 2, y + 2, 18, 18, 'u');
  p.vline(x + 11, y + 5, 7, 'o').hline(x + 11, y + 11, 5, 'o');
  for (const [dx, dy] of [
    [11, 3],
    [11, 18],
    [3, 11],
    [18, 11],
  ] as const) {
    p.px(x + dx, y + dy, 'e');
  }
}

/** An open doorway: a mustard frame round dark depth, lit from within. */
function paintDoor(p: Painter, x: number, y: number, w: number, light: string): void {
  const h = VET_FLOOR_Y - y;
  p.rect(x - 3, y - 3, w + 6, h + 3, 'f').rect(x, y, w, h, 'o');
  p.rect(x, y, w, 3, 'k').rect(x + 4, y + 8, w - 8, h - 8, light);
  p.hline(x - 3, y - 3, w + 6, 'v');
}

// ---------------------------------------------------------------------------------------------
// The waiting room

function waitingBack(): Frame {
  return paintFrame(WAITING_WIDTH, HEIGHT, (p) => {
    const W = WAITING_WIDTH;
    p.rect(0, 0, W, WALL_FOOT_Y, 'r').rect(0, 0, W, 12, 'o').hline(0, 12, W, 'p');
    // Wainscot: a darker lower wall with a rail.
    p.rect(0, 168, W, WALL_FOOT_Y - 168, 'p').rect(0, 168, W, 3, 'q');
    for (let x = 0; x < W; x += 48) p.vline(x, 171, WALL_FOOT_Y - 171, 'o');
    for (const x of [96, 336, 612, 792]) paintWindow(p, x, 52);
    paintPoster(p, 200, 66, 'f', 'u');
    paintPoster(p, 262, 66, 'i', '6');
    paintPoster(p, 540, 66, 'g', '8');
    paintPoster(p, 726, 66, 'e', 'u');
    paintClock(p, 468, 34);
    // A name plaque over the reception counter.
    p.rect(436, 100, 80, 14, 'm').box(436, 100, 80, 14, 'k').rect(444, 105, 64, 4, 'f');
    // A fish tank on the wall, between the rack and the chairs.
    p.rect(660, 120, 40, 28, 'o').rect(662, 122, 36, 24, 'h').rect(662, 134, 36, 12, 'g');
    p.ellipse(672, 128, 8, 4, 'f').px(678, 129, 'o').rect(690, 130, 2, 16, 'j');
    paintDoor(p, EXAM_DOOR.x, EXAM_DOOR.y, EXAM_DOOR.w, 'p');
    paintDoor(p, STOREROOM_DOOR.x, STOREROOM_DOOR.y, STOREROOM_DOOR.w, 'p');
    // The way on: a bright arrow over the storeroom door.
    p.rect(924, 128, 20, 12, 'j').box(924, 128, 20, 12, 'g').rect(927, 133, 10, 2, 'u');
    p.rect(937, 131, 2, 6, 'u').rect(939, 132, 2, 4, 'u').rect(941, 133, 1, 2, 'u');
    // A cross over the exam room door.
    p.rect(14, 128, 16, 16, 'u')
      .box(14, 128, 16, 16, 'o')
      .rect(20, 130, 4, 12, 'e')
      .rect(16, 134, 12, 4, 'e');
  });
}

function waitingMiddle(): Frame {
  return paintFrame(WAITING_WIDTH, HEIGHT, (p) => {
    paintFloor(p, WAITING_WIDTH);
  });
}

// ---------------------------------------------------------------------------------------------
// The storeroom

function storeroomBack(): Frame {
  return paintFrame(STOREROOM_WIDTH, HEIGHT, (p) => {
    const W = STOREROOM_WIDTH;
    p.rect(0, 0, W, WALL_FOOT_Y, 'p').rect(0, 0, W, 14, 'o').hline(0, 14, W, 'r');
    // Concrete blocks.
    for (let y = 14; y < WALL_FOOT_Y; y += 16) {
      p.hline(0, y + 15, W, 'o');
      for (let x = (y / 16) % 2 === 0 ? 0 : 32; x < W; x += 64) p.vline(x, y, 15, 'o');
    }
    // A high window with bars, and a strip light.
    p.rect(200, 20, 56, 20, 'o').rect(202, 22, 52, 16, 'h');
    for (let x = 208; x < 254; x += 10) p.vline(x, 22, 16, 'o');
    // The high shelf along the wall (the boxes wait on its top, `HIGH_SHELF_Y`), with brackets.
    p.rect(0, HIGH_SHELF_Y, W, 5, 'm')
      .hline(0, HIGH_SHELF_Y, W, 'n')
      .hline(0, HIGH_SHELF_Y + 4, W, 'k');
    for (let x = 16; x < W; x += 64) p.rect(x, HIGH_SHELF_Y + 5, 3, 12, 'k');
    // Dim cartons that never move, between the places where boxes wait.
    for (const x of [8, 44, 140, 232, 324, 416, 468]) {
      p.rect(x, HIGH_SHELF_Y - 12, 18, 12, 'l')
        .hline(x, HIGH_SHELF_Y - 12, 18, 'k')
        .rect(x + 7, HIGH_SHELF_Y - 12, 3, 12, 'k');
    }
    // The doors: where the cat comes in (on its step) and the one it leaves by.
    paintDoor(p, STOREROOM_ENTRY_DOOR.x + 2, STOREROOM_ENTRY_DOOR.y, STOREROOM_ENTRY_DOOR.w, 'p');
    paintDoor(p, STOREROOM_EXIT_DOOR.x, STOREROOM_EXIT_DOOR.y, STOREROOM_EXIT_DOOR.w, 'p');
    p.rect(486, 90, 20, 12, 'j').box(486, 90, 20, 12, 'g').rect(489, 95, 10, 2, 'u');
    p.rect(499, 93, 2, 6, 'u').rect(501, 94, 2, 4, 'u').rect(503, 95, 1, 2, 'u');
  });
}

/** A shelving unit: posts, boards, and dim cartons between them; its top has a bright lip. */
function paintUnit(p: Painter, x: number, w: number, top: number): void {
  const bottom = VET_FLOOR_Y;
  p.rect(x, top, w, bottom - top, 'k');
  // Dim cartons on the boards.
  for (let y = top + 8; y + 14 < bottom; y += 22) {
    for (let cx = x + 6; cx + 12 < x + w - 4; cx += 16) {
      p.rect(cx, y, 12, 12, 'l')
        .hline(cx, y, 12, 'm')
        .vline(cx + 5, y, 12, 'k');
    }
    p.rect(x + 3, y + 13, w - 6, 3, 'm').hline(x + 3, y + 13, w - 6, 'n');
  }
  // The posts and the lip of the top.
  p.rect(x, top, 3, bottom - top, 'm').rect(x + w - 3, top, 3, bottom - top, 'm');
  p.rect(x, top, w, SHELF_LIP + 1, 'f')
    .hline(x, top, w, 'v')
    .hline(x, top + SHELF_LIP, w, '3');
}

function storeroomMiddle(): Frame {
  return paintFrame(STOREROOM_WIDTH, HEIGHT, (p) => {
    const W = STOREROOM_WIDTH;
    // The floor behind the shelves: dim hazard hatching, a red tape along its front and the face.
    p.rect(0, WALL_FOOT_Y, W, TAPE_Y - WALL_FOOT_Y, 'o');
    for (let y = WALL_FOOT_Y; y < TAPE_Y; y++) {
      for (let x = 0; x < W; x++) if (((x + y) >> 3) % 2 === 0) p.px(x, y, 'k');
    }
    p.rect(0, TAPE_Y - 2, W, 2, 'e');
    p.rect(0, TAPE_Y, W, HEIGHT - TAPE_Y, 'o');
    for (let y = TAPE_Y + 2; y < HEIGHT - 2; y++) {
      for (let x = 0; x < W; x++) if (((x + y) >> 3) % 2 === 0) p.px(x, y, 'f');
    }
    p.hline(0, TAPE_Y, W, 'e').hline(0, TAPE_Y + 1, W, 'e');
    for (const unit of SHELF_UNITS) paintUnit(p, unit.x, unit.w, unit.top);
  });
}

// ---------------------------------------------------------------------------------------------
// The corridor (repeats every 480 px)

function corridorBack(): Frame {
  return paintFrame(CORRIDOR_WIDTH, HEIGHT, (p) => {
    const W = CORRIDOR_WIDTH;
    p.rect(0, 0, W, CORRIDOR_CEILING_Y, 'o').hline(0, CORRIDOR_CEILING_Y - 1, W, 'p');
    // Ceiling lights: recessed panels with a bright core, dim enough not to glare.
    for (let x = 20; x < W; x += CORRIDOR_LIGHT_EVERY) {
      p.rect(x, 14, 48, 8, 'p')
        .rect(x + 2, 16, 44, 4, 'h')
        .hline(x + 6, 17, 36, 'u');
    }
    p.rect(0, CORRIDOR_CEILING_Y, W, WALL_FOOT_Y - CORRIDOR_CEILING_Y, 'r');
    p.rect(0, 168, W, WALL_FOOT_Y - 168, 'p').rect(0, 168, W, 3, 'q');
    // Doors every 160 px: dark wood, a small window, a plate and a handle.
    for (let x = 62; x < W; x += CORRIDOR_DOOR_EVERY) {
      p.rect(x - 3, 108, 42, 106, 'o')
        .rect(x, 112, 36, 102, 'm')
        .rect(x, 112, 36, 3, 'n');
      p.rect(x + 8, 122, 20, 24, 'h')
        .hline(x + 11, 127, 8, 'u')
        .vline(x + 18, 122, 24, 'o');
      p.rect(x + 12, 96, 12, 8, 'f').rect(x + 14, 98, 8, 4, 'o');
      p.rect(x + 28, 168, 4, 3, 'f');
    }
    // Posters between the doors.
    paintPoster(p, 6, 76, 'f', 'u');
    paintPoster(p, 166, 76, 'i', '6');
    paintPoster(p, 326, 76, 'g', '8');
  });
}

function corridorMiddle(): Frame {
  return paintFrame(CORRIDOR_WIDTH, HEIGHT, (p) => {
    const W = CORRIDOR_WIDTH;
    paintFloor(p, W);
    // A hand rail along the wall and a line of chevrons on the floor pointing the way on.
    p.rect(0, 150, W, 3, 'q').hline(0, 150, W, 'h');
    for (let x = 0; x < W; x += 80) p.rect(x + 36, 153, 3, 18, 'q');
    for (let x = 0; x < W; x += CORRIDOR_LIGHT_EVERY) {
      for (let i = 0; i < 5; i++) {
        p.px(x + 56 + i, 222 + i, 'f').px(x + 57 + i, 222 + i, 'f');
        p.px(x + 56 + i, 230 - i, 'f').px(x + 57 + i, 230 - i, 'f');
      }
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame, cols: number): number[] {
  const out: number[] = [];
  for (let row = 0; row < VET_ROWS; row++) {
    for (let col = 0; col < cols; col++) {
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

const map = (id: string, width: number, back: Frame, middle: Frame): TileMap => ({
  id,
  tileset: 'vet-clinic',
  width: Math.ceil(width / TILE_SIZE),
  height: VET_ROWS,
  layers: [slice(back, Math.ceil(width / TILE_SIZE)), slice(middle, Math.ceil(width / TILE_SIZE))],
});

export const vetWaitingMap: TileMap = map(
  VET_WAITING_ID,
  WAITING_WIDTH,
  waitingBack(),
  waitingMiddle(),
);
export const vetStoreroomMap: TileMap = map(
  VET_STOREROOM_ID,
  STOREROOM_WIDTH,
  storeroomBack(),
  storeroomMiddle(),
);
export const vetCorridorMap: TileMap = map(
  VET_CORRIDOR_ID,
  CORRIDOR_WIDTH,
  corridorBack(),
  corridorMiddle(),
);

export const vetClinicTiles: TileSet = { id: 'vet-clinic', tiles };
export const vetClinicMaps: readonly TileMap[] = [vetWaitingMap, vetStoreroomMap, vetCorridorMap];
