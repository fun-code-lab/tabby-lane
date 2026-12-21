// The drain shaft of Rising Water (FR-15): geometry only. One screen wide (480 px), a little over
// three screens tall; world pixels, y grows downwards. The cat starts on the floor and climbs a
// zigzag of brick ledges, grates (one-way), pipes and ladders, a crate on a chain and two moving
// platforms to the hatch at the top, on the right:
//
//   floor → grate → brick → pipe → grate → platform → brick → ladder → grate → crate → brick
//   → pipe → grate → platform → brick → grate → landing (hatch)
//
// What changes with the level is how wide the moving platforms are (`MOVER_W`); how fast they go
// and how the water rises are balance numbers (`balance/rising-water.ts`).
import type { Difficulty, DifficultyTable } from '../../balance/difficulty';
import type { Climbable } from '../../cat/controller';
import type { Rect } from '../../math/rect';
import type { SolidInput, Solids, Surface } from '../../physics/solids';
import { createSolids } from '../../physics/solids';

export const SHAFT_W = 480;
export const SHAFT_H = 832;
/** Inner faces of the side walls. */
export const WALL_LEFT = 16;
export const WALL_RIGHT = SHAFT_W - 16;
/** Top of the floor, where the cat starts. */
export const FLOOR_Y = 816;
/** Thickness of a brick ledge, a grate and a moving platform. */
export const LEDGE_H = 8;

export type LedgeId =
  | 'floor'
  | 'grate1'
  | 'brick1'
  | 'grate2'
  | 'brick2'
  | 'grate3'
  | 'brick3'
  | 'grate4'
  | 'brick4'
  | 'grate5'
  | 'landing';

/** A static surface the cat can stand on, by name (the bot and the view use the names). */
export interface Ledge {
  readonly id: LedgeId;
  readonly x: number;
  readonly w: number;
  /** Top: the feet line of a cat standing on it. */
  readonly y: number;
  /** Grates can be jumped through from below; brick and the floor cannot. */
  readonly oneWay: boolean;
  readonly surface: Surface;
}

const ledge = (
  id: LedgeId,
  x: number,
  w: number,
  y: number,
  oneWay: boolean,
  surface: Surface,
): Ledge => ({ id, x, w, y, oneWay, surface });

export const LEDGES: Readonly<Record<LedgeId, Ledge>> = {
  floor: ledge('floor', WALL_LEFT, WALL_RIGHT - WALL_LEFT, FLOOR_Y, false, 'stone'),
  grate1: ledge('grate1', 288, 80, 784, true, 'metal'),
  brick1: ledge('brick1', 384, 80, 752, false, 'stone'),
  grate2: ledge('grate2', 320, 88, 640, true, 'metal'),
  brick2: ledge('brick2', WALL_LEFT, 96, 576, false, 'stone'),
  grate3: ledge('grate3', 96, 96, 464, true, 'metal'),
  brick3: ledge('brick3', 288, 176, 344, false, 'stone'),
  grate4: ledge('grate4', 320, 88, 232, true, 'metal'),
  brick4: ledge('brick4', WALL_LEFT, 80, 168, false, 'stone'),
  grate5: ledge('grate5', 112, 72, 136, true, 'metal'),
  landing: ledge('landing', 200, 264, 104, false, 'stone'),
};

export const LEDGE_IDS = Object.keys(LEDGES) as LedgeId[];

/** Where the cat starts (feet): on the floor, in the middle, facing right. */
export const START_X = 240;
export const START_Y = FLOOR_Y;

/** The hatch: a cat touching this box (standing on the landing under it) climbs out. */
export const HATCH: Rect = { x: 280, y: 64, w: 56, h: 40 };

/**
 * Pipes and ladders, each standing on a ledge. The cat climbs until its feet are level with the
 * top, then jumps off onto the ledge beside it.
 */
export const CLIMBABLES: readonly Climbable[] = [
  { kind: 'pipe', x: 436, y: 624, w: 8, h: LEDGES.brick1.y - 624 },
  { kind: 'ladder', x: 56, y: 448, w: 16, h: LEDGES.brick2.y - 448 },
  { kind: 'pipe', x: 436, y: 216, w: 8, h: LEDGES.brick3.y - 216 },
];

export type MoverId = 'platform1' | 'crate' | 'platform2';
export type MoverKind = 'platform' | 'crate';

/**
 * A moving piece: a platform that shuttles sideways between two stops, or a crate on a chain that
 * goes up and down. Its top is a one-way surface. Positions are the top-left corner.
 */
export interface MoverDef {
  readonly id: MoverId;
  readonly kind: MoverKind;
  readonly w: number;
  /** Top-left corner at each end of its way. */
  readonly from: { readonly x: number; readonly y: number };
  readonly to: { readonly x: number; readonly y: number };
  readonly surface: Surface;
}

/** Width of the moving platforms on each level (the crate is the same everywhere). */
export const MOVER_W: DifficultyTable<number> = { relaxed: 64, normal: 48, challenge: 40 };
export const CRATE_W = 48;

/**
 * The movers of a level. A platform's stops are its edges: the left edge reaches `left`, the right
 * edge reaches `right`, whatever its width, so the gaps it closes are the same on every level.
 */
export function moversFor(d: Difficulty): readonly MoverDef[] {
  const w = MOVER_W[d];
  const platform = (id: MoverId, y: number, left: number, right: number): MoverDef => ({
    id,
    kind: 'platform',
    w,
    from: { x: right - w, y },
    to: { x: left, y },
    surface: 'wood',
  });
  return [
    // From the left end of grate 2 (x 320, 32 below) to brick 2 (ends at x 112, 32 above).
    platform('platform1', 608, 128, 312),
    {
      id: 'crate',
      kind: 'crate',
      w: CRATE_W,
      from: { x: 216, y: 464 },
      to: { x: 216, y: 360 },
      surface: 'wood',
    },
    // From the left end of grate 4 (x 320, 32 below) to brick 4 (ends at x 96, 32 above).
    platform('platform2', 200, 112, 304),
  ];
}

/** Steps a mover takes to go from one end to the other at `speed` px/step (at least 1). */
export function travelStepsOf(m: MoverDef, speed: number): number {
  const distance = Math.abs(m.to.x - m.from.x) + Math.abs(m.to.y - m.from.y);
  return Math.max(1, Math.round(distance / speed));
}

const WALL = 16;
const ledgeSolid = (l: Ledge): SolidInput => ({
  x: l.x,
  y: l.y,
  w: l.w,
  h: l.id === 'floor' ? SHAFT_H - FLOOR_Y : LEDGE_H,
  surface: l.surface,
  oneWay: l.oneWay,
});

/** The walls, the ceiling and every ledge (the moving pieces are added each step). */
export const SOLIDS: Solids = createSolids([
  { x: 0, y: -WALL, w: SHAFT_W, h: WALL, surface: 'stone' },
  { x: 0, y: 0, w: WALL_LEFT, h: SHAFT_H, surface: 'stone' },
  { x: WALL_RIGHT, y: 0, w: SHAFT_W - WALL_RIGHT, h: SHAFT_H, surface: 'stone' },
  ...LEDGE_IDS.map((id) => ledgeSolid(LEDGES[id])),
]);

/** A can lies with its bottom centre at `x`, `y` and is picked up by touching its 8×8 box. */
export interface CanSpot {
  readonly x: number;
  readonly y: number;
}
export const CAN_SIZE = 8;

/**
 * Four cans (FR-15), each a detour that costs time while the water rises: on the floor left of the
 * start, at the wall end of brick 2 (past the ladder), past the second pipe at the wall end of
 * brick 3, and at the wall end of brick 4 (back along it from the second platform).
 */
export const CANS: readonly CanSpot[] = [
  { x: 152, y: FLOOR_Y },
  { x: 32, y: LEDGES.brick2.y },
  { x: 456, y: LEDGES.brick3.y },
  { x: 32, y: LEDGES.brick4.y },
];

export const canRect = (can: CanSpot): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});
