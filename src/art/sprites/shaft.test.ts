// The climbing cat and the pieces of the shaft of Rising Water (FR-15, PLAN P3.S11).
import { describe, expect, it } from 'vitest';
import { frameBounds, TRANSPARENT, validateSheet } from '../format';
import { catClimb } from './cat';
import { lifebuoy, shaftCrate, shaftPlatform, shaftSprites, splash } from './shaft';

describe('shaft art', () => {
  it('has four climbing frames of the cat, all on its feet and each a different picture', () => {
    const frames = catClimb.animations.climb?.frames ?? [];
    expect(frames).toHaveLength(4);
    expect([catClimb.frameW, catClimb.frameH]).toEqual([32, 32]);
    frames.forEach((frame, i) => {
      expect(frameBounds(frame)?.bottom, `frame ${String(i)}`).toBe(catClimb.anchor.y);
      // The coat is the cat's: fur, light fur, shade and cream.
      for (const colour of ['3', '4', '5', '6']) expect(frame.join('').includes(colour)).toBe(true);
    });
    expect(new Set(frames.map((f) => f.join('/'))).size).toBe(4);
    expect(validateSheet(catClimb)).toEqual([]);
  });

  it('keeps a closed outline on what stands in front of the shaft', () => {
    for (const sheet of [catClimb, shaftPlatform, shaftCrate, lifebuoy]) {
      for (const [name, animation] of Object.entries(sheet.animations)) {
        animation.frames.forEach((frame, index) => {
          frame.forEach((row, y) => {
            for (let x = 0; x < row.length; x++) {
              const char = row.charAt(x);
              if (char === TRANSPARENT || char === '0' || char === '2') continue;
              const open = [
                [x - 1, y],
                [x + 1, y],
                [x, y - 1],
                [x, y + 1],
              ].some(([nx = 0, ny = 0]) => (frame[ny]?.charAt(nx) ?? TRANSPARENT) === TRANSPARENT);
              expect(
                open,
                `${sheet.id} › ${name} › ${String(index)} at ${String(x)},${String(y)}`,
              ).toBe(false);
            }
          });
        });
      }
    }
  });

  it('draws the lifebuoy with a hole in it, the splash in four frames, and every sheet valid', () => {
    const ring = lifebuoy.animations.ready?.frames[0] ?? [];
    // The hole: a transparent pixel with the ring on every side.
    const inside = ring[8]?.charAt(8);
    expect(inside).toBe(TRANSPARENT);
    expect(ring[8]?.slice(0, 8).replace(/\./g, '').length).toBeGreaterThan(0);
    expect(lifebuoy.animations.spent?.frames[0]).not.toEqual(ring);
    expect(splash.animations.splash?.frames).toHaveLength(4);
    for (const sheet of shaftSprites) expect(validateSheet(sheet), sheet.id).toEqual([]);
  });
});
