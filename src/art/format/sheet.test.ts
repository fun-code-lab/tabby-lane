import { describe, expect, it } from 'vitest';
import {
  blankFrame,
  flipFrame,
  frameBounds,
  frameFromRows,
  opaqueCount,
  outlineFrame,
  overlay,
  swapColours,
} from './index';

const base = frameFromRows(['0...', '.11.', '.11.', '....']);

describe('sheet helpers', () => {
  it('overlay and flip keep sizes and transparency', () => {
    const part = frameFromRows(['2.', '..']);
    const over = overlay(base, part, 2, 0);
    expect(over).toHaveLength(base.length);
    expect(over.every((row) => row.length === 4)).toBe(true);
    expect(over[0]).toBe('0.2.'); // part pixel drawn, transparent part pixel keeps the base
    expect(over[1]).toBe('.11.');

    const flipped = flipFrame(base);
    expect(flipped).toHaveLength(base.length);
    expect(flipped.every((row) => row.length === 4)).toBe(true);
    expect(flipped[0]).toBe('...0');
    expect(opaqueCount(flipped)).toBe(opaqueCount(base));
    expect(flipFrame(flipped)).toEqual(base);
  });

  it('overlay clips parts that stick out and leaves the base alone when nothing overlaps', () => {
    const part = frameFromRows(['22', '22']);
    expect(overlay(base, part, 3, 3)).toEqual(['0...', '.11.', '.11.', '...2']);
    expect(overlay(base, part, -1, -1)).toEqual(['2...', '.11.', '.11.', '....']);
    expect(overlay(base, part, 10, 10)).toEqual(base);
    expect(overlay(blankFrame(4, 4), blankFrame(2, 2))).toEqual(blankFrame(4, 4));
  });

  it('outlines the opaque pixels with a closed 4-connected line', () => {
    const shape = frameFromRows(['.....', '.....', '..4..', '...4.', '.....']);
    expect(outlineFrame(shape, '0')).toEqual(['.....', '.000.', '.0400', '.0040', '..000']);
    // Opaque pixels are kept, the size is kept, and an empty frame stays empty.
    expect(outlineFrame(blankFrame(3, 2), '0')).toEqual(blankFrame(3, 2));
  });

  it('copies rows, measures bounds and swaps colours', () => {
    const rows = ['.a', 'b.'];
    const frame = frameFromRows(rows);
    rows[0] = 'zz';
    expect(frame[0]).toBe('.a');
    expect(frameBounds(frame)).toEqual({ left: 0, top: 0, right: 1, bottom: 1 });
    expect(frameBounds(blankFrame(2, 2))).toBeUndefined();
    expect(swapColours(frame, { a: 'c' })).toEqual(['.c', 'b.']);
  });
});
