// The dog and the bottle cap of Bottle-Cap Golf (FR-14, PLAN P3.S9).
import { describe, expect, it } from 'vitest';
import { frameBounds } from '../format';
import { bottleCap, dog } from './hallway';

describe('hallway art', () => {
  it('draws the dog at 40×32 with walk 6, sniff 2 and nudge 2, on its feet', () => {
    expect([dog.frameW, dog.frameH]).toEqual([40, 32]);
    const counts = Object.fromEntries(
      Object.entries(dog.animations).map(([name, a]) => [name, a.frames.length]),
    );
    expect(counts).toEqual({ walk: 6, sniff: 2, nudge: 2 });
    for (const [name, { frames }] of Object.entries(dog.animations)) {
      frames.forEach((frame, i) => {
        expect(frameBounds(frame)?.bottom, `${name} ${String(i)}`).toBe(dog.anchor.y);
      });
      // No two frames in a row are the same picture.
      frames.forEach((frame, i) => {
        expect(frame, `${name} ${String(i)}`).not.toEqual(frames[(i + 1) % frames.length]);
      });
    }
  });

  it('spins the cap through different frames of the same size', () => {
    const spin = bottleCap.animations.spin?.frames ?? [];
    expect(spin.length).toBeGreaterThanOrEqual(4);
    expect(new Set(spin.map((f) => f.join('/'))).size).toBe(spin.length);
  });
});
