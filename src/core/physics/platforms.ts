// Kinematic moving platforms (SPEC §6.4): one-way tops that shuttle along a straight line between
// two points, resting at each end, and carry what stands on them. Where a platform is depends only
// on the step (NFR-1, FR-9), so it can be told ahead of time.
import type { Vec2 } from '../math/vec';
import type { Body } from './body';
import { CONTACT_EPS, displaceBody } from './collide';
import type { Solid, Solids, Surface } from './solids';

/** How a platform moves. Positions are its top-left corner. */
export interface PlatformPath {
  readonly from: Vec2;
  readonly to: Vec2;
  readonly w: number;
  readonly h: number;
  readonly surface: Surface;
  /** Steps to go from one end to the other (a positive integer). */
  readonly travelSteps: number;
  /** Steps of rest at each end (an integer ≥ 0). */
  readonly restSteps: number;
  /** Where in its cycle the platform is at step 0 (an integer). */
  readonly phase: number;
}

/** A platform now: its top-left corner and its last move. */
export interface Platform {
  x: number;
  y: number;
  readonly w: number;
  readonly h: number;
  readonly surface: Surface;
  /** How far it moved in the last step. */
  dx: number;
  dy: number;
}

/** Steps of a whole cycle: there, rest, back, rest. */
export const cycleSteps = (path: PlatformPath): number => 2 * (path.travelSteps + path.restSteps);

export function checkPlatformPath(path: PlatformPath): void {
  const { travelSteps, restSteps, phase, w, h } = path;
  if (!Number.isInteger(travelSteps) || travelSteps <= 0) {
    throw new Error(`platform: travelSteps must be a positive integer, not ${travelSteps}`);
  }
  if (!Number.isInteger(restSteps) || restSteps < 0) {
    throw new Error(`platform: restSteps must be an integer ≥ 0, not ${restSteps}`);
  }
  if (!Number.isInteger(phase)) throw new Error(`platform: phase must be an integer`);
  if (!(w > 0 && h > 0)) throw new Error(`platform: bad size ${w}x${h}`);
}

/**
 * Top-left corner at step `t`: resting at `from`, travelling to `to`, resting there, travelling
 * back, at a constant speed while travelling.
 */
export function platformAt(path: PlatformPath, t: number): Vec2 {
  const { from, to, travelSteps: travel, restSteps: rest } = path;
  const cycle = cycleSteps(path);
  const u = (((t + path.phase) % cycle) + cycle) % cycle;
  let k: number;
  if (u < rest) k = 0;
  else if (u < rest + travel) k = u - rest;
  else if (u < 2 * rest + travel) k = travel;
  else k = travel - (u - 2 * rest - travel);
  return { x: from.x + ((to.x - from.x) * k) / travel, y: from.y + ((to.y - from.y) * k) / travel };
}

/** The platform where it is at step `t`, not moving. */
export function createPlatform(path: PlatformPath, t: number): Platform {
  checkPlatformPath(path);
  const { x, y } = platformAt(path, t);
  return { x, y, w: path.w, h: path.h, surface: path.surface, dx: 0, dy: 0 };
}

/** The platform as a one-way solid, for the moves of the bodies themselves. */
export const platformSolid = (p: Platform): Solid =>
  Object.freeze({ x: p.x, y: p.y, w: p.w, h: p.h, oneWay: true, surface: p.surface });

/** The static solids plus every platform as it is now (one-way), in a fixed order. */
export const withPlatforms = (solids: Solids, platforms: readonly Platform[]): Solids => [
  ...solids,
  ...platforms.map(platformSolid),
];

const overlapsX = (body: Body, x: number, w: number): boolean =>
  body.x < x + w && x < body.x + body.w;

/** The body stands on top of the platform as it is now. */
export const isRiding = (body: Body, p: Platform): boolean =>
  body.grounded && Math.abs(p.y - (body.y + body.h)) <= CONTACT_EPS && overlapsX(body, p.x, p.w);

/**
 * Moves every platform to where it is at step `t` and carries bodies with it: those standing on it,
 * and falling ones whose feet it passes on its way up (they will land on it). A carried body moves
 * against `solids` (the static ones, as `moveBody` would), so it is never pushed into a solid: a
 * wall or a ceiling stops it and the platform goes on without it. A body rides one platform at most.
 */
export function movePlatforms(
  platforms: readonly Platform[],
  paths: readonly PlatformPath[],
  t: number,
  bodies: readonly Body[],
  solids: Solids,
): void {
  const carried = new Set<Body>();
  platforms.forEach((p, i) => {
    const path = paths[i];
    if (path === undefined) throw new Error(`platform ${i} has no path`);
    movePlatformTo(p, platformAt(path, t), bodies, solids, carried);
  });
}

/**
 * Moves one platform to `next` (its new top-left corner) and carries bodies with it, as
 * `movePlatforms` does for each of its platforms. For a platform that follows a schedule of its
 * own (a hoist with stops). Bodies in `carried` are left alone; those it carries are added to it.
 */
export function movePlatformTo(
  p: Platform,
  next: Vec2,
  bodies: readonly Body[],
  solids: Solids,
  carried: Set<Body> = new Set<Body>(),
): void {
  const dx = next.x - p.x;
  const dy = next.y - p.y;
  for (const body of bodies) {
    if (carried.has(body)) continue;
    const feet = body.y + body.h;
    const riding = isRiding(body, p);
    const caught =
      !riding &&
      dy < 0 &&
      !body.grounded &&
      body.vy >= 0 &&
      body.dropY === null &&
      feet >= next.y - CONTACT_EPS &&
      feet <= p.y + CONTACT_EPS &&
      overlapsX(body, next.x, p.w);
    if (!riding && !caught) continue;
    carried.add(body);
    displaceBody(body, dx, next.y - feet, solids);
    // Keep the feet exactly on the top while nothing stopped them (no drift over many steps).
    if (Math.abs(body.y + body.h - next.y) <= 2 * CONTACT_EPS) body.y = next.y - body.h;
  }
  p.x = next.x;
  p.y = next.y;
  p.dx = dx;
  p.dy = dy;
}
