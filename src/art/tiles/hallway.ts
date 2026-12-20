// The hallway backgrounds of Bottle-Cap Golf (FR-14, FR-29): one screen (480×270) per hole, seen
// from the side. Each level has its own three holes, so there are nine tilemaps of two layers that
// share one 16×16 tileset.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    the dark storey above the ceiling, the ceiling beam, the wallpaper, the panelling and
//           what hangs there (one wall per hole, the same on every level)
//   middle  the skirting board, the floor (hall tiles, rugs, wooden ramps and steps) and the piece
//           of furniture whose dark gap is the hole
// The cap, the dog, the flag, the cans and everything that moves are sprites
// (`../sprites/hallway.ts`). The shapes here are checked against the rules of the minigame
// (`tests/hallway-geometry.test.ts`), which art may not import.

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

export const HALLWAY_WIDTH = 480;
export const HALLWAY_HEIGHT = 270;
export const HALLWAY_COLS = HALLWAY_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the screen. */
export const HALLWAY_ROWS = Math.ceil(HALLWAY_HEIGHT / TILE_SIZE);
export const HALLWAY_FLOOR_Y = 244;
/** The underside of the ceiling beam: what a lob bounces off. */
export const HALLWAY_CEILING_Y = 96;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

export type FloorSurface = 'tile' | 'carpet';

export interface FloorShape {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly surface: FloorSurface;
}

export interface FurnitureShape {
  readonly kind: 'sofa' | 'fridge' | 'cabinet';
  readonly x: number;
  readonly w: number;
  readonly top: number;
  /** Height of the gap under it. */
  readonly gap: number;
}

export interface HallShape {
  readonly floor: readonly FloorShape[];
  readonly furniture: FurnitureShape;
}

export type HallLevel = 'relaxed' | 'normal' | 'challenge';
export const HALL_LEVELS: readonly HallLevel[] = ['relaxed', 'normal', 'challenge'];

/** The tilemap of hole `hole` (0 to 2) on `level`. */
export const hallwayMapId = (level: HallLevel, hole: number): string =>
  `hallway-${level}-${String(hole + 1)}`;

// ---------------------------------------------------------------------------------------------
// The shapes of the nine holes

const flat = (x0: number, x1: number, y: number, surface: FloorSurface = 'tile'): FloorShape => ({
  x0,
  x1,
  y0: y,
  y1: y,
  surface,
});
const rug = (x0: number, x1: number, y: number): FloorShape => flat(x0, x1, y, 'carpet');
const ramp = (x0: number, x1: number, y0: number, y1: number): FloorShape => ({
  x0,
  x1,
  y0,
  y1,
  surface: 'tile',
});

const F = HALLWAY_FLOOR_Y;
const W = HALLWAY_WIDTH;

const sofa = (x: number, w: number, top: number, gap: number): FurnitureShape => ({
  kind: 'sofa',
  x,
  w,
  top,
  gap,
});
const fridge = (x: number, w: number, top: number, gap: number): FurnitureShape => ({
  kind: 'fridge',
  x,
  w,
  top,
  gap,
});
const cabinet = (x: number, w: number, top: number, gap: number): FurnitureShape => ({
  kind: 'cabinet',
  x,
  w,
  top,
  gap,
});

export const HALL_SHAPES: Readonly<Record<HallLevel, readonly HallShape[]>> = {
  relaxed: [
    {
      floor: [
        flat(0, 150, F),
        rug(150, 230, F),
        flat(230, 310, F),
        rug(310, 420, F),
        flat(420, W, F),
      ],
      furniture: sofa(330, 64, F - 30, 7),
    },
    {
      floor: [
        flat(0, 112, F - 16),
        flat(112, 136, F - 8),
        flat(136, 232, F),
        rug(232, 320, F),
        flat(320, 336, F),
        ramp(336, 368, F, F - 8),
        flat(368, W, F - 8),
      ],
      furniture: fridge(424, 56, F - 80, 6),
    },
    {
      floor: [
        flat(0, 60, F - 12),
        rug(60, 140, F - 12),
        flat(140, 160, F - 12),
        ramp(160, 208, F - 12, F),
        flat(208, W, F),
      ],
      furniture: cabinet(0, 48, F - 52, 6),
    },
  ],
  normal: [
    {
      floor: [
        flat(0, 150, F - 12),
        rug(150, 230, F - 12),
        flat(230, 288, F - 12),
        ramp(288, 320, F - 12, F - 24),
        flat(320, 404, F - 24),
        flat(404, W, F),
      ],
      furniture: sofa(346, 32, F - 54, 6),
    },
    {
      floor: [
        flat(0, 112, F - 16),
        flat(112, 136, F - 8),
        flat(136, 232, F),
        rug(232, 296, F),
        flat(296, 352, F),
        ramp(352, 384, F, F - 10),
        flat(384, 456, F - 10),
        flat(456, W, F),
      ],
      furniture: fridge(414, 32, F - 80, 5),
    },
    {
      floor: [
        flat(0, 12, F),
        flat(12, 176, F - 10),
        flat(176, 240, F),
        rug(240, 300, F),
        flat(300, W, F),
      ],
      furniture: cabinet(20, 24, F - 50, 6),
    },
  ],
  challenge: [
    {
      floor: [
        flat(0, 140, F - 12),
        rug(140, 196, F - 12),
        flat(196, 296, F - 12),
        ramp(296, 320, F - 12, F - 24),
        flat(320, 396, F - 24),
        flat(396, W, F),
      ],
      furniture: sofa(344, 32, F - 54, 6),
    },
    {
      floor: [
        flat(0, 112, F - 16),
        flat(112, 136, F - 8),
        flat(136, 240, F),
        rug(240, 280, F),
        flat(280, 360, F),
        ramp(360, 384, F, F - 12),
        flat(384, 452, F - 12),
        flat(452, W, F),
      ],
      furniture: fridge(408, 32, F - 84, 5),
    },
    {
      floor: [
        flat(0, 12, F),
        flat(12, 176, F - 12),
        flat(176, 250, F),
        rug(250, 310, F),
        flat(310, W, F),
      ],
      furniture: cabinet(20, 28, F - 52, 5),
    },
  ],
};

/** The floor's height in the pixel column `x`. */
export function columnHeight(floor: readonly FloorShape[], x: number): number {
  const piece = floor.find((p) => x < p.x1) ?? floor[floor.length - 1];
  if (piece === undefined) return HALLWAY_FLOOR_Y;
  if (piece.y0 === piece.y1) return piece.y0;
  const rise = (piece.y1 - piece.y0) * (2 * (x - piece.x0) + 1);
  return piece.y0 + Math.round(rise / (2 * (piece.x1 - piece.x0)));
}

// ---------------------------------------------------------------------------------------------
// The back: one wall per hole

const BOTTOM = HALLWAY_ROWS * TILE_SIZE;
const RAIL_Y = 190;

function paintShell(p: Painter): void {
  // The storey above, in the dark, with its joists.
  p.rect(0, 0, W, HALLWAY_CEILING_Y, '1');
  for (let x = 40; x < W; x += 80) p.rect(x, 0, 6, HALLWAY_CEILING_Y - 8, 'o');
  // Wallpaper: broad stripes and a small repeated diamond.
  p.rect(0, HALLWAY_CEILING_Y, W, RAIL_Y - HALLWAY_CEILING_Y, 'k');
  for (let x = 0; x < W; x += 32) {
    p.rect(x + 12, HALLWAY_CEILING_Y, 8, RAIL_Y - HALLWAY_CEILING_Y, 'l');
    for (let y = HALLWAY_CEILING_Y + 16; y < RAIL_Y - 4; y += 24) {
      p.rect(x + 28, y, 2, 4, 'l').rect(x + 27, y + 1, 4, 2, 'l');
    }
  }
  // The panelling under its rail.
  p.rect(0, RAIL_Y, W, BOTTOM - RAIL_Y, 'l');
  p.hline(0, RAIL_Y, W, 'b')
    .rect(0, RAIL_Y + 1, W, 3, 'm')
    .hline(0, RAIL_Y + 4, W, '2');
  for (let x = 8; x < W; x += 48) {
    p.vline(x, RAIL_Y + 10, BOTTOM - RAIL_Y - 10, 'k').hline(x, RAIL_Y + 10, 36, 'k');
    p.vline(x + 36, RAIL_Y + 10, BOTTOM - RAIL_Y - 10, 'm');
  }
  // The ceiling beam.
  const beam = HALLWAY_CEILING_Y - 8;
  p.hline(0, beam, W, 'b')
    .rect(0, beam + 1, W, 6, 'm')
    .hline(0, beam + 7, W, '2');
}

/** A framed picture: a little landscape of roofs, or a moon. */
function paintPicture(p: Painter, x: number, y: number, w: number, night: boolean): void {
  p.rect(x, y, w, 26, 'b').box(x, y, w, 26, '2');
  p.rect(x + 3, y + 3, w - 6, 20, night ? 'o' : 'p');
  if (night) p.ellipse(x + w - 14, y + 5, 7, 7, 'u');
  else p.ellipse(x + 6, y + 6, 7, 7, 'f');
  p.rect(x + 3, y + 17, w - 6, 6, 'r');
}

function paintDoor(p: Painter, x: number): void {
  p.rect(x, 126, 44, BOTTOM - 126, 'm').box(x, 126, 44, BOTTOM - 126, '2');
  for (const y of [132, 180]) p.box(x + 6, y, 32, 40, '2').hline(x + 7, y + 40, 31, 'b');
  p.rect(x + 35, 176, 4, 4, 'f');
  // The cat flap the cat came in by.
  p.rect(x + 14, 224, 16, 16, '2').rect(x + 16, 226, 12, 12, '7');
}

/** Coats on their hooks. */
function paintHooks(p: Painter, x: number): void {
  p.rect(x, 128, 64, 4, 'm').hline(x, 132, 64, '2');
  for (const [dx, colour] of [
    [6, 'r'],
    [28, 'p'],
  ] as const) {
    p.rect(x + dx + 4, 132, 2, 4, '7');
    p.rect(x + dx, 136, 12, 8, colour).rect(x + dx - 2, 144, 16, 26, colour);
    p.vline(x + dx + 5, 138, 32, '1');
  }
  p.rect(x + 52, 132, 2, 4, '7').rect(x + 49, 136, 8, 14, 'e');
}

function paintWindow(p: Painter, x: number): void {
  p.rect(x, 114, 52, 56, 'm').box(x, 114, 52, 56, '2');
  p.rect(x + 4, 118, 44, 48, 'o').rect(x + 4, 118, 44, 18, 'p');
  p.ellipse(x + 32, 124, 9, 9, 'u');
  p.rect(x + 25, 118, 2, 48, 'm').rect(x + 4, 141, 44, 2, 'm');
  p.rect(x - 3, 170, 58, 4, 'n').hline(x - 3, 174, 58, '2');
}

function paintLamp(p: Painter, x: number): void {
  p.rect(x + 5, 136, 2, 12, '7').rect(x + 2, 146, 8, 3, '7');
  p.rect(x + 2, 124, 8, 4, 'f')
    .rect(x, 128, 12, 8, 'v')
    .hline(x + 2, 136, 8, 'f');
}

function paintMirror(p: Painter, x: number): void {
  p.ellipse(x, 116, 36, 56, 'f')
    .ellipse(x + 3, 119, 30, 50, 'r')
    .ellipse(x + 8, 125, 8, 20, '7');
}

/** The banister of the stairs that the second hole runs down. */
function paintBanister(p: Painter): void {
  for (let x = 0; x < 132; x++) {
    const y = 168 + (x < 104 ? 0 : Math.floor((x - 104) / 2));
    p.rect(x, y, 1, 4, 'm').px(x, y, 'b');
  }
  for (let x = 6; x < 132; x += 14) {
    const y = 172 + (x < 104 ? 0 : Math.floor((x - 104) / 2));
    p.rect(x, y, 3, 72, 'm').vline(x + 2, y, 72, '2');
  }
}

function backFrame(hole: number): Frame {
  return paintFrame(W, BOTTOM, (p) => {
    paintShell(p);
    if (hole === 0) {
      paintDoor(p, 16);
      paintPicture(p, 118, 124, 44, false);
      paintPicture(p, 190, 134, 32, true);
      paintHooks(p, 244);
      paintLamp(p, 446);
    } else if (hole === 1) {
      paintBanister(p);
      paintPicture(p, 40, 114, 40, true);
      paintWindow(p, 178);
      paintLamp(p, 276);
      paintPicture(p, 320, 128, 48, false);
    } else {
      paintPicture(p, 70, 120, 40, false);
      paintLamp(p, 146);
      paintMirror(p, 214);
      paintPicture(p, 292, 126, 36, true);
      paintDoor(p, 398);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// The floor

const SKIRTING = 7;

/** The skirting board, the hall's tiles and the rugs and ramps over them, column by column. */
function paintFloor(p: Painter, floor: readonly FloorShape[]): void {
  for (const piece of floor) {
    for (let x = piece.x0; x < piece.x1; x++) {
      const y = columnHeight(floor, x);
      // The skirting board the cap bounces off.
      p.px(x, y - SKIRTING, 'b')
        .vline(x, y - SKIRTING + 1, SKIRTING - 2, 'm')
        .px(x, y - 1, '2');
      // The boards under the floor's edge.
      p.vline(x, y, BOTTOM - y, 'q');
      if (piece.y0 !== piece.y1) {
        // A wooden ramp: a bright lip and grain along the slope.
        p.vline(x, y, 2, 'c')
          .vline(x, y + 2, 6, 'm')
          .px(x, y + 8, '2');
        if ((x - piece.x0) % 8 < 4) p.px(x, y + 5, 'n');
        // The boards' grout goes on under the ramp.
        if (x % 24 === 0) p.vline(x, y + 13, 9, 'o');
        p.px(x, y + 22, 'o');
        continue;
      }
      p.px(x, y, '9').px(x, y + 1, '7');
      p.px(x, y + 12, 'o').px(x, y + 22, 'o');
      if (x % 24 === 0) p.vline(x, y + 2, 10, 'o');
      if (x % 24 === 12) p.vline(x, y + 13, 9, 'o');
      if (piece.surface === 'carpet') paintRugColumn(p, x, y, x - piece.x0, piece.x1 - 1 - x);
    }
  }
  paintRisers(p, floor);
}

/** A rug: a thick band with a zigzag, and pale tassels at its two ends. */
function paintRugColumn(p: Painter, x: number, y: number, fromStart: number, toEnd: number): void {
  const end = Math.min(fromStart, toEnd);
  if (end < 4) {
    // Tassels: threads spread on the floor.
    if (end % 2 === 0) p.vline(x, y, 6, 'd');
    return;
  }
  p.vline(x, y, 8, 'e')
    .vline(x, y + 2, 4, 'k')
    .px(x, y + 8, '2');
  const zig = (x % 8 < 4 ? x % 8 : 7 - (x % 8)) + 2;
  p.px(x, y + Math.min(5, zig), 'f');
}

/** The faces of the steps: a dark side with a pale edge where two floor heights meet. */
function paintRisers(p: Painter, floor: readonly FloorShape[]): void {
  for (let x = 1; x < W; x++) {
    const left = columnHeight(floor, x - 1);
    const right = columnHeight(floor, x);
    // A ramp climbs a pixel at a time; a step is a jump.
    if (Math.abs(left - right) < 4) continue;
    const top = Math.min(left, right);
    const bottom = Math.max(left, right);
    const at = left < right ? x - 1 : x - 3;
    p.rect(at, top, 4, bottom - top + 1, '7')
      .vline(left < right ? x - 1 : x - 3, top, bottom - top + 1, '8')
      .vline(left < right ? x + 2 : x, top, bottom - top + 1, '1');
  }
}

// ---------------------------------------------------------------------------------------------
// The furniture: drawn inside the rules' box, with the dark gap under it

function paintSofa(p: Painter, x: number, y: number, w: number, h: number): void {
  p.rect(x, y, w, h, 'p')
    .hline(x, y, w, '8')
    .hline(x, y + 1, w, 'h');
  // Arms at both ends.
  for (const ax of [x, x + w - 6]) {
    p.rect(ax, y + 4, 6, h - 4, 'q')
      .hline(ax, y + 4, 6, 'h')
      .vline(ax + 5, y + 5, h - 5, 'o');
  }
  // Two plump back cushions, so that it reads as a sofa, and the seat.
  const cushion = Math.floor((w - 14) / 2);
  for (const cx of [x + 6, x + w - 6 - cushion]) {
    p.rect(cx, y + 5, cushion, h - 17, 'h').hline(cx + 1, y + 4, cushion - 2, '8');
  }
  p.hline(x + 6, y + h - 10, w - 12, 'h').hline(x + 6, y + h - 9, w - 12, 'o');
  p.hline(x, y + h - 1, w, '1');
}

function paintFridge(p: Painter, x: number, y: number, w: number, h: number): void {
  p.rect(x, y, w, h, '7')
    .hline(x, y, w, '9')
    .vline(x, y, h, '8')
    .vline(x, y + 1, h, '8');
  p.vline(x + w - 1, y + 1, h - 1, '1').vline(x + w - 2, y + 1, h - 1, 'r');
  // The freezer door over the fridge door, and their handles.
  p.hline(x, y + 24, w, '1').hline(x, y + 25, w, '8');
  p.rect(x + 4, y + 8, 2, 12, '9').rect(x + 4, y + 30, 2, 18, '9');
  // Magnets and a drawing.
  p.rect(x + w - 10, y + 6, 4, 4, 'e').rect(x + w - 16, y + 12, 3, 3, 'v');
  p.rect(x + 10, y + 34, 14, 12, 'u')
    .rect(x + 12, y + 40, 8, 3, 'f')
    .rect(x + 16, y + 32, 3, 3, 'g');
  p.hline(x, y + h - 2, w, 'r').hline(x, y + h - 1, w, '1');
}

function paintCabinet(p: Painter, x: number, y: number, w: number, h: number): void {
  p.rect(x, y, w, h, 'm')
    .hline(x, y, w, 'c')
    .hline(x, y + 1, w, 'b')
    .hline(x, y + 2, w, '2');
  const half = Math.floor(w / 2);
  for (const [dx, width] of [
    [1, half - 1],
    [half + 1, w - half - 2],
  ] as const) {
    p.box(x + dx, y + 5, width, h - 8, '2');
    for (let sy = y + 10; sy < y + h - 8; sy += 5) p.hline(x + dx + 2, sy, width - 4, 'l');
  }
  p.rect(x + half - 4, y + Math.floor(h / 2), 2, 4, 'd');
  p.rect(x + half + 2, y + Math.floor(h / 2), 2, 4, 'd');
  p.hline(x, y + h - 1, w, '2');
}

const FURNITURE_PAINTERS = { sofa: paintSofa, fridge: paintFridge, cabinet: paintCabinet };

function paintFurniture(p: Painter, shape: HallShape): void {
  const { kind, x, w, top, gap } = shape.furniture;
  const floor = columnHeight(shape.floor, x);
  const bottom = floor - gap;
  FURNITURE_PAINTERS[kind](p, x, top, w, bottom - top);
  // The hole: black under the furniture, with a stubby foot at each corner.
  p.rect(x, bottom, w, gap, '0');
  p.rect(x, bottom, 2, gap, '2').rect(x + w - 2, bottom, 2, gap, '2');
  p.hline(x, floor, w, '7');
}

function middleFrame(shape: HallShape): Frame {
  return paintFrame(W, BOTTOM, (p) => {
    paintFloor(p, shape.floor);
    paintFurniture(p, shape);
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < HALLWAY_ROWS; row++) {
    for (let col = 0; col < HALLWAY_COLS; col++) {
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

const walls = [0, 1, 2].map((hole) => slice(backFrame(hole)));

export const hallwayMaps: readonly TileMap[] = HALL_LEVELS.flatMap((level) =>
  HALL_SHAPES[level].map((shape, hole) => ({
    id: hallwayMapId(level, hole),
    tileset: 'hallway',
    width: HALLWAY_COLS,
    height: HALLWAY_ROWS,
    layers: [walls[hole] ?? [], slice(middleFrame(shape))],
  })),
);

export const hallwayTiles: TileSet = { id: 'hallway', tiles };
