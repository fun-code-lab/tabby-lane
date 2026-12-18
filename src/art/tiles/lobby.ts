// The building lobby background (P1.S6, FR-10, FR-29): a warm interior two screens wide
// (960×270), made of one 16×16 tileset and one tilemap of three layers, plus the table of where
// the props stand. Pieces (windows, door, wainscot, columns…) are painted on a character grid with
// `Painter`, cut into tiles and de-duplicated, so the tileset stays small and the map is plain ids.
//
// Layers, back to front (docs/art-style.md: backgrounds have no outline, only darker neighbours):
//   back        ceiling, cornice, wallpaper and the tall windows (far sky colours allowed: the cat
//               never stands in front of them). It scrolls slower than the world (parallax).
//   middle      wainscot, front door, noticeboard, pictures, floor and the doormat: the world.
//   foreground  two columns and a potted plant the cat passes behind.
// Props (desk, lift, hiding spots…) are sprite sheets in `../sprites/props.ts`; `LOBBY_PROPS`
// says where each one stands.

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

/** Lobby size in pixels (two screens of 480 × 270) and in tiles. */
export const LOBBY_WIDTH = 960;
export const LOBBY_HEIGHT = 270;
export const LOBBY_COLS = LOBBY_WIDTH / TILE_SIZE;
/** 17 rows of 16 px = 272 ≥ 270: the last two pixel rows are cropped by the 270 px screen. */
export const LOBBY_ROWS = Math.ceil(LOBBY_HEIGHT / TILE_SIZE);

/** First tile row of the floor and its top edge in pixels. */
export const FLOOR_ROW = 13;
export const FLOOR_TOP = FLOOR_ROW * TILE_SIZE;
/** Where characters walk: the feet line of the cat and of the humans. */
export const WALK_Y = 244;

/** Layer indices of `lobbyMap`. */
export const LAYER_BACK = 0;
export const LAYER_MIDDLE = 1;
export const LAYER_FOREGROUND = 2;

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

// ---------------------------------------------------------------------------------------------
// Pieces

/** Wallpaper with a vertical stripe; the variant adds a small diamond between the stripes. */
function wallpaper(diamond: boolean): number {
  return (
    piece(16, 16, (p) => {
      p.rect(0, 0, 16, 16, 'k').rect(7, 0, 2, 16, 'l');
      if (diamond) {
        p.rect(3, 6, 2, 4, 'l').rect(2, 7, 4, 2, 'l');
        p.rect(11, 6, 2, 4, 'l').rect(10, 7, 4, 2, 'l');
      }
    })[0]?.[0] ?? NO_TILE
  );
}

const WALL = [wallpaper(false), wallpaper(true)] as const;

const CEILING =
  piece(16, 16, (p) => {
    p.rect(0, 0, 16, 16, '2').hline(0, 13, 16, 'k');
  })[0]?.[0] ?? NO_TILE;

const CORNICE =
  piece(16, 16, (p) => {
    p.rect(0, 0, 16, 16, 'k');
    p.hline(0, 0, 16, 'm').hline(0, 1, 16, 'n').rect(0, 2, 16, 2, 'm').hline(0, 4, 16, 'l');
    p.hline(0, 5, 16, '2').hline(0, 6, 16, '2');
  })[0]?.[0] ?? NO_TILE;

/** A tall window on the dusk-day sky (32×64): sky above, haze below, a cross of wooden bars. */
const WINDOW = piece(32, 64, (p) => {
  p.rect(0, 0, 32, 64, 'm').box(0, 0, 32, 64, '2');
  p.hline(1, 1, 30, 'n').vline(1, 1, 62, 'n');
  p.rect(4, 4, 24, 52, 's').rect(4, 34, 24, 22, 't');
  // Clouds: flat bars, no single pixels.
  p.rect(7, 12, 8, 2, 'u').rect(9, 10, 5, 2, 'u').rect(18, 22, 7, 2, 'u');
  // Bars of the window and the sill.
  p.rect(15, 4, 2, 52, 'm').rect(4, 28, 24, 2, 'm');
  p.hline(4, 56, 24, '2').rect(2, 57, 28, 3, 'm').hline(2, 57, 28, 'n').rect(2, 60, 28, 2, '2');
});

/** The wainscot (32×48): a raised-panel dado under a rail, with a skirting board. */
const WAINSCOT = piece(32, 48, (p) => {
  p.rect(0, 0, 32, 48, 'l');
  // The rail, lit from the top left.
  p.hline(0, 0, 32, 'n').rect(0, 1, 32, 3, 'm').hline(0, 4, 32, '2');
  // One raised panel per 32 px.
  p.rect(3, 9, 26, 31, 'm').box(2, 8, 28, 33, 'k');
  p.hline(3, 9, 26, 'n').vline(3, 9, 31, 'n').hline(3, 39, 26, 'l').vline(28, 9, 31, 'l');
  // The skirting board.
  p.rect(0, 43, 32, 5, 'm').hline(0, 43, 32, 'n').hline(0, 47, 32, '2');
});

/** The front door (32×80): wood, a glass light at the top, two panels and a brass handle. */
const DOOR = piece(32, 80, (p) => {
  p.rect(0, 0, 32, 80, '2');
  p.rect(2, 2, 28, 78, 'm').hline(2, 2, 28, 'n').vline(2, 2, 78, 'n');
  // The glass light shows the day outside.
  p.rect(6, 6, 20, 28, 't').rect(6, 6, 20, 12, 's').box(5, 5, 22, 30, 'k');
  p.rect(15, 6, 2, 28, 'm').rect(6, 17, 20, 2, 'm');
  p.rect(8, 8, 5, 2, 'u').rect(8, 9, 2, 4, 'u');
  // Panels.
  for (const py of [40, 59]) {
    p.rect(7, py, 18, 15, 'l').box(6, py - 1, 20, 17, 'k');
    p.hline(7, py, 18, 'n').vline(7, py, 15, 'n');
  }
  // Brass handle and plate.
  p.rect(24, 40, 3, 8, '2').rect(24, 42, 5, 3, 'f').rect(24, 42, 5, 1, 'v');
});

/** The noticeboard (48×32): a cork board in a wooden frame with pinned papers. */
const NOTICEBOARD = piece(48, 32, (p) => {
  p.rect(0, 0, 48, 32, 'm').box(0, 0, 48, 32, '2').hline(1, 1, 46, 'n').vline(1, 1, 30, 'n');
  p.rect(3, 3, 42, 26, 'b').rect(3, 26, 42, 3, 'a');
  // Papers with lines of writing.
  p.rect(6, 6, 12, 16, 'u').rect(8, 9, 8, 1, '8').rect(8, 12, 8, 1, '8').rect(8, 15, 5, 1, '8');
  p.rect(21, 6, 10, 10, 'v').rect(23, 9, 6, 1, 'f').rect(23, 12, 6, 1, 'f');
  p.rect(33, 8, 10, 14, '9')
    .rect(35, 11, 6, 1, '8')
    .rect(35, 14, 6, 1, '8')
    .rect(35, 17, 4, 1, '8');
  // Red pins (2 px).
  p.rect(11, 5, 2, 2, 'e').rect(25, 5, 2, 2, 'e').rect(37, 7, 2, 2, 'e');
});

/** A framed picture (32×32): a hill under the sun, or a portrait. */
function picture(inner: 'hills' | 'portrait'): number[][] {
  // The content is painted on its own 24×24 canvas so that nothing spills over the frame.
  const content = paintFrame(24, 24, (p) => {
    if (inner === 'hills') {
      p.rect(0, 0, 24, 24, 'h').ellipse(11, 2, 6, 6, 'v');
      p.ellipse(-4, 12, 22, 20, 'j').ellipse(8, 15, 22, 20, 'g');
    } else {
      p.rect(0, 0, 24, 24, 'i').ellipse(6, 3, 12, 13, 'd').rect(3, 13, 18, 11, 'e');
      p.rect(9, 7, 2, 1, '2').rect(13, 7, 2, 1, '2');
    }
  });
  return piece(32, 32, (p) => {
    p.rect(0, 0, 32, 32, 'n').box(0, 0, 32, 32, '2').hline(1, 1, 30, 'f').vline(1, 1, 30, 'f');
    p.rect(3, 3, 26, 26, '2').stamp(content, 4, 4);
  });
}

const PICTURE_HILLS = picture('hills');
const PICTURE_PORTRAIT = picture('portrait');

/** Floor tiles: a checker of two warm tones with a dark joint; the top row is in the wall's shade. */
function floorFrame(base: string, light: string, shaded: boolean): Frame {
  return paintFrame(16, 16, (p) => {
    p.rect(0, 0, 16, 16, base).hline(0, 0, 16, light).vline(0, 0, 16, light);
    p.hline(0, 15, 16, 'k').vline(15, 0, 16, 'k');
    if (shaded) p.rect(0, 0, 16, 2, '2').rect(0, 2, 16, 2, 'k');
  });
}

/** The floor tile at a tile position: the two tones alternate like a chessboard. */
function floorAt(col: number, row: number): Frame {
  const dark = (col + row) % 2 === 0;
  return floorFrame(dark ? 'n' : 'm', dark ? 'm' : 'n', row === FLOOR_ROW);
}

/** The doormat (32×16). */
const DOORMAT_COL = 1;
const DOORMAT_ROW = 14;
const DOORMAT = piece(32, 16, (p) => {
  // On the floor: the pieces of the middle layer are opaque where they replace floor tiles.
  p.stamp(floorAt(DOORMAT_COL, DOORMAT_ROW)).stamp(floorAt(DOORMAT_COL + 1, DOORMAT_ROW), 16, 0);
  p.rect(1, 2, 30, 12, '2').box(1, 2, 30, 12, 'k');
  p.rect(3, 4, 26, 8, 'l').hline(4, 5, 24, 'f').hline(4, 10, 24, 'f');
  p.rect(8, 7, 16, 2, 'e');
});

/** A column (16×272): a 12 px shaft with a capital and a base, lit from the left. */
const COLUMN = piece(16, 272, (p) => {
  p.rect(2, 0, 12, 272, 'l').vline(2, 0, 272, 'n').vline(3, 0, 272, 'm').vline(12, 0, 272, 'k');
  p.vline(13, 0, 272, '2');
  p.vline(7, 18, 236, 'm').vline(8, 18, 236, 'm');
  // Capital.
  p.rect(0, 0, 16, 6, 'm').hline(0, 0, 16, 'n').hline(0, 5, 16, '2').rect(1, 6, 14, 3, 'n');
  p.hline(1, 8, 14, 'm').hline(1, 9, 14, '2');
  // Base.
  p.rect(1, 246, 14, 4, 'n').hline(1, 249, 14, 'm').rect(0, 250, 16, 22, 'm');
  p.hline(0, 250, 16, 'n').rect(0, 268, 16, 4, '2');
});

/** A potted plant (48×64): large leaves that overlap the floor and the wall behind. */
const FOREGROUND_PLANT = piece(48, 64, (p) => {
  // Pot, in front.
  p.rect(14, 44, 20, 20, 'e').rect(12, 42, 24, 4, 'e').hline(12, 42, 24, 'f');
  p.rect(28, 46, 6, 18, '3').hline(14, 62, 20, '2').rect(12, 46, 24, 1, '3');
  // Fronds: long leaves in two greens.
  p.ellipse(2, 8, 16, 38, 'j').ellipse(14, 0, 18, 44, 'j').ellipse(28, 10, 16, 36, 'g');
  p.ellipse(8, 20, 12, 26, 'g').ellipse(24, 4, 12, 36, 'j').ellipse(34, 24, 12, 22, 'j');
  p.vline(23, 6, 36, 'g').vline(12, 18, 24, 'j').vline(34, 18, 20, 'g');
  p.rect(14, 40, 20, 4, 'g');
});

// ---------------------------------------------------------------------------------------------
// Layers

const empty = (): number[] => Array.from({ length: LOBBY_COLS * LOBBY_ROWS }, () => NO_TILE);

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
      if (c < 0 || c >= LOBBY_COLS || r < 0 || r >= LOBBY_ROWS) {
        throw new Error(`lobby piece outside the map at col ${String(c)}, row ${String(r)}`);
      }
      layer[r * LOBBY_COLS + c] = id;
    });
  });
}

/** Tile columns of the windows (each 2 tiles wide) in the back layer. */
const WINDOW_COLS = [4, 12, 24, 36, 48, 55];

function buildBack(): number[] {
  const layer = empty();
  for (let col = 0; col < LOBBY_COLS; col++) {
    layer[col] = CEILING;
    layer[LOBBY_COLS + col] = CORNICE;
    for (let row = 2; row < FLOOR_ROW; row++) {
      layer[row * LOBBY_COLS + col] = WALL[col % 4 === 1 ? 1 : 0];
    }
  }
  for (const col of WINDOW_COLS) place(layer, WINDOW, col, 2);
  return layer;
}

/** Tile column of the front door, the doormat, the noticeboard, the pictures. */
const DOOR_COL = 1;

function buildMiddle(): number[] {
  const layer = empty();
  for (let col = 0; col < LOBBY_COLS; col += 2) place(layer, WAINSCOT, col, 10);
  place(layer, DOOR, DOOR_COL, 8);
  place(layer, NOTICEBOARD, 12, 7);
  place(layer, PICTURE_HILLS, 22, 7);
  place(layer, PICTURE_PORTRAIT, 40, 7);
  for (let col = 0; col < LOBBY_COLS; col++) {
    for (let row = FLOOR_ROW; row < LOBBY_ROWS; row++) {
      layer[row * LOBBY_COLS + col] = bank.add(floorAt(col, row));
    }
  }
  place(layer, DOORMAT, DOORMAT_COL, DOORMAT_ROW);
  return layer;
}

/** Columns (tile column of each) and the plant the cat passes behind. */
export const COLUMN_COLS = [18, 44] as const;
export const FOREGROUND_PLANT_COL = 35;
/** The potted plant of the foreground layer covers 3 × 4 tiles from here (48 × 64 px). */
export const FOREGROUND_PLANT_ROW = 13;
export const FOREGROUND_PLANT_TILES = { cols: 3, rows: 4 } as const;

function buildForeground(): number[] {
  const layer = empty();
  for (const col of COLUMN_COLS) place(layer, COLUMN, col, 0);
  place(layer, FOREGROUND_PLANT, FOREGROUND_PLANT_COL, FOREGROUND_PLANT_ROW);
  return layer;
}

export const lobbyTiles: TileSet = { id: 'lobby', tiles: bank.tiles };

export const lobbyMap: TileMap = {
  id: 'lobby',
  tileset: 'lobby',
  width: LOBBY_COLS,
  height: LOBBY_ROWS,
  layers: [buildBack(), buildMiddle(), buildForeground()],
};

// ---------------------------------------------------------------------------------------------
// Where things stand

export interface LobbyProp {
  /** Id of the prop's sprite sheet (`../sprites/props.ts`). */
  readonly sheet: string;
  /** Animation shown; the first frame is the resting pose. */
  readonly animation: string;
  /** The anchor (middle of the bottom row) in lobby pixels. */
  readonly x: number;
  readonly y: number;
  /** True for the four fixed hiding spots (SPEC FR-10). */
  readonly hiding?: true;
}

/** The lobby's props, left to right. The cat enters at the door and reaches the lift. */
export const LOBBY_PROPS: readonly LobbyProp[] = [
  { sheet: 'mailboxes', animation: 'still', x: 136, y: 152 },
  { sheet: 'lamp', animation: 'glow', x: 200, y: 226 },
  { sheet: 'cardboardBox', animation: 'still', x: 256, y: 244, hiding: true },
  { sheet: 'plant', animation: 'still', x: 350, y: 246, hiding: true },
  { sheet: 'laundryBasket', animation: 'still', x: 420, y: 246, hiding: true },
  { sheet: 'desk', animation: 'still', x: 480, y: 226 },
  { sheet: 'lamp', animation: 'glow', x: 548, y: 226 },
  { sheet: 'trolley', animation: 'still', x: 660, y: 244 },
  { sheet: 'pram', animation: 'still', x: 780, y: 246, hiding: true },
  { sheet: 'lamp', animation: 'glow', x: 840, y: 226 },
  { sheet: 'lift', animation: 'closed', x: 912, y: FLOOR_TOP },
  { sheet: 'can', animation: 'shine', x: 332, y: 252 },
  { sheet: 'can', animation: 'shine', x: 612, y: 252 },
];

/** Checkpoints at one third and two thirds of the lobby (PLAN P2 geometry). */
export const LOBBY_CHECKPOINTS = [320, 640] as const;
