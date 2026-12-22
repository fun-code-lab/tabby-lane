// The den (P5.S2, FR-23, FR-29): the alley behind the street, one screen (480×270), one 16×16
// tileset and a tilemap `den` of one layer. The cardboard box, the items and the cat are sprites
// (`../sprites/den.ts`) placed by the table at the end of this file.
//
// The alley is a plain brick wall with a plinth, two windows and a paved floor, all deep blue and
// slate (docs/art-style.md: backgrounds have no outline and keep to the dark near colours, so the
// cat and the cardboard stand out). The left half of the screen holds the den; the den screen's
// card covers the right half.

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

export const DEN_WIDTH = 480;
export const DEN_HEIGHT = 270;
export const DEN_COLS = DEN_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the screen. */
export const DEN_ROWS = Math.ceil(DEN_HEIGHT / TILE_SIZE);

export const DEN_MAP_ID = 'den';
export const LAYER_BACK = 0;

/** Where the pavement starts: the foot of the alley wall. */
export const DEN_PAVEMENT_Y = 208;

/** The wall: brick courses of 4 px, the joints of every other course shifted. */
function paintWall(p: Painter): void {
  p.rect(0, 0, DEN_WIDTH, DEN_PAVEMENT_Y, 'r');
  for (let course = 0; course < DEN_PAVEMENT_Y / 4; course++) {
    p.hline(0, course * 4 + 3, DEN_WIDTH, 'o');
    for (let x = course % 2 === 0 ? 3 : 11; x < DEN_WIDTH; x += 16) p.vline(x, course * 4, 3, 'o');
  }
  // A band of darker stone along the top, and the plinth at the foot.
  p.rect(0, 0, DEN_WIDTH, 12, 'o').hline(0, 11, DEN_WIDTH, 'p');
  p.rect(0, DEN_PAVEMENT_Y - 16, DEN_WIDTH, 16, 'o').hline(0, DEN_PAVEMENT_Y - 16, DEN_WIDTH, 'p');
  // A few stained bricks, so the wall is not one flat pattern.
  for (const [x, y, w] of [
    [44, 150, 14],
    [150, 96, 10],
    [262, 130, 12],
    [330, 170, 14],
    [410, 110, 10],
    [96, 40, 12],
  ] as const) {
    p.rect(x, y, w, 3, 'p');
  }
}

/** Two windows, one dark and high, one with the light on; windows are 32×32 as in the street. */
function paintWindows(p: Painter): void {
  p.stamp(windowPiece(false), 16, 36);
  p.stamp(windowPiece(true), 308, 52);
  p.stamp(windowPiece(false), 400, 52);
}

/** The pavement: slabs of 32×16 with joints, a kerb line along the wall and a shadow strip. */
function paintPavement(p: Painter): void {
  p.rect(0, DEN_PAVEMENT_Y, DEN_WIDTH, DEN_ROWS * TILE_SIZE - DEN_PAVEMENT_Y, 'q');
  p.hline(0, DEN_PAVEMENT_Y, DEN_WIDTH, 'r').hline(0, DEN_PAVEMENT_Y + 1, DEN_WIDTH, 'p');
  for (let row = 0; row < 4; row++) {
    const y = DEN_PAVEMENT_Y + 4 + row * 16;
    p.hline(0, y + 15, DEN_WIDTH, 'p');
    for (let x = row % 2 === 0 ? 31 : 15; x < DEN_WIDTH; x += 32) p.vline(x, y, 16, 'p');
  }
  // The shadow the box casts on the pavement.
  p.ellipse(0, DEN_PAVEMENT_Y + 12, 256, 22, 'p');
}

function backFrame(): Frame {
  return paintFrame(DEN_WIDTH, DEN_ROWS * TILE_SIZE, (p) => {
    paintWall(p);
    paintWindows(p);
    paintPavement(p);
  });
}

// ---------------------------------------------------------------------------------------------
// Tiles

const tiles: Frame[] = [];
const ids = new Map<string, number>();

/** The ids of a painted layer, row by row; identical tiles are shared, empty ones are `NO_TILE`. */
function slice(layer: Frame): number[] {
  const out: number[] = [];
  for (let row = 0; row < DEN_ROWS; row++) {
    for (let col = 0; col < DEN_COLS; col++) {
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

export const denTiles: TileSet = { id: 'den', tiles };

export const denMap: TileMap = {
  id: DEN_MAP_ID,
  tileset: 'den',
  width: DEN_COLS,
  height: DEN_ROWS,
  layers: [slice(backFrame())],
};

// ---------------------------------------------------------------------------------------------
// Where things stand

/** The box: its bottom-left corner on the pavement. */
export const DEN_BOX_AT = { x: 8, y: 224 } as const;
/** The items stand on this line inside the box (the front lip hides the lowest pixels). */
export const DEN_FLOOR_Y = 214;
/** Where the cat curls up: on the blanket, in the middle of the box. */
export const DEN_CAT_AT = { x: 112, y: 208 } as const;

/** Where an item of the den is drawn: the anchor of its sprite, and whether it is in the box. */
export interface DenSpot {
  readonly x: number;
  readonly y: number;
  readonly inside: boolean;
}

/**
 * One spot per item, by the item's id (`core/den/catalogue.ts` keeps the ids and the slots; a
 * test in `tests` checks that every item has its spot). The fixed slots of FR-23: floor left,
 * centre and right, wall left and right, the corner, the front of the box and the ground.
 */
export const DEN_SPOTS: Readonly<Record<string, DenSpot>> = {
  blanket: { x: 112, y: DEN_FLOOR_Y, inside: true },
  bowl: { x: 64, y: 242, inside: false },
  'scratching-post': { x: 176, y: DEN_FLOOR_Y, inside: true },
  lamp: { x: 30, y: DEN_FLOOR_Y, inside: true },
  plant: { x: 62, y: DEN_FLOOR_Y, inside: true },
  cushion: { x: 196, y: 248, inside: false },
  poster: { x: 62, y: 148, inside: true },
  'toy-mouse': { x: 208, y: 136, inside: true },
};
