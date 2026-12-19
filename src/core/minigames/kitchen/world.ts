// The kitchen of Kitchen Chaos (FR-11): geometry only. Two screens of 480 px. World pixels, y grows
// downwards. The cat comes in through the window onto the left counter and climbs a switchback
// over counters, shelves and the fridge to the fish on the far shelf, high up on the left:
//
//   low, left to right:  window counter (pots) → floor by the cook (broom) → hob (steam)
//                        → shelf (pan) → fridge top (pot) → corner shelf
//   high, right to left: top shelf (pan, pot) → kettle shelf (steam, pan) → far shelf → fish.
//
// Counters and the fridge are cabinets, solid down to the floor; shelves are one-way planks. A
// knock-back off a high shelf drops the cat to the lower route: height raises the stakes.
import type { HazardKind } from '../../balance/kitchen';
import type { Rect } from '../../math/rect';
import type { SolidInput, Solids } from '../../physics/solids';
import { createSolids } from '../../physics/solids';

export const KITCHEN_W = 960;
export const KITCHEN_H = 270;
/** Top of the floor. */
export const FLOOR_Y = 244;

export type LedgeId =
  | 'windowCounter'
  | 'floorByCook'
  | 'hob'
  | 'potShelf'
  | 'floorByFridge'
  | 'shelf'
  | 'fridge'
  | 'cornerShelf'
  | 'topShelf'
  | 'kettleShelf'
  | 'farShelf';

/** A surface the cat can stand on, by name (the bot and the view use the names). */
export interface Ledge {
  readonly id: LedgeId;
  readonly x: number;
  readonly w: number;
  /** Top: the feet line of a cat standing on it. */
  readonly y: number;
  readonly oneWay: boolean;
}

const COUNTER_Y = 212;
const SHELF_H = 8;

const ledge = (id: LedgeId, x: number, w: number, y: number, oneWay: boolean): Ledge => ({
  id,
  x,
  w,
  y,
  oneWay,
});

export const LEDGES: Readonly<Record<LedgeId, Ledge>> = {
  windowCounter: ledge('windowCounter', 0, 304, COUNTER_Y, false),
  floorByCook: ledge('floorByCook', 304, 96, FLOOR_Y, false),
  hob: ledge('hob', 400, 176, COUNTER_Y, false),
  /** The little shelf over the hob, between the two burners (a can up there). */
  potShelf: ledge('potShelf', 464, 48, 180, true),
  floorByFridge: ledge('floorByFridge', 576, 104, FLOOR_Y, false),
  shelf: ledge('shelf', 560, 112, 180, true),
  /** The fridge and the tall cupboard beside it: one flat top. */
  fridge: ledge('fridge', 680, 280, 148, false),
  cornerShelf: ledge('cornerShelf', 896, 64, 116, true),
  topShelf: ledge('topShelf', 568, 312, 84, true),
  kettleShelf: ledge('kettleShelf', 296, 256, 84, true),
  farShelf: ledge('farShelf', 160, 128, 52, true),
};

/** Where the cat starts (feet): on the window counter, just inside the window, facing right. */
export const START_X = 40;
export const START_Y = COUNTER_Y;

/** The fish (FR-11: "the fish on the far shelf"); touching its box clears the minigame. */
export const FISH: Rect = { x: 176, y: 44, w: 16, h: 8 };
export const FISH_X = FISH.x + FISH.w / 2;

/** Where the switchback turns: the low route runs right up to here, the high one back left. */
export const TURN_X = 920;
/** Feet above this line are on the high route. */
export const HIGH_ROUTE_Y = 130;

const WALL = 16;
const solid = (l: Ledge, surface: SolidInput['surface']): SolidInput => ({
  x: l.x,
  y: l.y,
  w: l.w,
  h: l.oneWay ? SHELF_H : FLOOR_Y - l.y,
  surface,
  oneWay: l.oneWay,
});

export const SOLIDS: Solids = createSolids([
  { x: -WALL, y: FLOOR_Y, w: KITCHEN_W + 2 * WALL, h: WALL, surface: 'tile' },
  { x: -WALL, y: -WALL, w: KITCHEN_W + 2 * WALL, h: WALL, surface: 'stone' },
  { x: -WALL, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  { x: KITCHEN_W, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  solid(LEDGES.windowCounter, 'wood'),
  solid(LEDGES.hob, 'metal'),
  solid(LEDGES.potShelf, 'wood'),
  solid(LEDGES.shelf, 'wood'),
  solid(LEDGES.fridge, 'metal'),
  solid(LEDGES.cornerShelf, 'wood'),
  solid(LEDGES.topShelf, 'wood'),
  solid(LEDGES.kettleShelf, 'wood'),
  solid(LEDGES.farShelf, 'wood'),
]);

/** A hazard where it stands. Its zone (`hazardZone`) is the box it hits while `active`. */
export interface HazardDef {
  readonly id: string;
  readonly kind: HazardKind;
  /** Centre of the telegraph, on its surface: pot shadow, burner or spout, pan pivot, cook's feet. */
  readonly x: number;
  /** Top of the surface the hazard hits. */
  readonly y: number;
}

/**
 * A falling pot hits a column this tall above the surface it lands on: taller than the cat at the
 * top of a full jump, so it cannot be jumped over.
 */
export const POT_COLUMN_H = 56;
export const POT_W = 24;
/** A steam jet blows a column this tall up from the hob or the kettle. */
export const STEAM_H = 48;
export const STEAM_W = 16;
/** A pan sweeps a box this big at the bottom of its arc, just over the shelf it swings over. */
export const PAN_W = 32;
export const PAN_H = 24;
/** The broom sweeps the floor up to this height. */
export const BROOM_H = 24;

/** The cook stands on the floor at the hob's left end, facing left, and sweeps towards the window. */
export const COOK_X = 408;

export const HAZARDS: readonly HazardDef[] = [
  { id: 'pot1', kind: 'pot', x: 132, y: COUNTER_Y },
  { id: 'pot2', kind: 'pot', x: 228, y: COUNTER_Y },
  { id: 'broom', kind: 'broom', x: COOK_X, y: FLOOR_Y },
  { id: 'steam1', kind: 'steam', x: 448, y: COUNTER_Y },
  { id: 'steam2', kind: 'steam', x: 528, y: COUNTER_Y },
  { id: 'pan1', kind: 'pan', x: 616, y: LEDGES.shelf.y },
  { id: 'pot3', kind: 'pot', x: 780, y: LEDGES.fridge.y },
  { id: 'pan2', kind: 'pan', x: 720, y: LEDGES.topShelf.y },
  { id: 'pot4', kind: 'pot', x: 624, y: LEDGES.topShelf.y },
  { id: 'steam3', kind: 'steam', x: 456, y: LEDGES.kettleShelf.y },
  { id: 'pan3', kind: 'pan', x: 360, y: LEDGES.kettleShelf.y },
];

/** The box a hazard hits while active; `broomReach` comes from the difficulty. */
export function hazardZone(h: HazardDef, broomReach: number): Rect {
  switch (h.kind) {
    case 'pot':
      return { x: h.x - POT_W / 2, y: h.y - POT_COLUMN_H, w: POT_W, h: POT_COLUMN_H };
    case 'steam':
      return { x: h.x - STEAM_W / 2, y: h.y - STEAM_H, w: STEAM_W, h: STEAM_H };
    case 'pan':
      return { x: h.x - PAN_W / 2, y: h.y - PAN_H, w: PAN_W, h: PAN_H };
    case 'broom':
      return { x: h.x - broomReach, y: h.y - BROOM_H, w: broomReach, h: BROOM_H };
  }
}

/** A can lies with its bottom centre at `x`, `y` and is picked up by touching its 8×8 box. */
export interface CanSpot {
  readonly x: number;
  readonly y: number;
}
export const CAN_SIZE = 8;
/**
 * Four cans (FR-11): between the window pots, on the floor in the broom's reach, up on the little
 * shelf between the burners (a detour between two jets), and in the far corner of the fridge top,
 * under the corner shelf (a detour off the turn).
 */
export const CANS: readonly CanSpot[] = [
  { x: 180, y: COUNTER_Y },
  { x: 356, y: FLOOR_Y },
  { x: 488, y: LEDGES.potShelf.y },
  { x: 944, y: LEDGES.fridge.y },
];

export const canRect = (can: CanSpot): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});
