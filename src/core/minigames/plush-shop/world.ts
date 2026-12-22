// The toy shop window of Strike a Pose (FR-17): geometry only. Two screens of 480 px. World pixels,
// y grows downwards. The cat comes in on the left and walks along the floor of the window, among
// rows of plush cats, to the stockroom door at the right end. There is nothing to climb: up, down
// and action are the three poses.
//
// The plush cats stand in sections of `SECTION_W` px. All the plushies of a section share one pose
// (sitting, lying or a paw raised), rolled from the attempt's seed; neighbouring sections never
// share it. When the clerk looks, the cue is the pose of the section the cat is in.

export const SHOP_W = 960;
export const SHOP_H = 270;
/** Top of the window's floor: the feet line of the cat. */
export const FLOOR_Y = 232;

/** The three poses of FR-17, in the order of the buttons: up, down, action. */
export type Pose = 'sit' | 'lie' | 'paw';
export const POSES: readonly Pose[] = ['sit', 'lie', 'paw'];

/** Width of one section of plush cats. */
export const SECTION_W = 64;
export const SECTION_COUNT = SHOP_W / SECTION_W;

/** The section `x` lies in (clamped to the window). */
export function sectionAt(x: number): number {
  const i = Math.floor(x / SECTION_W);
  return Math.min(SECTION_COUNT - 1, Math.max(0, i));
}

/** Half the width of the cat's body: how close to a wall its centre may get. */
export const CAT_HALF_W = 10;

/** Where the cat starts (its centre, feet on the floor), facing right. */
export const START_X = 24;
/** The cat is through the stockroom door when its centre reaches this x. */
export const STOCKROOM_X = 928;

/** Where the clerk stands behind the counter, inside the shop (for the view; she never moves). */
export const CLERK_X = 560;

/** A can stands on a low stand among the plushies, with its bottom centre at `x`, `y`. */
export interface CanSpot {
  readonly x: number;
  readonly y: number;
}

/** Height of a can stand: the can is out of reach of a walking cat, a raised paw knocks it down. */
export const CAN_STAND_H = 20;

/** Three cans (FR-17), on stands along the way: each costs a stop to paw it down. */
export const CANS: readonly CanSpot[] = [
  { x: 312, y: FLOOR_Y - CAN_STAND_H },
  { x: 584, y: FLOOR_Y - CAN_STAND_H },
  { x: 808, y: FLOOR_Y - CAN_STAND_H },
];
