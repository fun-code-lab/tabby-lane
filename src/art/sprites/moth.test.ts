// Moths and leaves must be told apart in the dark (PLAN P4.S9 acceptance): a moth is the lightest
// thing in the sky, symmetric, with a halo; a leaf is a mid-bright red blade with none.
import { describe, expect, it } from 'vitest';
import { PALETTE, luminance, opaqueCount, validateSheet, type Frame } from '../format';
import { artRegistry } from '../index';
import { catchPip, catchSparkle, comboStar, leaf, moth, mothGlow, mothSprites } from './moth';

const lum = new Map(PALETTE.map((entry) => [entry.char, luminance(entry.hex)]));

/** Mean luminance of the opaque pixels of a frame. */
function meanLuminance(frame: Frame): number {
  let total = 0;
  let n = 0;
  for (const row of frame) {
    for (const char of row) {
      if (char === '.' || char === '0') continue; // the outline is the same ink on both
      total += lum.get(char) ?? 0;
      n++;
    }
  }
  return total / n;
}

const framesOf = (sheet: { animations: Record<string, { frames: readonly Frame[] }> }): Frame[] =>
  Object.values(sheet.animations).flatMap((a) => [...a.frames]);

describe('moth sprites', () => {
  it('are valid, registered sheets', () => {
    for (const sheet of mothSprites) {
      expect(validateSheet(sheet), sheet.id).toEqual([]);
      expect(artRegistry.sheets, sheet.id).toContain(sheet);
    }
  });

  it('flutter in four frames that differ, and glow in two or more', () => {
    const frames = moth.animations.flutter?.frames ?? [];
    expect(frames).toHaveLength(4);
    expect(new Set(frames.map((f) => f.join('/'))).size).toBe(4);
    expect(mothGlow.animations.pulse?.frames.length).toBeGreaterThanOrEqual(2);
  });

  it('make a moth much lighter than a leaf, so that they differ without colour', () => {
    const mothLight = Math.min(...(moth.animations.flutter?.frames ?? []).map(meanLuminance));
    const leafLight = Math.max(...(leaf.animations.fall?.frames ?? []).map(meanLuminance));
    expect(mothLight).toBeGreaterThan(leafLight * 1.5);
    // A moth has white in every frame; a leaf has none.
    for (const frame of moth.animations.flutter?.frames ?? [])
      expect(frame.join('')).toContain('u');
    for (const frame of leaf.animations.fall?.frames ?? []) {
      expect(frame.join('')).not.toContain('u');
    }
  });

  it('give the moth a halo of lamp light and the leaf none', () => {
    for (const frame of mothGlow.animations.pulse?.frames ?? []) {
      expect(opaqueCount(frame)).toBeGreaterThan(40);
      expect(new Set(frame.join('').replaceAll('.', '')).size).toBe(1);
      expect(frame.join('')).toContain('v');
    }
    expect(mothGlow.frameW).toBeGreaterThan(moth.frameW);
    expect(artRegistry.sheets.some((s) => s.id === 'leafGlow')).toBe(false);
  });

  it('make a moth symmetric and a leaf lopsided', () => {
    const mirrored = (frame: Frame): boolean =>
      frame.every((row) => {
        for (let i = 0; i < row.length; i++)
          if (row.charAt(i) !== row.charAt(row.length - 1 - i)) return false;
        return true;
      });
    for (const frame of moth.animations.flutter?.frames ?? []) expect(mirrored(frame)).toBe(true);
    const slanted = (leaf.animations.fall?.frames ?? []).filter((_f, i) => i % 2 === 0);
    for (const frame of slanted) expect(mirrored(frame)).toBe(false);
  });

  it('draw a catch sparkle that opens and does not loop, and the counters pips', () => {
    expect(catchSparkle.animations.pop?.loop).toBe(false);
    const sizes = (catchSparkle.animations.pop?.frames ?? []).map(opaqueCount);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(sizes.length);
    expect(Object.keys(catchPip.animations).sort()).toEqual(['caught', 'left']);
    expect(Object.keys(comboStar.animations).sort()).toEqual(['dim', 'lit']);
    // A caught pip is lit, a pip still to catch is dim: they never look the same.
    expect(framesOf(catchPip)[0]).not.toEqual(framesOf(catchPip)[1]);
  });
});
