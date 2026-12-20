// The bottle cap's body (FR-14): it slides with the friction of what it is on (tiles slide, rugs
// brake), rolls down ramps and leaves their top in a hop, bounces off walls, risers, furniture and
// the ceiling losing energy (the angle mirrored), drops off steps and bounces on landing. Arithmetic
// only (NFR-1). Moves are split into sub-steps of at most 1 px, so nothing is tunnelled through.
//
// The gap under the furniture is the hole: a cap sliding there on the floor at `CAPTURE_SPEED` or
// slower stays (`isCaptured`).
import {
  AIM_ANGLES,
  BOUNCE_MIN,
  CAP_FRICTION,
  CAP_GRAVITY,
  CAP_MAX_FALL,
  CAPTURE_SPEED,
  FLOOR_RESTITUTION,
  MAX_ROLL_STEPS,
  SHOT_SPEED_MAX,
  SHOT_SPEED_MIN,
  WALL_RESTITUTION,
} from '../../balance/cap-golf';
import type { CapSurface } from '../../balance/cap-golf';
import type { Rect } from '../../math/rect';
import { overlaps } from '../../math/rect';
import type { Course, FloorPiece } from './world';
import { CEILING_Y, heightOn, pieceAt, slopeOf } from './world';

/** The cap's box, seen from the side. */
export const CAP_W = 6;
export const CAP_H = 3;
const HW = CAP_W / 2;
/** Longest move of one sub-step. */
const SUB_PX = 1;
const EPS = 1e-6;
/** The floor falling away by more than this under a sliding cap sends it into the air. */
const LAUNCH_EPS = 0.01;
/** A cap that leaves the floor over a drop deeper than this has fallen off a step. */
const DROP_PX = 2;

export type Facing = 1 | -1;

export interface Cap {
  /** Centre of the bottom edge. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Sliding on the floor or on the furniture (else in the air). */
  grounded: boolean;
  /** False once it has come to rest. */
  moving: boolean;
  /** Steps since it was last set moving. */
  rollSteps: number;
}

export type CapEvent =
  | {
      readonly type: 'capBounce';
      readonly x: number;
      readonly y: number;
      readonly kind: 'wall' | 'floor' | 'ceiling';
      /** Speed before the bounce (px/step). */
      readonly speed: number;
    }
  | {
      readonly type: 'capLand';
      readonly x: number;
      readonly y: number;
      readonly surface: CapSurface;
    }
  | { readonly type: 'capDrop'; readonly x: number; readonly y: number };

/** A cap resting with its bottom centre at `x`, `y`. */
export const restingCap = (x: number, y: number): Cap => ({
  x,
  y,
  vx: 0,
  vy: 0,
  grounded: true,
  moving: false,
  rollSteps: 0,
});

export const capRect = (cap: Cap): Rect => ({
  x: cap.x - HW,
  y: cap.y - CAP_H,
  w: CAP_W,
  h: CAP_H,
});

/** Swat speed for a power bar level from 0 to 1. */
export const shotSpeed = (power: number): number =>
  SHOT_SPEED_MIN + (SHOT_SPEED_MAX - SHOT_SPEED_MIN) * power;

/** Sets a resting cap moving: `angle` indexes `AIM_ANGLES`, `power` is the bar's level. */
export function launchCap(cap: Cap, facing: Facing, angle: number, power: number): void {
  const dir = AIM_ANGLES[angle];
  if (dir === undefined) throw new Error(`no aim angle ${String(angle)}`);
  const speed = shotSpeed(power);
  cap.vx = facing * dir.x * speed;
  cap.vy = dir.y * speed;
  cap.grounded = cap.vy === 0;
  cap.moving = true;
  cap.rollSteps = 0;
}

/** What holds the cap up at `x` when its bottom is at `bottom`: height, surface and slope. */
interface Support {
  readonly y: number;
  readonly surface: CapSurface;
  readonly slope: number;
}

/**
 * The highest floor under the cap's box (its edges and any piece corner between them), or the top
 * of the furniture when the cap is over it. Surface and slope come from the piece under its centre.
 */
export function supportAt(course: Course, x: number, bottom: number): Support {
  const left = x - HW + EPS;
  const right = x + HW - EPS;
  const centre: FloorPiece = pieceAt(course.floor, x);
  let y = Math.min(heightOn(pieceAt(course.floor, left), left), heightOn(centre, x));
  y = Math.min(y, heightOn(pieceAt(course.floor, right), right));
  for (let i = 1; i < course.floor.length; i++) {
    const p = course.floor[i];
    const before = course.floor[i - 1];
    if (p === undefined || before === undefined) continue;
    if (p.x0 > left && p.x0 < right) y = Math.min(y, p.y0, before.y1);
  }
  let surface = centre.surface;
  let slope = slopeOf(centre);
  for (const b of course.blocks) {
    if (right > b.x && left < b.x + b.w && bottom <= b.top + EPS && b.top < y) {
      y = b.top;
      surface = b.surface;
      slope = 0;
    }
  }
  return { y, surface, slope };
}

/** The lowest underside above a cap whose top is at `top`: the ceiling or the furniture's bottom. */
function ceilingAt(course: Course, x: number, top: number): number {
  let y = CEILING_Y;
  for (const b of course.blocks) {
    if (x + HW > b.x && x - HW < b.x + b.w && b.bottom <= top + EPS && b.bottom > y) y = b.bottom;
  }
  return y;
}

/**
 * The cap's centre x where moving from `x` to `nx` it first touches a wall, or `null`. Only walls
 * that overlap the cap's box vertically (strictly) count, so a cap sliding over the top of a riser
 * or under the furniture passes.
 */
function wallHit(
  course: Course,
  x: number,
  nx: number,
  top: number,
  bottom: number,
): number | null {
  let hit: number | null = null;
  if (nx > x) {
    const from = x + HW;
    const to = nx + HW;
    for (const w of course.walls) {
      if (w.x >= from - EPS && w.x < to && top < w.bottom && bottom > w.top) {
        const c = w.x - HW;
        if (hit === null || c < hit) hit = c;
      }
    }
  } else if (nx < x) {
    const from = x - HW;
    const to = nx - HW;
    for (const w of course.walls) {
      if (w.x <= from + EPS && w.x > to && top < w.bottom && bottom > w.top) {
        const c = w.x + HW;
        if (hit === null || c > hit) hit = c;
      }
    }
  }
  return hit;
}

const speedOf = (cap: Cap): number => Math.sqrt(cap.vx * cap.vx + cap.vy * cap.vy);

function bounceOffWall(cap: Cap, at: number, out: CapEvent[] | null): void {
  out?.push({ type: 'capBounce', x: at, y: cap.y, kind: 'wall', speed: speedOf(cap) });
  cap.x = at;
  cap.vx = -cap.vx * WALL_RESTITUTION;
  cap.vy = cap.vy * WALL_RESTITUTION;
}

function stop(cap: Cap): void {
  cap.vx = 0;
  cap.vy = 0;
  cap.moving = false;
}

/** Moves `v` towards 0 by at most `rate`. */
const brake = (v: number, rate: number): number =>
  v > 0 ? Math.max(0, v - rate) : Math.min(0, v + rate);

/** Whether the cap overlaps the can's box. */
const touchesCan = (cap: Cap, course: Course): boolean => overlaps(capRect(cap), course.can);

/** One step on the floor (or a furniture top). Returns true if the cap touched the can. */
function stepSliding(cap: Cap, course: Course, out: CapEvent[] | null): boolean {
  const here = supportAt(course, cap.x, cap.y);
  let slope = here.slope;
  // Gravity along a ramp pushes downhill; friction then brakes towards a stop. A cap that comes
  // to a stop on a slope steeper than its friction holds starts sliding back down at once.
  const push = (CAP_GRAVITY * slope) / (1 + slope * slope);
  const friction = CAP_FRICTION[here.surface];
  cap.vx = brake(cap.vx + push, friction);
  if (cap.vx === 0 && Math.abs(push) > friction) cap.vx = push - Math.sign(push) * friction;
  if (cap.vx === 0) {
    stop(cap);
    return touchesCan(cap, course);
  }
  let can = false;
  const n = Math.ceil(Math.abs(cap.vx) / SUB_PX);
  const dx = cap.vx / n;
  for (let i = 0; i < n; i++) {
    const nx = cap.x + dx;
    const wall = wallHit(course, cap.x, nx, cap.y - CAP_H, cap.y);
    if (wall !== null) {
      bounceOffWall(cap, wall, out);
      can = can || touchesCan(cap, course);
      break;
    }
    const next = supportAt(course, nx, cap.y);
    if (next.y > cap.y + slope * dx + LAUNCH_EPS) {
      // The floor falls away faster than the cap follows it: off a ramp's top or a step.
      if (next.y - cap.y > DROP_PX) out?.push({ type: 'capDrop', x: nx, y: cap.y });
      cap.x = nx;
      cap.vy = slope * cap.vx;
      cap.grounded = false;
      can = can || touchesCan(cap, course);
      break;
    }
    cap.x = nx;
    cap.y = next.y;
    slope = next.slope;
    can = can || touchesCan(cap, course);
  }
  return can;
}

/** One step in the air. Returns true if the cap touched the can. */
function stepFlying(cap: Cap, course: Course, out: CapEvent[] | null): boolean {
  cap.vy = Math.min(cap.vy + CAP_GRAVITY, CAP_MAX_FALL);
  let can = false;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(cap.vx), Math.abs(cap.vy)) / SUB_PX));
  for (let i = 0; i < n; i++) {
    if (cap.vx !== 0) {
      const nx = cap.x + cap.vx / n;
      const wall = wallHit(course, cap.x, nx, cap.y - CAP_H, cap.y);
      if (wall !== null) bounceOffWall(cap, wall, out);
      else cap.x = nx;
    }
    const ny = cap.y + cap.vy / n;
    if (cap.vy > 0) {
      const under = supportAt(course, cap.x, cap.y);
      if (ny >= under.y) {
        cap.y = under.y;
        const up = cap.vy * FLOOR_RESTITUTION[under.surface];
        if (up >= BOUNCE_MIN) {
          out?.push({ type: 'capBounce', x: cap.x, y: cap.y, kind: 'floor', speed: speedOf(cap) });
          cap.vy = -up;
        } else {
          out?.push({ type: 'capLand', x: cap.x, y: cap.y, surface: under.surface });
          cap.vy = 0;
          cap.grounded = true;
          can = can || touchesCan(cap, course);
          break;
        }
      } else {
        cap.y = ny;
      }
    } else if (cap.vy < 0) {
      const above = ceilingAt(course, cap.x, cap.y - CAP_H);
      if (ny - CAP_H <= above) {
        out?.push({ type: 'capBounce', x: cap.x, y: cap.y, kind: 'ceiling', speed: speedOf(cap) });
        cap.y = above + CAP_H;
        cap.vy = -cap.vy * WALL_RESTITUTION;
        cap.vx = cap.vx * WALL_RESTITUTION;
      } else {
        cap.y = ny;
      }
    }
    can = can || touchesCan(cap, course);
  }
  return can;
}

/**
 * Advances a moving cap by one step, pushing what happened to `out` (pass `null` to skip the
 * events, as the bots' planning does). Returns true if the cap touched the can during the step.
 */
export function stepCap(cap: Cap, course: Course, out: CapEvent[] | null): boolean {
  if (!cap.moving) return false;
  cap.rollSteps++;
  const can = cap.grounded ? stepSliding(cap, course, out) : stepFlying(cap, course, out);
  if (cap.rollSteps >= MAX_ROLL_STEPS && cap.grounded) stop(cap);
  return can;
}

/** Whether the cap has come to rest. */
export const isResting = (cap: Cap): boolean => !cap.moving;

/** Whether the cap is under the furniture, on the floor, slow enough to stay: holed. */
export function isCaptured(cap: Cap, course: Course): boolean {
  const { gap } = course;
  return (
    cap.grounded &&
    cap.x >= gap.x0 &&
    cap.x <= gap.x1 &&
    Math.abs(cap.y - gap.y) < EPS &&
    Math.abs(cap.vx) <= CAPTURE_SPEED
  );
}

/** Where a shot ends, played on the cap alone (no dog). */
export interface ShotOutcome {
  readonly holed: boolean;
  /** Where the cap ends (in the gap when holed). */
  readonly x: number;
  readonly y: number;
  /** Steps from the swat until it rests or is holed (the swat's step counts). */
  readonly steps: number;
  /** Whether it touched the can on the way. */
  readonly can: boolean;
}

/**
 * Plays a swat from a cap resting at `x`, `y` until it rests or is holed, in exactly the order the
 * minigame's step uses, so the outcome matches play unless the dog interferes.
 */
export function simulateShot(
  course: Course,
  x: number,
  y: number,
  facing: Facing,
  angle: number,
  power: number,
): ShotOutcome {
  const cap = restingCap(x, y);
  launchCap(cap, facing, angle, power);
  let can = false;
  let steps = 0;
  while (cap.moving) {
    steps++;
    if (stepCap(cap, course, null)) can = true;
    if (isCaptured(cap, course)) return { holed: true, x: cap.x, y: cap.y, steps, can };
  }
  return { holed: false, x: cap.x, y: cap.y, steps, can };
}
