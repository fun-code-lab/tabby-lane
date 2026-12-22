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

/**
 * Hop of a vehicle with the cat in it (FR-20): apex ≈ 34 px, ≈ 26 steps in the air from the ground
 * back to the ground; a one-step tap rises ≈ 9 px. Gravity and the fall cap are the cat's.
 */
const RIDE_JUMP: JumpTuning = { speed: 5, cutSpeed: 2 };

/**
 * `ride` (SPEC §6.4, FR-20): on a vehicle. Input changes the vehicle, not the cat: the cat never
 * walks (left and right speed the vehicle up or slow it down, `RIDE`), jump hops the vehicle with
 * the cat in it and down ducks the cat into it.
 */
export const RIDE_MOVE: MoveTuning = {
  walkSpeed: 0,
  accel: 0,
  airAccel: 0,
  brake: 0,
  airBrake: 0,
  jump: RIDE_JUMP,
};

export interface RideTuning {
  /** Speed gained per step while pushing (right), lost per step while braking (left). */
  readonly push: number;
  readonly brake: number;
  /** Speed gained or lost per step towards the cruising speed without input (rolling downhill). */
  readonly roll: number;
  /** The cat's feet sit this many px below the top of the vehicle's box (inside its basket). */
  readonly seat: number;
}

/** The speeds a ridden vehicle keeps to (px/step); each minigame that rides has its own. */
export interface SpeedBand {
  readonly min: number;
  /** Where it rolls to without input. */
  readonly cruise: number;
  readonly max: number;
}

/** On the ground only: in the air the wheels are off the ground and the speed holds. */
export const RIDE: RideTuning = { push: 0.05, brake: 0.08, roll: 0.02, seat: 6 };

/** `sneak`: crouched; half the walking speed; it must stand up to jump. */
export const SNEAK_MOVE: MoveTuning = {
  walkSpeed: PLATFORM_MOVE.walkSpeed / 2,
  accel: 0.3,
  airAccel: 0.25,
  brake: 0.5,
  airBrake: 0.1,
  jump: null,
};
