// The cat controller (FR-1, SPEC §6.4): turns one `GameInput` per step into velocity, jumps,
// crouching and events, then moves the cat's body with the platform physics.
//
// Timing of the forgiving rules, counted in steps:
// - Coyote time: if the move of step k takes the cat off a ledge, a jump pressed in steps
//   k+1 … k+COYOTE_STEPS still happens.
// - Jump buffer: if step g is the first one that starts on the ground, a jump pressed in steps
//   g−JUMP_BUFFER_STEPS … g happens in step g (the `landed` event comes from the move of g−1).
import {
  CAT_CROUCH_HEIGHT,
  CAT_GRAVITY,
  CLIMB,
  CLIMB_MOVE,
  CAT_HEIGHT,
  CAT_MAX_FALL,
  CAT_WIDTH,
  COYOTE_STEPS,
  JUMP_BUFFER_STEPS,
  LAND_STEPS,
  RIDE,
  RIDE_MOVE,
} from '../balance/cat';
import type { SpeedBand } from '../balance/cat';
import type { GameInput } from '../game-input';
import type { Rect } from '../math/rect';
import type { Body } from '../physics/body';
import { createBody } from '../physics/body';
import type { Landing } from '../physics/collide';
import { dropThrough, isFree, moveBody } from '../physics/collide';
import type { Solids } from '../physics/solids';
import type { CatMode, StandingMode } from './modes';
import { activeMode, modeTuning } from './modes';

export type Facing = 1 | -1;

/**
 * What the renderer shows (the cat sheet has an animation of each name; `climb`, on a pipe or a
 * ladder, comes with the minigame that climbs).
 */
export type CatAnim =
  'idle' | 'walk' | 'sneak' | 'jumpUp' | 'fall' | 'land' | 'crouch' | 'climb' | 'ride';

/** Events carry the cat's feet: the centre of the bottom edge of its hitbox. */
export type CatEvent =
  | { readonly type: 'jumped'; readonly x: number; readonly y: number }
  | Landing
  | { readonly type: 'crouched'; readonly x: number; readonly y: number }
  | { readonly type: 'action'; readonly x: number; readonly y: number; readonly facing: Facing };

export interface Cat {
  readonly body: Body;
  /** Mode while standing, chosen by the minigame (default `platform`). */
  baseMode: StandingMode;
  /** Mode used in the last step (`sneak` while crouched). */
  mode: CatMode;
  /** Follows the last horizontal input; kept when idle. */
  facing: Facing;
  crouched: boolean;
  anim: CatAnim;
  /** Steps since the cat last started a step on the ground (0 on the ground). */
  airSteps: number;
  /** Whether coyote time applies: false after a jump or a drop-through until the next landing. */
  canCoyote: boolean;
  /** Steps since the last unused jump press, or `null` when no press is buffered. */
  jumpAge: number | null;
  /** Rising from a jump that has not been cut yet. */
  rising: boolean;
  /** Steps left of the `land` animation. */
  landSteps: number;
  /**
   * `climb` mode only (`stepClimber`): index of the pipe or ladder the cat holds. Left out
   * (undefined) everywhere else, so the states and hashes of other minigames do not change.
   */
  grip?: number | undefined;
  /** `climb` mode only: steps left before the cat may grab again. */
  regrab?: number | undefined;
}

export interface CatOptions {
  readonly facing?: Facing;
  readonly baseMode?: StandingMode;
}

/**
 * A standing cat whose feet (centre of the hitbox's bottom edge) are at `x`, `y`. Its contacts
 * are probed at once, so a cat placed on the floor starts grounded, without a landing.
 */
export function createCat(x: number, y: number, solids: Solids, options: CatOptions = {}): Cat {
  const body = createBody(x - CAT_WIDTH / 2, y - CAT_HEIGHT, CAT_WIDTH, CAT_HEIGHT);
  moveBody(body, solids); // zero velocity: only refreshes the contacts
  const baseMode = options.baseMode ?? 'platform';
  return {
    body,
    baseMode,
    mode: baseMode,
    facing: options.facing ?? 1,
    crouched: false,
    anim: 'idle',
    airSteps: 0,
    canCoyote: false,
    jumpAge: null,
    rising: false,
    landSteps: 0,
  };
}

export const catFeetX = (cat: Cat): number => cat.body.x + cat.body.w / 2;
export const catFeetY = (cat: Cat): number => cat.body.y + cat.body.h;

/** Changes the hitbox height keeping its bottom edge. */
function setHeight(body: Body, h: number): void {
  body.y += body.h - h;
  body.h = h;
}

/** Crouches on `want`; stands up when not wanted and there is room above. */
function updateCrouch(cat: Cat, want: boolean, solids: Solids, events: CatEvent[]): void {
  const { body } = cat;
  if (want && !cat.crouched) {
    setHeight(body, CAT_CROUCH_HEIGHT);
    cat.crouched = true;
    events.push({ type: 'crouched', x: catFeetX(cat), y: catFeetY(cat) });
  } else if (!want && cat.crouched) {
    const standing = { x: body.x, y: body.y + body.h - CAT_HEIGHT, w: body.w, h: CAT_HEIGHT };
    if (isFree(solids, standing)) {
      setHeight(body, CAT_HEIGHT);
      cat.crouched = false;
    }
  }
}

/** Moves `v` towards `target` by at most `rate`. */
function approach(v: number, target: number, rate: number): number {
  return v < target ? Math.min(target, v + rate) : Math.max(target, v - rate);
}

function chooseAnim(cat: Cat): CatAnim {
  const { body } = cat;
  if (!body.grounded) return body.vy < 0 ? 'jumpUp' : 'fall';
  if (cat.crouched) return body.vx !== 0 ? 'sneak' : 'crouch';
  if (body.vx !== 0) return 'walk';
  return cat.landSteps > 0 ? 'land' : 'idle';
}

/** Advances the cat by one step. Mutates `cat` and returns what happened, in order. */
export function stepCat(cat: Cat, input: GameInput, solids: Solids): CatEvent[] {
  const events: CatEvent[] = [];
  const { body } = cat;

  // Jump buffer and coyote counters.
  if (input.jumpPressed) cat.jumpAge = 0;
  else if (cat.jumpAge !== null)
    cat.jumpAge = cat.jumpAge < JUMP_BUFFER_STEPS ? cat.jumpAge + 1 : null;
  if (body.grounded) {
    cat.airSteps = 0;
    cat.canCoyote = true;
  } else {
    cat.airSteps++;
  }

  updateCrouch(cat, input.down && body.grounded, solids, events);
  cat.mode = activeMode(cat.baseMode, cat.crouched);
  const tuning = modeTuning(cat.mode);

  // Horizontal: quick acceleration and braking towards the input direction.
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir !== 0) cat.facing = dir > 0 ? 1 : -1;
  const target = dir * tuning.walkSpeed;
  const speedingUp = dir !== 0 && body.vx * dir >= 0 && Math.abs(body.vx) < tuning.walkSpeed;
  const accel = body.grounded ? tuning.accel : tuning.airAccel;
  const brake = body.grounded ? tuning.brake : tuning.airBrake;
  const rate = speedingUp ? accel : brake;
  body.vx = approach(body.vx, target, rate);

  // Jump, or drop through a one-way platform on down + jump.
  let jumped = false;
  if (cat.jumpAge !== null) {
    if (input.down && body.grounded) {
      cat.jumpAge = null;
      if (dropThrough(body, solids)) cat.canCoyote = false;
    } else if (
      tuning.jump !== null &&
      (body.grounded || (cat.canCoyote && cat.airSteps <= COYOTE_STEPS))
    ) {
      body.vy = -tuning.jump.speed;
      cat.jumpAge = null;
      cat.canCoyote = false;
      cat.rising = true;
      cat.landSteps = 0;
      jumped = true;
      events.push({ type: 'jumped', x: catFeetX(cat), y: catFeetY(cat) });
    }
  }

  // Variable height: releasing jump while rising cuts the rise.
  if (cat.rising && body.vy >= 0) cat.rising = false;
  if (cat.rising && !input.up) {
    const cut = tuning.jump?.cutSpeed ?? 0;
    body.vy = Math.max(body.vy, -cut);
    cat.rising = false;
  }

  if (!jumped) body.vy = Math.min(CAT_MAX_FALL, body.vy + CAT_GRAVITY);

  const landing = moveBody(body, solids);
  if (!body.grounded || body.vy < 0) cat.landSteps = 0;
  else if (cat.landSteps > 0) cat.landSteps--;
  if (landing) {
    cat.rising = false;
    cat.landSteps = LAND_STEPS;
    events.push(landing);
  }

  if (input.actionPressed) {
    events.push({ type: 'action', x: catFeetX(cat), y: catFeetY(cat), facing: cat.facing });
  }

  cat.anim = chooseAnim(cat);
  return events;
}

// ---------------------------------------------------------------------------------------------
// `climb` mode (SPEC §6.4, FR-15): pipes and ladders. A cat whose standing mode is `climb` grabs
// one it overlaps with up (or with down while in the air), climbs it with up and down, and jumps
// off with jump, towards the way it faces. Off a pipe it moves as `stepCat` moves it.

/** A pipe or a ladder. A cat holding it keeps its centre on the rectangle's middle line. */
export interface Climbable extends Rect {
  readonly kind: 'pipe' | 'ladder';
}

/** Events of a climbing cat that `stepCat` never emits. Positions are the cat's feet. */
export type ClimbEvent =
  | {
      readonly type: 'grabbed';
      readonly x: number;
      readonly y: number;
      readonly kind: Climbable['kind'];
    }
  | { readonly type: 'letGo'; readonly x: number; readonly y: number };

export type ClimberEvent = CatEvent | ClimbEvent;

/**
 * The index of the climbable the cat could grab now, or -1: its centre at most `grabReach` beside
 * it, its hitbox overlapping it vertically, its feet below its top.
 */
export function grabbable(cat: Cat, climbables: readonly Climbable[]): number {
  const x = catFeetX(cat);
  const feet = catFeetY(cat);
  const reach = CLIMB.grabReach;
  return climbables.findIndex(
    (c) => x >= c.x - reach && x <= c.x + c.w + reach && cat.body.y < c.y + c.h && feet > c.y,
  );
}

function grab(cat: Cat, index: number, c: Climbable, events: ClimberEvent[]): void {
  const { body } = cat;
  body.vx = 0;
  body.vy = 0;
  body.grounded = false;
  body.ground = null;
  cat.grip = index;
  cat.mode = 'climb';
  cat.rising = false;
  cat.jumpAge = null;
  cat.canCoyote = false;
  cat.landSteps = 0;
  events.push({ type: 'grabbed', x: catFeetX(cat), y: catFeetY(cat), kind: c.kind });
}

/** Stops holding on; the cat cannot grab again for `regrabSteps`. */
export function releaseGrip(cat: Cat): void {
  cat.grip = undefined;
  cat.regrab = CLIMB.regrabSteps;
}

function letGo(cat: Cat, events: ClimberEvent[]): void {
  releaseGrip(cat);
  events.push({ type: 'letGo', x: catFeetX(cat), y: catFeetY(cat) });
}

/** One step holding `c`: jump off, or climb up or down it (stopping level with its top). */
function stepClinging(
  cat: Cat,
  c: Climbable,
  input: GameInput,
  solids: Solids,
  justGrabbed: boolean,
): ClimberEvent[] {
  const events: ClimberEvent[] = [];
  const { body } = cat;
  cat.mode = 'climb';
  cat.airSteps = 0;
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir !== 0) cat.facing = dir > 0 ? 1 : -1;

  if (input.jumpPressed && !justGrabbed) {
    releaseGrip(cat);
    body.vx = cat.facing * CLIMB.jumpOffSpeed;
    body.vy = -(CLIMB_MOVE.jump?.speed ?? 0);
    cat.rising = true;
    events.push({ type: 'jumped', x: catFeetX(cat), y: catFeetY(cat) });
    const landing = moveBody(body, solids);
    if (landing) events.push(landing);
    cat.anim = chooseAnim(cat);
    return events;
  }

  // Slide sideways onto the middle line, climb with up and down.
  const offset = c.x + c.w / 2 - catFeetX(cat);
  body.vx = Math.max(-CLIMB.snapSpeed, Math.min(CLIMB.snapSpeed, offset));
  const vertical = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const feet = catFeetY(cat);
  let vy = vertical < 0 ? -CLIMB.upSpeed : vertical > 0 ? CLIMB.downSpeed : 0;
  if (feet + vy < c.y) vy = c.y - feet;
  const offTheBottom = feet + vy > c.y + c.h;
  body.vy = vy;
  // Climbing is no fall: a step onto the floor below lands from where the cat was.
  body.airTop = feet;
  const landing = moveBody(body, solids);
  if (offTheBottom || body.grounded) letGo(cat, events);
  if (landing) {
    cat.landSteps = LAND_STEPS;
    events.push(landing);
  }
  cat.anim = cat.grip === undefined ? chooseAnim(cat) : 'climb';
  return events;
}

/**
 * Advances a cat that may climb by one step: like `stepCat`, plus grabbing, climbing and jumping
 * off the pipes and ladders in `climbables` while its standing mode is `climb`.
 */
export function stepClimber(
  cat: Cat,
  input: GameInput,
  solids: Solids,
  climbables: readonly Climbable[],
): ClimberEvent[] {
  const events: ClimberEvent[] = [];
  if (cat.regrab !== undefined) cat.regrab = cat.regrab > 1 ? cat.regrab - 1 : undefined;
  let justGrabbed = false;
  const wantsGrab = input.up || (input.down && !cat.body.grounded);
  if (
    cat.grip === undefined &&
    cat.baseMode === 'climb' &&
    cat.regrab === undefined &&
    !cat.crouched &&
    wantsGrab
  ) {
    const index = grabbable(cat, climbables);
    const c = climbables[index];
    if (c !== undefined) {
      grab(cat, index, c, events);
      justGrabbed = true;
    }
  }
  const held = cat.grip === undefined ? undefined : climbables[cat.grip];
  if (held === undefined) {
    cat.grip = undefined;
    events.push(...stepCat(cat, input, solids));
    return events;
  }
  events.push(...stepClinging(cat, held, input, solids, justGrabbed));
  return events;
}

// ---------------------------------------------------------------------------------------------
// `ride` mode (SPEC §6.4, FR-20): the cat rides a vehicle that rolls towards +x. Input changes the
// vehicle, not the cat: right pushes it faster and left brakes it, within a speed band, and with
// neither it rolls towards its cruising speed (all on the ground only); jump hops the vehicle with
// the cat in it, with the same coyote time, jump buffer and cut as a jump; down ducks the cat into
// the vehicle, in the air too. A ducked cat has let go of the handle (left and right do nothing)
// and cannot hop: a jump press stays buffered until it sits up.

export type { SpeedBand } from '../balance/cat';

export interface Vehicle {
  /** The vehicle's own box, moved by the platform physics. */
  readonly body: Body;
  /** Forward speed in px/step. */
  speed: number;
}

/** A vehicle whose bottom edge is centred at `x`, `y`, rolling at `speed`; contacts probed. */
export function createVehicle(
  x: number,
  y: number,
  size: { readonly w: number; readonly h: number },
  solids: Solids,
  speed: number,
): Vehicle {
  const body = createBody(x - size.w / 2, y - size.h, size.w, size.h);
  moveBody(body, solids);
  return { body, speed };
}

/** Puts the cat in its seat: centred on the vehicle, feet `RIDE.seat` below its top. */
export function seatRider(cat: Cat, vehicle: Vehicle): void {
  const { body } = cat;
  const v = vehicle.body;
  body.x = v.x + v.w / 2 - body.w / 2;
  body.y = v.y + RIDE.seat - body.h;
  body.vx = v.vx;
  body.vy = v.vy;
  body.grounded = v.grounded;
  body.ground = v.ground;
  body.airTop = v.airTop + RIDE.seat - v.h;
}

/** A cat sitting in `vehicle`, in `ride` mode, facing the way it rolls. */
export function createRider(vehicle: Vehicle): Cat {
  const v = vehicle.body;
  const cat: Cat = {
    body: createBody(
      v.x + v.w / 2 - CAT_WIDTH / 2,
      v.y + RIDE.seat - CAT_HEIGHT,
      CAT_WIDTH,
      CAT_HEIGHT,
    ),
    baseMode: 'ride',
    mode: 'ride',
    facing: 1,
    crouched: false,
    anim: 'ride',
    airSteps: 0,
    canCoyote: false,
    jumpAge: null,
    rising: false,
    landSteps: 0,
  };
  seatRider(cat, vehicle);
  return cat;
}

/**
 * Advances a riding cat and its vehicle by one step (`ride` mode). Mutates both and returns what
 * happened; landings are the vehicle's (its feet), the other events carry the cat's feet.
 */
export function stepRider(
  cat: Cat,
  vehicle: Vehicle,
  band: SpeedBand,
  input: GameInput,
  solids: Solids,
): CatEvent[] {
  const events: CatEvent[] = [];
  const v = vehicle.body;
  cat.mode = 'ride';

  if (input.jumpPressed) cat.jumpAge = 0;
  else if (cat.jumpAge !== null)
    cat.jumpAge = cat.jumpAge < JUMP_BUFFER_STEPS ? cat.jumpAge + 1 : null;
  if (v.grounded) {
    cat.airSteps = 0;
    cat.canCoyote = true;
  } else {
    cat.airSteps++;
  }

  // Duck into the vehicle, or sit up again (the seat keeps the cat's feet where they are).
  if (input.down && !cat.crouched) {
    setHeight(cat.body, CAT_CROUCH_HEIGHT);
    cat.crouched = true;
    events.push({ type: 'crouched', x: catFeetX(cat), y: catFeetY(cat) });
  } else if (!input.down && cat.crouched) {
    setHeight(cat.body, CAT_HEIGHT);
    cat.crouched = false;
  }

  // Speed: push, brake or roll, on the ground only.
  if (v.grounded) {
    const dir = cat.crouched ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const target = dir > 0 ? band.max : dir < 0 ? band.min : band.cruise;
    const rate = dir > 0 ? RIDE.push : dir < 0 ? RIDE.brake : RIDE.roll;
    const next = approach(vehicle.speed, target, rate);
    vehicle.speed = Math.max(band.min, Math.min(band.max, next));
  }

  // Hop, with coyote time and the jump buffer; never while ducked.
  const hop = RIDE_MOVE.jump;
  let hopped = false;
  if (
    hop !== null &&
    cat.jumpAge !== null &&
    !cat.crouched &&
    (v.grounded || (cat.canCoyote && cat.airSteps <= COYOTE_STEPS))
  ) {
    v.vy = -hop.speed;
    cat.jumpAge = null;
    cat.canCoyote = false;
    cat.rising = true;
    cat.landSteps = 0;
    hopped = true;
    events.push({ type: 'jumped', x: catFeetX(cat), y: catFeetY(cat) });
  }
  if (cat.rising && v.vy >= 0) cat.rising = false;
  if (cat.rising && !input.up) {
    v.vy = Math.max(v.vy, -(hop?.cutSpeed ?? 0));
    cat.rising = false;
  }
  if (!hopped) v.vy = Math.min(CAT_MAX_FALL, v.vy + CAT_GRAVITY);

  v.vx = vehicle.speed;
  const landing = moveBody(v, solids);
  if (!v.grounded || v.vy < 0) cat.landSteps = 0;
  else if (cat.landSteps > 0) cat.landSteps--;
  if (landing) {
    cat.rising = false;
    cat.landSteps = LAND_STEPS;
    events.push(landing);
  }
  seatRider(cat, vehicle);

  if (input.actionPressed) {
    events.push({ type: 'action', x: catFeetX(cat), y: catFeetY(cat), facing: cat.facing });
  }
  cat.anim = !v.grounded ? (v.vy < 0 ? 'jumpUp' : 'fall') : cat.crouched ? 'crouch' : 'ride';
  return events;
}
