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
  CAT_HEIGHT,
  CAT_MAX_FALL,
  CAT_WIDTH,
  COYOTE_STEPS,
  JUMP_BUFFER_STEPS,
  LAND_STEPS,
} from '../balance/cat';
import type { GameInput } from '../game-input';
import type { Body } from '../physics/body';
import { createBody } from '../physics/body';
import type { Landing } from '../physics/collide';
import { dropThrough, isFree, moveBody } from '../physics/collide';
import type { Solids } from '../physics/solids';
import type { CatMode, StandingMode } from './modes';
import { activeMode, modeTuning } from './modes';

export type Facing = 1 | -1;

/** What the renderer shows (the cat sheet has an animation of each name). */
export type CatAnim = 'idle' | 'walk' | 'sneak' | 'jumpUp' | 'fall' | 'land' | 'crouch';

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
