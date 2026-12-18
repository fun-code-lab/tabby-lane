import { describe, expect, it } from 'vitest';
import { blankFrame, overlay, validateRig, type Frame } from '../format';
import { cat, catParts } from '../sprites/cat';
import { catIdle, TAIL_FRAME, UPPER_FRAME } from './cat-idle';

/** Draws the rig's parts at rest (no keys applied) in z order, the pivot on the anchor. */
function atRest(frames: Readonly<Record<string, number>> = {}): Frame {
  let out = blankFrame(cat.frameW, cat.frameH);
  for (const part of [...catIdle.parts].sort((a, b) => a.z - b.z)) {
    const frame = catParts.animations[part.animation]?.frames[frames[part.id] ?? part.frame];
    if (!frame) throw new Error(`missing frame for ${part.id}`);
    const dx = cat.anchor.x + part.offset.x - part.pivot.x;
    const dy = cat.anchor.y + part.offset.y - part.pivot.y;
    out = overlay(out, frame, dx, dy);
  }
  return out;
}

describe('cat idle rig', () => {
  it('is valid against the cat parts sheet', () => {
    expect(validateRig(catIdle, [catParts])).toEqual([]);
    expect(Object.keys(catIdle.animations).sort()).toEqual(['breathe', 'earTwitch', 'tailSway']);
  });

  it('draws exactly the first idle frame at rest', () => {
    expect(atRest()).toEqual(cat.animations.idle?.frames[0]);
  });

  it('matches the sheet for the blink and the swayed tail', () => {
    expect(atRest({ upper: UPPER_FRAME.blink })).toEqual(cat.animations.idle?.frames[3]);
    expect(atRest({ tail: TAIL_FRAME.forward })).toEqual(cat.animations.idle?.frames[1]);
  });

  it('never moves the legs, so the feet stay on the ground', () => {
    for (const animation of Object.values(catIdle.animations)) {
      expect(animation.tracks.map((track) => track.part)).not.toContain('legs');
      for (const track of animation.tracks) {
        for (const key of track.keys) {
          expect(Math.abs(key.dx ?? 0)).toBeLessThanOrEqual(1);
          expect(Math.abs(key.dy ?? 0)).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});
