// The lobby of The Travelling Box (FR-10): geometry only, matching the art of P1.S6
// (`src/art/tiles/lobby.ts`, `LOBBY_PROPS`; checked by `tests/box-trip-geometry.test.ts`).
// World pixels, y grows downwards; the walk line of the cat and the humans is the floor top.
import type { FixedSpotId } from '../../balance/box-trip';
import type { Rect } from '../../math/rect';
import type { Solids } from '../../physics/solids';
import { createSolids } from '../../physics/solids';
import type { SpotDef } from '../../stealth/hides';

/** Two screens of 480 px (FR-10). */
export const LOBBY_W = 960;
export const LOBBY_H = 270;
/** Top of the floor: the feet line of the cat and of the watchers (art `WALK_Y`). */
export const FLOOR_Y = 244;

/** The front door on the left: the cat comes in here, and so do the neighbour and the courier. */
export const DOOR_X = 32;
/** The open lift on the right (art: 48 px wide, centred on 912). */
export const LIFT_X = 912;
/** The cat has reached the lift when the centre of its hitbox is at or past this x. */
export const LIFT_ENTRY_X = 896;

/** Where the cat starts (feet), facing right. */
export const START_X = DOOR_X;

/** Checkpoints: the start, then ⅓ and ⅔ of the lobby (art `LOBBY_CHECKPOINTS`). */
export const CHECKPOINTS: readonly number[] = [START_X, 320, 640];

/** The concierge patrols between two posts on either side of the desk (art: desk 448–512). */
export const DESK: Rect = { x: 448, y: 202, w: 64, h: 24 };
export const CONCIERGE_POSTS = [424, 568] as const;

/** Centre of the cover box of each prop: where the cardboard box and the basket stand. */
export const BOX_HOME_X = 256;
export const BASKET_HOME_X = 420;
/** Where the neighbour puts the basket down and the courier unloads the box. */
export const BASKET_DROP_X = 700;
export const BOX_DROP_X = 860;

/** The height of every cover box: from 24 px above the floor down to it. */
const COVER_H = 24;
const cover = (centreX: number, w: number): Rect => ({
  x: centreX - w / 2,
  y: FLOOR_Y - COVER_H,
  w,
  h: COVER_H,
});

/** The box (worn or wheeled away by the courier) and the basket (carried by the neighbour). */
export const BOX_SPOT: SpotDef = {
  id: 'box',
  kind: 'box',
  cover: cover(BOX_HOME_X, 32),
  movable: true,
};
export const BASKET_SPOT: SpotDef = {
  id: 'basket',
  kind: 'cover',
  cover: cover(BASKET_HOME_X, 40),
  movable: true,
};

/** The fixed spots; each difficulty uses some of them (`fixedSpots` in the balance). */
export const FIXED_SPOTS: Readonly<Record<FixedSpotId, SpotDef>> = {
  plant: { id: 'plant', kind: 'cover', cover: cover(350, 40) },
  tallPlant: { id: 'tallPlant', kind: 'cover', cover: cover(584, 40) },
  pram: { id: 'pram', kind: 'cover', cover: cover(780, 48) },
};

/** A can lies with its bottom centre at `x`, `y` and is picked up by touching its 8×8 box. */
export interface CanSpot {
  readonly x: number;
  readonly y: number;
}
export const CAN_SIZE = 8;
/** Three cans (FR-10): by the plant, in the open past the desk, and up in the air over the desk. */
export const CANS: readonly CanSpot[] = [
  { x: 332, y: FLOOR_Y },
  { x: 612, y: FLOOR_Y },
  { x: 500, y: 212 },
];

export const canRect = (can: CanSpot): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});

const WALL = 16;
/** The floor and the two end walls. Nothing in the lobby is solid for the cat besides them. */
export const SOLIDS: Solids = createSolids([
  { x: -WALL, y: FLOOR_Y, w: LOBBY_W + 2 * WALL, h: WALL, surface: 'tile' },
  { x: -WALL, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
  { x: LOBBY_W, y: 0, w: WALL, h: FLOOR_Y, surface: 'stone' },
]);

/** Nothing blocks a watcher's view in the lobby: the desk and the columns stand off the walk line. */
export const OCCLUDERS: readonly Rect[] = [];
