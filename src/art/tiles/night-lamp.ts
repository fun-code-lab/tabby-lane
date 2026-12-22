// The night street round the lamp for Moth and Lamp (FR-19, FR-29): one screen (480×270), one
// 16×16 tileset and a tilemap `night-lamp` of two layers.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    the night sky and its stars, a skyline of dark houses with a few lit windows, and the
//           wall along the pavement
//   middle  the pavement, the street lamp (pole, head and bulb), the bench, the two pairs of bins
//           and the postbox; their tops are the feet lines of the rules
//
// Everything here is deep blue and slate, so that the only pale things in the picture are the lamp
// and the moths that fly round it (`../sprites/moth.ts`). The pools of light are drawn by the view
// over this picture. The numbers are checked against the rules in
// `tests/night-lamp-geometry.test.ts`, which art may not import.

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

export const NIGHT_WIDTH = 480;
export const NIGHT_HEIGHT = 270;
export const NIGHT_COLS = NIGHT_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the screen. */
export const NIGHT_ROWS = Math.ceil(NIGHT_HEIGHT / TILE_SIZE);
/** The pavement: where the cat's feet stand. */
export const NIGHT_GROUND_Y = 244;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

export const NIGHT_MAP_ID = 'night-lamp';

/** The lamp's bulb, the middle of its glass. */
export const LAMP_BULB = { x: 240, y: 73 } as const;
/** The pole is 8 px wide round the bulb's x. */
const POLE_W = 8;

export type StreetPiece = 'bench' | 'bins' | 'postbox';

export interface NightFurniture {
  readonly kind: StreetPiece;
  readonly x: number;
  readonly w: number;
  /** The top of the piece: the feet line of the cat that stands on it. */
  readonly y: number;
}

/** The street furniture, where the rules have their one-way tops (`world.ts` `PERCHES`). */
export const NIGHT_FURNITURE: readonly NightFurniture[] = [
  { kind: 'bench', x: 56, w: 48, y: NIGHT_GROUND_Y - 16 },
  { kind: 'bins', x: 136, w: 32, y: NIGHT_GROUND_Y - 24 },
  { kind: 'bins', x: 296, w: 32, y: NIGHT_GROUND_Y - 24 },
  { kind: 'postbox', x: 344, w: 24, y: NIGHT_GROUND_Y - 40 },
];

/** A small fixed pseudo-random sequence, so the stars are always the same ones. */
function lcg(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor(state / 65536);
  };
}

// ---------------------------------------------------------------------------------------------
// Back layer

/** The houses along the street: [x, width, top y]; their feet are behind the wall. */
const HOUSES: readonly (readonly [number, number, number])[] = [
  [0, 56, 150],
  [56, 40, 128],
  [96, 72, 158],
  [168, 48, 122],
  [216, 64, 150],
  [280, 40, 134],
  [320, 80, 164],
  [400, 48, 124],
  [448, 32, 152],
];

/** Which house windows are lit (by index along the row), a few only. */
const LIT = new Set([3, 11, 17, 24, 30]);

function paintSky(p: Painter): void {
  p.rect(0, 0, NIGHT_WIDTH, 96, 'o').rect(0, 96, NIGHT_WIDTH, 176, 'p');
  // A dithered band where the deep sky turns to blue, so the change is not a hard line.
  for (let x = 0; x < NIGHT_WIDTH; x += 2) p.px(x, 94, 'p').px(x + 1, 95, 'p');
  for (let x = 0; x < NIGHT_WIDTH; x += 2) p.px(x + 1, 96, 'o').px(x, 97, 'o');
  const next = lcg(11);
  for (let i = 0; i < 60; i++) {
    const x = next() % NIGHT_WIDTH;
    const y = next() % 90;
    // Stars are small and dim (periwinkle); a few are white, away from where the moths fly.
    const bright = i % 9 === 0;
    p.px(x, y, bright ? 'u' : 'h');
  }
}

function paintHouses(p: Painter): void {
  let window = 0;
  for (const [x, w, top] of HOUSES) {
    p.rect(x, top, w, NIGHT_GROUND_Y - top, 'q');
    // The side in shadow and the roof line.
    p.rect(x + w - 6, top, 6, NIGHT_GROUND_Y - top, 'r').hline(x, top, w, 'r');
    for (let wy = top + 10; wy < 196; wy += 16) {
      for (let wx = x + 6; wx < x + w - 12; wx += 14) {
        const lit = LIT.has(window++);
        p.rect(wx, wy, 5, 7, lit ? 'f' : 'o');
        if (lit) p.hline(wx, wy, 5, 'v');
      }
    }
  }
}

/** The garden wall behind the street furniture: brick courses and a coping. */
function paintWall(p: Painter): void {
  const top = 196;
  p.rect(0, top, NIGHT_WIDTH, NIGHT_GROUND_Y - top, 'r');
  p.rect(0, top, NIGHT_WIDTH, 4, 'p');
  for (let y = top + 8; y < NIGHT_GROUND_Y; y += 8) {
    p.hline(0, y, NIGHT_WIDTH, 'o');
    const offset = ((y - top) / 8) % 2 === 0 ? 0 : 12;
    for (let x = offset; x < NIGHT_WIDTH; x += 24) p.vline(x, y - 7, 7, 'o');
  }
}

function backFrame(): Frame {
  return paintFrame(NIGHT_WIDTH, NIGHT_ROWS * TILE_SIZE, (p) => {
    paintSky(p);
    paintHouses(p);
    paintWall(p);
  });
}

// ---------------------------------------------------------------------------------------------
// Middle layer

function paintPavement(p: Painter): void {
  const y = NIGHT_GROUND_Y;
  p.rect(0, y, NIGHT_WIDTH, NIGHT_ROWS * TILE_SIZE - y, 'q');
  // The kerb: a pale-blue lip, then the slabs with their joints.
  p.hline(0, y, NIGHT_WIDTH, 'h')
    .hline(0, y + 1, NIGHT_WIDTH, 'p')
    .hline(0, y + 2, NIGHT_WIDTH, 'p');
  for (let x = 0; x < NIGHT_WIDTH; x += 40) p.vline(x, y + 3, 10, 'o');
  p.hline(0, y + 12, NIGHT_WIDTH, 'o');
  for (let x = 20; x < NIGHT_WIDTH; x += 40) p.vline(x, y + 13, 12, 'o');
}

/** The lamp: a pole, a head over it and the bulb, whose middle is `LAMP_BULB`. */
function paintLamp(p: Painter): void {
  const x = LAMP_BULB.x - POLE_W / 2;
  const headTop = LAMP_BULB.y - 13;
  // The pole, lit on its left edge by the bulb, with a base.
  p.rect(x, LAMP_BULB.y + 6, POLE_W, NIGHT_GROUND_Y - LAMP_BULB.y - 6, 'r');
  p.vline(x, LAMP_BULB.y + 6, NIGHT_GROUND_Y - LAMP_BULB.y - 6, 'h');
  p.vline(x + POLE_W - 1, LAMP_BULB.y + 6, NIGHT_GROUND_Y - LAMP_BULB.y - 6, 'o');
  p.rect(x - 4, NIGHT_GROUND_Y - 16, POLE_W + 8, 16, 'r').hline(
    x - 4,
    NIGHT_GROUND_Y - 16,
    16,
    'h',
  );
  p.rect(x - 4, NIGHT_GROUND_Y - 4, POLE_W + 8, 4, 'o');
  // The head: a dark cap, the glass and a ring under it.
  p.rect(LAMP_BULB.x - 12, headTop, 24, 4, 'o').rect(LAMP_BULB.x - 10, headTop - 2, 20, 2, 'o');
  p.rect(LAMP_BULB.x - 8, headTop + 4, 16, 2, 'r');
  p.ellipse(LAMP_BULB.x - 7, LAMP_BULB.y - 7, 14, 14, 'v');
  p.ellipse(LAMP_BULB.x - 4, LAMP_BULB.y - 5, 7, 7, 'u');
  p.rect(LAMP_BULB.x - 7, LAMP_BULB.y + 6, 14, 3, 'r');
}

function paintBench(p: Painter, f: NightFurniture): void {
  const { x, y, w } = f;
  // The seat, a back of two slats behind it, and legs to the pavement.
  p.rect(x, y, w, 4, 'm')
    .hline(x, y, w, 'f')
    .hline(x, y + 3, w, 'o');
  p.rect(x, y - 12, w, 3, 'm').rect(x, y - 7, w, 3, 'm');
  for (const lx of [x + 3, x + w - 7]) {
    p.rect(lx, y - 12, 3, 12, 'o');
    p.rect(lx, y + 4, 4, NIGHT_GROUND_Y - y - 4, 'o');
  }
}

function paintBins(p: Painter, f: NightFurniture): void {
  const { x, y, w } = f;
  const half = w / 2;
  for (const bx of [x, x + half]) {
    // A rounded lid, a body with ribs, and a darker foot.
    p.rect(bx, y, half, 5, 'h')
      .hline(bx, y, half, 'u')
      .hline(bx + 2, y - 0, half - 4, 'u');
    p.rect(bx + 1, y + 5, half - 2, NIGHT_GROUND_Y - y - 5, 'r');
    p.vline(bx + 1, y + 5, NIGHT_GROUND_Y - y - 5, 'p');
    for (let ry = y + 10; ry < NIGHT_GROUND_Y - 3; ry += 5) p.hline(bx + 1, ry, half - 2, 'o');
    p.rect(bx + 1, NIGHT_GROUND_Y - 3, half - 2, 3, 'o');
  }
}

function paintPostbox(p: Painter, f: NightFurniture): void {
  const { x, y, w } = f;
  const h = NIGHT_GROUND_Y - y;
  // A tall plum box with a rounded top, a mustard slot and a plate; dim, so it is not a moth.
  p.rect(x, y + 3, w, h - 3, 'k').rect(x + 2, y, w - 4, 3, 'k');
  p.vline(x, y + 3, h - 3, 'l').vline(x + w - 1, y + 3, h - 3, 'o');
  p.rect(x + 4, y + 8, w - 8, 2, 'f').rect(x + 4, y + 16, w - 8, 6, 'l');
  p.rect(x, NIGHT_GROUND_Y - 4, w, 4, 'o');
}

function paintFurniture(p: Painter, f: NightFurniture): void {
  if (f.kind === 'bench') paintBench(p, f);
  else if (f.kind === 'bins') paintBins(p, f);
  else paintPostbox(p, f);
}

function middleFrame(): Frame {
  return paintFrame(NIGHT_WIDTH, NIGHT_ROWS * TILE_SIZE, (p) => {
    paintPavement(p);
    paintLamp(p);
    for (const f of NIGHT_FURNITURE) paintFurniture(p, f);
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < NIGHT_ROWS; row++) {
    for (let col = 0; col < NIGHT_COLS; col++) {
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

export const nightLampTiles: TileSet = { id: 'night-lamp', tiles };

export const nightLampMap: TileMap = {
  id: NIGHT_MAP_ID,
  tileset: 'night-lamp',
  width: NIGHT_COLS,
  height: NIGHT_ROWS,
  layers: [slice(backFrame()), slice(middleFrame())],
};
