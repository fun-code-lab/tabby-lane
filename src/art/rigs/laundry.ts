// The laundry line (P2.S10, SPEC §7.2): a sheet, a shirt and a pair of socks hang from a rope
// across the gap between two buildings and sway in the breeze. The rope itself is in the street's
// tilemap; the rig origin is the rope's left end (`LAUNDRY_ORIGIN` in `tiles/street.ts`).

import type { Rig, RigKey, RigPart } from '../format';

/** Pivot of every cloth: its clip (`laundry` anchor). */
const CLIP = { x: 7, y: 1 } as const;

const part = (id: 'sheet' | 'shirt' | 'socks', x: number, y: number, z: number): RigPart => ({
  id,
  sheet: 'laundry',
  animation: id,
  frame: 0,
  pivot: CLIP,
  offset: { x, y },
  z,
});

/**
 * The cloth is blown right and back: each part follows the same pattern a quarter later than the
 * one before it, with the billowing frame while it leans right.
 */
function sway(shift: number): readonly RigKey[] {
  const dx = [0, 1, 1, 0, -1, 0] as const;
  const frame = [0, 1, 1, 0, 0, 0] as const;
  // One key per 600 ms and a last one equal to the first, so the loop has no jump.
  return Array.from({ length: dx.length + 1 }, (_unused, i) => {
    const at = (i + shift) % dx.length;
    return { t: i * 600, dx: dx[at], frame: frame[at] };
  });
}

/** The rope is a little lower in the middle: y of each clip below the rig origin. */
export const laundryRig: Rig = {
  id: 'laundry',
  parts: [part('sheet', 9, 6, 0), part('shirt', 30, 8, 1), part('socks', 50, 7, 2)],
  animations: {
    sway: {
      duration: 3600,
      loop: true,
      tracks: [
        { part: 'sheet', keys: sway(0) },
        { part: 'shirt', keys: sway(2) },
        { part: 'socks', keys: sway(4) },
      ],
    },
  },
};
