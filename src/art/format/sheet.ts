// Sprite sheets and frames (SPEC §7.1). A frame is a list of rows; one character per pixel.

import { TRANSPARENT } from './palette';

/** One frame: `rows[y].charAt(x)` is the pixel at (x, y). */
export type Frame = readonly string[];

export interface Anchor {
  readonly x: number;
  readonly y: number;
}

export interface Animation {
  readonly fps: number;
  readonly loop: boolean;
  readonly frames: readonly Frame[];
  /** Declared number of frames; the validator checks `frames.length` against it. */
  readonly frameCount?: number;
  /** A deliberate shape change (squash, pop): the consistency guard skips it. */
  readonly transform?: true;
}

export interface SpriteSheet {
  readonly id: string;
  readonly frameW: number;
  readonly frameH: number;
  readonly anchor: Anchor;
  readonly animations: Readonly<Record<string, Animation>>;
}

function mapChars(row: string, fn: (char: string, x: number) => string): string {
  let out = '';
  for (let x = 0; x < row.length; x++) out += fn(row.charAt(x), x);
  return out;
}

/** A frame from rows. The rows are copied, so later edits of the input do not change it. */
export function frameFromRows(rows: readonly string[]): Frame {
  return Object.freeze([...rows]);
}

/** A fully transparent frame. */
export function blankFrame(width: number, height: number): Frame {
  return frameFromRows(Array.from({ length: height }, () => TRANSPARENT.repeat(width)));
}

/** Mirror a frame left to right. Size and transparency are kept. */
export function flipFrame(frame: Frame): Frame {
  return frameFromRows(
    frame.map((row) => mapChars(row, (_char, x) => row.charAt(row.length - 1 - x))),
  );
}

/**
 * Draw `part` over `base`, its top-left corner at (dx, dy). Transparent pixels of `part` leave
 * `base` as it is; pixels outside `base` are dropped. The result has the size of `base`.
 */
export function overlay(base: Frame, part: Frame, dx = 0, dy = 0): Frame {
  return frameFromRows(
    base.map((baseRow, y) => {
      const partRow = part[y - dy];
      if (partRow === undefined) return baseRow;
      let out = '';
      for (let x = 0; x < baseRow.length; x++) {
        const char = x - dx >= 0 ? partRow.charAt(x - dx) : '';
        out += char !== '' && char !== TRANSPARENT ? char : baseRow.charAt(x);
      }
      return out;
    }),
  );
}

/** Replace palette characters (a palette swap of a frame). Unlisted characters are kept. */
export function swapColours(frame: Frame, map: Readonly<Record<string, string>>): Frame {
  return frameFromRows(frame.map((row) => mapChars(row, (char) => map[char] ?? char)));
}

/**
 * Draw a 1 px outline in `ink` around the opaque pixels: every transparent pixel that touches an
 * opaque one, also diagonally, becomes `ink`. Counting diagonal neighbours keeps the outline
 * 4-connected (no diagonal gaps, docs/art-style.md). The size is kept, so leave a 1 px margin.
 */
export function outlineFrame(frame: Frame, ink: string): Frame {
  const opaque = (x: number, y: number): boolean => {
    const char = frame[y]?.charAt(x) ?? '';
    return char !== '' && char !== TRANSPARENT;
  };
  return frameFromRows(
    frame.map((row, y) =>
      mapChars(row, (char, x) => {
        if (char !== TRANSPARENT) return char;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if ((ox !== 0 || oy !== 0) && opaque(x + ox, y + oy)) return ink;
          }
        }
        return char;
      }),
    ),
  );
}

/** Number of opaque (non-transparent) pixels. */
export function opaqueCount(frame: Frame): number {
  let count = 0;
  for (const row of frame) for (const char of row) if (char !== TRANSPARENT) count++;
  return count;
}

export interface Bounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Bounding box of the opaque pixels (inclusive), or `undefined` for an empty frame. */
export function frameBounds(frame: Frame): Bounds | undefined {
  let left = Infinity;
  let top = Infinity;
  let right = -1;
  let bottom = -1;
  frame.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row.charAt(x) === TRANSPARENT) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  });
  return right < 0 ? undefined : { left, top, right, bottom };
}
