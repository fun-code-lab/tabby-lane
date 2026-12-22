// What the player reads at The Hoist (PLAN P4.S13 acceptance): the cage says whether it runs, the
// lamps of the stops differ, a bucket's sign blinks, and the builder is the base human in a hard hat.
import { describe, expect, it } from 'vitest';
import { PALETTE, luminance, validateSheet, type Frame } from '../format';
import { artRegistry } from '../index';
import {
  bucketWarn,
  buildingSiteSprites,
  hoistCage,
  hoistLamp,
  siteBucket,
  siteFlag,
  swingPlank,
} from './building-site';
import { builder, human, humanSheets } from './human';

const lum = new Map(PALETTE.map((entry) => [entry.char, luminance(entry.hex)]));

const frames = (
  sheet: { animations: Record<string, { frames: readonly Frame[] }> },
  name: string,
) => sheet.animations[name]?.frames ?? [];

const count = (frame: Frame, char: string): number =>
  frame.reduce((sum, row) => sum + row.split(char).length - 1, 0);

const differing = (a: Frame, b: Frame): number => {
  let n = 0;
  a.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row.charAt(x) !== b[y]?.charAt(x)) n++;
  });
  return n;
};

/** Mean luminance of the opaque pixels of a frame, leaving the ink out. */
function meanLuminance(frame: Frame): number {
  let total = 0;
  let n = 0;
  for (const row of frame) {
    for (const char of row) {
      if (char === '.' || char === '0') continue;
      total += lum.get(char) ?? 0;
      n++;
    }
  }
  return total / n;
}

describe('building site sprites', () => {
  it('are valid, registered sheets', () => {
    for (const sheet of buildingSiteSprites) {
      expect(validateSheet(sheet), sheet.id).toEqual([]);
      expect(artRegistry.sheets, sheet.id).toContain(sheet);
    }
    expect(validateSheet(builder)).toEqual([]);
    expect(artRegistry.sheets).toContain(builder);
  });

  it('show a cage that runs with arrows (up and down differ) and one that stands with a green lamp', () => {
    const [stopped] = frames(hoistCage, 'stopped');
    const [up0, up1] = frames(hoistCage, 'up');
    const [down0, down1] = frames(hoistCage, 'down');
    if (!stopped || !up0 || !up1 || !down0 || !down1) throw new Error('missing cage frames');
    expect(count(stopped, 'j')).toBeGreaterThan(0);
    for (const frame of [up0, up1, down0, down1]) expect(count(frame, 'j')).toBe(0);
    expect(differing(up0, up1)).toBeGreaterThan(0);
    expect(differing(down0, down1)).toBeGreaterThan(0);
    expect(differing(up0, down0)).toBeGreaterThanOrEqual(6);
    expect(differing(up1, down1)).toBeGreaterThanOrEqual(6);
  });

  it('tell the stops apart: dark, amber blinking, green', () => {
    const [off] = frames(hoistLamp, 'off');
    const [next0, next1] = frames(hoistLamp, 'next');
    const [here] = frames(hoistLamp, 'here');
    if (!off || !next0 || !next1 || !here) throw new Error('missing lamp frames');
    for (const [a, b] of [
      [off, next0],
      [off, here],
      [next0, here],
      [next0, next1],
    ] as const) {
      expect(differing(a, b)).toBeGreaterThanOrEqual(4);
    }
    expect(count(here, 'j')).toBeGreaterThan(0);
    expect(count(next0, 'f') + count(next1, 'v')).toBeGreaterThan(0);
  });

  it('make what hurts brighter than the site behind it, and the sign blink', () => {
    const wall = Math.max(lum.get('p') ?? 0, lum.get('o') ?? 0);
    for (const frame of [...frames(swingPlank, 'swing'), ...frames(siteBucket, 'fall')]) {
      expect(meanLuminance(frame)).toBeGreaterThan(wall);
    }
    const [sign, inverted] = frames(bucketWarn, 'blink');
    if (!sign || !inverted) throw new Error('missing sign frames');
    expect(differing(sign, inverted)).toBeGreaterThanOrEqual(30);
    expect(frames(siteBucket, 'fall')).toHaveLength(2);
    expect(
      differing(frames(siteBucket, 'fall')[0] ?? [], frames(siteBucket, 'lie')[0] ?? []),
    ).toBeGreaterThan(20);
    expect(frames(siteFlag, 'wave')).toHaveLength(2);
  });

  it('draw the builder as the base human with a yellow hard hat, in three poses', () => {
    expect(humanSheets).toContain(builder);
    expect([builder.frameW, builder.frameH]).toEqual([human.frameW, human.frameH]);
    expect(builder.anchor).toEqual(human.anchor);
    expect(Object.keys(builder.animations).sort()).toEqual(['cheer', 'idle', 'look']);
    const [idle] = frames(builder, 'idle');
    const [baseIdle] = frames(human, 'idle');
    if (!idle || !baseIdle) throw new Error('missing frames');
    // The hat: lamp yellow in the head rows, none on the plain human.
    expect(idle.slice(0, 18).join('').includes('v')).toBe(true);
    expect(baseIdle.slice(0, 18).join('').includes('v')).toBe(false);
    expect(differing(idle, baseIdle)).toBeGreaterThanOrEqual(40);
    const [look] = frames(builder, 'look');
    const [cheer] = frames(builder, 'cheer');
    expect(differing(idle, look ?? [])).toBeGreaterThanOrEqual(12);
    expect(differing(idle, cheer ?? [])).toBeGreaterThanOrEqual(12);
  });
});
