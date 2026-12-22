// The three living rooms of Cushion Tower (FR-18): geometry only. One screen of 480 px, world
// pixels, y grows downwards. Every room has a treat on a high shelf, furniture to climb, bodies to
// push (cushions, a basket, a heavy stool), a ball and three cans on hard-to-reach furniture.
//
// The rooms are on a 16 px grid: every body stands at a multiple of `PUSH_CELL` and every edge of
// the furniture is one too, so a body pushed off a ledge falls straight down when its push ends.
// Furniture is solid (the cat cannot jump up through it: it climbs it from the side).
import type { BodyKind, CushionLayoutId } from '../../balance/cushion-stack';
import type { Rect } from '../../math/rect';
import { PUSH_CELL } from '../../physics/push';
import type { SolidInput, Solids, Surface } from '../../physics/solids';
import { createSolids } from '../../physics/solids';

export const ROOM_W = 480;
export const ROOM_H = 270;
/** Top of the floor. */
export const FLOOR_Y = 244;
/** Thickness of the walls, floor and ceiling around the room. */
const WALL = 16;

/** Size of each kind of body (FR-18). */
export const BODY_SIZE: Readonly<Record<BodyKind, { readonly w: number; readonly h: number }>> = {
  cushion: { w: 32, h: 12 },
  basket: { w: 32, h: 16 },
  stool: { w: 32, h: 24 },
};

/** The ball's box (it is round: it rolls and nothing can rest on it). */
export const BALL_SIZE = 12;

/** What a piece of furniture is, for the view (and what it is made of). */
export type FurnitureKind =
  'sofa' | 'armchair' | 'cabinet' | 'dresser' | 'table' | 'bookcase' | 'shelf' | 'piano' | 'tv';

/** A solid piece of furniture: a block whose top the cat (and bodies) can stand on. */
export interface Furniture {
  readonly kind: FurnitureKind;
  readonly x: number;
  readonly w: number;
  /** Top edge: the feet line of what stands on it. */
  readonly y: number;
  readonly h: number;
}

/** Where a body starts: its left edge and the feet line it stands on. */
export interface BodyStart {
  readonly kind: BodyKind;
  readonly x: number;
  /** The top it stands on (its bottom edge). */
  readonly y: number;
}

/** A point things stand on: the centre of their bottom edge. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

export interface Layout {
  readonly id: CushionLayoutId;
  readonly furniture: readonly Furniture[];
  /** Bodies in creation order (a body may stand on one listed before it). */
  readonly bodies: readonly BodyStart[];
  /** Where the ball may start, on the floor (centre x); the seed picks one. */
  readonly ballSpots: readonly number[];
  /** The treat on its high shelf. */
  readonly treat: Spot;
  /** Three cans on hard-to-reach furniture (FR-18). */
  readonly cans: readonly Spot[];
  /** Where the cat comes in (feet x on the floor). */
  readonly startX: number;
  /** The fewest pushes that clear the room (FR-18 mastery: ≤ par pushes). */
  readonly par: number;
}

const piece = (kind: FurnitureKind, x: number, w: number, y: number, h: number): Furniture => ({
  kind,
  x,
  w,
  y,
  h,
});

/** A piece standing on the floor, `h` px tall. */
const standing = (kind: FurnitureKind, x: number, w: number, h: number): Furniture =>
  piece(kind, x, w, FLOOR_Y - h, h);

/** A shelf on the wall, its top at `y` (8 px thick). */
const shelf = (x: number, w: number, y: number): Furniture => piece('shelf', x, w, y, 8);

const body = (kind: BodyKind, x: number, y: number = FLOOR_Y): BodyStart => ({ kind, x, y });

/** Top of a body of `kind` standing on `y`. */
const topOf = (kind: BodyKind, y: number = FLOOR_Y): number => y - BODY_SIZE[kind].h;

/** A floating top (a table on thin legs): bodies and the cat pass under it. */
const top = (kind: FurnitureKind, x: number, w: number, y: number): Furniture =>
  piece(kind, x, w, y, 8);

/**
 * Relaxed: a reading corner. A cushion lies on the armchair. The stool, pushed to the end of the
 * armchair, catches the cushion pushed off it, and that stack is the step up to the shelf. The
 * armchair stands against the wall and the cushion three cells from it, so few mistakes are fatal.
 */
const READING_CORNER: Layout = {
  id: 'reading-corner',
  furniture: [
    standing('armchair', 0, 128, 28),
    shelf(0, 32, 176),
    shelf(208, 64, 180),
    shelf(224, 32, 148),
  ],
  bodies: [body('stool', 208), body('cushion', 64, FLOOR_Y - 28)],
  ballSpots: [320, 368, 416],
  treat: { x: 264, y: 180 },
  cans: [
    { x: 16, y: 176 },
    { x: 216, y: 180 },
    { x: 240, y: 148 },
  ],
  startX: 456,
  par: 8,
};

/**
 * Normal: the living room. The stool goes under the coffee table to its end, the basket is pushed
 * off the table onto it, and the stack is the step up to the cabinet; the cushion on the cabinet,
 * pushed until it hangs over the edge, is the step up to the shelf. Drop the basket before the
 * stool is there, or push the cushion back or one cell too far, and the room cannot be cleared.
 */
const LIVING_ROOM: Layout = {
  id: 'living-room',
  furniture: [
    top('table', 64, 80, 212),
    shelf(32, 32, 168),
    standing('cabinet', 224, 64, 68),
    shelf(352, 80, 136),
  ],
  bodies: [body('stool', 32), body('basket', 80, 212), body('cushion', 240, FLOOR_Y - 68)],
  ballSpots: [320, 384, 440],
  treat: { x: 416, y: 136 },
  cans: [
    { x: 48, y: 168 },
    { x: 232, y: FLOOR_Y - 68 },
    { x: 376, y: 136 },
  ],
  startX: 16,
  par: 12,
};

/**
 * Challenge: the big sofa. Three bodies make one tower: the stool under the end of the table, the
 * cushion slid onto it off the sofa (as high as the stool), then the basket pushed off the table on
 * top; the tower reaches the high shelf, where a second cushion pushed to hang over its edge is the
 * step up to the treat. The order matters (a basket first leaves no room for the cushion), and the
 * stool, the basket and the sofa cushion are each one wrong push from where they cannot come back.
 */
const BIG_SOFA: Layout = {
  id: 'big-sofa',
  furniture: [
    top('table', 48, 96, 208),
    standing('sofa', 192, 96, 24),
    shelf(224, 64, 164),
    standing('armchair', 352, 64, 36),
    shelf(352, 64, 124),
  ],
  bodies: [
    body('stool', 32),
    body('basket', 64, 208),
    body('cushion', 192, FLOOR_Y - 24),
    body('cushion', 240, 164),
  ],
  ballSpots: [304, 320, 440],
  treat: { x: 400, y: 124 },
  cans: [
    { x: 56, y: 208 },
    { x: 232, y: 164 },
    { x: 368, y: 124 },
  ],
  startX: 16,
  par: 16,
};

export const LAYOUTS: Readonly<Record<CushionLayoutId, Layout>> = {
  'reading-corner': READING_CORNER,
  'living-room': LIVING_ROOM,
  'big-sofa': BIG_SOFA,
};

export const LAYOUT_IDS = Object.keys(LAYOUTS) as CushionLayoutId[];

/** What the furniture is made of (footsteps and landings in the physics). */
const SURFACE: Readonly<Record<FurnitureKind, Surface>> = {
  sofa: 'fabric',
  armchair: 'fabric',
  cabinet: 'wood',
  dresser: 'wood',
  table: 'wood',
  bookcase: 'wood',
  shelf: 'wood',
  piano: 'wood',
  tv: 'wood',
};

const solidsCache = new Map<CushionLayoutId, Solids>();

/** The static solids of a room: walls, ceiling, floor and the furniture. */
export function layoutSolids(layout: Layout): Solids {
  const cached = solidsCache.get(layout.id);
  if (cached !== undefined) return cached;
  const inputs: SolidInput[] = [
    { x: -WALL, y: -WALL, w: ROOM_W + 2 * WALL, h: WALL, surface: 'stone' },
    { x: -WALL, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
    { x: ROOM_W, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
    { x: -WALL, y: FLOOR_Y, w: ROOM_W + 2 * WALL, h: WALL, surface: 'wood' },
    ...layout.furniture.map((f) => ({ x: f.x, y: f.y, w: f.w, h: f.h, surface: SURFACE[f.kind] })),
  ];
  const solids = createSolids(inputs);
  solidsCache.set(layout.id, solids);
  return solids;
}

/** The treat's box: 10×8, standing on its shelf. */
export const TREAT_W = 10;
export const TREAT_H = 8;
export const treatRect = (t: Spot): Rect => ({
  x: t.x - TREAT_W / 2,
  y: t.y - TREAT_H,
  w: TREAT_W,
  h: TREAT_H,
});

/** A can's box: 8×8, standing where it lies. */
export const CAN_SIZE = 8;
export const canRect = (c: Spot): Rect => ({
  x: c.x - CAN_SIZE / 2,
  y: c.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});

/** Throws when a room breaks the grid or its own rules (checked when an attempt is created). */
export function checkLayout(layout: Layout): void {
  const onGrid = (v: number): boolean => Number.isInteger(v) && v % PUSH_CELL === 0;
  for (const f of layout.furniture) {
    if (!onGrid(f.x) || !onGrid(f.w)) throw new Error(`${layout.id}: ${f.kind} off the grid`);
  }
  for (const b of layout.bodies) {
    if (!onGrid(b.x)) throw new Error(`${layout.id}: ${b.kind} at ${b.x} off the grid`);
  }
  if (layout.cans.length !== 3) throw new Error(`${layout.id}: needs 3 cans`);
  if (!(Number.isInteger(layout.par) && layout.par >= 0)) {
    throw new Error(`${layout.id}: bad par ${layout.par}`);
  }
  if (layout.ballSpots.length === 0) throw new Error(`${layout.id}: no ball spot`);
}

export { topOf };
