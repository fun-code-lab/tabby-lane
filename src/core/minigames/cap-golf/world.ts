// The hallway of Bottle-Cap Golf (FR-14): geometry only. Three short holes in a row, each one
// screen wide (480 px), seen from the side: y grows downwards. The floor is a line of pieces, flat
// or sloped (a ramp), of tiles or rugs; where two pieces meet at different heights there is a step
// (its riser is a wall). The hole is the gap under a sofa, a fridge or a shoe cabinet: a cap that
// slides under it slowly enough stays there. Each level has its own three layouts.
import type { CapSurface } from '../../balance/cap-golf';
import type { Difficulty, DifficultyTable } from '../../balance/difficulty';
import type { Rect } from '../../math/rect';

export const HALL_W = 480;
export const HALL_H = 270;
/** The lowest floor of every hole: the feet line of the street and the other rooms. */
export const FLOOR_Y = 244;
/** The ceiling: a lob that reaches it bounces back down. */
export const CEILING_Y = 96;
/** Holes per attempt (FR-14). */
export const HOLE_COUNT = 3;

/** A stretch of floor from `x0` to `x1`; `y0` and `y1` are its heights there (equal when flat). */
export interface FloorPiece {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly surface: CapSurface;
}

export type FurnitureKind = 'sofa' | 'fridge' | 'cabinet';

/**
 * The piece of furniture whose gap is the hole. It stands on flat floor; its body goes from `top`
 * down to `gap` px above the floor, and a cap fits in the gap below it.
 */
export interface Furniture {
  readonly kind: FurnitureKind;
  readonly x: number;
  readonly w: number;
  readonly top: number;
  readonly gap: number;
  /** What its top is covered with (a cap may land on it). */
  readonly surface: CapSurface;
}

/** Where a can stands: the centre of its bottom edge. */
export interface CanSpot {
  readonly x: number;
  readonly y: number;
}

export interface HoleLayout {
  readonly name: string;
  readonly floor: readonly FloorPiece[];
  readonly furniture: Furniture;
  /** The cap starts each hole resting on the floor here. */
  readonly teeX: number;
  /** The hole's can (FR-14: three cans, hit by the cap on the way). */
  readonly can: CanSpot;
}

/** A vertical wall the cap bounces off: a riser, a side of the furniture or an end of the hall. */
export interface Wall {
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
}

/** The furniture's body: a solid box the cap can land on, bounce off, or slip under. */
export interface Block {
  readonly x: number;
  readonly w: number;
  readonly top: number;
  readonly bottom: number;
  readonly surface: CapSurface;
}

/** A hole ready for the cap physics (`cap.ts`). */
export interface Course {
  readonly layout: HoleLayout;
  readonly floor: readonly FloorPiece[];
  readonly walls: readonly Wall[];
  readonly blocks: readonly Block[];
  /** The gap under the furniture: a cap whose centre is between `x0` and `x1` on the floor. */
  readonly gap: { readonly x0: number; readonly x1: number; readonly y: number };
  readonly tee: { readonly x: number; readonly y: number };
  readonly can: Rect;
}

export const CAN_SIZE = 8;

export const canRect = (can: CanSpot): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});

const flat = (x0: number, x1: number, y: number, surface: CapSurface = 'tile'): FloorPiece => ({
  x0,
  x1,
  y0: y,
  y1: y,
  surface,
});
const ramp = (x0: number, x1: number, y0: number, y1: number): FloorPiece => ({
  x0,
  x1,
  y0,
  y1,
  surface: 'tile',
});

const F = FLOOR_Y;

/**
 * Hole 1, "the rug": a hall with a rug half way and a sofa standing free near the far end. Too hard
 * and the cap slides right under the sofa and out the other side (on Normal and Challenge, down a
 * step into a sunken end of the hall).
 */
const RUG: DifficultyTable<HoleLayout> = {
  relaxed: {
    name: 'rug',
    floor: [
      flat(0, 150, F),
      flat(150, 230, F, 'carpet'),
      flat(230, 310, F),
      flat(310, 420, F, 'carpet'),
      flat(420, HALL_W, F),
    ],
    furniture: { kind: 'sofa', x: 330, w: 64, top: F - 30, gap: 7, surface: 'fabric' },
    teeX: 56,
    can: { x: 190, y: F - 28 },
  },
  normal: {
    name: 'rug',
    floor: [
      flat(0, 150, F - 12),
      flat(150, 230, F - 12, 'carpet'),
      flat(230, 288, F - 12),
      ramp(288, 320, F - 12, F - 24),
      flat(320, 404, F - 24),
      flat(404, HALL_W, F),
    ],
    furniture: { kind: 'sofa', x: 346, w: 32, top: F - 54, gap: 6, surface: 'fabric' },
    teeX: 56,
    can: { x: 200, y: F - 42 },
  },
  challenge: {
    name: 'rug',
    floor: [
      flat(0, 140, F - 12),
      flat(140, 196, F - 12, 'carpet'),
      flat(196, 296, F - 12),
      ramp(296, 320, F - 12, F - 24),
      flat(320, 396, F - 24),
      flat(396, HALL_W, F),
    ],
    furniture: { kind: 'sofa', x: 344, w: 32, top: F - 54, gap: 6, surface: 'fabric' },
    teeX: 56,
    can: { x: 210, y: F - 48 },
  },
};

/**
 * Hole 2, "the stairs": the tee on a landing, two steps down, a rug, a ramp up to a second
 * landing and a fridge near the far wall (against it on Relaxed).
 */
const STAIRS: DifficultyTable<HoleLayout> = {
  relaxed: {
    name: 'stairs',
    floor: [
      flat(0, 112, F - 16),
      flat(112, 136, F - 8),
      flat(136, 232, F),
      flat(232, 320, F, 'carpet'),
      flat(320, 336, F),
      ramp(336, 368, F, F - 8),
      flat(368, HALL_W, F - 8),
    ],
    furniture: { kind: 'fridge', x: 424, w: 56, top: F - 80, gap: 6, surface: 'metal' },
    teeX: 48,
    can: { x: 196, y: F - 24 },
  },
  normal: {
    name: 'stairs',
    floor: [
      flat(0, 112, F - 16),
      flat(112, 136, F - 8),
      flat(136, 232, F),
      flat(232, 296, F, 'carpet'),
      flat(296, 352, F),
      ramp(352, 384, F, F - 10),
      flat(384, 456, F - 10),
      flat(456, HALL_W, F),
    ],
    furniture: { kind: 'fridge', x: 414, w: 32, top: F - 80, gap: 5, surface: 'metal' },
    teeX: 48,
    can: { x: 212, y: F - 32 },
  },
  challenge: {
    name: 'stairs',
    floor: [
      flat(0, 112, F - 16),
      flat(112, 136, F - 8),
      flat(136, 240, F),
      flat(240, 280, F, 'carpet'),
      flat(280, 360, F),
      ramp(360, 384, F, F - 12),
      flat(384, 452, F - 12),
      flat(452, HALL_W, F),
    ],
    furniture: { kind: 'fridge', x: 408, w: 32, top: F - 84, gap: 5, surface: 'metal' },
    teeX: 48,
    can: { x: 212, y: F - 32 },
  },
};

/**
 * Hole 3, "the riser": the tee on the right, the hole on a raised floor at the left, under a shoe
 * cabinet against the wall. On Relaxed a ramp leads up; on the other levels a step that only a lob
 * gets over.
 */
const RISER: DifficultyTable<HoleLayout> = {
  relaxed: {
    name: 'riser',
    floor: [
      flat(0, 60, F - 12),
      flat(60, 140, F - 12, 'carpet'),
      flat(140, 160, F - 12),
      ramp(160, 208, F - 12, F),
      flat(208, HALL_W, F),
    ],
    furniture: { kind: 'cabinet', x: 0, w: 48, top: F - 52, gap: 6, surface: 'wood' },
    teeX: 420,
    can: { x: 240, y: F - 36 },
  },
  normal: {
    name: 'riser',
    floor: [
      flat(0, 12, F),
      flat(12, 176, F - 10),
      flat(176, 240, F),
      flat(240, 300, F, 'carpet'),
      flat(300, HALL_W, F),
    ],
    furniture: { kind: 'cabinet', x: 20, w: 24, top: F - 50, gap: 6, surface: 'wood' },
    teeX: 420,
    can: { x: 220, y: F - 38 },
  },
  challenge: {
    name: 'riser',
    floor: [
      flat(0, 12, F),
      flat(12, 176, F - 12),
      flat(176, 250, F),
      flat(250, 310, F, 'carpet'),
      flat(310, HALL_W, F),
    ],
    furniture: { kind: 'cabinet', x: 20, w: 28, top: F - 52, gap: 5, surface: 'wood' },
    teeX: 424,
    can: { x: 214, y: F - 44 },
  },
};

/** The three holes of each level, in the order they are played. */
export const HOLES: DifficultyTable<readonly HoleLayout[]> = {
  relaxed: [RUG.relaxed, STAIRS.relaxed, RISER.relaxed],
  normal: [RUG.normal, STAIRS.normal, RISER.normal],
  challenge: [RUG.challenge, STAIRS.challenge, RISER.challenge],
};

const FAR = 1e6;

/** The floor's height at `x` (pieces are half-open `[x0, x1)`; outside the hall, the end ones). */
export function floorAt(floor: readonly FloorPiece[], x: number): number {
  return heightOn(pieceAt(floor, x), x);
}

export function pieceAt(floor: readonly FloorPiece[], x: number): FloorPiece {
  for (const p of floor) if (x < p.x1) return p;
  const last = floor[floor.length - 1];
  if (last === undefined) throw new Error('a hole without floor');
  return last;
}

/** Height of piece `p` at `x` (linear along a ramp). */
export function heightOn(p: FloorPiece, x: number): number {
  if (p.y0 === p.y1) return p.y0;
  const t = (x - p.x0) / (p.x1 - p.x0);
  return p.y0 + (p.y1 - p.y0) * (t < 0 ? 0 : t > 1 ? 1 : t);
}

/** dy/dx of piece `p` (0 when flat; positive when it goes down to the right). */
export const slopeOf = (p: FloorPiece): number => (p.y1 - p.y0) / (p.x1 - p.x0);

/** Checks a layout and turns it into walls and blocks. Throws on a broken layout. */
export function compileHole(layout: HoleLayout): Course {
  const { floor, furniture: f } = layout;
  const problem = (text: string): Error => new Error(`hole "${layout.name}": ${text}`);
  if (floor.length === 0) throw problem('no floor');
  let x = 0;
  for (const p of floor) {
    if (p.x0 !== x || p.x1 <= p.x0) throw problem(`floor piece at ${String(p.x0)} breaks the line`);
    if (p.y0 < CEILING_Y || p.y1 < CEILING_Y || p.y0 > FLOOR_Y || p.y1 > FLOOR_Y) {
      throw problem(`floor piece at ${String(p.x0)} is outside the hall`);
    }
    x = p.x1;
  }
  if (x !== HALL_W) throw problem('the floor does not reach the far wall');
  const under = floor.filter((p) => p.x1 > f.x && p.x0 < f.x + f.w);
  const gapY = floorAt(floor, f.x);
  if (under.some((p) => p.y0 !== gapY || p.y1 !== gapY)) throw problem('furniture on uneven floor');
  if (f.x < 0 || f.x + f.w > HALL_W || f.w <= 0) throw problem('furniture outside the hall');
  const bottom = gapY - f.gap;
  if (f.top >= bottom || f.top <= CEILING_Y) throw problem('furniture of no height');
  const teeY = floorAt(floor, layout.teeX);
  const teePiece = pieceAt(floor, layout.teeX);
  if (teePiece.y0 !== teePiece.y1) throw problem('the tee is on a ramp');
  if (layout.teeX > f.x - 16 && layout.teeX < f.x + f.w + 16) throw problem('the tee is too close');

  const walls: Wall[] = [
    { x: 0, top: -FAR, bottom: FAR },
    { x: HALL_W, top: -FAR, bottom: FAR },
    { x: f.x, top: f.top, bottom },
    { x: f.x + f.w, top: f.top, bottom },
  ];
  for (let i = 1; i < floor.length; i++) {
    const a = floor[i - 1];
    const b = floor[i];
    if (a === undefined || b === undefined || a.y1 === b.y0) continue;
    walls.push({ x: b.x0, top: Math.min(a.y1, b.y0), bottom: Math.max(a.y1, b.y0) });
  }
  return {
    layout,
    floor,
    walls,
    blocks: [{ x: f.x, w: f.w, top: f.top, bottom, surface: f.surface }],
    gap: { x0: f.x, x1: f.x + f.w, y: gapY },
    tee: { x: layout.teeX, y: teeY },
    can: canRect(layout.can),
  };
}

/** Every hole of every level, compiled once. */
export const COURSES: DifficultyTable<readonly Course[]> = {
  relaxed: HOLES.relaxed.map(compileHole),
  normal: HOLES.normal.map(compileHole),
  challenge: HOLES.challenge.map(compileHole),
};

export function courseFor(difficulty: Difficulty, hole: number): Course {
  const course = COURSES[difficulty][hole];
  if (course === undefined) throw new Error(`no hole ${String(hole)} on ${difficulty}`);
  return course;
}

/** The middle of the gap: the cat faces it when it walks up to the cap. */
export const gapCentre = (course: Course): number => (course.gap.x0 + course.gap.x1) / 2;
