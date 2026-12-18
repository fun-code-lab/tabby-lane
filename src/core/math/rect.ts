// Axis-aligned rectangles and segments. Touching edges do not count as overlap.
import type { Vec2 } from './vec';
import { cross, sub } from './vec';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
export const right = (r: Rect): number => r.x + r.w;
export const bottom = (r: Rect): number => r.y + r.h;

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a);
}

/** True when `inner` lies entirely inside `outer` (edges may touch). */
export function containsRect(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    right(inner) <= right(outer) &&
    bottom(inner) <= bottom(outer)
  );
}

/** Point inside the rectangle: left/top edges included, right/bottom excluded. */
export function containsPoint(r: Rect, p: Vec2): boolean {
  return p.x >= r.x && p.x < right(r) && p.y >= r.y && p.y < bottom(r);
}

export function translate(r: Rect, dx: number, dy: number): Rect {
  return { x: r.x + dx, y: r.y + dy, w: r.w, h: r.h };
}

export function inflate(r: Rect, d: number): Rect {
  return { x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d };
}

/** Overlapping area, or `null` when the rectangles do not overlap. */
export function intersection(a: Rect, b: Rect): Rect | null {
  if (!overlaps(a, b)) return null;
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return { x, y, w: Math.min(right(a), right(b)) - x, h: Math.min(bottom(a), bottom(b)) - y };
}

/** True when segment a1-a2 crosses (or touches) segment b1-b2. */
export function segmentsIntersect(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const d1 = cross(sub(b2, b1), sub(a1, b1));
  const d2 = cross(sub(b2, b1), sub(a2, b1));
  const d3 = cross(sub(a2, a1), sub(b1, a1));
  const d4 = cross(sub(a2, a1), sub(b2, a1));
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  const onSeg = (p: Vec2, q: Vec2, r: Vec2): boolean =>
    r.x >= Math.min(p.x, q.x) &&
    r.x <= Math.max(p.x, q.x) &&
    r.y >= Math.min(p.y, q.y) &&
    r.y <= Math.max(p.y, q.y);
  return (
    (d1 === 0 && onSeg(b1, b2, a1)) ||
    (d2 === 0 && onSeg(b1, b2, a2)) ||
    (d3 === 0 && onSeg(a1, a2, b1)) ||
    (d4 === 0 && onSeg(a1, a2, b2))
  );
}

/** True when segment p1-p2 touches the rectangle (an endpoint inside counts). */
export function segmentIntersectsRect(p1: Vec2, p2: Vec2, r: Rect): boolean {
  const inside = (p: Vec2): boolean =>
    p.x >= r.x && p.x <= right(r) && p.y >= r.y && p.y <= bottom(r);
  if (inside(p1) || inside(p2)) return true;
  const tl = { x: r.x, y: r.y };
  const tr = { x: right(r), y: r.y };
  const br = { x: right(r), y: bottom(r) };
  const bl = { x: r.x, y: bottom(r) };
  return (
    segmentsIntersect(p1, p2, tl, tr) ||
    segmentsIntersect(p1, p2, tr, br) ||
    segmentsIntersect(p1, p2, br, bl) ||
    segmentsIntersect(p1, p2, bl, tl)
  );
}
