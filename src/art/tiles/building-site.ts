// The building site of The Hoist (FR-21, FR-29): 480×976 px, a little over three and a half screens
// tall, painted whole and cut into tiles (identical tiles are shared) as one 16×16 tileset and a
// tilemap `building-site` of two layers. The same site is used on every level; the hoist cage, the
// planks, the buckets, the cans, the builder and the flag are sprites (`../sprites/building-site.ts`).
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back    the sky with a crane in the distance and the skyline, the concrete shell of the building
//           the scaffold leans on (floor slabs, columns, window holes) and safety nets slung between
//           the scaffold poles
//   middle  the ground, the wooden decks (a mustard lip on their top boards: the surface to stand
//           on), the scaffold poles and braces under them, the ladders, the mast of the hoist and
//           its rails and the numbered stop plates, the cement bags and the pallet of bricks
//
// Everything behind the cat is dusk blue and slate, so that the bright things are the ones that
// matter: the lips of the decks, the yellow ladders, the cage, the planks and the buckets. The
// numbers are checked against the rules in `tests/building-site-geometry.test.ts`.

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

export const SITE_WIDTH = 480;
export const SITE_HEIGHT = 976;
export const SITE_COLS = SITE_WIDTH / TILE_SIZE;
export const SITE_ROWS = SITE_HEIGHT / TILE_SIZE;
/** Top of the ground. */
export const SITE_GROUND_Y = 960;
/** Height between two decks. */
export const SITE_FLOOR_GAP = 96;
/** Thickness of a deck. */
export const SITE_DECK_H = 8;
/** The decks are numbered 1–8 from the ground. */
export const SITE_TOP_FLOOR = 8;
/** The decks run from this x to the shaft of the hoist. */
export const SITE_WALL_LEFT = 16;
export const SITE_SHAFT_X = 400;
export const SITE_SHAFT_W = 60;
export const SITE_MAST_X = SITE_SHAFT_X + SITE_SHAFT_W;
/** The ladders' centres and width, in floor order (ladder k joins floor k to floor k + 1). */
export const SITE_LADDER_X: readonly number[] = [128, 352, 64, 352, 64, 352, 64, 352];
export const SITE_LADDER_W = 16;
/** The floors the hoist stops at get a numbered plate on the mast. */
export const SITE_STOP_FLOORS: readonly number[] = [1, 2, 3, 4, 5, 6];

/** The solid blocks: cement bags by the start, a pallet of bricks on the top deck. */
export const SITE_BLOCKS = [
  { id: 'bags', floor: 0, x: 16, w: 40, h: 24 },
  { id: 'pallet', floor: 8, x: 192, w: 40, h: 24 },
] as const;

export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;

export const BUILDING_SITE_MAP_ID = 'building-site';

/** Feet line of a cat standing on floor `floor`. */
export const siteDeckY = (floor: number): number => SITE_GROUND_Y - SITE_FLOOR_GAP * floor;

// ---------------------------------------------------------------------------------------------
// Back layer

/** The sky, brighter towards the horizon, with a crane and the skyline in the distance. */
function paintSky(p: Painter): void {
  const horizon = 150;
  p.rect(0, 0, SITE_WIDTH, horizon, 's');
  for (let x = 0; x < SITE_WIDTH; x += 8) p.rect(x, 96 + ((x >> 3) % 2) * 4, 8, 54, 't');
  p.rect(0, 118, SITE_WIDTH, horizon - 118, 't');
  // Far towers: slate blocks with a few lit windows.
  const towers: readonly (readonly [number, number, number])[] = [
    [18, 44, 96],
    [76, 36, 76],
    [150, 52, 104],
    [236, 40, 84],
    [310, 56, 110],
  ];
  for (const [x, w, top] of towers) {
    p.rect(x, top, w, horizon - top, 'r');
    p.vline(x, top, horizon - top, 'p');
    for (let wy = top + 8; wy < horizon - 6; wy += 12) {
      for (let wx = x + 6; wx < x + w - 8; wx += 12) p.rect(wx, wy, 4, 6, 'p');
    }
  }
  paintCrane(p);
}

/** A tower crane far behind the site: a lattice mast, a jib with its counterweight and a hook. */
function paintCrane(p: Painter): void {
  const mastX = 408;
  const top = 26;
  // The mast: two legs joined by zigzag braces.
  p.vline(mastX, top, 130, 'o').vline(mastX + 10, top, 130, 'o');
  for (let y = top; y < 150; y += 10) {
    for (let i = 0; i < 10; i++) {
      p.px(mastX + i, y + (i % 2 === 0 ? i : 10 - i), 'o');
      p.px(mastX + 10 - i, y + i, 'o');
    }
  }
  // The cab and the jib, longer to the left, with its tie lines to the tip.
  p.rect(mastX - 2, top - 8, 14, 8, 'p').rect(mastX + 1, top - 6, 6, 4, 'o');
  p.rect(mastX - 150, top - 12, 160, 4, 'o').hline(mastX - 150, top - 8, 160, 'p');
  p.rect(mastX + 12, top - 12, 38, 4, 'o').rect(mastX + 30, top - 8, 18, 12, 'p');
  for (let i = 0; i < 70; i++) {
    p.px(mastX - 150 + i * 2, top - 20 + ((i * 2) % 12) / 2, 'o');
  }
  p.vline(mastX + 5, top - 22, 14, 'o');
  for (let i = 0; i < 70; i++) p.px(mastX + 5 - i * 2, top - 22 + Math.floor(i / 4) * 1, 'o');
  // The cable and the hook, with a load of beams.
  p.vline(mastX - 112, top - 8, 46, 'o');
  p.rect(mastX - 124, top + 38, 24, 4, 'p').rect(mastX - 118, top + 36, 12, 2, 'o');
}

/** The concrete shell of the building: slabs at every deck, columns, window holes, a stripe. */
function paintShell(p: Painter): void {
  const top = 150;
  p.rect(0, top, SITE_WIDTH, SITE_HEIGHT - top, 'p');
  // Floor slabs behind each deck, darker, with a shadow under them.
  for (let f = SITE_TOP_FLOOR; f >= 0; f--) {
    const y = siteDeckY(f);
    p.rect(0, y + 8, SITE_WIDTH, 12, 'o').hline(0, y + 8, SITE_WIDTH, 'r');
  }
  // Columns: a slim concrete column every 120 px, with a shaded right edge.
  for (let x = 40; x < SITE_WIDTH; x += 120) {
    p.rect(x, top, 14, SITE_GROUND_Y - top, 'q').vline(x, top, SITE_GROUND_Y - top, 'r');
    p.vline(x + 13, top, SITE_GROUND_Y - top, 'o');
  }
  // Window holes between the slabs: the dark inside of the unfinished rooms.
  for (let f = 1; f <= SITE_TOP_FLOOR; f++) {
    const y = siteDeckY(f);
    for (let x = 76; x < SITE_WIDTH - 40; x += 120) {
      p.rect(x, y + 28, 64, 40, 'o')
        .hline(x, y + 28, 64, 'k')
        .hline(x, y + 67, 64, 'r');
    }
  }
}

/** A safety net: a diamond mesh of slate on the dark of the shell, sagging at the middle. */
function paintNet(p: Painter, x: number, y: number, w: number, h: number): void {
  p.rect(x, y, w, h, 'o');
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if ((i + j) % 6 === 0 || (i - j + 600) % 6 === 0) p.px(x + i, y + j, 'r');
    }
  }
  p.hline(x, y, w, 'q').hline(x, y + h - 1, w, 'q');
  p.vline(x, y, h, 'q').vline(x + w - 1, y, h, 'q');
}

function backFrame(): Frame {
  return paintFrame(SITE_WIDTH, SITE_HEIGHT, (p) => {
    paintSky(p);
    paintShell(p);
    // Nets slung between the poles on the way up, on the left and the right of the decks.
    for (const f of [2, 4, 6, 8]) {
      const y = siteDeckY(f) + 20;
      paintNet(p, 20, y, 36, 52);
      paintNet(p, 352, y, 44, 52);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Middle layer

const POLE_XS: readonly number[] = [30, 224, 392];

/** A deck: boards with a mustard lip, joints, and the beam underneath. */
function paintDeck(p: Painter, floor: number): void {
  const y = siteDeckY(floor);
  const w = SITE_SHAFT_X - SITE_WALL_LEFT;
  p.rect(SITE_WALL_LEFT, y, w, SITE_DECK_H, 'm');
  p.hline(SITE_WALL_LEFT, y, w, 'f');
  p.hline(SITE_WALL_LEFT, y + 1, w, 'n');
  for (let x = SITE_WALL_LEFT + 20; x < SITE_SHAFT_X; x += 40) p.vline(x, y, SITE_DECK_H - 2, 'k');
  p.hline(SITE_WALL_LEFT, y + SITE_DECK_H - 2, w, 'k');
  p.hline(SITE_WALL_LEFT, y + SITE_DECK_H - 1, w, 'o');
}

/** The gantry over the top deck, one floor higher: buckets of the top deck hang from its beam. */
function paintGantry(p: Painter): void {
  const y = siteDeckY(SITE_TOP_FLOOR + 1);
  const w = SITE_SHAFT_X - SITE_WALL_LEFT;
  p.rect(SITE_WALL_LEFT, y, w, SITE_DECK_H, 'r').hline(SITE_WALL_LEFT, y, w, 'h');
  p.hline(SITE_WALL_LEFT, y + SITE_DECK_H - 1, w, 'o');
  for (let x = SITE_WALL_LEFT; x < SITE_SHAFT_X; x += 16) p.rect(x, y + 2, 8, 3, 'f');
}

/** The scaffold poles and the diagonal braces between two decks. */
function paintFrameBetween(p: Painter, floor: number): void {
  const top = siteDeckY(floor + 1) + SITE_DECK_H;
  const bottom = siteDeckY(floor);
  const h = bottom - top;
  for (const x of POLE_XS) {
    p.rect(x - 2, top, 4, h, '8')
      .vline(x - 2, top, h, '9')
      .vline(x + 1, top, h, '7');
    // Clamps at each deck.
    p.rect(x - 3, top, 6, 3, '7').rect(x - 3, bottom - 3, 6, 3, '7');
  }
  // Cross braces between the first and the second pole, and the second and the third.
  for (let i = 0; i < 2; i++) {
    const x0 = (POLE_XS[i] ?? 0) + 2;
    const x1 = (POLE_XS[i + 1] ?? 0) - 2;
    const span = x1 - x0;
    for (let j = 0; j < h - 8; j++) {
      const x =
        floor % 2 === 0
          ? x0 + Math.floor((j * span) / (h - 8))
          : x1 - Math.floor((j * span) / (h - 8));
      p.px(x, top + 4 + j, '7').px(x + 1, top + 4 + j, '8');
    }
  }
}

/** A ladder of mustard rails and rungs, from just over the deck it reaches down to the deck below. */
function paintLadder(p: Painter, k: number): void {
  const cx = SITE_LADDER_X[k] ?? 0;
  const x = cx - SITE_LADDER_W / 2;
  const top = siteDeckY(k + 1) - 20;
  const bottom = siteDeckY(k);
  p.rect(x, top, 2, bottom - top, 'f').vline(x + 2, top, bottom - top, 'm');
  p.rect(x + SITE_LADDER_W - 2, top, 2, bottom - top, 'f').vline(
    x + SITE_LADDER_W - 3,
    top,
    bottom - top,
    'm',
  );
  for (let y = top + 4; y < bottom; y += 8)
    p.rect(x + 3, y, SITE_LADDER_W - 6, 2, 'v').hline(x + 3, y + 2, SITE_LADDER_W - 6, 'm');
}

/** A digit 3 px wide and 5 tall. */
const DIGITS: Readonly<Record<string, readonly string[]>> = {
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '##.', '..#', '##.'],
  '6': ['.##', '#..', '###', '#.#', '###'],
};

/** The mast of the hoist with its rails, and a numbered plate at each stop. */
function paintMast(p: Painter): void {
  const x = SITE_MAST_X;
  const h = SITE_GROUND_Y;
  p.rect(x, 0, SITE_WIDTH - x, h, 'r');
  p.vline(x, 0, h, '9').vline(x + 1, 0, h, '8');
  p.vline(SITE_WIDTH - 1, 0, h, 'o').vline(SITE_WIDTH - 2, 0, h, 'p');
  // The lattice: a chevron every 16 px.
  for (let y = 0; y < h; y += 16) {
    for (let i = 0; i < 8; i++) {
      p.px(x + 4 + i, y + i, '7').px(x + 4 + 15 - i, y + i, '7');
    }
  }
  // The rail along the shaft on the left of the cage, and a stop line at every floor.
  p.rect(SITE_SHAFT_X - 2, 0, 2, h, 'p').vline(SITE_SHAFT_X - 1, 0, h, 'r');
  for (const f of SITE_STOP_FLOORS) {
    const y = siteDeckY(f);
    // The plate: a dark panel with the floor's number in white, over a hazard strip.
    p.rect(x + 4, y - 30, 12, 14, 'o').box(x + 4, y - 30, 12, 14, 'f');
    const rows = DIGITS[String(f)] ?? [];
    rows.forEach((row, j) => {
      for (let i = 0; i < 3; i++)
        if (row.charAt(i) === '#') p.rect(x + 8 + i * 2 - 1, y - 26 + j * 2 - 1, 2, 2, 'u');
    });
    for (let i = 0; i < SITE_SHAFT_W; i += 8) p.rect(SITE_SHAFT_X + i, y + SITE_DECK_H, 4, 3, 'f');
  }
}

function paintBags(p: Painter, x: number, y: number): void {
  // Three rows of bags, 8 px tall, the seams between them staggered: cream, a light top edge, a
  // darker seam and a red label.
  p.rect(x, y, 40, 24, '6');
  for (let row = 0; row < 3; row++) {
    const top = y + row * 8;
    p.hline(x, top, 40, 'u').hline(x, top + 7, 40, 'n');
    const seams = row === 1 ? [9, 29] : [19];
    for (const sx of seams) p.vline(x + sx, top, 8, 'n');
    const cuts = [-1, ...seams, 39];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const from = (cuts[i] ?? 0) + 1;
      const to = cuts[i + 1] ?? 39;
      if (to - from >= 8) p.rect(x + from + Math.floor((to - from - 8) / 2), top + 3, 8, 2, 'e');
    }
  }
  p.vline(x + 39, y, 24, 'n');
}

function paintPallet(p: Painter, x: number, y: number): void {
  // Four courses of red bricks on a wooden pallet: a light top edge, a joint every 10 px that shifts
  // by half a brick on every other course.
  p.rect(x, y, 40, 20, 'e').hline(x, y, 40, 'v');
  for (let row = 0; row < 4; row++) {
    const top = y + row * 5;
    if (row > 0) p.hline(x, top, 40, 'k');
    for (let jx = (row % 2) * 5 + 9; jx < 40; jx += 10) p.vline(x + jx, top, 5, 'k');
    p.hline(x, top + 1, 40, row === 0 ? 'v' : 'f');
  }
  p.rect(x, y + 20, 40, 4, 'm').hline(x, y + 20, 40, 'f');
  p.rect(x + 2, y + 23, 8, 1, 'o').rect(x + 30, y + 23, 8, 1, 'o');
}

function middleFrame(): Frame {
  return paintFrame(SITE_WIDTH, SITE_HEIGHT, (p) => {
    // The ground: packed earth and concrete, a pale lip on the line the cat walks on.
    p.rect(0, SITE_GROUND_Y, SITE_WIDTH, SITE_HEIGHT - SITE_GROUND_Y, 'm');
    p.hline(0, SITE_GROUND_Y, SITE_WIDTH, 'h').hline(0, SITE_GROUND_Y + 1, SITE_WIDTH, 'q');
    for (let x = 6; x < SITE_WIDTH; x += 24) p.rect(x, SITE_GROUND_Y + 5, 8, 2, 'n');
    // The wall on the left and the scaffold's feet.
    p.rect(0, 0, SITE_WALL_LEFT, SITE_GROUND_Y, 'q').vline(
      SITE_WALL_LEFT - 1,
      0,
      SITE_GROUND_Y,
      'r',
    );
    for (let y = 0; y < SITE_GROUND_Y; y += 24) p.hline(0, y, SITE_WALL_LEFT - 1, 'r');
    for (let f = 0; f <= SITE_TOP_FLOOR; f++) paintFrameBetween(p, f);
    for (let f = 1; f <= SITE_TOP_FLOOR; f++) paintDeck(p, f);
    paintGantry(p);
    for (let k = 0; k < SITE_LADDER_X.length; k++) paintLadder(p, k);
    paintMast(p);
    for (const block of SITE_BLOCKS) {
      const y = siteDeckY(block.floor) - block.h;
      if (block.id === 'bags') paintBags(p, block.x, y);
      else paintPallet(p, block.x, y);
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
  for (let row = 0; row < SITE_ROWS; row++) {
    for (let col = 0; col < SITE_COLS; col++) {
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

export const buildingSiteTiles: TileSet = { id: 'building-site', tiles };

export const buildingSiteMap: TileMap = {
  id: BUILDING_SITE_MAP_ID,
  tileset: 'building-site',
  width: SITE_COLS,
  height: SITE_ROWS,
  layers: [slice(backFrame()), slice(middleFrame())],
};
