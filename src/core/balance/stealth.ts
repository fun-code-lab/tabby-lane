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

// Noise (SPEC §6.5, FR-16): a landing makes `table[surface] × fallFactor(fallHeight)`, where
// `fallFactor(h) = FALL_NOISE_BASE + (h / FALL_NOISE_UNIT)²`. The square makes one long drop louder
// than the same height taken in two short ones, so stepping down carefully pays; the base keeps a
// hop up onto a ledge (a short fall) from being silent. How loud each surface is changes with the
// difficulty, so each noise minigame keeps its table in its own balance file.

/** Fall-height factor of a landing with no fall at all (a hop up that just makes the ledge). */
export const FALL_NOISE_BASE = 0.25;
/** A fall of this many px adds 1 to the factor (a full jump back onto the same floor, ≈ 39 px, adds ≈ 0.66). */
export const FALL_NOISE_UNIT = 48;
/**
 * Walking upright on the ground makes `table[surface] × WALK_NOISE_FACTOR` every step it moves;
 * sneaking (crouched) makes none (FR-1, FR-16: "sneaking is silent, running is not").
 */
export const WALK_NOISE_FACTOR = 0.012;
