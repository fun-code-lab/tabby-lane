// The three rooms of Vet Escape (FR-22): geometry only. Each section is a room of its own with its
// own x from 0; the cat goes from one to the next through a door, and a section that fails starts
// again at its own door (the checkpoint). World pixels, y grows downwards.
//
//   1. waiting room (960 px): sneak from the exam-room door to the storeroom door past a parrot on
//      its perch, the receptionist behind her counter and a rabbit in its carrier.
//   2. storeroom (480 px): over the tops of the shelving units, never touching the floor, while
//      boxes fall from the top shelf.
//   3. corridor: ride the instrument trolley to the front door, hopping buckets and wet-floor signs
//      and ducking under examination lamps.
import type { Rect } from '../../math/rect';
import type { Solids } from '../../physics/solids';
import { createSolids } from '../../physics/solids';
import type { BoxShelfId } from '../../balance/vet-escape';
import type { Facing } from '../../stealth/cone';
import type { SpotDef } from '../../stealth/hides';

/** The sections, in order. */
export const SECTIONS = ['waiting', 'storeroom', 'corridor'] as const;
export type SectionId = (typeof SECTIONS)[number];

/** The floor of every room: the cat's (and the trolley's) feet line. */
export const FLOOR_Y = 244;
const WALL = 16;

/** A can lies with its bottom centre at `x`, `y` and is picked up by touching its 8×8 box. */
export interface CanSpot {
  readonly section: SectionId;
  readonly x: number;
  readonly y: number;
}
export const CAN_SIZE = 8;
export const canRect = (can: { readonly x: number; readonly y: number }): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});

// ---------------------------------------------------------------------------------------------
// 1. The waiting room.

export const WAITING_W = 960;
/** The cat comes out of the exam-room door here (feet), facing right. */
export const WAITING_START_X = 24;
/** The storeroom door: the section is cleared when the centre of the cat reaches this x. */
export const WAITING_EXIT_X = 920;

export type WatcherId = 'parrot' | 'receptionist' | 'rabbit';

export interface WatcherDef {
  readonly id: WatcherId;
  /** Where it stands (the middle of its sprite) and the height of its eye. */
  readonly x: number;
  readonly eyeY: number;
}

/** The parrot on a perch stand, the receptionist behind her counter, the rabbit in its carrier. */
export const PARROT: WatcherDef = { id: 'parrot', x: 216, eyeY: 204 };
export const RECEPTIONIST: WatcherDef = { id: 'receptionist', x: 476, eyeY: 196 };
export const RABBIT: WatcherDef = { id: 'rabbit', x: 736, eyeY: 226 };
/** The rabbit's carrier opens to the left: it only ever looks that way. */
export const RABBIT_FACING: Facing = -1;

/** The reception counter: its top is a ledge the cat can jump onto (`COUNTER_TOP_Y`). */
export const COUNTER = { x: 436, w: 80 } as const;
export const COUNTER_TOP_Y = 212;
/**
 * The counter's front panel. The receptionist sits behind it, so it hides the floor just in front
 * of it from her (the panel is below its top, so a cat standing on the counter is in plain view).
 */
export const COUNTER_PANEL: Rect = { x: COUNTER.x, y: COUNTER_TOP_Y + 2, w: COUNTER.w, h: 30 };
export const WAITING_OCCLUDERS: readonly Rect[] = [COUNTER_PANEL];

/** The height of every cover box: from 24 px above the floor down to it. */
const COVER_H = 24;
const cover = (centreX: number, w: number): Rect => ({
  x: centreX - w / 2,
  y: FLOOR_Y - COVER_H,
  w,
  h: COVER_H,
});

/** Where a crouched, still cat is hidden (SPEC §6.5): under benches, chairs and stools. */
export const WAITING_SPOTS: readonly SpotDef[] = [
  { id: 'bench', kind: 'cover', cover: cover(104, 48) },
  { id: 'carrier', kind: 'cover', cover: cover(PARROT.x, 40) },
  { id: 'plant', kind: 'cover', cover: cover(336, 32) },
  { id: 'counter', kind: 'cover', cover: cover(RECEPTIONIST.x, 40) },
  { id: 'rack', kind: 'cover', cover: cover(616, 40) },
  { id: 'stool', kind: 'cover', cover: cover(RABBIT.x, 40) },
  { id: 'chairs', kind: 'cover', cover: cover(840, 48) },
];

export const WAITING_SOLIDS: Solids = createSolids([
  { x: -WALL, y: FLOOR_Y, w: WAITING_W + 2 * WALL, h: WALL, surface: 'tile' },
  { x: -WALL, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  { x: WAITING_W, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  { x: COUNTER.x, y: COUNTER_TOP_Y, w: COUNTER.w, h: 2, surface: 'wood', oneWay: true },
]);

// ---------------------------------------------------------------------------------------------
// 2. The storeroom.

export const STOREROOM_W = 520;
/** The cat comes in on the doorstep (feet), facing right. */
export const STOREROOM_START_X = 24;
/** The far door: the section is cleared when the centre of the cat reaches this x. */
export const STOREROOM_EXIT_X = 496;

export type ShelfId = 'doorstep' | BoxShelfId | 'landing';

/** The top of a shelving unit (or of a step): solid from its top down to the floor. */
export interface ShelfDef {
  readonly id: ShelfId;
  readonly x: number;
  readonly w: number;
  readonly top: number;
}

/**
 * Left to right: the doorstep, four shelving units and the landing by the far door. Each gap is a
 * 28 px jump, at most 24 px up; below every gap is the floor. A unit is 64 px wide: a box falls on
 * its middle 14 px (`boxColumn`), so a cat can wait beside it on either side.
 */
export const SHELVES: readonly ShelfDef[] = [
  { id: 'doorstep', x: 0, w: 40, top: 196 },
  { id: 'a', x: 68, w: 64, top: 184 },
  { id: 'b', x: 160, w: 64, top: 204 },
  { id: 'c', x: 252, w: 64, top: 180 },
  { id: 'd', x: 344, w: 64, top: 196 },
  { id: 'landing', x: 436, w: 84, top: 188 },
];

export function shelfById(id: ShelfId): ShelfDef {
  const shelf = SHELVES.find((s) => s.id === id);
  if (shelf === undefined) throw new Error(`vet-escape: no shelf "${id}"`);
  return shelf;
}

/** A box: a square that waits on the top shelf over the middle of its shelving unit. */
export const BOX_SIZE = 14;
/** The top of a box waiting on the top shelf (where it wobbles, then falls from). */
export const BOX_FROM_Y = 56;
export const boxX = (shelf: ShelfDef): number => shelf.x + shelf.w / 2;
export const boxRestY = (shelf: ShelfDef): number => shelf.top - BOX_SIZE;
/** The strip of a unit a falling box sweeps: its left and right x. */
export const boxColumn = (shelf: ShelfDef): { readonly left: number; readonly right: number } => ({
  left: boxX(shelf) - BOX_SIZE / 2,
  right: boxX(shelf) + BOX_SIZE / 2,
});

export const STOREROOM_SOLIDS: Solids = createSolids([
  { x: -WALL, y: FLOOR_Y, w: STOREROOM_W + 2 * WALL, h: WALL, surface: 'tile' },
  { x: -WALL, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  { x: STOREROOM_W, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  ...SHELVES.map((s) => ({
    x: s.x,
    y: s.top,
    w: s.w,
    h: FLOOR_Y - s.top,
    surface: 'wood' as const,
  })),
]);

// ---------------------------------------------------------------------------------------------
// 3. The corridor.

/** The instrument trolley the cat rides (basket and wheels). */
export const TROLLEY = { w: 24, h: 18 } as const;
/** Where the trolley starts: the middle of its bottom edge. */
export const CORRIDOR_START_X = 48;
/** Empty floor before the first segment and after the last one (before the front door). */
export const RUN_IN = 200;
export const RUN_OUT = 160;

/** Obstacles the trolley hops over (a mop bucket, a wet-floor sign) or ducks under (a lamp). */
export type ObstacleKind = 'bucket' | 'sign' | 'lamp';

export const BUCKET = { w: 12, h: 10 } as const;
export const SIGN = { w: 8, h: 12 } as const;
export const LAMP = { w: 8 } as const;
/**
 * The bottom of an examination lamp hangs this high above the floor: a ducked cat's head is 22 px
 * above it, a sitting one's 28 px, and a hopping trolley never passes under it.
 */
export const LAMP_CLEARANCE = 25;
/** A lamp's arm comes down from the ceiling. */
export const LAMP_TOP = 40;

/** The box an obstacle of `kind` occupies when its left edge is at `x`. */
export function obstacleRect(kind: ObstacleKind, x: number): Rect {
  switch (kind) {
    case 'bucket':
      return { x, y: FLOOR_Y - BUCKET.h, w: BUCKET.w, h: BUCKET.h };
    case 'sign':
      return { x, y: FLOOR_Y - SIGN.h, w: SIGN.w, h: SIGN.h };
    case 'lamp':
      return { x, y: LAMP_TOP, w: LAMP.w, h: FLOOR_Y - LAMP_CLEARANCE - LAMP_TOP };
  }
}

/** The corridor's floor, from before the start to past the front door. */
export function corridorSolids(doorX: number): Solids {
  return createSolids([{ x: -64, y: FLOOR_Y, w: doorX + 640, h: 16, surface: 'tile' }]);
}

// ---------------------------------------------------------------------------------------------
// Cans (FR-22: 5).

/**
 * Two in the waiting room (on the reception counter, in front of the rabbit), two in the storeroom
 * (over the gap before unit c, on the arc of a full jump; high over the middle of unit d, under its
 * box, where only a standing full jump reaches) and one in the corridor
 * (`corridor.ts` places it over a segment, only a full hop reaches it).
 */
export const ROOM_CANS: readonly CanSpot[] = [
  { section: 'waiting', x: 452, y: COUNTER_TOP_Y },
  { section: 'waiting', x: 680, y: FLOOR_Y },
  { section: 'storeroom', x: 238, y: 156 },
  { section: 'storeroom', x: 376, y: 146 },
];
/** Index of the corridor's can in the state's `cans`. */
export const CORRIDOR_CAN = ROOM_CANS.length;
export const CAN_COUNT = ROOM_CANS.length + 1;
