// Vision cones (SPEC §6.5). Side view, so a cone is a horizontal wedge: from the eye, along the
// watcher's facing, up to `range`, with a half-height growing linearly from `nearHalf` at the eye
// to `farHalf` at the range. A point is inside if 0 < dx·facing ≤ range and
// |dy| ≤ nearHalf + (farHalf − nearHalf)·|dx|/range. Line of sight is blocked by occluder
// rectangles (segment–rectangle test). Arithmetic only (NFR-1).
import type { Rect } from '../math/rect';
import { segmentIntersectsRect } from '../math/rect';
import type { Vec2 } from '../math/vec';

export type Facing = 1 | -1;

/** The size of a cone; each stealth minigame keeps one per difficulty in its balance file. */
export interface ConeShape {
  /** How far the watcher sees along its facing, in px. */
  readonly range: number;
  /** Half-height of the wedge at the eye and at the range, in px. */
  readonly nearHalf: number;
  readonly farHalf: number;
}

export interface Cone extends ConeShape {
  readonly eye: Vec2;
  readonly facing: Facing;
}

export function createCone(eye: Vec2, facing: Facing, shape: ConeShape): Cone {
  const { range, nearHalf, farHalf } = shape;
  if (
    ![eye.x, eye.y, range, nearHalf, farHalf].every(Number.isFinite) ||
    range <= 0 ||
    nearHalf < 0 ||
    farHalf < 0
  ) {
    throw new Error(`invalid cone: range ${range}, half-heights ${nearHalf}..${farHalf}`);
  }
  return { eye: { x: eye.x, y: eye.y }, facing, range, nearHalf, farHalf };
}

/** How far `p` lies along the cone's facing (negative behind the eye). */
export const coneDepth = (cone: Cone, p: Vec2): number => (p.x - cone.eye.x) * cone.facing;

/** Half-height of the wedge at `depth` (0 … range). */
export const halfHeightAt = (cone: Cone, depth: number): number =>
  cone.nearHalf + ((cone.farHalf - cone.nearHalf) * depth) / cone.range;

/** True when `p` lies inside the wedge (occluders are not considered). */
export function inCone(cone: Cone, p: Vec2): boolean {
  const depth = coneDepth(cone, p);
  if (!(depth > 0 && depth <= cone.range)) return false;
  return Math.abs(p.y - cone.eye.y) <= halfHeightAt(cone, depth);
}

/**
 * True when no occluder touches the segment from `eye` to `p`. A segment that only grazes an
 * occluder's edge counts as blocked; so does a point inside an occluder. Levels keep eyes outside
 * occluders.
 */
export function lineOfSight(eye: Vec2, p: Vec2, occluders: readonly Rect[]): boolean {
  for (const occluder of occluders) {
    if (segmentIntersectsRect(eye, p, occluder)) return false;
  }
  return true;
}

export type SightPointName = 'head' | 'centre' | 'tail';

export interface SightPoint {
  readonly name: SightPointName;
  readonly x: number;
  readonly y: number;
}

/**
 * The three points of a hitbox a watcher looks for: the head (front edge, a quarter of the
 * height from the top), the centre, and the tail (back edge, half height). `facing` is the
 * direction the cat faces.
 */
export function sightPoints(hitbox: Rect, facing: Facing): readonly SightPoint[] {
  const front = facing === 1 ? hitbox.x + hitbox.w : hitbox.x;
  const back = facing === 1 ? hitbox.x : hitbox.x + hitbox.w;
  const midY = hitbox.y + hitbox.h / 2;
  return [
    { name: 'head', x: front, y: hitbox.y + hitbox.h / 4 },
    { name: 'centre', x: hitbox.x + hitbox.w / 2, y: midY },
    { name: 'tail', x: back, y: midY },
  ];
}

/** What a watcher sees of the cat: its nearest visible point and how far along the cone it is. */
export interface Sight {
  readonly point: SightPoint;
  /** Depth of `point` along the cone (dx·facing), in px: what the distance bands measure. */
  readonly distance: number;
}

/**
 * The nearest of `points` that is inside the cone with a clear line of sight from the eye, or
 * `null` when none is. On equal depth the earlier point wins (head, centre, tail).
 */
export function seePoints(
  cone: Cone,
  points: readonly SightPoint[],
  occluders: readonly Rect[],
): Sight | null {
  let best: Sight | null = null;
  for (const point of points) {
    if (!inCone(cone, point)) continue;
    const distance = coneDepth(cone, point);
    if (best !== null && distance >= best.distance) continue;
    if (!lineOfSight(cone.eye, point, occluders)) continue;
    best = { point, distance };
  }
  return best;
}

/** `seePoints` on the head, centre and tail of `hitbox`. */
export const seeHitbox = (
  cone: Cone,
  hitbox: Rect,
  facing: Facing,
  occluders: readonly Rect[],
): Sight | null => seePoints(cone, sightPoints(hitbox, facing), occluders);
