// Shared numbers of the stealth core (SPEC §6.5). Cone sizes, fill and drain rates change with the
// difficulty, so each stealth minigame keeps them in its own balance file; these are the same for
// every minigame and every level.

/** A watcher has noticed the cat when its meter goes above this fraction (PLAN P2.S6: 50 %). */
export const NOTICE_LEVEL = 0.5;

/**
 * After `noticed`, the meter must drain to this fraction or lower before `noticed` can be emitted
 * again, so a meter that wobbles around 50 % does not repeat it every step.
 */
export const NOTICE_REARM_LEVEL = 0.25;

/**
 * A cat sneaking inside a worn box is seen only when the nearest visible point of its hitbox is
 * at most this far along a cone, in px (FR-10: "seen only if it moves inside a cone at close
 * range"). A still cat inside the box is never seen.
 */
export const BOX_SEEN_RANGE = 40;
