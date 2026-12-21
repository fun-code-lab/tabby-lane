// Axis-separated movement of a body against solids and one-way platforms (SPEC §6.4).
//
// Each axis is swept: the body stops at the first solid edge between its old and new position,
// so it never tunnels, whatever its speed. Overlap is strict (touching edges do not overlap),
// and a body that starts outside every solid ends outside every solid.
import type { Rect } from '../math/rect';
import type { Body } from './body';
import type { Solid, Solids, Surface } from './solids';

/** Distance under which a body counts as touching a surface. */
export const CONTACT_EPS = 1e-6;

/** Emitted when a body that was in the air comes to stand on something. */
export interface Landing {
  readonly type: 'landed';
  /** Centre of the body's bottom edge. */
  readonly x: number;
  readonly y: number;
  readonly surface: Surface;
  /** Pixels between the highest point of the airborne phase and the landing point (≥ 0). */
  readonly fallHeight: number;
}

/** Largest position `p` such that `p + size` does not pass `edge` (exact even with fractions). */
function before(edge: number, size: number): number {
  let p = edge - size;
  while (p + size > edge) p -= Math.max(Math.abs(p), Math.abs(edge)) * Number.EPSILON;
  return p;
}

const ignoredByDrop = (s: Solid, dropY: number | null): boolean =>
  s.oneWay && dropY !== null && s.y <= dropY + CONTACT_EPS;

function moveX(body: Body, solids: Solids): void {
  const { y, w, h, vx } = body;
  if (vx === 0) return;
  const left = body.x;
  const right = left + w;
  const bottom = y + h;
  let target = left + vx;
  let blocked = false;
  for (const s of solids) {
    if (s.oneWay || !(s.y < bottom && y < s.y + s.h)) continue;
    if (vx > 0) {
      if (s.x >= right && s.x < target + w) {
        target = before(s.x, w);
        blocked = true;
      }
    } else {
      const sr = s.x + s.w;
      if (sr <= left && sr > target) {
        target = sr;
        blocked = true;
      }
    }
  }
  body.x = target;
  if (blocked) body.vx = 0;
}

function moveY(body: Body, solids: Solids): void {
  const { x, w, h, vy, dropY } = body;
  if (vy === 0) return;
  const top = body.y;
  const bottom = top + h;
  const right = x + w;
  let target = top + vy;
  let blocked = false;
  for (const s of solids) {
    if (!(s.x < right && x < s.x + s.w)) continue;
    if (vy > 0) {
      const ahead = s.oneWay
        ? s.y >= bottom - CONTACT_EPS && !ignoredByDrop(s, dropY)
        : s.y >= bottom;
      if (ahead && s.y < target + h) {
        target = before(s.y, h);
        blocked = true;
      }
    } else if (!s.oneWay) {
      const sb = s.y + s.h;
      if (sb <= top && sb > target) {
        target = sb;
        blocked = true;
      }
    }
  }
  body.y = target;
  if (blocked) body.vy = 0;
}

/** Updates grounded, ground surface, ceiling and wall contacts from the body's position. */
function probe(body: Body, solids: Solids, movedUp: boolean): void {
  const { x, y, w, h, dropY } = body;
  const right = x + w;
  const bottom = y + h;
  let ground: Surface | null = null;
  let support = 0;
  let ceiling = false;
  let wallLeft = false;
  let wallRight = false;
  for (const s of solids) {
    const sr = s.x + s.w;
    const sb = s.y + s.h;
    if (s.x < right && x < sr) {
      if (!movedUp && Math.abs(s.y - bottom) <= CONTACT_EPS && !ignoredByDrop(s, dropY)) {
        // Standing across two solids: the wider support gives the surface (first one on a tie).
        const width = Math.min(right, sr) - Math.max(x, s.x);
        if (width > support) {
          support = width;
          ground = s.surface;
        }
      }
      if (!s.oneWay && Math.abs(sb - y) <= CONTACT_EPS) ceiling = true;
    }
    if (!s.oneWay && s.y < bottom && y < sb) {
      if (Math.abs(sr - x) <= CONTACT_EPS) wallLeft = true;
      if (Math.abs(s.x - right) <= CONTACT_EPS) wallRight = true;
    }
  }
  body.grounded = ground !== null;
  body.ground = ground;
  body.ceiling = ceiling;
  body.wallLeft = wallLeft;
  body.wallRight = wallRight;
}

// Scratch list reused by every `moveBody` call (no allocation per step). Safe: the simulation is
// single-threaded and nothing re-enters `moveBody` while it runs.
const scratch: Solid[] = [];

/**
 * The solids that touch the box swept by this move (plus the contact distance), in their
 * original order. Only these can block the body or touch it afterwards.
 */
function nearby(body: Body, solids: Solids): Solids {
  const { x, y, w, h, vx, vy } = body;
  const pad = 2 * CONTACT_EPS;
  const x0 = Math.min(x, x + vx) - pad;
  const x1 = Math.max(x, x + vx) + w + pad;
  const y0 = Math.min(y, y + vy) - pad;
  const y1 = Math.max(y, y + vy) + h + pad;
  scratch.length = 0;
  for (const s of solids) {
    if (s.x <= x1 && x0 <= s.x + s.w && s.y <= y1 && y0 <= s.y + s.h) scratch.push(s);
  }
  return scratch;
}

/**
 * Moves the body by its velocity, X first then Y, stopping at solids (and at one-way platforms
 * when falling onto them from above). Zeroes the blocked velocity components, refreshes the
 * contacts and returns a landing when the body has just come to stand on something.
 */
export function moveBody(body: Body, solids: Solids): Landing | null {
  const wasGrounded = body.grounded;
  const movedUp = body.vy < 0;
  const near = nearby(body, solids);
  moveX(body, near);
  moveY(body, near);
  probe(body, near, movedUp);

  const bottom = body.y + body.h;
  if (!body.grounded) {
    body.airTop = Math.min(body.airTop, bottom);
    return null;
  }
  const fallHeight = Math.max(0, bottom - body.airTop);
  body.airTop = bottom;
  body.dropY = null;
  if (wasGrounded || body.ground === null) return null;
  return { type: 'landed', x: body.x + body.w / 2, y: bottom, surface: body.ground, fallHeight };
}

/**
 * Moves the body by `dx`, `dy` (X first, then Y) as `moveBody` would, stopping at solids, but
 * keeps its velocity and contacts: something else moved it (a platform carrying it).
 */
export function displaceBody(body: Body, dx: number, dy: number, solids: Solids): void {
  const { vx, vy } = body;
  body.vx = dx;
  body.vy = dy;
  const near = nearby(body, solids);
  moveX(body, near);
  moveY(body, near);
  body.vx = vx;
  body.vy = vy;
}

/**
 * Starts a drop through the one-way platform the body stands on (the controller calls it on
 * down + jump). Refused, returning `false`, when the body is not grounded or any of its support
 * is a full solid.
 */
export function dropThrough(body: Body, solids: Solids): boolean {
  if (!body.grounded) return false;
  const right = body.x + body.w;
  const bottom = body.y + body.h;
  let onPlatform = false;
  for (const s of solids) {
    if (!(s.x < right && body.x < s.x + s.w) || Math.abs(s.y - bottom) > CONTACT_EPS) continue;
    if (!s.oneWay) return false;
    onPlatform = true;
  }
  if (!onPlatform) return false;
  body.dropY = bottom;
  body.grounded = false;
  body.ground = null;
  return true;
}

/** True when the rectangle overlaps no full solid (one-way platforms never count). */
export function isFree(solids: Solids, r: Rect): boolean {
  const right = r.x + r.w;
  const bottom = r.y + r.h;
  for (const s of solids) {
    if (!s.oneWay && s.x < right && r.x < s.x + s.w && s.y < bottom && r.y < s.y + s.h)
      return false;
  }
  return true;
}
