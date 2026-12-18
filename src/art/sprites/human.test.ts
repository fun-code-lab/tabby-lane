import { describe, expect, it } from 'vitest';
import {
  frameBounds,
  opaqueCount,
  swapColours,
  TRANSPARENT,
  validateSheet,
  type Frame,
} from '../format';
import {
  HUMAN_ANIMATION_FRAMES,
  HUMAN_VARIANTS,
  concierge,
  courier,
  human,
  humanSheets,
  neighbour,
  overlayBoxes,
} from './human';

const variants = [concierge, neighbour, courier];

/** The ranges a variant may swap (docs/art-style.md): skin, hair and the coat and trousers. */
const SWAPPABLE = new Set('abcd32ekhpghijfmr8l7u'.split(''));

describe('human sprite sheets', () => {
  it('has the base animations of the plan with their frame counts and the right size', () => {
    const counts = Object.fromEntries(
      Object.entries(human.animations).map(([name, animation]) => [name, animation.frames.length]),
    );
    expect(counts).toEqual(HUMAN_ANIMATION_FRAMES);
    expect([human.frameW, human.frameH]).toEqual([32, 48]);
    expect(human.anchor).toEqual({ x: 16, y: 47 });
    for (const sheet of humanSheets) expect(validateSheet(sheet), sheet.id).toEqual([]);
  });

  it('every variant has the base animations with the same frame counts', () => {
    expect(variants.map((sheet) => sheet.id)).toEqual(['concierge', 'neighbour', 'courier']);
    for (const sheet of variants) {
      expect(Object.keys(sheet.animations), sheet.id).toEqual(Object.keys(human.animations));
      expect([sheet.frameW, sheet.frameH], sheet.id).toEqual([32, 48]);
      expect(sheet.anchor, sheet.id).toEqual(human.anchor);
      for (const [name, animation] of Object.entries(human.animations)) {
        const other = sheet.animations[name];
        expect(other?.frames.length, `${sheet.id}/${name}`).toBe(animation.frames.length);
        expect(other?.fps, `${sheet.id}/${name}`).toBe(animation.fps);
        expect(other?.loop, `${sheet.id}/${name}`).toBe(animation.loop);
      }
    }
  });

  it('variants differ only in swapped ranges and overlays', () => {
    for (const variant of HUMAN_VARIANTS) {
      const sheet = variants.find((candidate) => candidate.id === variant.id);
      if (!sheet) throw new Error(`no sheet for ${variant.id}`);
      // Only the skin, hair, coat and trousers ranges are swapped, to colours of those ranges.
      for (const [from, to] of Object.entries(variant.swap)) {
        expect(SWAPPABLE.has(from), `${variant.id}: swaps ${from}`).toBe(true);
        expect(SWAPPABLE.has(to), `${variant.id}: swaps to ${to}`).toBe(true);
      }
      let overlaid = 0;
      for (const [name, animation] of Object.entries(human.animations)) {
        animation.frames.forEach((baseFrame, index) => {
          const frame = sheet.animations[name]?.frames[index] ?? [];
          const swapped = swapColours(baseFrame, variant.swap);
          const boxes = overlayBoxes(variant.id, name, index);
          const where = `${variant.id}/${name}/${String(index)}`;
          frame.forEach((row, y) => {
            for (let x = 0; x < row.length; x++) {
              if (row.charAt(x) === swapped[y]?.charAt(x)) continue;
              // A pixel that is not the swapped base must lie inside the box of an overlay.
              const inside = boxes.some(
                (box) => x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h,
              );
              expect(
                inside,
                `${where} differs outside its overlays at ${String(x)},${String(y)}`,
              ).toBe(true);
              overlaid++;
            }
          });
          expect(boxes.length, where).toBe(variant.overlays.length);
        });
      }
      expect(overlaid, variant.id).toBeGreaterThan(0);
    }
    // The base is not touched by any of this.
    expect(overlayBoxes('human', 'idle', 0)).toEqual([]);
  });

  it('the watchers are told apart by silhouette, not only by colour', () => {
    const mask = (frame: Frame): string[] => frame.map((row) => row.replaceAll(/[^.]/g, '#'));
    const differing = (a: Frame, b: Frame): number => {
      let count = 0;
      mask(a).forEach((row, y) => {
        for (let x = 0; x < row.length; x++) if (row.charAt(x) !== mask(b)[y]?.charAt(x)) count++;
      });
      return count;
    };
    const idle = (sheet: typeof human): Frame => sheet.animations.idle?.frames[0] ?? [];
    for (const a of variants) {
      for (const b of variants) {
        if (a === b) continue;
        expect(differing(idle(a), idle(b)), `${a.id} vs ${b.id}`).toBeGreaterThanOrEqual(40);
      }
      // Each differs from the plain body by at least its hat, bun or parcel.
      expect(differing(idle(a), idle(human)), `${a.id} vs the base`).toBeGreaterThanOrEqual(40);
    }
    // Skin tones vary across the variants.
    const skins = new Set(HUMAN_VARIANTS.map((variant) => variant.swap.c ?? 'c'));
    expect(skins.size).toBeGreaterThanOrEqual(3);
  });

  it('frames share the anchor and the feet line, and the head stays in the frame', () => {
    for (const sheet of humanSheets) {
      for (const [name, animation] of Object.entries(sheet.animations)) {
        animation.frames.forEach((frame, index) => {
          const where = `${sheet.id}/${name}/${String(index)}`;
          const bounds = frameBounds(frame);
          if (!bounds) throw new Error(`${where} is empty`);
          // One foot is always on the ground: the lowest pixel is on the anchor row.
          expect(bounds.bottom, where).toBe(sheet.anchor.y);
          expect(bounds.left, where).toBeLessThan(sheet.anchor.x);
          expect(bounds.right, where).toBeGreaterThan(sheet.anchor.x);
          expect(bounds.top, where).toBeGreaterThanOrEqual(0);
          // The same person in every frame of a sheet: similar size.
          const standing = opaqueCount(sheet.animations.idle?.frames[0] ?? []);
          expect(Math.abs(opaqueCount(frame) - standing) / standing, where).toBeLessThan(0.4);
        });
      }
    }
  });

  it('keeps a closed outline: no coloured pixel touches the background', () => {
    for (const sheet of humanSheets) {
      for (const [name, animation] of Object.entries(sheet.animations)) {
        animation.frames.forEach((frame, index) => {
          frame.forEach((row, y) => {
            for (let x = 0; x < row.length; x++) {
              const char = row.charAt(x);
              if (char === TRANSPARENT || char === '0') continue;
              const open = [
                [x - 1, y],
                [x + 1, y],
                [x, y - 1],
                [x, y + 1],
              ].some(([nx = 0, ny = 0]) => (frame[ny]?.charAt(nx) ?? TRANSPARENT) === TRANSPARENT);
              expect(
                open,
                `${sheet.id}/${name}/${String(index)} at ${String(x)},${String(y)}`,
              ).toBe(false);
            }
          });
        });
      }
    }
  });
});
