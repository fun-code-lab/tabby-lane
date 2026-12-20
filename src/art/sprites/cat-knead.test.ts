// The kneading cat and the sleeping owner of Biscuit Making (FR-13, PLAN P3.S7).
import { describe, expect, it } from 'vitest';
import { frameBounds, type Frame } from '../format';
import { catKnead } from './cat';
import { human, layDown, sleeper, SLEEPER_ANCHOR } from './human';

const frames = (name: string): readonly Frame[] => catKnead.animations[name]?.frames ?? [];

/** Toe beans (brick red) in the columns from `from` to `to`, below the head. */
const beans = (frame: Frame, from: number, to: number): number =>
  frame.slice(19, 28).reduce((sum, row) => sum + row.slice(from, to).split('e').length - 1, 0);

describe('kneading art', () => {
  it('has a raised and a pressed frame for each paw, on the side of its key', () => {
    for (const side of ['left', 'right'] as const) {
      const [raised, pressed] = frames(side);
      expect(frames(side)).toHaveLength(2);
      if (raised === undefined || pressed === undefined) throw new Error('missing frame');
      expect(raised).not.toEqual(pressed);
      const own = side === 'left' ? [0, 16] : [16, 32];
      const far = side === 'left' ? [16, 32] : [0, 16];
      expect(beans(raised, own[0] ?? 0, own[1] ?? 0), side).toBeGreaterThan(0);
      expect(beans(raised, far[0] ?? 0, far[1] ?? 0), side).toBe(0);
    }
    // The paws rest on the anchor's row, as every cat frame does.
    for (const name of ['sit', 'left', 'right', 'happy']) {
      for (const frame of frames(name)) {
        expect(frameBounds(frame)?.bottom, name).toBe(catKnead.anchor.y);
      }
    }
  });

  it('lays the base human down on their back for the sleeper', () => {
    const idle = human.animations.idle?.frames[0] ?? [];
    const flat = layDown(idle);
    expect(flat).toHaveLength(32);
    expect(flat[0]).toHaveLength(48);
    // The top of the head is now at the left end.
    expect(frameBounds(flat)?.left).toBe(frameBounds(idle)?.top);
    for (const name of ['asleep', 'stirring', 'awake']) {
      const frame = sleeper.animations[name]?.frames[0] ?? [];
      expect(frameBounds(frame)?.bottom, name).toBe(SLEEPER_ANCHOR.y);
    }
  });
});
