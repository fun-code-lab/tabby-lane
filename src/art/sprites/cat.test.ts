import { describe, expect, it } from 'vitest';
import { frameBounds, opaqueCount, TRANSPARENT, validateSheet, type Frame } from '../format';
import { cat, catParts } from './cat';

/** PLAN P1.S4: every animation the vertical slice needs, with its frame count. */
const PLANNED = {
  idle: 4,
  walk: 6,
  sneak: 6,
  jumpUp: 2,
  fall: 2,
  land: 2,
  crouch: 3,
  hideBox: 3,
  paw: 3,
  fail: 6,
  cheer: 4,
};

/** Frames where the cat is in the air (jump, fall, the cheer hop): the feet leave the ground. */
const AIRBORNE: Readonly<Record<string, readonly number[]>> = {
  jumpUp: [0, 1],
  fall: [0, 1],
  cheer: [1, 2],
};

const frames = (): [string, number, Frame][] =>
  Object.entries(cat.animations).flatMap(([name, animation]) =>
    animation.frames.map((frame, index): [string, number, Frame] => [name, index, frame]),
  );

describe('cat sprite sheet', () => {
  it('has every animation listed in the plan with its frame count', () => {
    const counts = Object.fromEntries(
      Object.entries(cat.animations).map(([name, animation]) => [name, animation.frames.length]),
    );
    expect(counts).toEqual(PLANNED);
    for (const animation of Object.values(cat.animations)) {
      expect(animation.frameCount).toBe(animation.frames.length);
    }
    expect(validateSheet(cat)).toEqual([]);
  });

  it('frames share the anchor and the feet line', () => {
    expect([cat.frameW, cat.frameH]).toEqual([32, 32]);
    expect(cat.anchor).toEqual({ x: 16, y: 31 });
    expect(catParts.anchor).toEqual(cat.anchor);
    for (const [name, index, frame] of frames()) {
      const where = `${name} frame ${String(index)}`;
      const bounds = frameBounds(frame);
      if (!bounds) throw new Error(`${where} is empty`);
      // On the ground the lowest pixels (the feet's outline) sit on the anchor row.
      if (AIRBORNE[name]?.includes(index))
        expect(bounds.bottom, where).toBeLessThanOrEqual(cat.anchor.y);
      else expect(bounds.bottom, where).toBe(cat.anchor.y);
      // The anchor is under the body, never beside it.
      expect(bounds.left, where).toBeLessThan(cat.anchor.x);
      expect(bounds.right, where).toBeGreaterThan(cat.anchor.x);
    }
  });

  it('keeps a closed outline: no coloured pixel touches the background', () => {
    for (const sheet of [cat, catParts]) {
      for (const [name, animation] of Object.entries(sheet.animations)) {
        // The rig's upper body leaves its outline out where the legs cover it; the rig test
        // checks that the parts together draw the closed idle frame.
        if (sheet === catParts && name === 'upper') continue;
        animation.frames.forEach((frame, index) => {
          frame.forEach((row, y) => {
            for (let x = 0; x < row.length; x++) {
              const char = row.charAt(x);
              if (char === TRANSPARENT || char === '0') continue;
              const open = [
                [x - 1, y],
                [x + 1, y],
                [x, y - 1],
                [x, y + 1],
              ].some(([nx = 0, ny = 0]) => (frame[ny]?.charAt(nx) ?? TRANSPARENT) === TRANSPARENT);
              expect(
                open,
                `${sheet.id} › ${name} › frame ${String(index)} at ${String(x)},${String(y)}`,
              ).toBe(false);
            }
          });
        });
      }
    }
  });

  it('is the same cat in every frame: same coat colours, similar size', () => {
    const standing = opaqueCount(cat.animations.idle?.frames[0] ?? []);
    for (const [name, index, frame] of frames()) {
      if (name === 'hideBox') continue; // in the box only the eyes and the tail tip show
      const where = `${name} frame ${String(index)}`;
      const text = frame.join('');
      for (const colour of ['3', '4', '5', '6']) {
        expect(text.includes(colour), `${where} has coat colour ${colour}`).toBe(true);
      }
      expect(Math.abs(opaqueCount(frame) - standing) / standing, where).toBeLessThan(0.35);
    }
  });
});
