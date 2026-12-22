import { describe, expect, it } from 'vitest';
import { validateSheet, type Frame } from '../format';
import { clerk, human } from './human';

const frames = (name: string): readonly Frame[] => clerk.animations[name]?.frames ?? [];
const mask = (frame: Frame): string[] => frame.map((row) => row.replaceAll(/[^.]/g, '#'));
const differing = (a: Frame, b: Frame): number => {
  let n = 0;
  mask(a).forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row.charAt(x) !== mask(b)[y]?.charAt(x)) n++;
  });
  return n;
};

describe('the clerk', () => {
  it('is the base human with overlays, with the four poses of her timer', () => {
    expect(validateSheet(clerk)).toEqual([]);
    expect([clerk.frameW, clerk.frameH]).toEqual([32, 48]);
    expect(clerk.anchor).toEqual(human.anchor);
    expect(Object.keys(clerk.animations).sort()).toEqual(['caught', 'idle', 'look', 'warn']);
    for (const name of Object.keys(clerk.animations)) expect(frames(name).length).toBe(2);
  });

  it('turns her back while she hums, and is told apart in each pose by shape', () => {
    const [hum, warn, look, caught] = ['idle', 'warn', 'look', 'caught'].map(
      (name) => frames(name)[0] ?? [],
    );
    // Seen from behind there is no face: no skin colour in the head rows, only hair and the neck.
    const head = (hum ?? []).slice(0, 18).join('');
    expect(head.includes('c')).toBe(false);
    expect((look ?? []).slice(0, 18).join('').includes('b')).toBe(true);
    for (const [a, b] of [
      [hum, warn],
      [warn, look],
      [hum, look],
      [look, caught],
    ] as const) {
      expect(differing(a ?? [], b ?? [])).toBeGreaterThanOrEqual(12);
    }
    // The "!" (lamp yellow) is only in the last pose.
    const lamp = (frame: Frame): number =>
      frame
        .join('')
        .split('')
        .filter((c) => c === 'v').length;
    expect(lamp(caught ?? [])).toBeGreaterThan(8);
    expect(lamp(look ?? [])).toBe(0);
  });
});
