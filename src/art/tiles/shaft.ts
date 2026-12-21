// The drain shaft of Rising Water (FR-15, FR-29): 480×832 px, a little over three screens tall,
// painted whole and cut into tiles (identical tiles are shared), as one tileset and a tilemap of
// two layers. The same shaft is used on every level; only the moving platforms (sprites) change.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    the dusk-blue brick wall with its mortar, the stone walls at both sides, the caged
//           lamps and the depth marks
//   middle  the floor, the brick ledges (ash lip) and the grates (teal lip, bars you can see
//           through), the two pipes and the ladder to climb, and the hatch with its light
// The water, the moving pieces and everything that moves are drawn by the view. The shapes here are
// checked against the rules (`tests/shaft-geometry.test.ts`), which art may not import.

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

export const SHAFT_WIDTH = 480;
export const SHAFT_HEIGHT = 832;
export const SHAFT_COLS = SHAFT_WIDTH / TILE_SIZE;
export const SHAFT_ROWS = SHAFT_HEIGHT / TILE_SIZE;
/** Inner faces of the side walls. */
export const SHAFT_WALL_LEFT = 16;
export const SHAFT_WALL_RIGHT = SHAFT_WIDTH - 16;
/** Thickness of a ledge, a grate and a moving platform. */
export const SHAFT_LEDGE_H = 8;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

export type LedgeKind = 'floor' | 'brick' | 'grate';

export interface LedgeShape {
  readonly kind: LedgeKind;
  readonly x: number;
  readonly w: number;
  /** Top: where a cat's feet stand. */
  readonly y: number;
}

/** The ledges, bottom to top (the rules' `LEDGES`, in the same order). */
export const LEDGE_SHAPES: readonly LedgeShape[] = [
  { kind: 'floor', x: 16, w: 448, y: 816 },
  { kind: 'grate', x: 288, w: 80, y: 784 },
  { kind: 'brick', x: 384, w: 80, y: 752 },
  { kind: 'grate', x: 320, w: 88, y: 640 },
  { kind: 'brick', x: 16, w: 96, y: 576 },
  { kind: 'grate', x: 96, w: 96, y: 464 },
  { kind: 'brick', x: 288, w: 176, y: 344 },
  { kind: 'grate', x: 320, w: 88, y: 232 },
  { kind: 'brick', x: 16, w: 80, y: 168 },
  { kind: 'grate', x: 112, w: 72, y: 136 },
  { kind: 'brick', x: 200, w: 264, y: 104 },
];

export interface ClimbShape {
  readonly kind: 'pipe' | 'ladder';
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The pipes and the ladder (the rules' `CLIMBABLES`). */
export const CLIMB_SHAPES: readonly ClimbShape[] = [
  { kind: 'pipe', x: 436, y: 624, w: 8, h: 128 },
  { kind: 'ladder', x: 56, y: 448, w: 16, h: 128 },
  { kind: 'pipe', x: 436, y: 216, w: 8, h: 128 },
];

/** The hatch (the rules' `HATCH`). */
export const HATCH_SHAPE = { x: 280, y: 64, w: 56, h: 40 } as const;

// ---------------------------------------------------------------------------------------------
// The back

const BRICK_W = 16;
const BRICK_H = 8;

/** Which bricks are a shade lighter: scattered, the same every time. */
const lighter = (row: number, col: number): boolean => (col * 7 + row * 13) % 11 === 0;

function paintBricks(p: Painter): void {
  const rows = SHAFT_HEIGHT / BRICK_H;
  for (let row = 0; row < rows; row++) {
    const y = row * BRICK_H;
    const shift = row % 2 === 0 ? 0 : BRICK_W / 2;
    for (let col = -1; col <= SHAFT_WIDTH / BRICK_W; col++) {
      const x = col * BRICK_W + shift;
      p.rect(x, y, BRICK_W, BRICK_H, lighter(row, col) ? 'p' : 'o');
      p.vline(x + BRICK_W - 1, y, BRICK_H, '1');
    }
    p.hline(0, y + BRICK_H - 1, SHAFT_WIDTH, '1');
  }
}

/** The stone walls at both sides: blocks of 16×16 with a lit top-left. */
function paintWalls(p: Painter): void {
  for (const x of [0, SHAFT_WALL_RIGHT]) {
    for (let y = 0; y < SHAFT_HEIGHT; y += 16) {
      p.rect(x, y, 16, 16, 'q').hline(x, y, 16, 'p').vline(x, y, 16, 'p');
      p.hline(x, y + 15, 16, '1').vline(x + 15, y, 16, '1');
    }
  }
  // The inner edge of each wall, shaded so the shaft reads as deep.
  p.vline(SHAFT_WALL_LEFT, 0, SHAFT_HEIGHT, '1').vline(SHAFT_WALL_RIGHT - 1, 0, SHAFT_HEIGHT, '1');
}

/** A cage lamp (6×10) with its bracket; the glow is a pair of lighter bricks' worth of light. */
function paintLamp(p: Painter, x: number, y: number): void {
  p.rect(x - 7, y + 3, 7, 2, '7').rect(x - 1, y, 8, 12, '7');
  p.rect(x, y + 1, 6, 10, 'f')
    .rect(x + 1, y + 2, 4, 8, 'v')
    .rect(x + 2, y + 3, 2, 5, 'u');
  for (const gy of [y + 4, y + 8]) p.hline(x, gy, 6, '7');
}

/** Marks every 64 px up the left wall, so that the climb has a scale. */
function paintMarks(p: Painter): void {
  for (let y = 64; y < SHAFT_HEIGHT - 16; y += 64) {
    p.hline(SHAFT_WALL_LEFT + 2, y, 6, 'r').hline(SHAFT_WALL_LEFT + 2, y + 1, 6, 'r');
  }
}

const LAMPS = [
  [232, 700],
  [88, 520],
  [392, 420],
  [232, 290],
  [88, 190],
] as const;

function backFrame(): Frame {
  return paintFrame(SHAFT_WIDTH, SHAFT_HEIGHT, (p) => {
    paintBricks(p);
    paintWalls(p);
    paintMarks(p);
    for (const [x, y] of LAMPS) paintLamp(p, x, y);
  });
}

// ---------------------------------------------------------------------------------------------
// The middle: ledges, climbables and the hatch

/** A slab of stone: an ash lip on top, olive blocks, a dark underside. */
function paintBrickLedge(p: Painter, { x, w, y }: LedgeShape): void {
  p.rect(x, y, w, SHAFT_LEDGE_H, 'n');
  p.hline(x, y, w, '9').hline(x, y + 1, w, '8');
  for (let sx = x + 12; sx < x + w - 2; sx += 16) p.vline(sx, y + 2, 5, 'm');
  p.hline(x, y + SHAFT_LEDGE_H - 2, w, 'm').hline(x, y + SHAFT_LEDGE_H - 1, w, '1');
}

/** A grate: a solid teal lip and rim, and bars between them with the wall showing through. */
function paintGrate(p: Painter, { x, w, y }: LedgeShape): void {
  p.hline(x, y, w, 'g').hline(x, y + 1, w, '9');
  p.hline(x, y + SHAFT_LEDGE_H - 1, w, 'r');
  for (let bx = x + 1; bx < x + w - 1; bx += 4) p.rect(bx, y + 2, 2, SHAFT_LEDGE_H - 3, '8');
  p.rect(x, y, 2, SHAFT_LEDGE_H, 'g').rect(x + w - 2, y, 2, SHAFT_LEDGE_H, 'g');
}

function paintFloor(p: Painter, { x, w, y }: LedgeShape): void {
  p.rect(x, y, w, SHAFT_HEIGHT - y, 'n');
  p.hline(x, y, w, '9').hline(x, y + 1, w, '8');
  for (let sx = x + 8; sx < x + w - 2; sx += 32) p.vline(sx, y + 2, SHAFT_HEIGHT - y - 2, 'm');
  p.hline(x, y + 8, w, 'm');
}

const LEDGE_PAINTERS = { floor: paintFloor, brick: paintBrickLedge, grate: paintGrate };

/** A pipe: lit on the left, shaded on the right, a band every 32 px and a flange on top. */
function paintPipe(p: Painter, { x, y, w, h }: ClimbShape): void {
  p.rect(x, y, w, h, '7');
  p.vline(x, y, h, '1')
    .vline(x + 1, y, h, '8')
    .vline(x + 2, y, h, '8');
  p.vline(x + w - 2, y, h, 'r').vline(x + w - 1, y, h, '1');
  for (let by = y + 12; by < y + h - 4; by += 32)
    p.rect(x - 1, by, w + 2, 3, '9').hline(x - 1, by + 3, w + 2, '1');
  // The open end, with a flange.
  p.rect(x - 2, y, w + 4, 4, '9')
    .hline(x - 2, y + 4, w + 4, '1')
    .rect(x + 2, y, w - 4, 2, '1');
}

/** A ladder: two rails and a rung every 8 px. */
function paintLadder(p: Painter, { x, y, w, h }: ClimbShape): void {
  p.rect(x, y, 2, h, '8')
    .vline(x, y, h, '9')
    .vline(x + 2, y, h, '1');
  p.rect(x + w - 2, y, 2, h, '8')
    .vline(x + w - 2, y, h, '9')
    .vline(x + w, y, h, '1');
  for (let ry = y + 4; ry < y + h - 2; ry += 8) {
    p.rect(x + 2, ry, w - 4, 2, '8').hline(x + 2, ry + 2, w - 4, '1');
  }
}

/** The hatch: a lit doorway with a dark steel frame and an arrow of light over it. */
function paintHatch(p: Painter): void {
  const { x, y, w, h } = HATCH_SHAPE;
  // The light falls on the landing.
  p.rect(x + 4, y + h - 2, w - 8, 2, 'f');
  p.rect(x - 4, y - 4, w + 8, h + 4, '7').box(x - 4, y - 4, w + 8, h + 4, '1');
  p.rect(x, y, w, h, 'v').rect(x + 6, y + 4, w - 12, h - 4, 'u');
  p.vline(x + w / 2, y, h, 'v');
  // Hinges and a handle.
  p.rect(x - 4, y + 6, 4, 4, '9').rect(x - 4, y + h - 12, 4, 4, '9');
  // Three chevrons pointing up, above the hatch.
  for (let i = 0; i < 3; i++) {
    const cy = y - 24 + i * 6;
    for (let d = 0; d < 5; d++) {
      p.rect(x + w / 2 - 1 - d * 2, cy + d, 3, 1, i === 2 ? 'v' : 'f');
      p.rect(x + w / 2 - 1 + d * 2, cy + d, 3, 1, i === 2 ? 'v' : 'f');
    }
  }
}

function middleFrame(): Frame {
  return paintFrame(SHAFT_WIDTH, SHAFT_HEIGHT, (p) => {
    for (const shape of CLIMB_SHAPES) (shape.kind === 'pipe' ? paintPipe : paintLadder)(p, shape);
    paintHatch(p);
    for (const ledge of LEDGE_SHAPES) LEDGE_PAINTERS[ledge.kind](p, ledge);
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < SHAFT_ROWS; row++) {
    for (let col = 0; col < SHAFT_COLS; col++) {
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

export const shaftTiles: TileSet = { id: 'shaft', tiles };

export const shaftMap: TileMap = {
  id: 'shaft',
  tileset: 'shaft',
  width: SHAFT_COLS,
  height: SHAFT_ROWS,
  layers,
};
