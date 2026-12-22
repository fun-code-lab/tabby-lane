// What can be pushed in Cushion Tower must be told at a glance (PLAN P4.S7 acceptance): the bodies
// are outlined and bright, the cushions come in three colourings, the ball is round, and the cat
// has its own frames for leaning into a body.
import { describe, expect, it } from 'vitest';
import { frameBounds, opaqueCount, validateSheet, type Frame, type SpriteSheet } from '../format';
import { artRegistry } from '../index';
import { cat, catPush } from './cat';
import {
  ball,
  BALL_SPRITE,
  BASKET,
  CUSHION,
  CUSHION_SHEETS,
  cushionStackSprites,
  doorKeys,
  doorSteps,
  pushPip,
  STOOL,
  stool,
  TREAT,
  treat,
  wickerBasket,
} from './cushion-stack';

const first = (sheet: SpriteSheet, name: string): Frame => sheet.animations[name]?.frames[0] ?? [];
const sheetOf = (id: string): SpriteSheet => {
  const found = artRegistry.sheets.find((s) => s.id === id);
  if (found === undefined) throw new Error(id);
  return found;
};
const count = (frame: Frame, colours: string): number =>
  frame
    .join('')
    .split('')
    .filter((char) => colours.includes(char)).length;

describe('cushion-stack sprites', () => {
  it('are valid, registered sheets', () => {
    for (const sheet of cushionStackSprites) {
      expect(validateSheet(sheet), sheet.id).toEqual([]);
      expect(artRegistry.sheets, sheet.id).toContain(sheet);
    }
    expect(artRegistry.sheets).toContain(catPush);
  });

  it('draw each body the size the rules give it, standing on the anchor', () => {
    const bodies = [
      [sheetOf('cushionA'), CUSHION],
      [sheetOf('cushionB'), CUSHION],
      [sheetOf('cushionC'), CUSHION],
      [wickerBasket, BASKET],
      [stool, STOOL],
    ] as const;
    for (const [sheet, size] of bodies) {
      // A 1 px outline all round the solid part.
      expect([sheet.frameW, sheet.frameH], sheet.id).toEqual([size.w + 2, size.h + 2]);
      // The anchor is the middle of the last row of the solid part, above the outline.
      expect(sheet.anchor, sheet.id).toEqual({ x: size.w / 2 + 1, y: size.h });
      const bounds = frameBounds(first(sheet, 'rest'));
      expect(bounds, sheet.id).toEqual({ left: 0, top: 0, right: size.w + 1, bottom: size.h + 1 });
    }
    expect(CUSHION_SHEETS).toEqual(['cushionA', 'cushionB', 'cushionC']);
  });

  it('outline every body in ink and give none of them the dim wall colours', () => {
    for (const id of [...CUSHION_SHEETS, 'wickerBasket', 'stool', 'ball', 'treat']) {
      const frame = first(sheetOf(id), id === 'ball' ? 'rest' : id === 'treat' ? 'shine' : 'rest');
      // The edge of the frame is the outline: ink wherever it is not transparent.
      const edge = [frame[0] ?? '', frame[frame.length - 1] ?? ''].join('');
      expect(edge.replaceAll('.', '').replaceAll('0', ''), id).toBe('');
      // Never the dim backdrop tones (k, l) the furniture is made of.
      expect(count(frame, 'kl'), id).toBe(0);
    }
  });

  it('give the cushions three colourings and patterns that differ clearly', () => {
    const frames = CUSHION_SHEETS.map((id) => first(sheetOf(id), 'rest'));
    const base = ['e', 'g', 'i'];
    frames.forEach((frame, i) => {
      // The main colour fills most of the pillow.
      expect(count(frame, base[i] ?? ''), CUSHION_SHEETS[i]).toBeGreaterThan(150);
    });
    const differs = (a: Frame, b: Frame): number => {
      let n = 0;
      a.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) if (row.charAt(x) !== b[y]?.charAt(x)) n++;
      });
      return n;
    };
    expect(differs(frames[0] ?? [], frames[1] ?? [])).toBeGreaterThan(200);
    expect(differs(frames[1] ?? [], frames[2] ?? [])).toBeGreaterThan(200);
    expect(differs(frames[0] ?? [], frames[2] ?? [])).toBeGreaterThan(200);
    // They have the silhouette of a pillow with the same corners.
    expect(opaqueCount(frames[0] ?? [])).toBe(opaqueCount(frames[1] ?? []));
  });

  it('make the stool look heavy: steel and rivets where the furniture is wood and fabric', () => {
    const frame = first(stool, 'rest');
    expect(count(frame, '789')).toBeGreaterThan(300);
    expect(count(frame, 'u')).toBeGreaterThanOrEqual(8);
    expect(opaqueCount(first(stool, 'rest'))).toBeGreaterThan(
      opaqueCount(first(wickerBasket, 'rest')),
    );
  });

  it('make the ball round, rolling and the only round thing', () => {
    const size = BALL_SPRITE.size;
    expect([ball.frameW, ball.frameH]).toEqual([size + 2, size + 2]);
    const rest = first(ball, 'rest');
    // The corners of the box are empty: it is a disc, unlike every body.
    expect(rest[0]?.charAt(0)).toBe('.');
    expect(rest[size + 1]?.charAt(size + 1)).toBe('.');
    expect(opaqueCount(rest)).toBeLessThan((size + 2) * (size + 2) * 0.85);
    // It turns: the band moves from frame to frame and the shape does not.
    const roll = ball.animations.roll;
    expect(roll?.loop).toBe(true);
    expect(roll?.frames.length).toBeGreaterThanOrEqual(3);
    const [a, b] = [roll?.frames[0] ?? [], roll?.frames[1] ?? []];
    expect(a.join('')).not.toBe(b.join(''));
    expect(opaqueCount(a)).toBe(opaqueCount(b));
  });

  it('shine the treat, and tell the push counter by shape and not only by colour', () => {
    expect(treat.animations.shine?.loop).toBe(true);
    expect([treat.frameW, treat.frameH]).toEqual([TREAT.w + 2, TREAT.h + 2]);
    const [left, used, over] = ['left', 'used', 'over'].map((name) => first(pushPip, name));
    // A ring still to spend is hollow, a spent one is a filled disc, an over-par one a square.
    expect(count(left ?? [], 'p')).toBeGreaterThan(0);
    expect(opaqueCount(left ?? [])).toBe(opaqueCount(used ?? []));
    expect(opaqueCount(over ?? [])).toBeGreaterThan(opaqueCount(used ?? []));
  });

  it('show the owner at the door: shoes in the light under it, and keys that swing', () => {
    expect(doorSteps.animations.walk?.frames).toHaveLength(2);
    expect(doorKeys.animations.jingle?.frames.length).toBeGreaterThanOrEqual(3);
    // The light is lamp yellow, the shoes ink.
    expect(count(first(doorSteps, 'walk'), 'v')).toBeGreaterThan(20);
    expect(count(first(doorSteps, 'walk'), '0')).toBeGreaterThan(20);
  });
});

describe('cat-push', () => {
  it('is the cat leaning into a body: four looping frames, feet on the anchor row', () => {
    const frames = catPush.animations.push?.frames ?? [];
    expect(frames).toHaveLength(4);
    expect(catPush.animations.push?.loop).toBe(true);
    expect([catPush.frameW, catPush.frameH]).toEqual([32, 32]);
    expect(catPush.anchor).toEqual(cat.anchor);
    for (const frame of frames) expect(frameBounds(frame)?.bottom).toBe(catPush.anchor.y);
  });

  it('has the head low and forward, lower than the standing cat', () => {
    const standing = frameBounds(first(cat, 'idle'));
    for (const frame of catPush.animations.push?.frames ?? []) {
      const bounds = frameBounds(frame);
      expect(bounds?.top ?? 0).toBeGreaterThan((standing?.top ?? 0) + 2);
    }
    // And it walks: the legs take turns.
    const frames = catPush.animations.push?.frames ?? [];
    expect(new Set(frames.map((f) => f.join('/'))).size).toBe(4);
  });
});
