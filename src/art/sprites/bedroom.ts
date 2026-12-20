// Sprites of Biscuit Making (FR-13, FR-29): the chest of the sleeping owner that rises and falls,
// the dream bubbles, the sleeper's "Z"s, the two paw pads that say which paw goes next, the marks
// a press earns and the eye at the end of the stir meter. The owner themself is the base human
// lying down (`sleeper` in `./human.ts`). Each mark differs by shape and not only by colour.

import {
  outlineFrame,
  paintFrame,
  type Animation,
  type Frame,
  type Painter,
  type SpriteSheet,
} from '../format';

const INK = '0';

function anim(fps: number, loop: boolean, frames: readonly Frame[]): Animation {
  return { fps, loop, frames, frameCount: frames.length };
}

const still = (frame: Frame): Animation => anim(1, false, [frame]);

/** A sheet anchored at its middle. */
function centred(
  id: string,
  frameW: number,
  frameH: number,
  animations: Readonly<Record<string, Animation>>,
): SpriteSheet {
  return { id, frameW, frameH, anchor: { x: frameW / 2, y: frameH / 2 }, animations };
}

const outlined = (w: number, h: number, draw: (p: Painter) => void): Frame =>
  outlineFrame(paintFrame(w, h, draw), INK);

// ---------------------------------------------------------------------------------------------
// The chest (16×8): a mound of the owner's top. Only its upper edge is outlined: its lower rows
// lie over the body, so that raising it by a few pixels swells the chest without a gap.

export const sleeperChest: SpriteSheet = {
  id: 'sleeper-chest',
  frameW: 16,
  frameH: 8,
  anchor: { x: 8, y: 4 },
  animations: {
    mound: still(
      paintFrame(16, 8, (p) => {
        p.hline(4, 0, 8, INK);
        p.hline(2, 1, 2, INK).hline(4, 1, 8, 'g').hline(12, 1, 2, INK);
        p.px(1, 2, INK).hline(2, 2, 12, 'g').px(14, 2, INK);
        p.hline(1, 3, 12, 'g').hline(13, 3, 2, 'r');
        p.hline(1, 4, 12, 'g').hline(13, 4, 2, 'r');
      }),
    ),
  },
};

// ---------------------------------------------------------------------------------------------
// Dream bubbles (24×24): a cloud with room for a can, and its trail down to the dreamer.

const cloud = (shift: number): Frame =>
  outlined(24, 24, (p) => {
    p.ellipse(2, 2 + shift, 20, 14, 'u');
    p.ellipse(1, 5 + shift, 9, 9, 'u').ellipse(14, 4 + shift, 9, 10, 'u');
    p.hline(7, 15 + shift, 10, '9').hline(9, 14 + shift, 7, '9');
    p.rect(16, 19, 3, 3, 'u').rect(21, 22, 2, 1, 'u');
  });

/** The bubble bursting: its pieces fly out. */
const popped = outlined(24, 24, (p) => {
  for (const [x, y] of [
    [3, 4],
    [11, 1],
    [19, 5],
    [1, 11],
    [21, 13],
    [5, 18],
    [16, 19],
  ] as const) {
    p.rect(x, y, 2, 2, '9');
  }
});

export const dreamBubble: SpriteSheet = centred('dreamBubble', 24, 24, {
  float: anim(2, true, [cloud(0), cloud(1)]),
  pop: still(popped),
});

// ---------------------------------------------------------------------------------------------
// "Z"s of a sound sleeper (16×16).

function zed(p: Painter, x: number, y: number, size: number): void {
  p.hline(x, y, size, 'u').hline(x, y + size - 1, size, 'u');
  for (let i = 1; i < size - 1; i++) p.px(x + size - 1 - i, y + i, 'u');
}

const zzzFrame = (lift: number): Frame =>
  outlined(16, 16, (p) => {
    zed(p, 1, 9 - lift, 5);
    zed(p, 8, 2 + lift, 6);
  });

export const zzz: SpriteSheet = centred('zzz', 16, 16, {
  sleep: anim(1, true, [zzzFrame(0), zzzFrame(1)]),
});

// ---------------------------------------------------------------------------------------------
// The paw pads (16×16): waiting (dim), next (lit, with a ring of light), and pressed (low).

function pawPrint(p: Painter, dy: number, fill: string): void {
  p.ellipse(4, 7 + dy, 8, 6, fill);
  p.rect(1, 5 + dy, 3, 3, fill).rect(4, 2 + dy, 3, 3, fill);
  p.rect(9, 2 + dy, 3, 3, fill).rect(12, 5 + dy, 3, 3, fill);
}

export const pawPad: SpriteSheet = centred('pawPad', 16, 16, {
  idle: still(
    outlined(16, 16, (p) => {
      pawPrint(p, 0, '7');
    }),
  ),
  ready: still(
    outlined(16, 16, (p) => {
      pawPrint(p, 0, 'v');
      p.hline(5, 14, 6, 'u');
    }),
  ),
  down: still(
    outlined(16, 16, (p) => {
      pawPrint(p, 2, 'u');
    }),
  ),
});

// ---------------------------------------------------------------------------------------------
// What a press earns (16×16): a star (perfect), a heart (good), a cross (miss) and a barred ring
// (the wrong paw, or a press with no beat).

export const pressMark: SpriteSheet = centred('pressMark', 16, 16, {
  perfect: still(
    outlined(16, 16, (p) => {
      p.rect(7, 1, 2, 14, 'v').rect(1, 7, 14, 2, 'v').rect(5, 5, 6, 6, 'v');
      p.rect(7, 7, 2, 2, 'u');
    }),
  ),
  good: still(
    outlined(16, 16, (p) => {
      p.ellipse(1, 2, 8, 8, 'e').ellipse(7, 2, 8, 8, 'e');
      for (let i = 0; i < 6; i++) p.hline(2 + i, 8 + i, 12 - i * 2, 'e');
    }),
  ),
  miss: still(
    outlined(16, 16, (p) => {
      for (let i = 2; i < 13; i++) p.rect(i, i, 2, 2, '9').rect(14 - i, i, 2, 2, '9');
    }),
  ),
  wrong: still(
    outlined(16, 16, (p) => {
      p.ellipse(1, 1, 14, 14, 'e').ellipse(4, 4, 8, 8, '.');
      for (let i = 3; i < 12; i++) p.rect(i, i, 2, 2, 'e');
    }),
  ),
});

// ---------------------------------------------------------------------------------------------
// The eye by the stir meter (16×16): shut while the owner sleeps, open as they come round.

export const stirEye: SpriteSheet = centred('stirEye', 16, 16, {
  shut: still(
    outlined(16, 16, (p) => {
      p.hline(2, 7, 2, 'u').hline(4, 8, 8, 'u').hline(12, 7, 2, 'u');
      p.vline(5, 9, 2, 'u').vline(10, 9, 2, 'u');
    }),
  ),
  open: still(
    outlined(16, 16, (p) => {
      p.ellipse(1, 4, 14, 9, 'u').ellipse(5, 5, 6, 7, 'g').rect(7, 7, 2, 3, INK);
    }),
  ),
});

export const bedroomSprites: readonly SpriteSheet[] = [
  sleeperChest,
  dreamBubble,
  zzz,
  pawPad,
  pressMark,
  stirEye,
];
