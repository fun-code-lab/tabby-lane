// The library of Quiet, Please (FR-16): geometry only. Two screens of 480 px. World pixels, y grows
// downwards. The cat comes in by the door on the left and must reach the warm radiator under the
// window on the right. Tall bookcases stand from the carpet up, so the way is over them:
//
//   reading table and its book pile → bookcase 1 → (catalogue) → bookcase 2 (a high shelf above)
//   → down to the second reading table and its pile → bookcase 3 → (catalogue) → bookcase 4
//   → down the wall shelf to the librarian's desk → her chair → the armchair → the radiator.
//
// Climbing is quiet (short falls); coming down is where the noise is, so there are steps down. Any
// floor the cat can fall to has a way back up (chairs, tables, piles), and the gaps between
// bookcases are filled by low card catalogues, so a missed hop is never a dead end.
import type { LibrarySurface } from '../../balance/library';
import type { Rect } from '../../math/rect';
import type { SolidInput, Solids, Surface } from '../../physics/solids';
import { createSolids } from '../../physics/solids';

export const LIBRARY_W = 960;
export const LIBRARY_H = 270;
/** Top of the carpet. */
export const FLOOR_Y = 244;

export type LedgeId =
  | 'floor'
  | 'chairA'
  | 'tableA'
  | 'pileA'
  | 'bookcase1'
  | 'catalogue1'
  | 'bookcase2'
  | 'highShelf'
  | 'shelfB'
  | 'chairB'
  | 'tableB'
  | 'pileB'
  | 'bookcase3'
  | 'catalogue2'
  | 'bookcase4'
  | 'wallShelf'
  | 'stool'
  | 'desk'
  | 'deskChair'
  | 'armchair'
  | 'radiator';

/** What a piece of furniture is, for the view (and the surface it gives). */
export type LedgeKind =
  | 'floor'
  | 'chair'
  | 'table'
  | 'pile'
  | 'stool'
  | 'bookcase'
  | 'catalogue'
  | 'shelf'
  | 'desk'
  | 'armchair'
  | 'radiator';

/** A surface the cat can stand on, by name (the bot and the view use the names). */
export interface Ledge {
  readonly id: LedgeId;
  readonly kind: LedgeKind;
  readonly x: number;
  readonly w: number;
  /** Top: the feet line of a cat standing on it. */
  readonly y: number;
  /** Bottom of its solid part (a one-way plank is `PLANK_H` thick). */
  readonly bottom: number;
  readonly oneWay: boolean;
  /** What it is made of, before paper stacks and wobbly piles (which depend on the attempt). */
  readonly surface: LibrarySurface;
}

/** Thickness of a one-way plank: a chair seat, a table top, a shelf. */
export const PLANK_H = 6;

const plank = (
  id: LedgeId,
  kind: LedgeKind,
  x: number,
  w: number,
  y: number,
  surface: LibrarySurface = 'wood',
): Ledge => ({ id, kind, x, w, y, bottom: y + PLANK_H, oneWay: true, surface });

const block = (
  id: LedgeId,
  kind: LedgeKind,
  x: number,
  w: number,
  y: number,
  bottom: number,
  surface: LibrarySurface = 'wood',
): Ledge => ({ id, kind, x, w, y, bottom, oneWay: false, surface });

const TABLE_A_Y = 202;
const TABLE_B_Y = 204;

export const LEDGES: Readonly<Record<LedgeId, Ledge>> = {
  floor: block('floor', 'floor', 0, LIBRARY_W, FLOOR_Y, FLOOR_Y + 16, 'carpet'),
  chairA: plank('chairA', 'chair', 40, 24, 222),
  tableA: plank('tableA', 'table', 72, 96, TABLE_A_Y),
  /** A pile of books standing on the first reading table: the step up to bookcase 1. */
  pileA: block('pileA', 'pile', 140, 16, 178, TABLE_A_Y),
  bookcase1: block('bookcase1', 'bookcase', 168, 64, 148, FLOOR_Y),
  catalogue1: block('catalogue1', 'catalogue', 232, 24, 180, FLOOR_Y),
  bookcase2: block('bookcase2', 'bookcase', 256, 64, 148, FLOOR_Y),
  /** A high shelf over bookcase 2, with a can on it. */
  highShelf: plank('highShelf', 'shelf', 296, 40, 116),
  /** A shelf on the wall of the second aisle: a step down from bookcase 2 to the table. */
  shelfB: plank('shelfB', 'shelf', 320, 24, 176),
  chairB: plank('chairB', 'chair', 320, 16, 224),
  tableB: plank('tableB', 'table', 344, 88, TABLE_B_Y),
  /** A pile of books standing on the second reading table: the step up to bookcase 3. */
  pileB: block('pileB', 'pile', 408, 16, 180, TABLE_B_Y),
  bookcase3: block('bookcase3', 'bookcase', 432, 72, 156, FLOOR_Y),
  catalogue2: block('catalogue2', 'catalogue', 504, 24, 180, FLOOR_Y),
  bookcase4: block('bookcase4', 'bookcase', 528, 72, 148, FLOOR_Y),
  wallShelf: plank('wallShelf', 'shelf', 608, 40, 176),
  /** A step stool under the wall shelf: the way back up from the carpet by bookcase 4. */
  stool: plank('stool', 'stool', 612, 24, 222),
  /** The librarian's desk; she sits behind it (`LIBRARIAN_X`). */
  desk: block('desk', 'desk', 656, 72, 204, FLOOR_Y),
  deskChair: plank('deskChair', 'chair', 736, 24, 224),
  armchair: block('armchair', 'armchair', 776, 48, 216, FLOOR_Y, 'carpet'),
  /** The warm radiator under the window: the goal. */
  radiator: block('radiator', 'radiator', 848, 56, 212, FLOOR_Y, 'metal'),
};

export const LEDGE_IDS = Object.keys(LEDGES) as LedgeId[];

/** The book piles, in the order the difficulty makes them wobble (`wobblyPiles`). */
export const PILES: readonly LedgeId[] = ['pileB', 'pileA'];

/** The physics surface of each library surface (footsteps and landings in the physics). */
const PHYSICS_SURFACE: Readonly<Record<LibrarySurface, Surface>> = {
  carpet: 'carpet',
  wood: 'wood',
  metal: 'metal',
  paper: 'paper',
  pile: 'paper',
};

const WALL = 16;

const solidOf = (l: Ledge): SolidInput => ({
  x: l.x,
  y: l.y,
  w: l.w,
  h: l.bottom - l.y,
  surface: PHYSICS_SURFACE[l.surface],
  oneWay: l.oneWay,
});

export const SOLIDS: Solids = createSolids([
  { x: -WALL, y: -WALL, w: LIBRARY_W + 2 * WALL, h: WALL, surface: 'stone' },
  { x: -WALL, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  { x: LIBRARY_W, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  ...LEDGE_IDS.map((id) => solidOf(LEDGES[id])),
]);

/** Where the cat starts (feet): on the carpet just inside the door, facing right. */
export const START_X = 20;
export const START_Y = FLOOR_Y;

/** The cat reaches the radiator when its hitbox overlaps this box just above the radiator's top. */
export const RADIATOR_ZONE: Rect = {
  x: LEDGES.radiator.x,
  y: LEDGES.radiator.y - 8,
  w: LEDGES.radiator.w,
  h: 8,
};
export const RADIATOR_X = LEDGES.radiator.x + LEDGES.radiator.w / 2;

/** The librarian sits behind her desk, on the carpet (for the view: where "shh!" comes from). */
export const LIBRARIAN_X = 700;

/** A checkpoint: reached by standing on its ledge; a "shh!" puts the cat back at `x` on it. */
export interface Checkpoint {
  readonly ledge: LedgeId;
  readonly x: number;
}

export const CHECKPOINTS: readonly Checkpoint[] = [
  { ledge: 'floor', x: START_X },
  { ledge: 'bookcase1', x: 192 },
  { ledge: 'bookcase3', x: 452 },
  { ledge: 'desk', x: 676 },
];

/** Feet line of a checkpoint. */
export const checkpointY = (c: Checkpoint): number => LEDGES[c.ledge].y;

/**
 * Where a paper stack may lie, flat on a ledge on the way (FR-16: "paper stack"). Each attempt
 * rolls which of them get one (`paperStacks` of the difficulty). A paper stack is no solid: it
 * only changes the surface under the cat's feet.
 */
export interface PaperSlot {
  readonly ledge: LedgeId;
  readonly x: number;
  readonly w: number;
}

export const PAPER_SLOTS: readonly PaperSlot[] = [
  { ledge: 'tableA', x: 96, w: 24 },
  { ledge: 'bookcase1', x: 200, w: 24 },
  { ledge: 'bookcase2', x: 292, w: 24 },
  { ledge: 'tableB', x: 384, w: 24 },
  { ledge: 'bookcase3', x: 448, w: 24 },
  { ledge: 'bookcase4', x: 568, w: 24 },
  { ledge: 'wallShelf', x: 632, w: 16 },
  { ledge: 'desk', x: 680, w: 24 },
];

/** A can lies with its bottom centre at `x`, `y` and is picked up by touching its 8×8 box. */
export interface CanSpot {
  readonly x: number;
  readonly y: number;
}
export const CAN_SIZE = 8;

/**
 * Four cans (FR-16), each a detour that costs noise or time: on the high shelf over bookcase 2 (a
 * climb, then a drop back), on the chair by the second reading table (down and back up), on
 * the catalogue between bookcases 3 and 4 (a step down), and on the carpet by the armchair.
 */
export const CANS: readonly CanSpot[] = [
  { x: 320, y: LEDGES.highShelf.y },
  { x: 330, y: LEDGES.chairB.y },
  { x: 516, y: LEDGES.catalogue2.y },
  { x: 836, y: FLOOR_Y },
];

export const canRect = (can: CanSpot): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});
