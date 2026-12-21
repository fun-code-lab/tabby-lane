import { describe, expect, it } from 'vitest';
import { frameBounds, opaqueCount, validateSheet, type Frame } from '../format';
import { librarian } from './human';
import {
  bookmark,
  bookPile,
  heat,
  hushIcon,
  librarySprites,
  paperStack,
  paperStackSmall,
  PILE,
  shhBubble,
} from './library';

const mask = (frame: Frame): string[] => frame.map((row) => row.replaceAll(/[^.]/g, '#'));
const differing = (a: Frame, b: Frame): number => {
  let count = 0;
  mask(a).forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row.charAt(x) !== mask(b)[y]?.charAt(x)) count++;
  });
  return count;
};
const colours = (frame: Frame): Set<string> => new Set(frame.join('').replaceAll('.', ''));

describe('library sprites', () => {
  it('are valid sheets of the sizes the rules need', () => {
    for (const sheet of [...librarySprites, librarian]) {
      expect(validateSheet(sheet), sheet.id).toEqual([]);
    }
    expect([bookPile.frameW, bookPile.frameH]).toEqual([PILE.w, PILE.h]);
    // Six books of 4 px make the 24 px of the pile; the anchor is on the last of them.
    const steady = bookPile.animations.steady?.frames[0] ?? [];
    expect(frameBounds(steady)?.bottom).toBe(PILE.h - 1);
    expect(frameBounds(steady)?.top).toBe(0);
    expect(bookPile.anchor.y).toBe(PILE.h - 2);
    expect(paperStack.frameW).toBe(26);
    expect(paperStackSmall.frameW).toBe(18);
  });

  it('shows a wobbly pile crooked and swaying, a steady one neat and still', () => {
    const steady = bookPile.animations.steady?.frames ?? [];
    const wobble = bookPile.animations.wobble?.frames ?? [];
    expect(steady).toHaveLength(1);
    expect(wobble.length).toBeGreaterThanOrEqual(4);
    // Neat: every book is the same width, so the outline is a straight rectangle.
    const rows = mask(steady[0] ?? []);
    expect(
      new Set(rows.slice(1, -1).map((row) => row.indexOf('#') + row.lastIndexOf('#'))).size,
    ).toBe(1);
    // Crooked: the books overhang by turns, and each frame sways differently from the others.
    for (const frame of wobble) expect(differing(frame, steady[0] ?? [])).toBeGreaterThan(20);
    for (let i = 1; i < wobble.length; i++) {
      expect(differing(wobble[i] ?? [], wobble[i - 1] ?? [])).toBeGreaterThan(4);
    }
    expect(bookPile.animations.wobble?.loop).toBe(true);
  });

  it('paints a paper stack white, and makes it rustle when it is landed on', () => {
    for (const sheet of [paperStack, paperStackSmall]) {
      const lie = sheet.animations.lie?.frames[0] ?? [];
      const palette = colours(lie);
      // Sheets are white and pale grey with an ink outline, and no brown, teal or red.
      for (const colour of palette) expect(['u', '9', '8', '0'], sheet.id).toContain(colour);
      const rustle = sheet.animations.rustle?.frames ?? [];
      expect(rustle).toHaveLength(3);
      expect(differing(rustle[0] ?? [], lie)).toBeGreaterThan(0);
      expect(rustle.at(-1)).toEqual(lie);
    }
  });

  it('has bookmarks that go from grey to red, and a speaker that grows loud', () => {
    const idle = bookmark.animations.idle?.frames[0] ?? [];
    const reached = bookmark.animations.reached?.frames ?? [];
    expect(colours(idle).has('e')).toBe(false);
    expect(reached.every((frame) => colours(frame).has('e'))).toBe(true);
    const calm = hushIcon.animations.calm?.frames[0] ?? [];
    const loud = hushIcon.animations.loud?.frames[0] ?? [];
    expect(opaqueCount(loud)).toBeGreaterThan(opaqueCount(calm));
    expect(colours(calm).has('e')).toBe(false);
    expect(colours(loud).has('e')).toBe(true);
    expect(Object.keys(heat.animations)).toEqual(['rise']);
    expect(Object.keys(shhBubble.animations)).toEqual(['pop']);
  });

  it('has a librarian in the base human size with glasses, who reads, listens and shushes', () => {
    expect([librarian.frameW, librarian.frameH]).toEqual([32, 48]);
    expect(Object.keys(librarian.animations).sort()).toEqual(['idle', 'listen', 'shush']);
    const [read, listen, shush] = ['idle', 'listen', 'shush'].map(
      (name) => librarian.animations[name]?.frames[0] ?? [],
    );
    // The glasses (mustard frames) are in every pose; the book only while she reads.
    for (const frame of [read, listen, shush]) expect(colours(frame ?? []).has('f')).toBe(true);
    expect(differing(read ?? [], listen ?? [])).toBeGreaterThan(20);
    expect(differing(listen ?? [], shush ?? [])).toBeGreaterThan(8);
    expect(librarian.animations.shush?.fps).toBeGreaterThan(librarian.animations.idle?.fps ?? 0);
  });
});
