// The cat and the plush cats of Strike a Pose (FR-17): the same silhouettes at a glance, different
// close up (PLAN P4.S5 acceptance: the real cat is distinguishable from the plushies on close look,
// but blends at a glance).
import { describe, expect, it } from 'vitest';
import { frameBounds, opaqueCount, validateSheet, type Frame } from '../format';
import { catPose, plushSheets, poseSheets } from './cat-pose';

const POSES = ['sit', 'lie', 'paw'] as const;
const first = (sheet: { animations: Record<string, { frames: readonly Frame[] }> }, name: string) =>
  sheet.animations[name]?.frames[0] ?? [];
const mask = (frame: Frame): string[] => frame.map((row) => row.replaceAll(/[^.]/g, '#'));
const differing = (a: Frame, b: Frame): number => {
  let count = 0;
  mask(a).forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row.charAt(x) !== mask(b)[y]?.charAt(x)) count++;
  });
  return count;
};
const count = (frame: Frame, colours: string): number =>
  frame
    .join('')
    .split('')
    .filter((char) => colours.includes(char)).length;

describe('pose sprites', () => {
  it('are valid sheets of the cat size with the feet on the anchor row', () => {
    for (const sheet of poseSheets) {
      expect(validateSheet(sheet), sheet.id).toEqual([]);
      expect([sheet.frameW, sheet.frameH]).toEqual([32, 32]);
      for (const pose of POSES) {
        for (const frame of sheet.animations[pose]?.frames ?? []) {
          expect(frameBounds(frame)?.bottom, `${sheet.id}/${pose}`).toBe(sheet.anchor.y);
        }
      }
    }
  });

  it('the cat moves in every pose and a plush never does', () => {
    for (const pose of POSES) {
      expect(catPose.animations[pose]?.frames.length, pose).toBeGreaterThanOrEqual(3);
      expect(catPose.animations[pose]?.loop, pose).toBe(true);
      for (const sheet of plushSheets)
        expect(sheet.animations[pose]?.frames, sheet.id).toHaveLength(1);
    }
  });

  it('at a glance the plushies have the silhouette of the cat in each pose', () => {
    for (const pose of POSES) {
      const cat = first(catPose, pose);
      const size = opaqueCount(cat);
      for (const sheet of plushSheets) {
        const plush = first(sheet, pose);
        // The outline is the same shape but for the notched ear, the seam and a bow: a few pixels.
        expect(differing(cat, plush) / size, `${sheet.id}/${pose}`).toBeLessThan(0.1);
      }
    }
    // The three poses are told apart by shape (up tall, down flat, the raised paw reaches out).
    const [sit, lie] = POSES.map((pose) => frameBounds(first(catPose, pose)));
    expect((sit?.bottom ?? 0) - (sit?.top ?? 0)).toBeGreaterThan(
      (lie?.bottom ?? 0) - (lie?.top ?? 0) + 8,
    );
    expect(differing(first(catPose, 'sit'), first(catPose, 'paw'))).toBeGreaterThan(12);
  });

  it('close up the cat has yellow eyes and stripes, a plush button eyes, stitches and a patch', () => {
    for (const pose of POSES) {
      const cat = first(catPose, pose);
      // Lamp yellow only in the cat's eyes; dark fur-shade stripes along its back.
      expect(count(cat, 'v'), pose).toBeGreaterThanOrEqual(2);
      expect(count(cat, '3'), pose).toBeGreaterThan(10);
      for (const sheet of plushSheets) {
        const plush = first(sheet, pose);
        expect(count(plush, 'v'), `${sheet.id}/${pose}`).toBe(0);
        // Black buttons and a stitched mouth: ink inside the head, not only the outline.
        expect(count(plush, '2'), `${sheet.id}/${pose}`).toBeGreaterThanOrEqual(4);
      }
    }
    // The patch is a colour the cat never wears.
    const patches = ['h', 'e', 'g'];
    plushSheets.forEach((sheet, i) => {
      expect(count(first(sheet, 'sit'), patches[i] ?? 'h'), sheet.id).toBeGreaterThanOrEqual(8);
      // Brick red is also in the cat's nose and paw pads: only the other two are never worn.
      if (i !== 1) expect(count(first(catPose, 'sit'), patches[i] ?? 'h'), sheet.id).toBe(0);
    });
  });
});
