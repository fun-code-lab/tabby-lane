// The street background (P2.S10, P3.S1, P4.S1, FR-3, FR-29): seven screens (3360×270) of a calm street, made
// of one 16×16 tileset and one tilemap of five layers, plus the tables of where things stand.
// Pieces are painted on a character grid with `Painter`, cut into tiles and de-duplicated, as in
// the lobby (`lobby.ts`); backgrounds have no outline (docs/art-style.md).
//
// Layers, back to front:
//   0 skyDay      sky, haze and clouds; scrolls slowest (parallax).
//   1 skyNight    the same sky at night (stars, a moon); it fades in as the evening falls (P4.S1).
//   2 skyline     far blocks against the sky; scrolls slower than the world.
//   3 world       building fronts with doors and windows, the pavement, kerb and road.
//   4 foreground  the street-lamp poles the cat passes behind (their light is `lampCone`, at night).
// Places, windows and the laundry line are placed by the tables at the end of this file; sprites
// (pigeons, bench, bins, markers) are in `../sprites/street.ts`.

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
import { windowPiece } from '../sprites/street';

/** Street size in pixels (seven screens of 480 × 270) and in tiles. */
export const STREET_WIDTH = 3360;
export const STREET_HEIGHT = 270;
export const STREET_COLS = STREET_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the 270 px screen. */
export const STREET_ROWS = Math.ceil(STREET_HEIGHT / TILE_SIZE);

/** First tile row of the pavement and its top edge in pixels. */
export const SIDEWALK_ROW = 13;
export const SIDEWALK_TOP = SIDEWALK_ROW * TILE_SIZE;
/** Where the cat walks: the feet line (the same line as the lobby floor). */
export const WALK_Y = 244;

/** Layer indices of `streetMap`. */
export const LAYER_SKY_DAY = 0;
export const LAYER_SKY_NIGHT = 1;
export const LAYER_SKYLINE = 2;
export const LAYER_WORLD = 3;
export const LAYER_FOREGROUND = 4;

/** Scroll factors of the layers (1 = moves with the camera). */
export const PARALLAX = { sky: 0.25, skyline: 0.55, world: 1, foreground: 1 } as const;

// ---------------------------------------------------------------------------------------------
// Tile bank

class TileBank {
  readonly tiles: Frame[] = [];
  private readonly ids = new Map<string, number>();

  /** The id of a tile, adding it when it is new. An empty tile is `NO_TILE`. */
  add(tile: Frame): number {
    if (opaqueCount(tile) === 0) return NO_TILE;
    const key = tile.join('/');
    const known = this.ids.get(key);
    if (known !== undefined) return known;
    this.tiles.push(tile);
    this.ids.set(key, this.tiles.length - 1);
    return this.tiles.length - 1;
  }

  /** Cut a piece whose size is a multiple of the tile size into ids, row by row. */
  slice(piece: Frame): number[][] {
    const width = piece[0]?.length ?? 0;
    const rows: number[][] = [];
    for (let y = 0; y < piece.length; y += TILE_SIZE) {
      const row: number[] = [];
      for (let x = 0; x < width; x += TILE_SIZE) {
        row.push(this.add(cropFrame(piece, x, y, TILE_SIZE, TILE_SIZE)));
      }
      rows.push(row);
    }
    return rows;
  }
}

const bank = new TileBank();

const piece = (w: number, h: number, draw: (p: Painter) => void): number[][] =>
  bank.slice(paintFrame(w, h, draw));

const one = (w: number, h: number, draw: (p: Painter) => void): number =>
  piece(w, h, draw)[0]?.[0] ?? NO_TILE;

// ---------------------------------------------------------------------------------------------
// Buildings

interface Style {
  /** Wall colour, the joints between bricks and the colour of the parapet cap. */
  readonly base: string;
  readonly line: string;
  readonly cap: string;
}

/** Bricks: courses of 4 px, the joints of every other course shifted by half a brick. */
function wall(style: Style, shift: boolean): number {
  return one(16, 16, (p) => {
    p.rect(0, 0, 16, 16, style.base);
    for (let course = 0; course < 4; course++) {
      p.hline(0, course * 4 + 3, 16, style.line);
      const offset = (course + (shift ? 1 : 0)) % 2 === 0 ? 3 : 11;
      p.vline(offset, course * 4, 3, style.line);
    }
  });
}

/** The top course: a stone cap over the wall, lit from the top left. */
function parapet(style: Style): number {
  return one(16, 16, (p) => {
    p.rect(0, 0, 16, 16, style.base);
    p.rect(0, 0, 16, 5, style.cap).hline(0, 0, 16, style.cap).hline(0, 4, 16, style.line);
    p.hline(0, 5, 16, style.line).hline(0, 6, 16, style.line);
    p.vline(0, 0, 4, style.base);
  });
}

/** The foot of a building: a plinth of darker stone over the pavement. */
function plinth(style: Style): number {
  return one(16, 16, (p) => {
    p.rect(0, 0, 16, 16, style.base).hline(0, 3, 16, style.line);
    p.rect(0, 12, 16, 4, style.line).hline(0, 12, 16, style.cap);
  });
}

/** The side of a building, where it meets the next one or the alley: a darker 3 px edge. */
function edge(style: Style, side: 'left' | 'right', bottom: boolean): number {
  return one(16, 16, (p) => {
    p.rect(0, 0, 16, 16, style.base);
    for (let course = 0; course < 4; course++) p.hline(0, course * 4 + 3, 16, style.line);
    const x = side === 'left' ? 0 : 13;
    p.rect(x, 0, 3, 16, style.line);
    if (bottom) p.rect(0, 12, 16, 4, style.line);
  });
}

const BRICK: Style = { base: 'l', line: 'k', cap: 'm' };
const SLATE: Style = { base: 'r', line: 'o', cap: 'p' };
const OLIVE: Style = { base: 'n', line: 'k', cap: 'm' };

interface Building {
  readonly style: Style;
  /** First and one past the last tile column; the tile row of the parapet. */
  readonly from: number;
  readonly to: number;
  readonly top: number;
}

/**
 * Screens 1–2: the apartment building (lobby), the gap with the laundry line, house 1 and the long
 * block. Screens 3–4: the courtyard wall, a brick block, house 2 and a last building. Screens 5–7:
 * the library, the toy shop, house 3, the car park, the building site (a low wall, a crane) and
 * the vet clinic at the end.
 */
const BUILDINGS: readonly Building[] = [
  { style: BRICK, from: 0, to: 18, top: 3 },
  { style: SLATE, from: 22, to: 38, top: 5 },
  { style: OLIVE, from: 38, to: 60, top: 2 },
  { style: BRICK, from: 62, to: 80, top: 9 },
  { style: BRICK, from: 82, to: 93, top: 4 },
  { style: SLATE, from: 94, to: 114, top: 4 },
  { style: OLIVE, from: 116, to: 120, top: 3 },
  { style: SLATE, from: 122, to: 138, top: 3 },
  { style: BRICK, from: 140, to: 153, top: 6 },
  { style: OLIVE, from: 155, to: 168, top: 4 },
  { style: SLATE, from: 170, to: 184, top: 8 },
  { style: OLIVE, from: 184, to: 193, top: 10 },
  { style: BRICK, from: 200, to: STREET_COLS, top: 4 },
];

/** The 32×32 dark window and its static copies (the lit ones are sprites). */
const WINDOW = piece(32, 32, (p) => {
  p.stamp(windowPiece(false));
});

/** The lobby door (32×48): dusk-blue panels in a wooden frame, a lit glass light, a brass handle. */
const LOBBY_DOOR = piece(32, 48, (p) => {
  p.rect(0, 0, 32, 48, 'm').box(0, 0, 32, 48, '2').hline(1, 1, 30, 'n').vline(1, 1, 46, 'n');
  p.rect(4, 4, 24, 44, 'p').rect(4, 4, 24, 14, 'v').rect(4, 12, 24, 6, 'f');
  p.rect(15, 4, 2, 14, 'm').rect(4, 10, 24, 2, 'm');
  p.rect(7, 22, 18, 22, 'o').box(6, 21, 20, 24, 'm').hline(7, 22, 18, 'p');
  p.rect(23, 28, 3, 6, 'f').rect(23, 28, 3, 2, 'v');
  p.rect(0, 44, 32, 4, 'k').hline(0, 44, 32, 'm');
});

/** The striped awning over the lobby door (48×16), red and white, with a scalloped edge. */
const LOBBY_AWNING = piece(48, 16, (p) => {
  for (let i = 0; i < 6; i++) p.rect(i * 8, 0, 8, 10, i % 2 === 0 ? 'e' : 'u');
  p.rect(0, 0, 48, 2, '2');
  for (let i = 0; i < 6; i++) {
    p.rect(i * 8 + 1, 10, 6, 2, i % 2 === 0 ? 'e' : 'u').rect(
      i * 8 + 2,
      12,
      4,
      1,
      i % 2 === 0 ? 'e' : 'u',
    );
  }
});

/** The kitchen window (32×48): a teal awning, a window with the light on, a flower box. */
const KITCHEN_WINDOW = piece(32, 48, (p) => {
  for (let i = 0; i < 4; i++) p.rect(i * 8, 0, 8, 8, i % 2 === 0 ? 'g' : 'u');
  p.rect(0, 0, 32, 2, '2').rect(0, 8, 32, 2, 'k');
  p.stamp(windowPiece(true), 0, 10);
  // The flower box under the sill: leaves and red flowers.
  p.rect(0, 40, 32, 8, 'm').hline(0, 40, 32, 'n').hline(0, 47, 32, '2');
  p.rect(2, 36, 28, 5, 'j').rect(4, 34, 4, 3, 'j').rect(14, 33, 4, 4, 'j').rect(24, 34, 4, 3, 'j');
  p.rect(5, 33, 2, 2, 'e').rect(15, 32, 2, 2, 'f').rect(25, 33, 2, 2, 'e');
});

/** A plain house door (32×48) with a fanlight. */
const HOUSE_DOOR = piece(32, 48, (p) => {
  p.rect(0, 0, 32, 48, 'm').box(0, 0, 32, 48, '2').hline(1, 1, 30, 'n').vline(1, 1, 46, 'n');
  p.rect(5, 5, 22, 10, 'o').rect(5, 5, 22, 3, 'p').rect(15, 5, 2, 10, 'm');
  p.rect(6, 19, 20, 27, 'k').box(5, 18, 22, 29, 'm').hline(6, 19, 20, 'l').vline(6, 19, 27, 'l');
  p.rect(22, 32, 3, 3, 'f');
});

/** House 1's door with the hallway cat flap (32×48): a big lit flap in a mustard frame. */
const CAT_FLAP_DOOR = piece(32, 48, (p) => {
  p.rect(0, 0, 32, 48, 'm').box(0, 0, 32, 48, '2').hline(1, 1, 30, 'n').vline(1, 1, 46, 'n');
  p.rect(5, 5, 22, 10, 'o').rect(5, 5, 22, 3, 'p').rect(15, 5, 2, 10, 'm');
  p.rect(24, 21, 3, 3, 'f');
  // The flap: cat-sized, arched, with the warm hallway showing round its swinging panel.
  p.ellipse(6, 23, 20, 14, 'f').rect(6, 30, 20, 16, 'f');
  p.ellipse(8, 25, 16, 12, '2').rect(8, 31, 16, 13, '2');
  p.rect(9, 31, 14, 11, 'v').rect(10, 33, 12, 9, '8').hline(10, 33, 12, '9');
  // A paw on the panel.
  p.rect(14, 38, 4, 3, '2').px(12, 36, '2').px(14, 35, '2').px(17, 35, '2').px(19, 36, '2');
});

/**
 * The courtyard gate (64×80): two stone pillars with ball caps and an arched iron gate, the green
 * courtyard showing between the bars.
 */
const COURTYARD_GATE = piece(64, 80, (p) => {
  // The garden behind the arch.
  p.ellipse(10, 8, 44, 32, 'r').rect(10, 24, 44, 56, 'r');
  p.ellipse(13, 28, 18, 16, 'j').ellipse(34, 34, 18, 18, 'j').rect(10, 62, 44, 18, 'n');
  p.rect(26, 62, 12, 18, 'q');
  // The bars: light iron, so the gate reads against the leaves.
  for (let x = 13; x < 52; x += 6) p.vline(x, 18, 60, '9').vline(x + 1, 18, 60, '7');
  p.hline(10, 24, 44, '9').hline(10, 25, 44, '7').hline(10, 68, 44, '9').hline(10, 69, 44, '7');
  p.vline(31, 10, 70, '2').vline(32, 10, 70, '2').rect(27, 44, 3, 4, 'f');
  for (let x = 13; x < 52; x += 6) p.rect(x, 16, 2, 2, 'f');
  // The pillars.
  for (const x of [0, 52]) {
    p.rect(x, 16, 12, 64, '8')
      .rect(x, 16, 3, 64, '9')
      .rect(x + 9, 16, 3, 64, '7');
    for (let y = 28; y < 80; y += 12) p.hline(x, y, 12, '7');
    p.rect(x, 12, 12, 5, '9')
      .hline(x, 16, 12, '7')
      .ellipse(x + 2, 2, 8, 10, '9');
    p.hline(x, 79, 12, '2');
  }
});

/** A tree behind the courtyard wall (80×80): only its crown shows over the top. */
const TREE = piece(80, 80, (p) => {
  p.rect(36, 56, 8, 24, 'm');
  p.ellipse(6, 20, 44, 44, 'r').ellipse(30, 14, 46, 48, 'r').ellipse(18, 2, 40, 40, 'r');
  p.ellipse(22, 8, 20, 14, 'j').ellipse(44, 22, 18, 12, 'j').ellipse(12, 28, 18, 14, 'j');
  p.ellipse(32, 40, 16, 10, 'j');
});

/**
 * House 2's bedroom window (48×64): open purple curtains, a warm lamp, and a made bed with its
 * pillow behind the glass.
 */
const BEDROOM_WINDOW = piece(48, 64, (p) => {
  p.rect(0, 0, 48, 56, 'u').box(0, 0, 48, 56, '2');
  p.rect(4, 4, 40, 48, 'v').rect(4, 30, 40, 22, 'f');
  // The bed: headboard, pillow and blanket.
  p.rect(10, 30, 4, 22, 'm').rect(14, 36, 12, 7, 'u').hline(14, 42, 12, '9');
  p.rect(14, 43, 26, 9, 'h').hline(14, 43, 26, 'u');
  // The lamp.
  p.rect(30, 22, 8, 6, 'u').rect(33, 28, 2, 8, '2');
  // The curtains, tied back, and the rail.
  p.rect(4, 4, 8, 48, 'i').rect(36, 4, 8, 48, 'i').rect(4, 4, 40, 6, 'i');
  p.vline(7, 10, 42, '2').vline(40, 10, 42, '2').rect(4, 30, 8, 3, 'f').rect(36, 30, 8, 3, 'f');
  // The sill, with a ledge a cat could use.
  p.rect(0, 56, 48, 8, '9').hline(0, 56, 48, 'u').hline(0, 63, 48, '2');
});

/** A roll-up shutter (96×48): grey slats with a handle, closed for the day. */
const SHUTTER = piece(96, 48, (p) => {
  p.rect(0, 0, 96, 48, '7').box(0, 0, 96, 48, '2');
  for (let y = 4; y < 44; y += 4)
    p.hline(2, y, 92, '8')
      .hline(2, y + 1, 92, '9')
      .hline(2, y + 3, 92, '2');
  p.rect(42, 38, 12, 4, '2').rect(44, 39, 8, 2, 'f');
  p.rect(0, 0, 96, 3, '2').rect(0, 3, 96, 1, '8');
});

/** The chimney of the house (16×48), with a cap. */
const CHIMNEY = piece(16, 48, (p) => {
  p.rect(2, 8, 12, 40, 'l').rect(2, 8, 3, 40, 'm').rect(11, 8, 3, 40, 'k');
  for (let y = 11; y < 48; y += 4) p.hline(2, y, 12, 'k');
  p.rect(0, 2, 16, 6, 'm').hline(0, 2, 16, 'n').hline(0, 7, 16, '2').rect(4, 0, 8, 2, 'k');
});

/** The library door (32×48): a stone arch round a pair of dark wooden doors with brass handles. */
const LIBRARY_DOOR = piece(32, 48, (p) => {
  p.rect(0, 0, 32, 48, 'p').box(0, 0, 32, 48, 'o').hline(1, 1, 30, 'q').vline(1, 1, 46, 'q');
  p.ellipse(4, 4, 24, 20, 'k').rect(4, 14, 24, 34, 'k');
  p.rect(5, 9, 22, 39, 'm').rect(5, 9, 22, 2, 'n').vline(15, 9, 39, '2').vline(16, 9, 39, '2');
  for (const x of [8, 19]) p.rect(x, 18, 6, 10, 'l').box(x, 18, 6, 10, '2');
  for (const x of [8, 19]) p.rect(x, 32, 6, 12, 'l').box(x, 32, 6, 12, '2');
  p.rect(12, 30, 2, 4, 'f').rect(18, 30, 2, 4, 'f');
  p.rect(0, 44, 32, 4, 'o').hline(0, 44, 32, 'q');
});

/** The library sign (48×16): a teal board with an open book. */
const LIBRARY_SIGN = piece(48, 16, (p) => {
  p.rect(0, 2, 48, 14, 'g').box(0, 2, 48, 14, '2').hline(1, 3, 46, 'u');
  p.rect(2, 0, 2, 3, 'm').rect(44, 0, 2, 3, 'm');
  p.rect(14, 6, 9, 7, 'u').rect(25, 6, 9, 7, 'u').vline(24, 6, 7, '2');
  for (const y of [8, 10]) p.hline(15, y, 7, '8').hline(26, y, 7, '8');
  p.hline(14, 13, 20, '9');
});

/** The toy shop window (64×48): a striped awning over a lit showcase with a bear, blocks and a ball. */
const TOY_WINDOW = piece(64, 48, (p) => {
  for (let i = 0; i < 8; i++) p.rect(i * 8, 0, 8, 9, i % 2 === 0 ? 'f' : 'g');
  p.rect(0, 0, 64, 2, '2').rect(0, 9, 64, 2, '2');
  for (let i = 0; i < 8; i++)
    p.rect(i * 8 + 1, 11, 6, 2, i % 2 === 0 ? 'f' : 'g').rect(
      i * 8 + 2,
      13,
      4,
      1,
      i % 2 === 0 ? 'f' : 'g',
    );
  // The showcase: a warm room behind glass, a shelf, and the toys.
  p.rect(2, 15, 60, 31, 'v')
    .rect(2, 15, 60, 3, 'u')
    .rect(2, 32, 60, 14, 'f')
    .box(1, 14, 62, 33, 'm');
  p.rect(2, 36, 60, 3, 'm').hline(2, 36, 60, 'n');
  // A teddy bear.
  p.ellipse(8, 26, 14, 11, '4')
    .ellipse(9, 20, 12, 10, '4')
    .rect(9, 19, 3, 3, '3')
    .rect(18, 19, 3, 3, '3');
  p.rect(12, 24, 6, 3, '6').px(13, 22, '0').px(17, 22, '0').rect(14, 25, 2, 1, '0');
  // A tower of blocks and a ball.
  p.rect(28, 28, 8, 8, 'e').rect(30, 20, 8, 8, 'h');
  p.rect(36, 28, 8, 8, 'j').rect(31, 18, 6, 2, 'f').box(28, 28, 8, 8, '2').box(30, 20, 8, 8, '2');
  p.ellipse(48, 26, 10, 10, 'i').ellipse(50, 28, 3, 3, 'u');
  p.rect(2, 39, 60, 7, 'm').hline(2, 39, 60, 'n').rect(0, 44, 64, 4, 'k').hline(0, 44, 64, 'm');
});

/** House 3's living-room window (48×64): teal curtains, a warm lamp and a sofa behind the glass. */
const LIVING_WINDOW = piece(48, 64, (p) => {
  p.rect(0, 0, 48, 56, 'u').box(0, 0, 48, 56, '2');
  p.rect(4, 4, 40, 48, 'v').rect(4, 30, 40, 22, 'f');
  // The sofa and its cushions, a picture on the wall.
  p.rect(8, 34, 32, 14, 'h').rect(6, 30, 6, 18, 'h').rect(36, 30, 6, 18, 'h').hline(8, 34, 32, 'u');
  p.rect(14, 36, 8, 6, 'i').rect(26, 36, 8, 6, 'g').rect(12, 48, 3, 4, '2').rect(33, 48, 3, 4, '2');
  p.rect(14, 12, 12, 9, 'm').rect(15, 13, 10, 7, 'j').rect(17, 15, 6, 3, 'e');
  // The standard lamp.
  p.rect(33, 12, 8, 6, 'u').rect(36, 18, 2, 14, '2');
  // Curtains and rail.
  p.rect(4, 4, 7, 48, 'g')
    .rect(37, 4, 7, 48, 'g')
    .rect(4, 4, 40, 5, 'g')
    .vline(7, 9, 43, '2')
    .vline(40, 9, 43, '2');
  p.rect(0, 56, 48, 8, '9').hline(0, 56, 48, 'u').hline(0, 63, 48, '2');
});

/** The car park sign (32×32): a blue square with a white P. */
const CARPARK_SIGN = piece(32, 32, (p) => {
  p.rect(0, 0, 32, 32, 'h').box(0, 0, 32, 32, 'u').box(1, 1, 30, 30, '2');
  p.rect(10, 6, 4, 20, 'u')
    .rect(10, 6, 12, 4, 'u')
    .rect(10, 14, 12, 4, 'u')
    .rect(20, 6, 4, 12, 'u');
  p.rect(14, 10, 6, 4, 'h');
});

/** The car park entrance (64×48): a striped barrier over a dark ramp that climbs to the right. */
const CARPARK_ENTRANCE = piece(64, 48, (p) => {
  p.rect(0, 0, 64, 48, '1').box(0, 0, 64, 48, 'q');
  for (let i = 0; i < 16; i++) p.rect(i * 4, 0, 2, 8, 'f').rect(i * 4 + 2, 0, 2, 8, '1');
  p.hline(0, 8, 64, '9');
  // The ramp: a wedge of concrete, higher on the right, with a light edge and lane marks.
  for (let x = 1; x < 63; x++) {
    const top = 44 - Math.floor((x * 22) / 62);
    p.rect(x, top, 1, 47 - top, '7')
      .px(x, top, '9')
      .px(x, top + 1, '8');
  }
  for (const x of [10, 26, 42]) p.rect(x, 43 - Math.floor((x * 22) / 62), 6, 1, 'f');
});

/** Two dark bays of the car park (48×32): pillars and a red car in the shadow. */
const CARPARK_BAYS = piece(48, 32, (p) => {
  p.rect(0, 0, 48, 32, '1').box(0, 0, 48, 32, 'q');
  for (const x of [0, 22, 44]) p.rect(x, 0, 4, 32, '7').vline(x, 0, 32, '9');
  p.rect(6, 18, 14, 10, 'e')
    .rect(8, 14, 9, 5, 'e')
    .rect(10, 15, 5, 3, '9')
    .rect(7, 27, 3, 3, '0')
    .rect(16, 27, 3, 3, '0');
  p.rect(28, 20, 14, 8, 'h')
    .rect(30, 17, 9, 4, 'h')
    .rect(32, 18, 5, 2, '9')
    .rect(29, 27, 3, 3, '0')
    .rect(38, 27, 3, 3, '0');
});

/** The building site fence (96×48): a hazard-striped board under chain-link on posts. */
const SITE_FENCE = piece(96, 48, (p) => {
  for (let x = 0; x < 96; x += 16) p.rect(x, 0, 3, 48, '7').vline(x, 0, 48, '9');
  p.rect(0, 0, 96, 3, '9').hline(0, 3, 96, '7');
  // Chain-link: crossing diagonals, with the wall showing through.
  for (let y = 4; y < 32; y += 4) {
    for (let x = 3; x < 96; x += 4) {
      p.px(x + ((y / 4) % 2 === 0 ? 0 : 2), y, '8').px(x + ((y / 4) % 2 === 0 ? 1 : 3), y + 1, '8');
    }
  }
  p.rect(0, 32, 96, 16, 'f');
  for (let x = -16; x < 96; x += 12) {
    for (let y = 0; y < 16; y++) p.rect(x + y, 32 + y, 6, 1, '2');
  }
  p.hline(0, 32, 96, '2').hline(0, 47, 96, '2');
  for (let x = 0; x < 96; x += 16) p.rect(x, 32, 3, 16, '7').vline(x, 32, 16, '9');
});

/** The crane (80×128): a lattice mast on the right and a jib reaching left over the site. */
const CRANE = piece(80, 128, (p) => {
  p.rect(58, 0, 14, 128, 'f');
  for (let y = 0; y < 128; y += 12)
    p.rect(58, y, 14, 2, '2').rect(60 + (y % 24 === 0 ? 0 : 8), y + 2, 2, 10, '2');
  p.vline(58, 0, 128, '3').vline(71, 0, 128, '3');
  // The jib, its counter-jib and the weight, and the cable with its hook.
  p.rect(2, 10, 76, 6, 'f').hline(2, 10, 76, 'v').hline(2, 15, 76, '3').rect(64, 4, 6, 6, '2');
  for (let x = 4; x < 56; x += 8) p.rect(x, 16, 3, 3, '2').px(x + 3, 17, '2');
  p.rect(70, 10, 8, 10, '7').box(70, 10, 8, 10, '2');
  p.vline(12, 16, 62, '9').rect(9, 78, 7, 4, '2').px(12, 82, 'f').px(11, 83, 'f').px(13, 83, 'f');
});

/** The vet door (32×48): a glass door with a teal frame, a lit waiting room and a paw sticker. */
const VET_DOOR = piece(32, 48, (p) => {
  p.rect(0, 0, 32, 48, 'g').box(0, 0, 32, 48, '2').hline(1, 1, 30, 'j');
  p.rect(4, 4, 24, 42, 'v')
    .rect(4, 28, 24, 18, 'f')
    .rect(15, 4, 2, 42, 'g')
    .rect(4, 22, 24, 2, 'g');
  p.rect(5, 6, 8, 14, 'u').rect(19, 6, 8, 14, 'u');
  p.rect(10, 31, 4, 3, '2').px(8, 30, '2').px(10, 29, '2').px(13, 29, '2').px(15, 30, '2');
  p.rect(12, 38, 8, 2, 'e').rect(0, 44, 32, 4, '2').hline(0, 44, 32, 'g');
});

/** The vet clinic sign (32×32): a white disc with a teal cross on a dark board. */
const VET_SIGN = piece(32, 32, (p) => {
  p.rect(0, 0, 32, 32, 'o').box(0, 0, 32, 32, 'q');
  p.ellipse(2, 2, 28, 28, 'u').rect(13, 6, 6, 20, 'g').rect(6, 13, 20, 6, 'g');
  p.rect(13, 6, 2, 2, 'j').rect(6, 13, 2, 2, 'j');
});

function buildWorld(layer: number[]): void {
  const put = (ids: readonly (readonly number[])[], col: number, row: number): void => {
    place(layer, ids, col, row);
  };
  for (const b of BUILDINGS) {
    for (let col = b.from; col < b.to; col++) {
      for (let row = b.top; row < SIDEWALK_ROW; row++) {
        const bottom = row === SIDEWALK_ROW - 1;
        let id: number;
        if (row === b.top) id = parapet(b.style);
        else if (col === b.from) id = edge(b.style, 'left', bottom);
        else if (col === b.to - 1) id = edge(b.style, 'right', bottom);
        else if (bottom) id = plinth(b.style);
        else id = wall(b.style, (col + row) % 2 === 1);
        layer[row * STREET_COLS + col] = id;
      }
    }
  }
  // Apartment building: two tiers of windows, the lobby door with its awning.
  for (const col of [2, 6, 10, 14]) {
    put(WINDOW, col, 4);
    put(WINDOW, col, 7);
  }
  put(LOBBY_DOOR, 8, 10);
  put(LOBBY_AWNING, 7, 9);
  // House: two windows, the kitchen window, a door, the chimney.
  for (const [col, row] of [
    [23, 6],
    [31, 6],
    [31, 9],
  ] as const) {
    put(WINDOW, col, row);
  }
  put(KITCHEN_WINDOW, 25, 8);
  put(CAT_FLAP_DOOR, 33, 10);
  put(CHIMNEY, 36, 2);
  // Long block: windows, the shutter and a door.
  for (const col of [41, 53]) put(WINDOW, col, 3);
  for (const col of [41, 47, 53]) put(WINDOW, col, 6);
  put(WINDOW, 41, 9);
  put(SHUTTER, 44, 10);
  put(HOUSE_DOOR, 54, 10);
  // The courtyard: tree crowns over the garden wall (the wall's cap row stays), then the gate.
  put(TREE, 63, 4);
  put(TREE, 74, 4);
  put(COURTYARD_GATE, 68, 8);
  // Brick block.
  for (const [col, row] of [
    [84, 6],
    [89, 6],
    [84, 9],
    [89, 9],
  ] as const) {
    put(WINDOW, col, row);
  }
  // House 2: the bedroom window, windows, a door, the chimney.
  for (const [col, row] of [
    [96, 6],
    [104, 6],
    [110, 6],
    [104, 9],
  ] as const) {
    put(WINDOW, col, row);
  }
  put(BEDROOM_WINDOW, 99, 8);
  put(HOUSE_DOOR, 108, 10);
  put(CHIMNEY, 111, 1);
  // The last building of the old street.
  put(WINDOW, 117, 5);
  put(WINDOW, 117, 8);
  // The library: the door with its sign, and tall windows.
  put(LIBRARY_DOOR, 125, 10);
  put(LIBRARY_SIGN, 124, 9);
  for (const [col, row] of [
    [123, 5],
    [128, 5],
    [134, 5],
    [134, 8],
  ] as const) {
    put(WINDOW, col, row);
  }
  // The toy shop: the showcase, and two windows above.
  put(TOY_WINDOW, 143, 10);
  put(WINDOW, 141, 7);
  put(WINDOW, 150, 7);
  // House 3: the living-room window, windows, a door.
  put(LIVING_WINDOW, 157, 8);
  put(WINDOW, 161, 6);
  put(WINDOW, 161, 9);
  put(HOUSE_DOOR, 164, 10);
  // The car park: the sign, the entrance and two bays.
  put(CARPARK_SIGN, 171, 9);
  put(CARPARK_ENTRANCE, 175, 10);
  put(CARPARK_BAYS, 179, 9);
  // The building site: the crane over the fence.
  put(CRANE, 186, 2);
  put(SITE_FENCE, 184, 10);
  // The vet clinic: its sign, its door and windows.
  put(VET_SIGN, 207, 8);
  put(VET_DOOR, 207, 10);
  for (const [col, row] of [
    [202, 6],
    [205, 6],
    [202, 9],
  ] as const) {
    put(WINDOW, col, row);
  }
}

// ---------------------------------------------------------------------------------------------
// Pavement

/** A pavement slab (16×16): joints on the right and the bottom, shifted every other row. */
function slab(row: number, shaded: boolean): number {
  return one(16, 16, (p) => {
    p.rect(0, 0, 16, 16, 'q')
      .hline(0, 15, 16, 'p')
      .vline(row % 2 === 0 ? 15 : 7, 0, 16, 'p');
    if (shaded) p.rect(0, 0, 16, 2, 'o').rect(0, 2, 16, 2, 'p');
  });
}

/** The kerb (16×16): a lip, the face, and a strip of road. */
const KERB = one(16, 16, (p) => {
  p.rect(0, 0, 16, 2, 'r').rect(0, 2, 16, 6, 'p').hline(0, 7, 16, 'o').rect(0, 8, 16, 8, 'o');
  p.hline(0, 2, 16, 'q');
});

/** A drain in the kerb: a dark grate. */
const DRAIN = one(16, 16, (p) => {
  p.rect(0, 0, 16, 2, 'r').rect(0, 2, 16, 6, 'p').hline(0, 7, 16, 'o').rect(0, 8, 16, 8, 'o');
  p.hline(0, 2, 16, 'q').rect(3, 3, 10, 4, '1');
  for (const x of [5, 8, 11]) p.vline(x, 3, 4, 'p');
});

/** The manhole cover (32×16), lying on the pavement: a ring, a grid and a dark rim. */
const MANHOLE = piece(32, 16, (p) => {
  p.ellipse(0, 0, 32, 16, '1').ellipse(2, 1, 28, 14, '7').ellipse(4, 3, 24, 10, '8');
  for (const y of [5, 8, 11]) p.hline(7, y, 18, '7');
  for (const x of [11, 16, 21]) p.vline(x, 4, 8, '7');
  p.hline(8, 4, 8, '9').hline(6, 6, 3, '9');
});

const DRAIN_COLS: ReadonlySet<number> = new Set([5, 40, 76, 106, 134, 165, 197]);

function buildPavement(layer: number[]): void {
  for (let col = 0; col < STREET_COLS; col++) {
    for (let row = SIDEWALK_ROW; row < STREET_ROWS - 1; row++) {
      layer[row * STREET_COLS + col] = slab(row, row === SIDEWALK_ROW);
    }
    layer[(STREET_ROWS - 1) * STREET_COLS + col] = DRAIN_COLS.has(col) ? DRAIN : KERB;
  }
}

// ---------------------------------------------------------------------------------------------
// Sky and skyline (painted whole, then cut)

/** A cheap deterministic generator for the stars: integers only. */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state >>> 16;
  };
}

function cloud(p: Painter, x: number, y: number, w: number): void {
  p.ellipse(x, y + 4, w, 8, 'u')
    .ellipse(x + 6, y, w - 14, 10, 'u')
    .ellipse(x + w - 22, y + 2, 18, 9, 'u');
}

const SKY_DAY = paintFrame(STREET_WIDTH, STREET_ROWS * TILE_SIZE, (p) => {
  p.rect(0, 0, STREET_WIDTH, 112, 's').rect(0, 112, STREET_WIDTH, 16, 's');
  // The haze takes over towards the horizon in three bands, so the change is not a hard line.
  p.rect(0, 120, STREET_WIDTH, 8, 't');
  for (let x = 0; x < STREET_WIDTH; x += 32) p.rect(x, 112, 16, 8, 't');
  p.rect(0, 128, STREET_WIDTH, STREET_ROWS * TILE_SIZE - 128, 't');
  cloud(p, 40, 28, 56);
  cloud(p, 250, 54, 44);
  cloud(p, 470, 20, 62);
  cloud(p, 690, 62, 50);
  cloud(p, 860, 30, 48);
  cloud(p, 1010, 46, 58);
  cloud(p, 1210, 18, 46);
  cloud(p, 1400, 60, 52);
  cloud(p, 1600, 26, 60);
  cloud(p, 1810, 52, 44);
});

const SKY_NIGHT = paintFrame(STREET_WIDTH, STREET_ROWS * TILE_SIZE, (p) => {
  p.rect(0, 0, STREET_WIDTH, 112, 'o').rect(0, 112, STREET_WIDTH, 160, 'p');
  for (let x = 0; x < STREET_WIDTH; x += 32) p.rect(x, 104, 16, 8, 'p');
  const next = lcg(7);
  // The sky scrolls at a quarter of the speed, so only its first 1200 px are ever on screen.
  for (let i = 0; i < 90; i++) {
    const x = next() % 1280;
    const y = next() % 100;
    p.rect(x, y, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1, 'u');
  }
  // The moon: a lamp-yellow disc with a bite out of it.
  p.ellipse(900, 24, 28, 28, 'v').ellipse(910, 20, 24, 24, 'o');
});

/** Far blocks of the day: slate silhouettes with a darker side and pale windows. */
const SKYLINE_BLOCKS: readonly (readonly [x: number, w: number, top: number])[] = [
  [0, 56, 150],
  [56, 40, 128],
  [96, 72, 160],
  [168, 48, 118],
  [216, 64, 152],
  [280, 40, 136],
  [320, 80, 170],
  [400, 48, 124],
  [448, 64, 156],
  [512, 56, 112],
  [568, 72, 146],
  [640, 40, 164],
  [680, 64, 130],
  [744, 56, 158],
  [800, 72, 120],
  [872, 48, 148],
  [920, 40, 134],
];

const SKYLINE = paintFrame(STREET_WIDTH, STREET_ROWS * TILE_SIZE, (p) => {
  // The same row of blocks, again along the street.
  const blocks = [0, 960, 1920, 2880].flatMap((dx) =>
    SKYLINE_BLOCKS.map(([x, w, top]) => [x + dx, w, top] as const),
  );
  for (const [x, w, top] of blocks) {
    p.rect(x, top, w, STREET_ROWS * TILE_SIZE - top, 'r').rect(x + w - 6, top, 6, 272 - top, 'p');
    p.rect(x, top, w, 3, 'p');
    for (let wy = top + 10; wy < 190; wy += 14) {
      for (let wx = x + 6; wx < x + w - 12; wx += 12) p.rect(wx, wy, 4, 6, 't');
    }
  }
});

// ---------------------------------------------------------------------------------------------
// Foreground: the street-lamp poles

/** A pole (16×192) with a lamp head on top; the cat passes behind it. */
const POLE = piece(16, 192, (p) => {
  p.rect(6, 12, 4, 180, 'm').vline(6, 12, 180, 'n').vline(9, 12, 180, '2');
  p.rect(3, 0, 10, 4, '2').rect(2, 4, 12, 3, 'f').rect(3, 7, 10, 5, 'u').hline(2, 4, 12, 'v');
  p.rect(4, 176, 8, 8, 'm').hline(4, 176, 8, 'n').rect(2, 184, 12, 8, 'k').hline(2, 184, 12, 'm');
});

// ---------------------------------------------------------------------------------------------
// The rope of the laundry line (64×16): a rope between two hooks, a little lower in the middle.

const ROPE = piece(64, 16, (p) => {
  p.rect(0, 5, 3, 3, 'f').rect(61, 5, 3, 3, 'f');
  p.hline(3, 6, 10, '2')
    .hline(13, 7, 12, '2')
    .hline(25, 8, 16, '2')
    .hline(41, 7, 12, '2')
    .hline(53, 6, 8, '2');
});

// ---------------------------------------------------------------------------------------------
// Layers

const empty = (): number[] => Array.from({ length: STREET_COLS * STREET_ROWS }, () => NO_TILE);

/** Write the ids of a cut piece into a layer with its top-left tile at (col, row). */
function place(
  layer: number[],
  ids: readonly (readonly number[])[],
  col: number,
  row: number,
): void {
  ids.forEach((line, j) => {
    line.forEach((id, i) => {
      if (id === NO_TILE) return;
      const c = col + i;
      const r = row + j;
      if (c < 0 || c >= STREET_COLS || r < 0 || r >= STREET_ROWS) {
        throw new Error(`street piece outside the map at col ${String(c)}, row ${String(r)}`);
      }
      layer[r * STREET_COLS + c] = id;
    });
  });
}

/** Tile column of the laundry rope and the manhole, the pole columns. */
const ROPE_COL = 18;
const ROPE_ROW = 6;
const MANHOLE_COL = 45;
const MANHOLE_ROW = 15;
export const POLE_COLS = [15, 57, 86, 114, 138, 153, 168, 193] as const;
/** The pole of the street lamp place (night), and the bulb: where its cone of light starts. */
export const LAMP_POLE_COL = 193;
const POLE_ROW = 4;
/** Distance from the top of a pole to its bulb (the lamp head is 12 px tall), in px. */
const BULB_DROP = 9;

function sliced(frame: Frame): number[] {
  const out: number[] = [];
  for (const row of bank.slice(frame)) out.push(...row);
  return out;
}

function buildWorldLayer(): number[] {
  const layer = empty();
  buildWorld(layer);
  buildPavement(layer);
  place(layer, ROPE, ROPE_COL, ROPE_ROW);
  place(layer, MANHOLE, MANHOLE_COL, MANHOLE_ROW);
  return layer;
}

function buildForeground(): number[] {
  const layer = empty();
  for (const col of POLE_COLS) place(layer, POLE, col, POLE_ROW);
  return layer;
}

export const streetTiles: TileSet = { id: 'street', tiles: bank.tiles };

export const streetMap: TileMap = {
  id: 'street',
  tileset: 'street',
  width: STREET_COLS,
  height: STREET_ROWS,
  layers: [
    sliced(SKY_DAY),
    sliced(SKY_NIGHT),
    sliced(SKYLINE),
    buildWorldLayer(),
    buildForeground(),
  ],
};

// ---------------------------------------------------------------------------------------------
// Where things stand

/** A place of the street as the art draws it: what it is and where its marker floats. */
export interface StreetFront {
  /** Id of the place (`core/street/places.ts`); the art knows it only as a string. */
  readonly place: string;
  readonly kind: 'door' | 'window' | 'manhole' | 'ramp' | 'fence' | 'lamp' | 'box';
  /** Centre of the door, window or lid, in street pixels. */
  readonly x: number;
  /** Bottom of the marker sprite: where it floats, above the place. */
  readonly markerY: number;
}

export const STREET_FRONTS: readonly StreetFront[] = [
  { place: 'lobby-door', kind: 'door', x: 144, markerY: 138 },
  { place: 'kitchen-window', kind: 'window', x: 416, markerY: 122 },
  { place: 'manhole', kind: 'manhole', x: 736, markerY: 204 },
  { place: 'courtyard-gate', kind: 'door', x: 1120, markerY: 126 },
  { place: 'bedroom-window', kind: 'window', x: 1608, markerY: 126 },
  { place: 'hallway-cat-flap', kind: 'door', x: 544, markerY: 156 },
  { place: 'alley-box', kind: 'box', x: 320, markerY: 186 },
  { place: 'library-door', kind: 'door', x: 2016, markerY: 138 },
  { place: 'toy-shop-window', kind: 'window', x: 2320, markerY: 140 },
  { place: 'living-room-window', kind: 'window', x: 2536, markerY: 126 },
  { place: 'car-park-ramp', kind: 'ramp', x: 2832, markerY: 150 },
  { place: 'building-site-fence', kind: 'fence', x: 2992, markerY: 160 },
  { place: 'street-lamp', kind: 'lamp', x: 3096, markerY: 150 },
  { place: 'vet-clinic-door', kind: 'door', x: 3328, markerY: 138 },
];

/** The windows that light up and go dark: the top-left corner of each 32×32 window, in pixels. */
export const STREET_WINDOWS: readonly { readonly x: number; readonly y: number }[] = [
  [2, 4],
  [6, 4],
  [10, 4],
  [14, 4],
  [23, 6],
  [31, 6],
  [41, 3],
  [53, 3],
  [84, 6],
  [89, 9],
  [96, 6],
  [110, 6],
  [123, 5],
  [128, 5],
  [134, 5],
  [141, 7],
  [150, 7],
  [161, 6],
  [161, 9],
  [202, 6],
  [205, 6],
  [202, 9],
].map(([col, row]) => ({ x: (col ?? 0) * TILE_SIZE, y: (row ?? 0) * TILE_SIZE }));

/**
 * The bulbs of the street lamps, where the cones of light of the night start: the middle of each
 * pole's lamp head, in street pixels.
 */
export const STREET_LAMPS: readonly { readonly x: number; readonly y: number }[] = POLE_COLS.map(
  (col) => ({ x: col * TILE_SIZE + 8, y: POLE_ROW * TILE_SIZE + BULB_DROP }),
);

/** Where the laundry rig stands: the rope's left end. */
export const LAUNDRY_ORIGIN = {
  x: ROPE_COL * TILE_SIZE,
  y: ROPE_ROW * TILE_SIZE,
} as const;

/** Furniture and ambient actors: `x` is the anchor (middle of the bottom row), `y` the feet line. */
export interface StreetProp {
  readonly sheet: 'bench' | 'bins' | 'den-box-street';
  readonly x: number;
  readonly y: number;
}

export const STREET_PROPS: readonly StreetProp[] = [
  { sheet: 'bench', x: 64, y: 222 },
  { sheet: 'bins', x: 232, y: 222 },
  // The den: the cat's box in the alley with the laundry line (P5.S2).
  { sheet: 'den-box-street', x: 320, y: 224 },
  { sheet: 'bins', x: 598, y: 222 },
  { sheet: 'bench', x: 648, y: 222 },
  { sheet: 'bench', x: 890, y: 222 },
  { sheet: 'bench', x: 1016, y: 222 },
  { sheet: 'bins', x: 1296, y: 222 },
  { sheet: 'bench', x: 1480, y: 222 },
  { sheet: 'bins', x: 1680, y: 222 },
  { sheet: 'bench', x: 1870, y: 222 },
  { sheet: 'bench', x: 2120, y: 222 },
  { sheet: 'bins', x: 2400, y: 222 },
  { sheet: 'bench', x: 2640, y: 222 },
  { sheet: 'bins', x: 2760, y: 222 },
  { sheet: 'bench', x: 3040, y: 222 },
  { sheet: 'bins', x: 3200, y: 222 },
];
