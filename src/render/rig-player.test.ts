import { describe, expect, it } from 'vitest';
import type { Rig } from '../art/format';
import { rigTime, sampleRig } from './rig-player';

const rig: Rig = {
  id: 'r',
  parts: [
    {
      id: 'tail',
      sheet: 's',
      animation: 'tail',
      frame: 0,
      pivot: { x: 0, y: 0 },
      offset: { x: 10, y: 20 },
      z: 1,
    },
    {
      id: 'body',
      sheet: 's',
      animation: 'body',
      frame: 0,
      pivot: { x: 4, y: 4 },
      offset: { x: 5, y: 6 },
      z: 0,
    },
  ],
  animations: {
    wag: {
      duration: 1000,
      loop: true,
      tracks: [
        {
          part: 'tail',
          keys: [
            { t: 0, dx: 0, dy: 0, frame: 0 },
            { t: 500, dx: 3, dy: -2, frame: 1, flipX: true, sx: 1.5 },
            { t: 1000, dx: 0, dy: 0, frame: 0, flipX: false, sx: 1 },
          ],
        },
      ],
    },
    once: {
      duration: 100,
      loop: false,
      tracks: [{ part: 'body', keys: [{ t: 0 }, { t: 100, dy: 4, sy: 0.5 }] }],
    },
  },
};

const animation = (name: string) => {
  const found = rig.animations[name];
  if (!found) throw new Error(`no animation ${name}`);
  return found;
};

const tail = (ms: number, name = 'wag') => {
  const pose = sampleRig(rig, name, ms).find((p) => p.part === 'tail');
  if (!pose) throw new Error('no tail');
  return pose;
};

describe('rig player', () => {
  it('interpolates offsets to whole pixels and swaps frames on time', () => {
    // Rest offset (10, 20) plus the animated offset.
    expect(tail(0)).toMatchObject({ x: 10, y: 20, frame: 0, flipX: false, sx: 1 });
    // A quarter of the way to (3, -2): 0.75 → 1, -0.5 → rounds to -0 (0).
    const quarter = tail(125);
    expect(Number.isInteger(quarter.x) && Number.isInteger(quarter.y)).toBe(true);
    expect([quarter.x, quarter.y]).toEqual([11, 20]);
    // Frames and flips are steps: they change exactly at the key, not before.
    expect(tail(499)).toMatchObject({ frame: 0, flipX: false });
    expect(tail(500)).toMatchObject({ x: 13, y: 18, frame: 1, flipX: true, sx: 1.5 });
    expect(tail(750)).toMatchObject({ x: 12, frame: 1, flipX: true });
    // Every sampled offset along the loop is a whole number.
    for (let ms = 0; ms < 1000; ms += 7) {
      const pose = tail(ms);
      expect(Number.isInteger(pose.x) && Number.isInteger(pose.y), `t=${String(ms)}`).toBe(true);
    }
  });

  it('draws parts in z order, keeps omitted fields and holds a part without a track at rest', () => {
    expect(sampleRig(rig, 'wag', 0).map((p) => p.part)).toEqual(['body', 'tail']);
    // The body has no track in `wag`: rest pose.
    expect(sampleRig(rig, 'wag', 300).find((p) => p.part === 'body')).toMatchObject({
      x: 5,
      y: 6,
      frame: 0,
      sx: 1,
      sy: 1,
    });
    // `once`: the key at t=0 sets nothing, so the previous (rest) values are kept; sy blends.
    const mid = sampleRig(rig, 'once', 50).find((p) => p.part === 'body');
    expect(mid).toMatchObject({ y: 8, sy: 0.75 });
  });

  it('loops, or holds the last pose when the animation does not loop', () => {
    expect(rigTime(animation('wag'), 1250)).toBe(250);
    expect(rigTime(animation('wag'), -250)).toBe(750);
    expect(rigTime(animation('once'), 5000)).toBe(100);
    expect(sampleRig(rig, 'once', 5000).find((p) => p.part === 'body')).toMatchObject({
      y: 10,
      sy: 0.5,
    });
    expect(() => sampleRig(rig, 'missing', 0)).toThrow(/no animation/);
  });
});
