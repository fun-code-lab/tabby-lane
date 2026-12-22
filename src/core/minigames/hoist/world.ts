// The building site of The Hoist (FR-21): geometry only. One screen wide (480 px), a little over
// three and a half screens tall; world pixels, y grows downwards. A scaffold of eight wooden decks
// stands on the ground, 96 px apart, joined by ladders that zigzag from side to side. A hoist
// cage runs up and down its shaft between deck 1 and deck 6, stopping at each one. The cat starts
// on the ground and has to reach the far end of the top deck (deck 8):
//
//   ground → ladder 0 → deck 1 → (hoist to deck 6, or ladders 1–5) → deck 6 → ladder 6 → deck 7
//   → ladder 7 → deck 8
//
// Decks are one-way (wooden boards); the ground, the cement bags and the brick pallet are solid.
// What changes with the level is where planks swing and buckets fall (`LAYOUTS`); how fast the
// hoist runs, how long it stops and how often buckets fall are balance numbers
// (`balance/hoist.ts`).
import type { Difficulty, DifficultyTable } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { Climbable } from '../../cat/controller';
import type { Rect } from '../../math/rect';
import type { Solids } from '../../physics/solids';
import { createSolids } from '../../physics/solids';

export const SITE_W = 480;
export const SITE_H = 976;
/** Inner face of the building wall on the left. */
export const WALL_LEFT = 16;
/** The hoist shaft: between the decks' right ends and the hoist's mast. */
export const SHAFT_X = 400;
export const SHAFT_W = 60;
export const MAST_X = SHAFT_X + SHAFT_W;
/** Top of the ground, where the cat starts. */
export const GROUND_Y = 960;
/** Height between two decks. */
export const FLOOR_GAP = 96;
/** Thickness of a deck's boards and of the cage floor. */
export const DECK_H = 8;
/** Floors: 0 is the ground, 1–8 the decks; 8 is the top. */
export const TOP_FLOOR = 8;
export const FLOORS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** Feet line of a cat standing on floor `floor`. */
export const deckY = (floor: number): number => GROUND_Y - FLOOR_GAP * floor;

/** The floors the hoist stops at, bottom to top. */
export const HOIST_FLOORS: readonly number[] = [1, 2, 3, 4, 5, 6];
/** The cage fills the shaft; its floor is a one-way top, level with a deck at each stop. */
export const CAGE_X = SHAFT_X;
export const CAGE_W = SHAFT_W;

/** Where the cat starts (feet): on the ground, facing right. */
export const START_X = 96;
export const START_Y = GROUND_Y;

/** Ladder `k` joins floor `k` to floor `k + 1`; its centre x. They zigzag up the scaffold. */
export const LADDER_X: readonly number[] = [128, 352, 64, 352, 64, 352, 64, 352];
export const LADDER_W = 16;

/** The ladders, in floor order. The cat climbs one until it stands on the deck above. */
export const LADDERS: readonly Climbable[] = LADDER_X.map((x, k) => ({
  kind: 'ladder',
  x: x - LADDER_W / 2,
  y: deckY(k + 1),
  w: LADDER_W,
  h: FLOOR_GAP,
}));

/** A solid block standing on a floor: its top is a surface to stand on. */
export interface Block {
  readonly id: 'bags' | 'pallet';
  readonly floor: number;
  readonly x: number;
  readonly w: number;
  readonly h: number;
}

/** Cement bags against the wall by the start, and a pallet of bricks in the way on the top deck. */
export const BLOCKS: readonly Block[] = [
  { id: 'bags', floor: 0, x: WALL_LEFT, w: 40, h: 24 },
  { id: 'pallet', floor: TOP_FLOOR, x: 192, w: 40, h: 24 },
];

export const blockTop = (b: Block): number => deckY(b.floor) - b.h;

/** The goal: the wall end of the top deck. A cat touching this box has reached the top. */
export const GOAL: Rect = { x: WALL_LEFT, y: deckY(TOP_FLOOR) - 32, w: 40, h: 32 };

/** The ground, the wall, the mast, the decks and the blocks (the cage is added each step). */
export const SOLIDS: Solids = createSolids([
  { x: 0, y: GROUND_Y, w: SITE_W, h: SITE_H - GROUND_Y, surface: 'stone' },
  { x: 0, y: 0, w: WALL_LEFT, h: GROUND_Y, surface: 'stone' },
  { x: MAST_X, y: 0, w: SITE_W - MAST_X, h: GROUND_Y, surface: 'metal' },
  ...FLOORS.filter((f) => f > 0).map((f) => ({
    x: WALL_LEFT,
    y: deckY(f),
    w: SHAFT_X - WALL_LEFT,
    h: DECK_H,
    surface: 'wood' as const,
    oneWay: true,
  })),
  ...BLOCKS.map((b) => ({
    x: b.x,
    y: blockTop(b),
    w: b.w,
    h: b.h,
    surface: b.id === 'bags' ? ('fabric' as const) : ('stone' as const),
  })),
]);

/** A plank hung from the deck above on two ropes; it swings along the deck at head height. */
export interface PlankDef {
  readonly id: string;
  readonly floor: number;
  /** Where its centre hangs when it is still. */
  readonly x: number;
}

/** A spot where buckets fall from the deck above onto `floor`; its centre x. */
export interface BucketDef {
  readonly id: string;
  readonly floor: number;
  readonly x: number;
}

/** What makes one level's scaffold its own: the hazards on its decks. */
export interface Layout {
  readonly planks: readonly PlankDef[];
  readonly buckets: readonly BucketDef[];
}

const plank = (floor: number, x: number): PlankDef => ({ id: `plank${floor}-${x}`, floor, x });
const bucket = (floor: number, x: number): BucketDef => ({ id: `bucket${floor}-${x}`, floor, x });

/**
 * One scaffold per level. Deck 1 (to the hoist), decks 6 and 7 (from it) and the top deck are on
 * every route; decks 2–5 only on the way up the ladders. Hazards keep clear of the ladders, of the
 * brick pallet and of the decks' ends, so a knock-back never throws the cat into the shaft.
 */
export const LAYOUTS: DifficultyTable<Layout> = {
  relaxed: {
    planks: [plank(1, 240), plank(6, 216)],
    buckets: [bucket(6, 320), bucket(7, 208), bucket(8, 296), bucket(3, 208)],
  },
  normal: {
    planks: [plank(1, 240), plank(6, 216), plank(7, 208), plank(3, 208), plank(5, 208)],
    buckets: [bucket(1, 316), bucket(6, 320), bucket(6, 128), bucket(8, 296), bucket(2, 208)],
  },
  challenge: {
    planks: [plank(1, 240), plank(6, 216), plank(7, 208), plank(2, 208), plank(4, 208)],
    buckets: [
      bucket(1, 316),
      bucket(1, 176),
      bucket(6, 320),
      bucket(6, 120),
      bucket(7, 300),
      bucket(8, 296),
      bucket(8, 136),
      bucket(3, 208),
      bucket(5, 208),
    ],
  },
};

export const layoutFor = (d: Difficulty): Layout => byDifficulty(LAYOUTS, d);

/** A can lies with its bottom centre at `x`, `y` and is picked up by touching its 8×8 box. */
export interface CanSpot {
  readonly x: number;
  readonly y: number;
}
export const CAN_SIZE = 8;

const PALLET = BLOCKS[1];
const BAGS = BLOCKS[0];
if (PALLET === undefined || BAGS === undefined) throw new Error('hoist: blocks missing');

/**
 * Four cans (FR-21), each a detour that costs time: on the cement bags (a hop back from the start),
 * at the wall end of deck 6 (past ladder 6), at the shaft end of deck 7 (past ladder 7) and high
 * over the brick pallet (a full jump from its top).
 */
export const CANS: readonly CanSpot[] = [
  { x: BAGS.x + BAGS.w / 2, y: blockTop(BAGS) },
  { x: 28, y: deckY(6) },
  { x: 388, y: deckY(7) },
  { x: PALLET.x + PALLET.w / 2, y: blockTop(PALLET) - 36 },
];

export const canRect = (can: CanSpot): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});
