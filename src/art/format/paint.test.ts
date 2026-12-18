import { describe, expect, it } from 'vitest';
import { cropFrame, paintFrame, Painter } from './paint';
import { opaqueCount } from './sheet';

describe('painter', () => {
  it('paints rectangles, borders and lines, ignoring pixels outside the grid', () => {
    const frame = paintFrame(6, 4, (p) => {
      p.rect(1, 1, 4, 2, '4').box(0, 0, 6, 4, '0').px(-1, 0, 'v').px(9, 9, 'v');
    });
    expect(frame).toEqual(['000000', '044440', '044440', '000000']);
    const lines = new Painter(4, 3).hline(0, 0, 4, 'e').vline(3, 0, 3, 'g').frame();
    expect(lines).toEqual(['eeeg', '...g', '...g']);
  });

  it('paints a filled ellipse inscribed in its box, symmetric and 4-connected rows', () => {
    const frame = paintFrame(8, 6, (p) => {
      p.ellipse(0, 0, 8, 6, 'j');
    });
    expect(frame[0]).toBe('..jjjj..');
    expect(frame[2]).toBe('jjjjjjjj');
    for (const row of frame) expect(row).toBe(row.split('').reverse().join(''));
    expect(opaqueCount(frame)).toBeGreaterThan(30);
    expect(opaqueCount(frame)).toBeLessThan(48);
  });

  it('stamps a frame over another leaving transparent pixels alone and crops with padding', () => {
    const base = paintFrame(4, 2, (p) => {
      p.rect(0, 0, 4, 2, 'k');
    });
    const part = ['v.', '.v'];
    const stamped = new Painter(4, 2).stamp(base).stamp(part, 1, 0).frame();
    expect(stamped).toEqual(['kvkk', 'kkvk']);
    expect(cropFrame(stamped, 2, 1, 4, 2)).toEqual(['vk..', '....']);
  });
});
