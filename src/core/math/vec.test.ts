import { describe, expect, it } from 'vitest';
import {
  add,
  approach,
  clamp,
  cross,
  distance,
  dot,
  length,
  lerp,
  lerpVec,
  normalize,
  scale,
  sign,
  sub,
  vec,
  ZERO,
} from './vec';

describe('vec', () => {
  it('does basic vector and scalar maths', () => {
    expect(add(vec(1, 2), vec(3, 4))).toEqual(vec(4, 6));
    expect(sub(vec(3, 4), vec(1, 2))).toEqual(vec(2, 2));
    expect(scale(vec(1, 2), 3)).toEqual(vec(3, 6));
    expect(dot(vec(1, 2), vec(3, 4))).toBe(11);
    expect(cross(vec(1, 0), vec(0, 1))).toBe(1);
    expect(length(vec(3, 4))).toBe(5);
    expect(distance(vec(0, 0), vec(3, 4))).toBe(5);
    expect(normalize(vec(0, 5))).toEqual(vec(0, 1));
    expect(normalize(ZERO)).toEqual(ZERO);
    expect(lerpVec(vec(0, 0), vec(10, 20), 0.5)).toEqual(vec(5, 10));
    expect(lerp(2, 4, 0.5)).toBe(3);
    expect([clamp(5, 0, 3), clamp(-1, 0, 3), clamp(2, 0, 3)]).toEqual([3, 0, 2]);
    expect([sign(-4), sign(0), sign(9)]).toEqual([-1, 0, 1]);
    expect([approach(0, 10, 3), approach(9, 10, 3), approach(10, 0, 4)]).toEqual([3, 10, 6]);
  });
});
