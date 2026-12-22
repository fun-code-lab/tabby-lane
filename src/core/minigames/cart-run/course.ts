// The course of Trolley Dash (FR-20), built once from the attempt's seed: a run-in, then segments
// picked by the level's weights with a rolled gap of empty ramp between them, a run-out and the
// gate. Each segment is a hand-made pattern of obstacles with room for the moves it needs, so any
// course leaves a passable line: obstacles are never closer than a hop at the top of the band
// needs to land before the next one, and a car's lights come on early enough to brake.
import type { CartRunBalance, SegmentKind } from '../../balance/cart-run';
import { CAR_REVERSE_STEPS, SEGMENT_KINDS } from '../../balance/cart-run';
import { RIDE } from '../../balance/cat';
import type { Rect } from '../../math/rect';
import { createRng } from '../../math/rng';
import type { ObstacleKind } from './world';
import {
  BARRIER,
  CAR,
  CONE,
  GROUND_Y,
  KERB,
  obstacleRect,
  RUN_IN,
  RUN_OUT,
  START_X,
} from './world';

/** A can floats this high above the ramp (its centre): only a full hop reaches it. */
export const CAN_LIFT = 56;

interface Piece {
  readonly kind: ObstacleKind | 'puddle';
  /** Left edge from the segment's start. */
  readonly dx: number;
  /** Width of a puddle. */
  readonly w?: number;
}

interface Template {
  readonly pieces: readonly Piece[];
  /** Where the segment's can floats (its centre's x from the segment's start), when it has one. */
  readonly canDx: number;
  readonly length: number;
}

const single = (kind: ObstacleKind, w: number, canDx: number, length = w): Template => ({
  pieces: [{ kind, dx: 0 }],
  canDx,
  length,
});

/**
 * Every segment but the car. Two obstacles of one segment stand `spacing` px apart (the level's
 * `comboSpacing`), edge to edge.
 */
function template(kind: Exclude<SegmentKind, 'car'>, spacing: number): Template {
  switch (kind) {
    case 'cone':
      return single('cone', CONE.w, CONE.w / 2);
    case 'kerb':
      return single('kerb', KERB.w, KERB.w / 2);
    case 'barrier':
      // The can is past the barrier: hop for it too early and the cat hits the arm.
      return single('barrier', BARRIER.w, BARRIER.w + 66, BARRIER.w + 70);
    case 'puddle':
      return { pieces: [{ kind: 'puddle', dx: 0, w: 48 }], canDx: 24, length: 48 };
    case 'cones': {
      const second = CONE.w + spacing;
      return {
        pieces: [
          { kind: 'cone', dx: 0 },
          { kind: 'cone', dx: second },
        ],
        canDx: second + CONE.w / 2,
        length: second + CONE.w,
      };
    }
    case 'kerbBarrier': {
      const second = KERB.w + spacing;
      return {
        pieces: [
          { kind: 'kerb', dx: 0 },
          { kind: 'barrier', dx: second },
        ],
        canDx: KERB.w / 2,
        length: second + BARRIER.w,
      };
    }
    case 'barrierCone': {
      const second = BARRIER.w + spacing;
      return {
        pieces: [
          { kind: 'barrier', dx: 0 },
          { kind: 'cone', dx: second },
        ],
        canDx: second + CONE.w / 2,
        length: second + CONE.w,
      };
    }
    case 'puddleKerb': {
      // Splash through the puddle and the trolley is slow for the kerb; hop the puddle and it is not.
      const second = 40 + spacing;
      return {
        pieces: [
          { kind: 'puddle', dx: 0, w: 40 },
          { kind: 'kerb', dx: second },
        ],
        canDx: second + KERB.w / 2,
        length: second + KERB.w,
      };
    }
  }
}

/** A car segment: empty ramp to brake on, the car's bay, then its can past the bay. */
const CAR_LEAD_MARGIN = 16;
const CAR_CAN_DX = 40;
const CAR_TAIL = 48;

export interface CourseObstacle {
  readonly id: number;
  readonly kind: ObstacleKind;
  readonly x: number;
  readonly rect: Rect;
}

export interface CoursePuddle {
  readonly id: number;
  readonly x: number;
  readonly w: number;
}

export interface CourseCar {
  readonly id: number;
  /** Left edge of the car's box when it is out in the lane. */
  readonly x: number;
  /** The car's lights come on when the trolley's front reaches this x. */
  readonly triggerX: number;
}

export interface CourseCan {
  readonly x: number;
  readonly y: number;
}

export interface CourseSegment {
  readonly kind: SegmentKind;
  readonly x: number;
  readonly length: number;
}

export interface Course {
  readonly segments: readonly CourseSegment[];
  readonly obstacles: readonly CourseObstacle[];
  readonly puddles: readonly CoursePuddle[];
  readonly cars: readonly CourseCar[];
  readonly cans: readonly CourseCan[];
  /** The trolley's front reaching this x is the clear (the gate at the bottom of the ramp). */
  readonly gateX: number;
}

/** Steps from the lights coming on to the last step the car blocks the lane. */
export const carBlockEnd = (t: CartRunBalance): number =>
  t.warningSteps + CAR_REVERSE_STEPS + t.carOutSteps + CAR_REVERSE_STEPS / 2;

/**
 * How far a trolley rolls from the lights coming on to the last step the car blocks the lane, if
 * it starts at `speed` up to one step past the trigger and brakes from `react` steps after the
 * lights to the bottom of the band. The car's lights come on at least that far ahead of it (plus
 * 2 px), so its front is then still at the car's edge or behind it.
 */
export function brakingDistance(t: CartRunBalance, speed: number, react: number): number {
  let v = speed;
  let x = v;
  const end = carBlockEnd(t);
  for (let i = 1; i <= end; i++) {
    if (i > react) v = Math.max(t.band.min, v - RIDE.brake);
    x += v;
  }
  return Math.ceil(x) + 2;
}

/**
 * How far ahead of a car its lights come on: braking `react` steps after them is just in time for
 * a trolley that rolls at the cruising speed (or slower). A trolley pushed faster may not stop in
 * time: speeding past the bays is the risk.
 */
export const carTriggerDistance = (t: CartRunBalance, react: number): number =>
  brakingDistance(t, t.band.cruise, react);

/** Five cans, one each on segments spread along the course (FR-20: 5 cans along the route). */
export const CAN_COUNT = 5;

function pickKind(r: number, t: CartRunBalance): SegmentKind {
  const total = SEGMENT_KINDS.reduce((sum, k) => sum + t.weights[k], 0);
  let left = r * total;
  for (const kind of SEGMENT_KINDS) {
    left -= t.weights[kind];
    if (left < 0 && t.weights[kind] > 0) return kind;
  }
  // Rounding: the last kind with a weight.
  const last = SEGMENT_KINDS.filter((k) => t.weights[k] > 0).at(-1);
  if (last === undefined) throw new Error('cart-run: no segment kind has a weight');
  return last;
}

export function buildCourse(seed: number, t: CartRunBalance): Course {
  const rng = createRng(seed).fork('cart-run:course');
  const carLead = carTriggerDistance(t, t.reactSteps + t.carSlack) + CAR_LEAD_MARGIN;
  const carLength = carLead + CAR.w + CAR_TAIL;
  const start = START_X + RUN_IN;
  const end = start + t.courseLength;

  const segments: CourseSegment[] = [];
  const obstacles: CourseObstacle[] = [];
  const puddles: CoursePuddle[] = [];
  const cars: CourseCar[] = [];
  /** Where each segment's can would float. */
  const canSpots: CourseCan[] = [];

  let x = start;
  for (;;) {
    const kind = pickKind(rng.next(), t);
    const shape = kind === 'car' ? null : template(kind, t.comboSpacing);
    const length = shape === null ? carLength : shape.length;
    if (x + length > end) break;
    segments.push({ kind, x, length });
    if (shape === null) {
      const carX = x + carLead;
      const d = carTriggerDistance(t, t.reactSteps + rng.int(0, t.carSlack));
      cars.push({ id: cars.length, x: carX, triggerX: carX - d });
      canSpots.push({ x: carX + CAR.w + CAR_CAN_DX, y: GROUND_Y - CAN_LIFT });
    } else {
      for (const piece of shape.pieces) {
        const px = x + piece.dx;
        if (piece.kind === 'puddle') {
          puddles.push({ id: puddles.length, x: px, w: piece.w ?? 0 });
        } else {
          const rect = obstacleRect(piece.kind, px);
          obstacles.push({ id: obstacles.length, kind: piece.kind, x: px, rect });
        }
      }
      canSpots.push({ x: x + shape.canDx, y: GROUND_Y - CAN_LIFT });
    }
    x += length + rng.int(t.gap[0], t.gap[1]);
  }
  if (segments.length < CAN_COUNT) throw new Error('cart-run: the course is too short for 5 cans');
  const cans = Array.from({ length: CAN_COUNT }, (_, k) => {
    const spot = canSpots[Math.floor(((k + 0.5) * segments.length) / CAN_COUNT)];
    if (spot === undefined) throw new Error('cart-run: missing can spot');
    return spot;
  });
  const last = segments.at(-1);
  const gateX = (last === undefined ? start : last.x + last.length) + RUN_OUT;
  return { segments, obstacles, puddles, cars, cans, gateX };
}
