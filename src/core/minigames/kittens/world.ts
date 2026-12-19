// The courtyard of Kitten Daycare (FR-12): geometry only. One screen of 480 px, so every kitten is
// always in view. World pixels, y grows downwards. Kittens walk on the floor only; the cat can also
// jump onto a bench and, from there, a plant shelf (not while carrying: its jump is too low).
//
//   edge │ pot   puddle   flowers   [basket]   yarn  bench/shelf  watering can │ gate
//
// The courtyard edge (a stairwell down to the cellars) is on the left, the open street gate on the
// right; the puddle (Normal and Challenge only) lies between the flower pot and the flower bed.
import type { HazardId } from '../../balance/kittens';
import type { Rect } from '../../math/rect';
import type { Solids } from '../../physics/solids';
import { createSolids } from '../../physics/solids';

export const COURTYARD_W = 480;
export const COURTYARD_H = 270;
/** Top of the floor: the feet line of the cat and of the kittens. */
export const FLOOR_Y = 244;

/** A kitten's box: centred on its x, standing on the floor. */
export const KITTEN_W = 12;
export const KITTEN_H = 10;

/** Where the cat starts (feet): beside the basket, facing right. */
export const START_X = 208;

/** The basket in the middle of the courtyard (a kitten dropped in it is rescued). */
export const BASKET: Rect = { x: 228, y: FLOOR_Y - 16, w: 24, h: 16 };
export const BASKET_X = BASKET.x + BASKET.w / 2;

/** A hazard is a stretch of floor: a kitten whose x enters `[x, x + w)` is lost. */
export interface HazardZone {
  readonly id: HazardId;
  readonly x: number;
  readonly w: number;
}

export const HAZARD_ZONES: Readonly<Record<HazardId, HazardZone>> = {
  edge: { id: 'edge', x: 0, w: 24 },
  puddle: { id: 'puddle', x: 72, w: 32 },
  gate: { id: 'gate', x: 456, w: 24 },
};

/** Where a kitten heads when it is curious about a hazard: the middle of it. */
export const hazardX = (id: HazardId): number => HAZARD_ZONES[id].x + HAZARD_ZONES[id].w / 2;

/** Whether `x` is inside hazard `id`. */
export const inHazard = (id: HazardId, x: number): boolean =>
  x >= HAZARD_ZONES[id].x && x < HAZARD_ZONES[id].x + HAZARD_ZONES[id].w;

/** Harmless things a kitten walks over to and sniffs. */
export type SpotId = 'pot' | 'flowers' | 'yarn' | 'wateringCan';
export interface Spot {
  readonly id: SpotId;
  readonly x: number;
}
export const SPOTS: readonly Spot[] = [
  { id: 'pot', x: 44 },
  { id: 'flowers', x: 176 },
  { id: 'yarn', x: 312 },
  { id: 'wateringCan', x: 376 },
];

/** The most kittens a level may have (FR-12: four on Challenge). */
export const MAX_KITTENS = 4;

/** A bench (one-way, low enough to jump on while carrying) and a plant shelf above its end. */
export const BENCH = { x: 288, y: FLOOR_Y - 20, w: 64 } as const;
export const SHELF = { x: 344, y: FLOOR_Y - 52, w: 48 } as const;
const PLANK_H = 4;

const WALL = 16;
export const SOLIDS: Solids = createSolids([
  { x: -WALL, y: FLOOR_Y, w: COURTYARD_W + 2 * WALL, h: WALL, surface: 'stone' },
  { x: -WALL, y: -WALL, w: COURTYARD_W + 2 * WALL, h: WALL, surface: 'stone' },
  { x: -WALL, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  { x: COURTYARD_W, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  { x: BENCH.x, y: BENCH.y, w: BENCH.w, h: PLANK_H, surface: 'wood', oneWay: true },
  { x: SHELF.x, y: SHELF.y, w: SHELF.w, h: PLANK_H, surface: 'wood', oneWay: true },
]);

/** A can lies with its bottom centre at `x`, `y` and is picked up by touching its 8×8 box. */
export interface CanSpot {
  readonly x: number;
  readonly y: number;
}
export const CAN_SIZE = 8;
/**
 * Three cans (FR-12), each a trip away from the basket: by the courtyard edge, up on the plant
 * shelf (two jumps, so not while carrying), and by the street gate.
 */
export const CANS: readonly CanSpot[] = [
  { x: 36, y: FLOOR_Y },
  { x: 376, y: SHELF.y },
  { x: 444, y: FLOOR_Y },
];

export const canRect = (can: CanSpot): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});
