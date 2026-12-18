import { describe, expect, it } from 'vitest';
import {
  containsPoint,
  containsRect,
  inflate,
  intersection,
  overlaps,
  rect,
  segmentIntersectsRect,
  segmentsIntersect,
  translate,
} from './rect';
import { vec } from './vec';

describe('rect', () => {
  it('overlap, containment and segment intersection', () => {
    const a = rect(0, 0, 10, 10);
    expect(overlaps(a, rect(5, 5, 10, 10))).toBe(true);
    expect(overlaps(a, rect(10, 0, 5, 5))).toBe(false); // touching edges
    expect(overlaps(a, rect(20, 20, 1, 1))).toBe(false);
    expect(intersection(a, rect(5, 6, 10, 10))).toEqual(rect(5, 6, 5, 4));
    expect(intersection(a, rect(10, 0, 5, 5))).toBeNull();

    expect(containsRect(a, rect(2, 2, 8, 8))).toBe(true);
    expect(containsRect(a, rect(2, 2, 9, 8))).toBe(false);
    expect(containsPoint(a, vec(0, 0))).toBe(true);
    expect(containsPoint(a, vec(10, 5))).toBe(false);
    expect(translate(a, 3, 4)).toEqual(rect(3, 4, 10, 10));
    expect(inflate(a, 1)).toEqual(rect(-1, -1, 12, 12));

    expect(segmentsIntersect(vec(0, 0), vec(10, 10), vec(0, 10), vec(10, 0))).toBe(true);
    expect(segmentsIntersect(vec(0, 0), vec(4, 4), vec(0, 10), vec(10, 0))).toBe(false);
    expect(segmentsIntersect(vec(0, 0), vec(5, 5), vec(5, 5), vec(9, 0))).toBe(true); // touching
    expect(segmentsIntersect(vec(0, 0), vec(2, 0), vec(1, 0), vec(3, 0))).toBe(true); // collinear
    expect(segmentsIntersect(vec(0, 0), vec(1, 0), vec(2, 0), vec(3, 0))).toBe(false);

    expect(segmentIntersectsRect(vec(-5, 5), vec(15, 5), a)).toBe(true); // crosses through
    expect(segmentIntersectsRect(vec(2, 2), vec(3, 3), a)).toBe(true); // fully inside
    expect(segmentIntersectsRect(vec(-5, -5), vec(-1, 20), a)).toBe(false);
    expect(segmentIntersectsRect(vec(-5, 12), vec(12, 12), a)).toBe(false);
  });
});
