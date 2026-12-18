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
