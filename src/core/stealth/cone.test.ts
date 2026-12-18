import { describe, expect, it } from 'vitest';
import { rect } from '../math/rect';
import { vec } from '../math/vec';
import {
  coneDepth,
  createCone,
  halfHeightAt,
  inCone,
  lineOfSight,
  seeHitbox,
  seePoints,
  sightPoints,
} from './cone';

// Eye at (100, 50) looking right, 100 px long, half-height 4 px at the eye and 20 px at the end.
const SHAPE = { range: 100, nearHalf: 4, farHalf: 20 };
const right = createCone(vec(100, 50), 1, SHAPE);
const left = createCone(vec(100, 50), -1, SHAPE);

describe('cone', () => {
  it('inside, outside, behind and blocked points', () => {
    // Inside: on the axis, near the slanted edge, on the far corner.
    expect(halfHeightAt(right, 50)).toBe(12);
    expect(inCone(right, vec(150, 50))).toBe(true);
    expect(inCone(right, vec(150, 62))).toBe(true);
    expect(inCone(right, vec(150, 38))).toBe(true);
    expect(inCone(right, vec(200, 70))).toBe(true);
    expect(inCone(right, vec(101, 54))).toBe(true);

    // Outside: above or below the wedge, beyond the range.
    expect(inCone(right, vec(150, 62.5))).toBe(false);
    expect(inCone(right, vec(150, 37.5))).toBe(false);
    expect(inCone(right, vec(101, 55))).toBe(false);
    expect(inCone(right, vec(200.5, 50))).toBe(false);

    // Behind the eye, and the eye itself.
    expect(inCone(right, vec(99, 50))).toBe(false);
    expect(inCone(right, vec(100, 50))).toBe(false);
    expect(inCone(right, vec(40, 50))).toBe(false);

    // Facing left mirrors everything.
    expect(coneDepth(left, vec(40, 50))).toBe(60);
    expect(inCone(left, vec(40, 50))).toBe(true);
    expect(inCone(left, vec(0, 70))).toBe(true);
    expect(inCone(left, vec(150, 50))).toBe(false);

    // Blocked: a crate between the eye and a point inside the cone.
    const crate = rect(130, 40, 10, 20);
    expect(lineOfSight(right.eye, vec(160, 50), [crate])).toBe(false);
    expect(lineOfSight(right.eye, vec(160, 50), [])).toBe(true);
    // Not blocked: a line passing over the crate, or a crate beyond the point.
    expect(lineOfSight(right.eye, vec(160, 30), [rect(130, 45, 10, 20)])).toBe(true);
    expect(lineOfSight(right.eye, vec(120, 50), [crate])).toBe(true);
    // Grazing an edge counts as blocked; so does a point inside an occluder.
    expect(lineOfSight(vec(100, 40), vec(160, 40), [crate])).toBe(false);
    expect(lineOfSight(vec(100, 39), vec(160, 39), [crate])).toBe(true);
    expect(lineOfSight(right.eye, vec(135, 50), [crate])).toBe(false);
  });

  it('sees the nearest visible point of the hitbox: head, centre or tail', () => {
    // A 20×16 cat facing the watcher: head at (140, 46), centre (150, 50), tail (160, 50).
    const cat = rect(140, 42, 20, 16);
    const points = sightPoints(cat, -1);
    expect(points).toEqual([
      { name: 'head', x: 140, y: 46 },
      { name: 'centre', x: 150, y: 50 },
      { name: 'tail', x: 160, y: 50 },
    ]);
    expect(sightPoints(cat, 1).map((p) => p.x)).toEqual([160, 150, 140]);

    expect(seeHitbox(right, cat, -1, [])).toEqual({ point: points[0], distance: 40 });
    // A small post hides the head only: the centre is the nearest visible point.
    expect(seeHitbox(right, cat, -1, [rect(130, 45, 2, 2)])).toEqual({
      point: points[1],
      distance: 50,
    });
    // A low wall covering every line of sight hides the cat.
    expect(seeHitbox(right, cat, -1, [rect(120, 44, 4, 10)])).toBeNull();
    // Out of the cone (behind, or beyond the range) nothing is seen.
    expect(seeHitbox(left, cat, -1, [])).toBeNull();
    expect(seeHitbox(right, rect(210, 42, 20, 16), 1, [])).toBeNull();
    // Only the tail inside the cone: the tail is what the watcher sees.
    const reaching = seeHitbox(right, rect(195, 42, 20, 16), 1, []);
    expect(reaching?.point.name).toBe('tail');
    expect(reaching?.distance).toBe(95);
    // Equal depth keeps the first point in order.
    const stacked = [
      { name: 'centre', x: 150, y: 50 },
      { name: 'tail', x: 150, y: 52 },
    ] as const;
    expect(seePoints(right, stacked, [])?.point.name).toBe('centre');
  });

  it('rejects broken shapes', () => {
    expect(() => createCone(vec(0, 0), 1, { range: 0, nearHalf: 1, farHalf: 2 })).toThrow();
    expect(() => createCone(vec(0, 0), 1, { range: 10, nearHalf: -1, farHalf: 2 })).toThrow();
    expect(() => createCone(vec(0, 0), 1, { range: 10, nearHalf: 1, farHalf: -2 })).toThrow();
    expect(() => createCone(vec(Number.NaN, 0), 1, SHAPE)).toThrow();
    // A narrowing wedge is allowed.
    expect(halfHeightAt(createCone(vec(0, 0), 1, { range: 10, nearHalf: 6, farHalf: 2 }), 5)).toBe(
      4,
    );
  });
});
