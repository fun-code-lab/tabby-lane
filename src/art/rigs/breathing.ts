// The sleeper's breathing (P3.S7, SPEC §7.2): the owner lying down and, over it, the chest that
// rises with each breath. The view does not play it by the clock: it samples `breathe` at the
// share of the breath the chart asks for, so the chest reaches its top on the beat (FR-13).

import type { Rig } from '../format';
import { sleeperChest } from '../sprites/bedroom';
import { SLEEPER_ANCHOR } from '../sprites/human';

/** The chest's rest position from the sleeper's anchor, and how far a full breath lifts it. */
export const CHEST_AT = { x: 2, y: -9 } as const;
export const CHEST_RISE = 3;
/** `breathe` runs from empty lungs (0) to full (this). */
export const BREATH_MS = 1000;

export const breathingRig: Rig = {
  id: 'breathing',
  parts: [
    {
      id: 'body',
      sheet: 'sleeper',
      animation: 'asleep',
      frame: 0,
      pivot: SLEEPER_ANCHOR,
      offset: { x: 0, y: 0 },
      z: 0,
    },
    {
      id: 'chest',
      sheet: 'sleeper-chest',
      animation: 'mound',
      frame: 0,
      pivot: sleeperChest.anchor,
      offset: CHEST_AT,
      z: 1,
    },
  ],
  animations: {
    breathe: {
      duration: BREATH_MS,
      loop: false,
      tracks: [
        {
          part: 'chest',
          keys: [
            { t: 0, dy: 0 },
            { t: BREATH_MS, dy: -CHEST_RISE },
          ],
        },
      ],
    },
  },
};
