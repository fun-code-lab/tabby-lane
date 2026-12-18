// Rigs (SPEC §7.2): parts (a frame of a sheet with a pivot) moved over time by keyframes of
// integer offsets, horizontal flip, frame swaps and squash/stretch scale. No free rotation.

import type { Anchor } from './sheet';

export interface RigPart {
  readonly id: string;
  /** Id of the sprite sheet the part is drawn from. */
  readonly sheet: string;
  readonly animation: string;
  /** Index of the frame in that animation. */
  readonly frame: number;
  /** Pivot inside the frame; scale and flip are applied around it. */
  readonly pivot: Anchor;
  /** Rest position of the pivot, relative to the rig origin. */
  readonly offset: Anchor;
  /** Draw order, low first. */
  readonly z: number;
}

/** State of one part at time `t`. Omitted fields keep the previous key's value. */
export interface RigKey {
  /** Milliseconds from the start, within `[0, duration]`. */
  readonly t: number;
  /** Integer pixel offsets added to the part's rest position. */
  readonly dx?: number;
  readonly dy?: number;
  readonly flipX?: boolean;
  /** Frame swap: index in the part's animation. */
  readonly frame?: number;
  /** Squash/stretch, 1 = none. Positive. */
  readonly sx?: number;
  readonly sy?: number;
}

export interface RigTrack {
  readonly part: string;
  /** In increasing order of `t`. */
  readonly keys: readonly RigKey[];
}

export interface RigAnimation {
  /** Milliseconds. */
  readonly duration: number;
  readonly loop: boolean;
  readonly tracks: readonly RigTrack[];
}

export interface Rig {
  readonly id: string;
  readonly parts: readonly RigPart[];
  readonly animations: Readonly<Record<string, RigAnimation>>;
}
