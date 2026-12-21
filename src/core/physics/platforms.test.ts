import { describe, expect, it } from 'vitest';
import { world } from '../../../tests/support/world';
import { createBody } from './body';
import { CONTACT_EPS, isFree, moveBody } from './collide';
import type { Platform, PlatformPath } from './platforms';
import {
  checkPlatformPath,
  createPlatform,
  cycleSteps,
  isRiding,
  movePlatforms,
  platformAt,
  withPlatforms,
} from './platforms';
import type { Solids } from './solids';

const GRAVITY = 0.4;

const path = (over: Partial<PlatformPath> = {}): PlatformPath => ({
  from: { x: 100, y: 200 },
  to: { x: 300, y: 200 },
  w: 48,
  h: 8,
  surface: 'wood',
  travelSteps: 100,
  restSteps: 10,
  phase: 0,
  ...over,
});

/** One step of a world with platforms: the platforms move (carrying), then the body falls. */
function step(
  platforms: Platform[],
  paths: readonly PlatformPath[],
  t: number,
  body: ReturnType<typeof createBody>,
  solids: Solids,
): void {
  movePlatforms(platforms, paths, t, [body], solids);
  body.vy += GRAVITY;
  moveBody(body, withPlatforms(solids, platforms));
}

describe('moving platforms', () => {
  it('a rider moves with its platform and is never pushed into a solid', () => {
    // A platform shuttles right, under a wall that comes down to just above its top (lower than
    // the top of a rider).
    const solids = world().solid(260, 0, 40, 190).floor(400, -100, 600).build();
    const paths = [path()];
    const platforms = paths.map((p) => createPlatform(p, 0));
    const p = platforms[0];
    if (p === undefined) throw new Error('no platform');
    const body = createBody(130, 200 - 16, 20, 16);
    moveBody(body, withPlatforms(solids, platforms));
    expect(isRiding(body, p)).toBe(true);

    // While it rests and then travels, the rider keeps its place on it.
    for (let t = 1; t <= 50; t++) {
      step(platforms, paths, t, body, solids);
      expect(body.x - p.x).toBeCloseTo(30, 9);
      expect(body.y + body.h).toBeCloseTo(p.y, 9);
      expect(body.grounded).toBe(true);
    }
    expect(p.dx).toBeCloseTo(2, 9);

    // The wall stops the rider; the platform slides on from under it and the rider falls off,
    // never inside the wall.
    let fell = false;
    for (let t = 51; t <= 200; t++) {
      step(platforms, paths, t, body, solids);
      expect(isFree(solids, body), `step ${t}`).toBe(true);
      expect(body.x + body.w).toBeLessThanOrEqual(260 + CONTACT_EPS);
      if (!body.grounded) fell = true;
    }
    expect(fell).toBe(true);
    expect(body.y + body.h).toBe(400);
  });

  it('a lift carries its rider up, stopping it under a ceiling, and goes on without it', () => {
    // A ceiling whose bottom is at y 120, in the lift's way (the lift rises to y 100).
    const solids = world().solid(0, 0, 400, 120).floor(260, -100, 600).build();
    const lift = path({ from: { x: 100, y: 200 }, to: { x: 100, y: 100 }, travelSteps: 50 });
    const paths = [lift];
    const platforms = paths.map((p) => createPlatform(p, 0));
    const body = createBody(110, 200 - 16, 20, 16);
    moveBody(body, withPlatforms(solids, platforms));
    let highestTop = Infinity;
    for (let t = 1; t <= cycleSteps(lift); t++) {
      step(platforms, paths, t, body, solids);
      expect(isFree(solids, body), `step ${t}`).toBe(true);
      highestTop = Math.min(highestTop, body.y);
      // Carried up until the ceiling stops it (rest 10 steps, then 2 px a step): its feet stay
      // on the lift.
      if (platforms[0] !== undefined && t <= 10 + 32) {
        expect(body.y + body.h).toBeCloseTo(platforms[0].y, 9);
      }
    }
    expect(highestTop).toBe(120);
    // Left below the lift's top, it fell through (one-way) to the floor.
    expect(body.y + body.h).toBe(260);
    expect(body.grounded).toBe(true);
  });

  it('a lift rising past a falling body catches it', () => {
    const paths = [path({ from: { x: 100, y: 200 }, to: { x: 100, y: 100 }, travelSteps: 50 })];
    const platforms = paths.map((p) => createPlatform(p, 0));
    // A body falling slowly, its feet between the lift's top now (200) and after its next step.
    const body = createBody(110, 199 - 16, 20, 16);
    body.vy = 0.1;
    const solids = world().build();
    movePlatforms(platforms, paths, 11, [body], solids);
    expect(platforms[0]?.y).toBe(198);
    expect(body.y + body.h).toBe(198);
    expect(moveBody(body, withPlatforms(solids, platforms))?.type).toBe('landed');
  });

  it('goes there, rests, comes back and rests, at a constant speed, from its phase', () => {
    const p = path();
    expect(cycleSteps(p)).toBe(220);
    const xs = [0, 10, 60, 110, 120, 170, 220].map((t) => platformAt(p, t).x);
    expect(xs).toEqual([100, 100, 200, 300, 300, 200, 100]);
    expect(platformAt({ ...p, phase: 60 }, 0)).toEqual(platformAt(p, 60));
    expect(platformAt(p, -10)).toEqual(platformAt(p, 210));
    expect(() => {
      checkPlatformPath({ ...p, travelSteps: 0 });
    }).toThrow(/travelSteps/);
    expect(() => {
      checkPlatformPath({ ...p, restSteps: 1.5 });
    }).toThrow(/restSteps/);
    expect(() => {
      checkPlatformPath({ ...p, phase: 0.5 });
    }).toThrow(/phase/);
  });
});
