// The cat curling up in the den (P5.S2, SPEC §7.2): it lowers itself, lies down and rolls into a
// ball (`cat-curl` frames, swapped by key), then sleeps: the ball rises and settles with each
// breath and small z's float up over it. The rig origin is the cat's feet (`DEN_CAT_AT`).

import type { Rig } from '../format';
import { CURL_ASLEEP, CURL_FRAMES } from '../sprites/den';

/** The curl takes this long (one frame per 170 ms), then the cat is asleep. */
export const CURL_MS = 170 * CURL_FRAMES;
export const BREATH_MS = 2400;

/** The z's are parked far off to the side until the cat is asleep, then they rise. */
const PARKED = -2000;

export const catCurlRig: Rig = {
  id: 'cat-curl',
  parts: [
    {
      id: 'cat',
      sheet: 'cat-curl',
      animation: 'curlUp',
      frame: 0,
      pivot: { x: 16, y: 31 },
      offset: { x: 0, y: 0 },
      z: 0,
    },
    {
      id: 'zzz',
      sheet: 'den-zzz',
      animation: 'z',
      frame: 0,
      pivot: { x: 8, y: 15 },
      offset: { x: 18, y: -18 },
      z: 1,
    },
  ],
  animations: {
    // From standing to curled, one frame after another.
    curlUp: {
      duration: CURL_MS,
      loop: false,
      tracks: [
        {
          part: 'cat',
          keys: Array.from({ length: CURL_FRAMES }, (_unused, frame) => ({
            t: frame * 170,
            frame,
            dy: 0,
          })),
        },
        {
          part: 'zzz',
          keys: [
            { t: 0, dx: PARKED },
            { t: CURL_MS - 1, dx: PARKED },
            { t: CURL_MS, dx: 0 },
          ],
        },
      ],
    },
    // Asleep: a slow breath, and the z's rise in three steps and start again.
    sleep: {
      duration: BREATH_MS,
      loop: true,
      tracks: [
        {
          part: 'cat',
          keys: [
            { t: 0, frame: CURL_ASLEEP, dy: 0 },
            { t: BREATH_MS / 2, dy: -1 },
            { t: BREATH_MS, dy: 0 },
          ],
        },
        {
          part: 'zzz',
          keys: [
            { t: 0, dx: 0, dy: 0, frame: 0 },
            { t: 800, dy: -3, frame: 1 },
            { t: 1600, dy: -6, frame: 2 },
            { t: BREATH_MS, dy: -8 },
          ],
        },
      ],
    },
  },
};
