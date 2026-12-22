// Sprites of The Hoist (FR-21, FR-29): the hoist cage, the lamps that say where it stops, the swing
// planks, the falling buckets and their warning sign, and the flag at the top.
//
// What the player has to read (docs/art-style.md: bright and outlined means "this moves or hurts",
// the site behind it is dim and has no outline):
//  - the cage is a steel frame with a mustard-and-black floor; the panel on its roof shows an arrow
//    when it runs (up or down, blinking) and a green lamp while it stands still at a floor;
//  - each stop on the mast has a lamp: dark, amber and blinking for the next one, green for the one
//    the cage is standing at;
//  - a plank is mustard with black ends, a bucket red with a white rim; a warning sign (a mustard
//    triangle with a "!" and an arrow) stands where a bucket is about to fall.
// Anchors are the top-left corner of the box the rules use (planks, buckets, the cage floor), so the
// view places each at the rule's `x` and `y`. The sizes are repeated in
// `tests/building-site-geometry.test.ts`, which checks them against the rules (art may not import
// core).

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

function sheet(
  id: string,
  frameW: number,
  frameH: number,
  anchor: { x: number; y: number },
  animations: Readonly<Record<string, Animation>>,
): SpriteSheet {
  return { id, frameW, frameH, anchor, animations };
}

/** A part painted on its own canvas, then set into a frame with a 1 px margin and outlined. */
function outlined(w: number, h: number, draw: (p: Painter) => void): Frame {
  const inner = paintFrame(w, h, draw);
  return outlineFrame(
    paintFrame(w + 2, h + 2, (p) => {
      p.stamp(inner, 1, 1);
    }),
    INK,
  );
}

// ---------------------------------------------------------------------------------------------
// Sizes the rules use (`core/minigames/hoist/world.ts`, `hazards.ts`)

export const CAGE = { w: 60, floor: 8, roof: 6, above: 78 } as const;
export const PLANK = { w: 32, h: 6 } as const;
export const BUCKET = { w: 12, h: 12 } as const;

// ---------------------------------------------------------------------------------------------
// The hoist cage: a steel frame round a floor of hazard stripes. Seen from the side, so that its
// bars let the cat and the planks show through. The frame is `CAGE.above` px over the floor.

type Panel = 'still' | 'up0' | 'up1' | 'down0' | 'down1';

const CAGE_H = CAGE.above + CAGE.floor;

function cageFrame(panel: Panel): Frame {
  return outlined(CAGE.w, CAGE_H, (p) => {
    const top = CAGE.above;
    // The roof, with its panel.
    p.rect(0, 0, CAGE.w, CAGE.roof, 'r')
      .hline(0, 0, CAGE.w, 'h')
      .hline(0, CAGE.roof - 1, CAGE.w, 'p');
    p.rect(18, 1, 24, 4, 'o');
    if (panel === 'still') {
      p.rect(26, 1, 8, 4, 'j').rect(28, 2, 4, 2, 'u');
    } else {
      const up = panel.startsWith('up');
      const on = panel.endsWith('1');
      const arrow = on ? 'v' : 'f';
      for (let i = 0; i < 3; i++) {
        const ax = 22 + i * 8;
        // A chevron three pixels wide on each side, pointing up or down.
        for (let k = 0; k < 3; k++) {
          const y = up ? 1 + k : 4 - k;
          p.px(ax + 3 - k, y, arrow)
            .px(ax + 3 + k, y, arrow)
            .px(ax + 3, y, arrow);
        }
      }
    }
    // The posts at the corners, a middle rail and the lower rail, in lit steel.
    for (const x of [0, CAGE.w - 3]) {
      p.rect(x, CAGE.roof, 3, top - CAGE.roof, '8').vline(x, CAGE.roof, top - CAGE.roof, '9');
      p.vline(x + 2, CAGE.roof, top - CAGE.roof, '7');
    }
    p.rect(0, 40, CAGE.w, 2, '8').hline(0, 40, CAGE.w, '9');
    p.rect(0, 24, CAGE.w, 2, '8');
    // The mesh: a sparse diagonal of small dots between the rails.
    for (let y = 8; y < 38; y += 4) {
      for (let x = 6; x < CAGE.w - 6; x += 8) p.px(x + ((y >> 2) % 2) * 4, y, '7');
    }
    // The floor: the surface the cat stands on, mustard and black stripes with a dark beam below.
    p.rect(0, top, CAGE.w, CAGE.floor, 'o');
    for (let x = 0; x < CAGE.w; x++) {
      p.px(x, top, ((x >> 2) & 1) === 0 ? 'f' : '1').px(
        x,
        top + 1,
        ((x >> 2) & 1) === 0 ? 'v' : 'f',
      );
    }
    p.rect(0, top + 2, CAGE.w, 2, 'r').hline(0, top + 4, CAGE.w, 'p');
    p.rect(4, top + 5, 6, 3, '7').rect(CAGE.w - 10, top + 5, 6, 3, '7');
  });
}

/** `y` of the floor's top inside a cage frame: the cat's feet line. */
export const CAGE_FLOOR_ROW = CAGE.above + 1;

export const hoistCage: SpriteSheet = sheet(
  'hoistCage',
  CAGE.w + 2,
  CAGE_H + 2,
  { x: 1, y: CAGE_FLOOR_ROW },
  {
    // Standing at a floor: a green lamp on the roof.
    stopped: still(cageFrame('still')),
    // On its way: arrows blinking on the roof.
    up: anim(3, true, [cageFrame('up0'), cageFrame('up1')]),
    down: anim(3, true, [cageFrame('down0'), cageFrame('down1')]),
  },
);

// ---------------------------------------------------------------------------------------------
// The lamps on the mast, one at each stop: the cage is there (green), comes next (amber, blinking)
// or neither (dark). A round lamp in a square housing, so that it is not only a colour.

export const LAMP = { w: 10, h: 10 } as const;

function lampFrame(kind: 'off' | 'next0' | 'next1' | 'here'): Frame {
  return outlined(LAMP.w, LAMP.h, (p) => {
    p.rect(0, 0, LAMP.w, LAMP.h, 'o');
    const fill = kind === 'here' ? 'j' : kind === 'next1' ? 'v' : kind === 'next0' ? 'f' : 'p';
    p.ellipse(1, 1, 8, 8, fill);
    if (kind === 'here') p.rect(3, 3, 2, 2, 'u').px(4, 6, 'u').px(6, 4, 'u');
    if (kind === 'next1') p.rect(3, 3, 3, 3, 'u');
    if (kind === 'next0') p.rect(3, 3, 2, 2, 'v');
  });
}

export const hoistLamp: SpriteSheet = sheet(
  'hoistLamp',
  LAMP.w + 2,
  LAMP.h + 2,
  { x: 1, y: LAMP.h + 1 },
  {
    off: still(lampFrame('off')),
    next: anim(2, true, [lampFrame('next0'), lampFrame('next1')]),
    here: still(lampFrame('here')),
  },
);

// ---------------------------------------------------------------------------------------------
// The plank of a swing seat: a mustard board with black end caps and a hook at each end for the rope.

export const swingPlank: SpriteSheet = sheet(
  'swingPlank',
  PLANK.w + 2,
  PLANK.h + 2,
  { x: 1, y: 1 },
  {
    swing: still(
      outlined(PLANK.w, PLANK.h, (p) => {
        p.rect(0, 0, PLANK.w, PLANK.h, 'f')
          .hline(0, 0, PLANK.w, 'v')
          .hline(0, PLANK.h - 1, PLANK.w, 'm');
        p.rect(0, 0, 4, PLANK.h, '1').rect(PLANK.w - 4, 0, 4, PLANK.h, '1');
        p.px(1, 1, 'v').px(PLANK.w - 2, 1, 'v');
        for (let x = 8; x < PLANK.w - 8; x += 8) p.vline(x, 1, PLANK.h - 2, 'm');
      }),
    ),
  },
);

// ---------------------------------------------------------------------------------------------
// The bucket: a red pail with a white rim and a bail. Falling, it has streaks above it; lying on
// the deck it is tipped over with a puddle of red paint spreading. Its box is the 12×12 the rules
// use; the frame is taller so that the streaks have room.

const STREAK = 10;
const BUCKET_FRAME_H = BUCKET.h + STREAK;

function pail(p: Painter, y: number, tipped: boolean): void {
  if (tipped) {
    // On its side: a body, a rim at the left and the paint running out of it.
    p.rect(2, y + 4, 10, 8, 'e')
      .rect(0, y + 4, 3, 8, 'u')
      .rect(3, y + 4, 9, 2, 'f')
      .vline(11, y + 4, 8, 'k');
    p.ellipse(0, y + 9, 12, 3, 'e').hline(2, y + 10, 8, 'k');
    p.px(5, y + 7, 'u');
    return;
  }
  p.rect(1, y + 2, 10, 10, 'e')
    .rect(0, y + 2, 12, 3, 'u')
    .vline(10, y + 5, 7, 'k')
    .vline(11, y + 2, 3, '9');
  p.rect(2, y + 8, 8, 2, 'k').hline(1, y + 11, 10, 'k');
  p.hline(3, y, 6, 'f')
    .px(2, y + 1, 'f')
    .px(9, y + 1, 'f');
  p.px(3, y + 6, 'u');
}

export const siteBucket: SpriteSheet = sheet(
  'siteBucket',
  BUCKET.w + 2,
  BUCKET_FRAME_H + 2,
  { x: 1, y: STREAK + 1 },
  {
    fall: anim(8, true, [
      outlined(BUCKET.w, BUCKET_FRAME_H, (p) => {
        pail(p, STREAK, false);
        p.vline(3, 1, 7, 'u').vline(8, 0, 8, '9');
      }),
      outlined(BUCKET.w, BUCKET_FRAME_H, (p) => {
        pail(p, STREAK, false);
        p.vline(4, 0, 8, 'u').vline(7, 2, 6, '9');
      }),
    ]),
    lie: still(
      outlined(BUCKET.w, BUCKET_FRAME_H, (p) => {
        pail(p, STREAK, true);
      }),
    ),
  },
);

// ---------------------------------------------------------------------------------------------
// The warning sign where a bucket will fall: a mustard triangle with a "!" over a down arrow,
// blinking between two looks (the whole sign and its inverted colours).

export const SIGN = { w: 14, h: 22 } as const;

function signFrame(inverted: boolean): Frame {
  const fill = inverted ? '1' : 'f';
  const mark = inverted ? 'f' : '1';
  return outlined(SIGN.w, SIGN.h, (p) => {
    // The triangle: rows widening from the top.
    for (let y = 0; y < 12; y++) {
      const half = 1 + Math.floor((y * 6) / 11);
      p.hline(7 - half, y, half * 2, fill);
    }
    p.vline(6, 3, 5, mark).vline(7, 3, 5, mark).rect(6, 9, 2, 2, mark);
    // The arrow pointing down at the spot.
    p.rect(6, 13, 2, 4, 'e').hline(4, 17, 6, 'e').hline(5, 18, 4, 'e').hline(6, 19, 2, 'e');
    p.rect(5, 20, 4, 2, 'u');
  });
}

export const bucketWarn: SpriteSheet = sheet(
  'bucketWarn',
  SIGN.w + 2,
  SIGN.h + 2,
  { x: 8, y: SIGN.h + 1 },
  { blink: anim(3, true, [signFrame(false), signFrame(true)]) },
);

// ---------------------------------------------------------------------------------------------
// The flag at the top of the scaffold: a checkered flag on a pole, waving over the goal.

export const FLAG = { w: 20, h: 32 } as const;

function flagFrame(wave: number): Frame {
  return outlined(FLAG.w, FLAG.h, (p) => {
    p.rect(2, 0, 2, FLAG.h, '8')
      .px(2, 0, '9')
      .rect(0, FLAG.h - 3, 6, 3, '7');
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 14; x++) {
        const dy = x < 7 ? (wave === 0 ? 0 : x >> 2) : wave === 0 ? 1 : 0;
        p.px(4 + x, 1 + y + dy, ((x >> 2) + (y >> 2)) % 2 === 0 ? 'u' : '1');
      }
    }
  });
}

export const siteFlag: SpriteSheet = sheet(
  'siteFlag',
  FLAG.w + 2,
  FLAG.h + 2,
  { x: 1, y: FLAG.h + 1 },
  { wave: anim(3, true, [flagFrame(0), flagFrame(1)]) },
);

export const buildingSiteSprites: readonly SpriteSheet[] = [
  hoistCage,
  hoistLamp,
  swingPlank,
  siteBucket,
  bucketWarn,
  siteFlag,
];
