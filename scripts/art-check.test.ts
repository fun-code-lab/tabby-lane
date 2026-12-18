import { describe, expect, it } from 'vitest';
import { artRegistry } from '../src/art/index';
import { checkArt } from './art-check';

describe('art-check', () => {
  it('passes on the registry', () => {
    const result = checkArt(artRegistry);
    expect(result.ok).toBe(true);
    expect(result.lines[0]).toContain('passed');
  });

  it('fails on a broken sheet and prints a readable position', () => {
    const broken = {
      ...artRegistry,
      sheets: [
        {
          id: 'broken',
          frameW: 2,
          frameH: 2,
          anchor: { x: 0, y: 1 },
          animations: { idle: { fps: 4, loop: true, frames: [['4?', '..']] } },
        },
      ],
    };
    const result = checkArt(broken);
    expect(result.ok).toBe(false);
    expect(result.lines).toContain(
      'sheet broken › idle › frame 0 › row 0, col 1: illegal character "?"',
    );
  });
});
