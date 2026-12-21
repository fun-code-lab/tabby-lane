// Every number of the cat's movement (FR-1). Speeds in px/step, accelerations in px/step²,
// times in steps of 1/60 s. Tests read these values, so tuning them does not break the tests.

/** Hitbox of the standing cat (the 32×32 sprite is drawn around it, feet on its bottom edge). */
export const CAT_WIDTH = 20;
export const CAT_HEIGHT = 16;
/** Hitbox height while crouched or sneaking (same width, same bottom edge). */
export const CAT_CROUCH_HEIGHT = 10;

/** Added to the vertical speed every step the cat is not starting a jump. */
export const CAT_GRAVITY = 0.4;
/** Fastest fall. */
export const CAT_MAX_FALL = 6;

/** A jump is still allowed during this many steps after walking off a ledge. */
export const COYOTE_STEPS = 6;
/** A jump pressed up to this many steps before the cat stands on the ground happens then. */
export const JUMP_BUFFER_STEPS = 6;
/** Steps the `land` animation is shown after a landing (when the cat does not move on). */
export const LAND_STEPS = 8;

export interface JumpTuning {
  /** Upward speed on take-off. */
  readonly speed: number;
  /** Releasing jump while rising faster than this cuts the rise to this speed. */
  readonly cutSpeed: number;
}

export interface MoveTuning {
  /** Top horizontal speed. */
  readonly walkSpeed: number;
  /** Speed gained per step towards the input direction, on the ground and in the air. */
  readonly accel: number;
  readonly airAccel: number;
  /** Speed lost per step without input or against it, on the ground and in the air. */
  readonly brake: number;
  readonly airBrake: number;
  /** `null` when the mode cannot jump. */
  readonly jump: JumpTuning | null;
}

/**
 * Full jump: apex ≈ 40 px (39.2), ≈ 28 steps in the air from floor back to the same floor.
 * A one-step tap rises ≈ 12 px.
 */
const PLATFORM_JUMP: JumpTuning = { speed: 5.4, cutSpeed: 2 };

/** `platform`: walking and jumping, the default everywhere. */
export const PLATFORM_MOVE: MoveTuning = {
  walkSpeed: 1.6,
  accel: 0.4,
  airAccel: 0.25,
  brake: 0.5,
  airBrake: 0.1,
  jump: PLATFORM_JUMP,
};

/**
 * Jump while carrying (a kitten in its mouth, FR-12): apex ≈ 24 px, so a carrying cat clears a
 * bench but not the shelf above it.
 */
const CARRY_JUMP: JumpTuning = { speed: 4.4, cutSpeed: 2 };

/** `carry`: holding something; slower than `platform`, with a lower jump (SPEC §6.4). */
export const CARRY_MOVE: MoveTuning = {
  walkSpeed: 1.2,
  accel: 0.3,
  airAccel: 0.2,
  brake: 0.4,
  airBrake: 0.1,
  jump: CARRY_JUMP,
};

/**
 * `climb` (FR-15): in a shaft of ledges, pipes and ladders. Off a pipe the cat walks and jumps as
 * in `platform`; `CLIMB` holds what is new.
 */
export const CLIMB_MOVE: MoveTuning = { ...PLATFORM_MOVE };

export interface ClimbTuning {
  /** Climbing speed up and down a pipe or ladder. */
  readonly upSpeed: number;
  readonly downSpeed: number;
  /** Fastest sideways slide that centres a cat on what it has grabbed. */
  readonly snapSpeed: number;
  /** Sideways speed of a jump off a pipe (its upward speed is `CLIMB_MOVE.jump.speed`). */
  readonly jumpOffSpeed: number;
  /** The cat's centre may be this far beside a pipe or ladder and still grab it. */
  readonly grabReach: number;
  /** Steps after letting go or jumping off during which the cat cannot grab again. */
  readonly regrabSteps: number;
}

export const CLIMB: ClimbTuning = {
  upSpeed: 1.2,
  downSpeed: 1.8,
  snapSpeed: 1,
  jumpOffSpeed: 1.6,
  grabReach: 2,
  regrabSteps: 10,
};

/** `sneak`: crouched; half the walking speed; it must stand up to jump. */
export const SNEAK_MOVE: MoveTuning = {
  walkSpeed: PLATFORM_MOVE.walkSpeed / 2,
  accel: 0.3,
  airAccel: 0.25,
  brake: 0.5,
  airBrake: 0.1,
  jump: null,
};
