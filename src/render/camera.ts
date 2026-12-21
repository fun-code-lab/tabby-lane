// The follow camera of a side-scrolling minigame (SPEC §6.6). Pure, whole pixels (NFR-11).

/** Clamps a scroll to the world; a world narrower than the view is centred. */
export function clampScroll(scroll: number, viewW: number, worldW: number): number {
  if (worldW <= viewW) return Math.round((worldW - viewW) / 2);
  return Math.min(worldW - viewW, Math.max(0, Math.round(scroll)));
}

/**
 * The scroll that follows `targetX` (a world x, usually the cat's) from the `current` scroll: the
 * camera stays still while the target is inside the middle `deadZone` of the view and moves just
 * enough to keep it there otherwise. Whole pixels, clamped to the world.
 */
export function followScroll(
  current: number,
  targetX: number,
  viewW: number,
  worldW: number,
  deadZone = 0.2,
): number {
  const half = (viewW * deadZone) / 2;
  const centre = current + viewW / 2;
  let scroll = current;
  if (targetX > centre + half) scroll = targetX - half - viewW / 2;
  else if (targetX < centre - half) scroll = targetX + half - viewW / 2;
  return clampScroll(scroll, viewW, worldW);
}

/** The scroll of a layer that moves slower than the camera (the lobby's back wall, SPEC §6.6). */
export const parallaxScroll = (scroll: number, factor: number): number =>
  Math.round(scroll * factor);

/** Rows of view kept above the cat's feet in a vertical climb: room to see the next ledge. */
export const SHAFT_LOOK_UP = 96;
/** Rows of water (and of margin under its line) kept on the screen when it is in reach. */
export const SHAFT_WATER_MARGIN = 14;

/**
 * The scroll of a vertical shaft (Rising Water, FR-15): it follows the cat's feet, and when the
 * water is close enough to be on the screen together with the `SHAFT_LOOK_UP` rows above the cat,
 * it keeps the waterline in view too. The view of the cat always wins: a water farther away than
 * that is not shown. Whole pixels, clamped to the world.
 */
export function shaftScroll(
  current: number,
  feetY: number,
  waterY: number,
  viewH: number,
  worldH: number,
): number {
  const follow = followScroll(current, feetY - 8, viewH, worldH);
  const waterMin = waterY + SHAFT_WATER_MARGIN - viewH;
  const catMax = feetY - SHAFT_LOOK_UP;
  return clampScroll(Math.min(Math.max(follow, waterMin), catMax), viewH, worldH);
}
