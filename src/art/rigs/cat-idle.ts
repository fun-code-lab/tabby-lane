// The cat's idle life (P1.S4, SPEC §7.2): tail sway, ear twitch and breathing, played on the
// parts of `cat-parts` instead of drawing more frames. Every part is a 32×32 frame at the cat's
// origin, so at rest the rig draws exactly `cat/idle` frame 0.

import type { Rig, RigPart } from '../format';
import { CAT_ANCHOR } from '../sprites/cat';

const part = (id: 'tail' | 'legs' | 'upper', z: number): RigPart => ({
  id,
  sheet: 'cat-parts',
  animation: id,
  frame: 0,
  pivot: CAT_ANCHOR,
  offset: { x: 0, y: 0 },
  z,
});

/** Frames of `cat-parts/tail` and `cat-parts/upper`. */
export const TAIL_FRAME = { centre: 0, back: 1, forward: 2 } as const;
export const UPPER_FRAME = { rest: 0, earTwitch: 1, blink: 2 } as const;

export const catIdle: Rig = {
  id: 'cat',
  parts: [part('tail', 0), part('legs', 1), part('upper', 2)],
  animations: {
    // The tip swings back and forward, slowly.
    tailSway: {
      duration: 2400,
      loop: true,
      tracks: [
        {
          part: 'tail',
          keys: [
            { t: 0, frame: TAIL_FRAME.centre },
            { t: 600, frame: TAIL_FRAME.back },
            { t: 1200, frame: TAIL_FRAME.centre },
            { t: 1800, frame: TAIL_FRAME.forward },
          ],
        },
      ],
    },
    // The notched front ear flicks twice, then a long rest.
    earTwitch: {
      duration: 3000,
      loop: true,
      tracks: [
        {
          part: 'upper',
          keys: [
            { t: 0, frame: UPPER_FRAME.rest },
            { t: 2200, frame: UPPER_FRAME.earTwitch },
            { t: 2320, frame: UPPER_FRAME.rest },
            { t: 2480, frame: UPPER_FRAME.earTwitch },
            { t: 2600, frame: UPPER_FRAME.rest },
          ],
        },
      ],
    },
    // The back and head rise 1 px and settle; the tail rides with the back, the legs stay put.
    breathe: {
      duration: 2000,
      loop: true,
      tracks: [
        {
          part: 'upper',
          keys: [
            { t: 0, dy: 0 },
            { t: 1000, dy: -1 },
            { t: 2000, dy: 0 },
          ],
        },
        {
          part: 'tail',
          keys: [
            { t: 0, dy: 0 },
            { t: 1000, dy: -1 },
            { t: 2000, dy: 0 },
          ],
        },
      ],
    },
  },
};
