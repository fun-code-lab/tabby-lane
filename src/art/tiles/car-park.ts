// The car park of Trolley Dash (FR-20, FR-29): one 480×270 screen that repeats sideways, because the
// ramp is far longer than a screen (the view lays copies side by side). One 16×16 tileset and a
// tilemap `car-park` of two layers; every feature sits at a position that repeats every 480 px
// (pillars every 160, lamps every 120, chevrons every 120), so the copies join without a seam.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    the ceiling with its strip lights, the back wall, a pillar every 160 px with hazard
//           stripes at its foot, and dim parked cars between the pillars. The view scrolls it slower
//           than the trolley (parallax), so the ramp seems deep.
//   middle  the floor of the lane, with its joints, oil stains and the chevrons that point the way
//           down, and the front edge of the ramp, whose top line (y 244) is the line the wheels roll
//           on. The cars that back out, the cones and the trolley are sprites on it.
//
// Everything here is slate and dusk blue, so that the bright things are the ones that matter: the
// cones, the cars and their lights, the barriers and the puddles (`../sprites/car-park.ts`). The
// numbers are checked against the rules in `tests/car-park-geometry.test.ts`.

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

export const CAR_PARK_WIDTH = 480;
export const CAR_PARK_HEIGHT = 270;
export const CAR_PARK_COLS = CAR_PARK_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the screen. */
export const CAR_PARK_ROWS = Math.ceil(CAR_PARK_HEIGHT / TILE_SIZE);
/** The line the wheels roll on: where the feet of everything stand. */
export const CAR_PARK_GROUND_Y = 244;
/** Where the floor of the lane begins (the foot of the back wall). */
export const FLOOR_TOP = 212;
/** The ceiling's underside: where a hanging barrier is fixed. */
export const CEILING_Y = 44;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

export const CAR_PARK_MAP_ID = 'car-park';

/** The pillars: a first at `PILLAR_X`, one more every `PILLAR_EVERY` px, each `PILLAR_W` wide. */
export const PILLAR_X = 68;
export const PILLAR_EVERY = 160;
export const PILLAR_W = 24;
/** The strip lights and the chevrons repeat at this spacing. */
export const LAMP_EVERY = 120;

/** The back-wall cars: left edge, width and body colour, repeating every 480 px. */
const BACK_CARS: readonly (readonly [number, string])[] = [
  [124, 'r'],
  [284, 'h'],
  [444, 'k'],
];
const BACK_CAR_W = 72;

// ---------------------------------------------------------------------------------------------
// Back layer

function paintCeiling(p: Painter): void {
  p.rect(0, 0, CAR_PARK_WIDTH, CEILING_Y, 'o');
  // Two ducts along the ceiling, a beam over every pillar, and a shadow under it all.
  p.rect(0, 8, CAR_PARK_WIDTH, 5, 'p').hline(0, 8, CAR_PARK_WIDTH, 'r');
  for (let x = PILLAR_X - 6; x < CAR_PARK_WIDTH; x += PILLAR_EVERY) {
    p.rect(x, 0, PILLAR_W + 12, CEILING_Y - 2, 'p').vline(x, 0, CEILING_Y - 2, 'r');
  }
  p.hline(0, CEILING_Y - 1, CAR_PARK_WIDTH, 'r');
  // Strip lights: a periwinkle tube with a white core, dim enough not to glare.
  for (let x = 20; x < CAR_PARK_WIDTH; x += LAMP_EVERY) {
    p.rect(x, 30, 40, 4, 'h')
      .hline(x + 3, 31, 34, 'u')
      .hline(x + 2, 34, 36, 'p');
  }
}

function paintWall(p: Painter): void {
  p.rect(0, CEILING_Y, CAR_PARK_WIDTH, FLOOR_TOP - CEILING_Y, 'p');
  // Concrete panels: a joint every 80 px, a darker band along the top and a painted stripe.
  for (let x = 0; x < CAR_PARK_WIDTH; x += 80) p.vline(x, CEILING_Y, FLOOR_TOP - CEILING_Y, 'o');
  p.rect(0, CEILING_Y, CAR_PARK_WIDTH, 6, 'o');
  p.rect(0, 150, CAR_PARK_WIDTH, 3, 'r');
  p.rect(0, 205, CAR_PARK_WIDTH, FLOOR_TOP - 205, 'o');
}

/** A parked car seen from behind, dim: the body, a cabin with its glass, two lamps and wheels. */
function paintBackCar(p: Painter, x: number, body: string): void {
  p.rect(x + 10, 164, 52, 20, body).rect(x + 14, 168, 44, 12, 'o');
  p.hline(x + 16, 170, 14, 'p').hline(x + 19, 172, 8, 'p');
  p.rect(x + 2, 182, 68, 22, body).hline(x + 2, 182, 68, 'r');
  p.rect(x + 4, 188, 8, 4, 'k').rect(x + 60, 188, 8, 4, 'k');
  p.rect(x + 27, 194, 18, 6, 'o');
  p.rect(x + 6, 202, 12, 6, 'o').rect(x + 54, 202, 12, 6, 'o');
}

function paintPillar(p: Painter, x: number): void {
  const top = CEILING_Y;
  const h = FLOOR_TOP - top;
  p.rect(x, top, PILLAR_W, h, 'q');
  // Lit edge on the left, shade on the right, and a plate with the level's number.
  p.vline(x, top, h, 'h').vline(x + 1, top, h, 'r');
  p.rect(x + PILLAR_W - 6, top, 6, h, 'p').vline(x + PILLAR_W - 1, top, h, 'o');
  p.rect(x + 6, 78, 12, 10, 'f')
    .box(x + 6, 78, 12, 10, 'm')
    .rect(x + 10, 81, 4, 4, 'o');
  // Hazard stripes round the foot: mustard and dark bands slanting down.
  for (let y = 176; y < FLOOR_TOP; y++) {
    for (let i = 0; i < PILLAR_W; i++) {
      if (((i + y) >> 2) % 2 === 0) p.px(x + i, y, 'f');
      else p.px(x + i, y, 'o');
    }
  }
  p.hline(x, 176, PILLAR_W, 'm');
}

function backFrame(): Frame {
  return paintFrame(CAR_PARK_WIDTH, CAR_PARK_ROWS * TILE_SIZE, (p) => {
    paintCeiling(p);
    paintWall(p);
    for (const [x, body] of BACK_CARS) {
      paintBackCar(p, x, body);
      // The car that crosses the edge continues at the other side.
      if (x + BACK_CAR_W > CAR_PARK_WIDTH) paintBackCar(p, x - CAR_PARK_WIDTH, body);
    }
    for (let x = PILLAR_X; x < CAR_PARK_WIDTH; x += PILLAR_EVERY) paintPillar(p, x);
  });
}

// ---------------------------------------------------------------------------------------------
// Middle layer

/** A chevron pointing down the ramp (to the right): the way is this way, and it scrolls by. */
function paintChevron(p: Painter, x: number, y: number): void {
  for (let i = 0; i < 5; i++) {
    p.px(x + i, y + i, 'f').px(x + i + 1, y + i, 'f');
    p.px(x + i, y + 8 - i, 'f').px(x + i + 1, y + 8 - i, 'f');
  }
}

function paintFloor(p: Painter): void {
  const y = CAR_PARK_GROUND_Y;
  p.rect(0, FLOOR_TOP, CAR_PARK_WIDTH, y - FLOOR_TOP, 'q');
  // Shadow where the floor meets the wall, expansion joints and one long line across it.
  p.rect(0, FLOOR_TOP, CAR_PARK_WIDTH, 4, 'p');
  p.hline(0, 228, CAR_PARK_WIDTH, 'p');
  for (let x = 0; x < CAR_PARK_WIDTH; x += 60) p.vline(x, FLOOR_TOP + 4, 24, 'p');
  // Oil stains, tyre marks.
  p.ellipse(44, 233, 24, 6, 'p').ellipse(300, 222, 32, 6, 'p').ellipse(402, 236, 20, 5, 'p');
  for (let x = 130; x < 200; x += 5) p.px(x, 224 + ((x >> 2) % 2), 'p');
  for (let x = 0; x < CAR_PARK_WIDTH; x += LAMP_EVERY) paintChevron(p, x + 56, 222);
  // The front edge of the ramp: a pale lip on the rolling line, then the dark face.
  p.hline(0, y, CAR_PARK_WIDTH, 'h');
  p.rect(0, y + 1, CAR_PARK_WIDTH, CAR_PARK_ROWS * TILE_SIZE - y - 1, 'o');
  p.hline(0, y + 1, CAR_PARK_WIDTH, 'r');
  for (let x = 0; x < CAR_PARK_WIDTH; x += 24) p.vline(x, y + 2, 26, 'p');
}

function middleFrame(): Frame {
  return paintFrame(CAR_PARK_WIDTH, CAR_PARK_ROWS * TILE_SIZE, (p) => {
    paintFloor(p);
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < CAR_PARK_ROWS; row++) {
    for (let col = 0; col < CAR_PARK_COLS; col++) {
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

export const carParkTiles: TileSet = { id: 'car-park', tiles };

export const carParkMap: TileMap = {
  id: CAR_PARK_MAP_ID,
  tileset: 'car-park',
  width: CAR_PARK_COLS,
  height: CAR_PARK_ROWS,
  layers: [slice(backFrame()), slice(middleFrame())],
};
