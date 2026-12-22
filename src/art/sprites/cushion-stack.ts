// Sprites of Cushion Tower (FR-18, FR-29): the three kinds of body the cat pushes (cushions in three
// colours and patterns, a wicker basket, a heavy stool), the ball, the treat, the push counter's
// pips, the signs of why a push was refused, and the owner's footsteps and keys at the door.
//
// What can be pushed and stacked is told by the look, the same way in every room: a body has the 1 px
// ink outline and bright colours, and the furniture of the room (`../tiles/living-room.ts`) has
// neither. The ball is round and yellow and the only thing that rolls. The bodies are as wide as the
// 16 px cell of the rules twice over (32 px) and as tall as the rules have them; the anchor is the
// middle of the last row of the solid part, so the view places a body by its bottom edge minus 1.
// The numbers are checked against the rules in `tests/living-room-geometry.test.ts`.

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
function outlinedBody(w: number, h: number, draw: (p: Painter) => void): Frame {
  const inner = paintFrame(w, h, draw);
  return outlineFrame(
    paintFrame(w + 2, h + 2, (p) => {
      p.stamp(inner, 1, 1);
    }),
    INK,
  );
}

// ---------------------------------------------------------------------------------------------
// Cushions (32×12 solid): a plump pillow with a tassel at each corner. Three colourings, each with
// its own pattern, so that a stack of them can be told apart, as the owner's sofa would have them.

export const CUSHION = { w: 32, h: 12 } as const;

interface CushionLook {
  readonly base: string;
  readonly shade: string;
  readonly light: string;
  readonly pattern: (p: Painter) => void;
}

/** Diagonal mustard stripes and a cream button. */
function stripes(p: Painter): void {
  for (let sx = 5; sx < 28; sx += 8) {
    for (let y = 2; y < 10; y++) p.rect(sx + Math.floor((9 - y) / 2), y, 2, 1, 'f');
  }
  p.rect(15, 5, 2, 2, 'u');
}

/** Cream dots in two staggered rows. */
function dots(p: Painter): void {
  for (let i = 0; i < 4; i++) {
    p.rect(4 + i * 8, 3, 2, 2, 'u');
    p.rect(8 + i * 8, 7, 2, 2, 'u');
  }
}

/** A leaf-green plaid with a cross at the middle. */
function plaid(p: Painter): void {
  for (const x of [8, 15, 23]) p.vline(x, 2, 8, 'j');
  for (const y of [4, 8]) p.hline(2, y, 28, 'j');
  p.rect(15, 5, 2, 2, 'f');
}

const LOOK_A: CushionLook = { base: 'e', shade: 'm', light: 'f', pattern: stripes };
const LOOK_B: CushionLook = { base: 'g', shade: 'o', light: 'u', pattern: dots };
const LOOK_C: CushionLook = { base: 'i', shade: 'o', light: 'h', pattern: plaid };

function cushionFrame(look: CushionLook): Frame {
  return outlinedBody(CUSHION.w, CUSHION.h, (p) => {
    p.rect(1, 0, 30, 12, look.base).rect(0, 1, 32, 10, look.base);
    look.pattern(p);
    // The top edge catches the light, the belly is in shade.
    p.hline(3, 0, 14, look.light).hline(1, 1, 3, look.light);
    p.hline(1, 10, 30, look.shade).hline(2, 11, 28, look.shade);
    // A tassel at each corner.
    for (const [x, y] of [
      [0, 0],
      [30, 0],
      [0, 10],
      [30, 10],
    ] as const) {
      p.rect(x, y, 2, 2, 'f');
    }
  });
}

const cushionSheet = (id: string, look: CushionLook): SpriteSheet =>
  sheet(
    id,
    CUSHION.w + 2,
    CUSHION.h + 2,
    { x: CUSHION.w / 2 + 1, y: CUSHION.h },
    {
      rest: still(cushionFrame(look)),
    },
  );

export const cushionA: SpriteSheet = cushionSheet('cushionA', LOOK_A);
export const cushionB: SpriteSheet = cushionSheet('cushionB', LOOK_B);
export const cushionC: SpriteSheet = cushionSheet('cushionC', LOOK_C);

/** The sheets cushions take, in the order the rooms list their cushions. */
export const CUSHION_SHEETS = ['cushionA', 'cushionB', 'cushionC'] as const;

// ---------------------------------------------------------------------------------------------
// The basket (32×16 solid): a laundry basket of wicker with a blue cloth heaped in it and a ring
// handle on each end.

export const BASKET = { w: 32, h: 16 } as const;

function basketFrame(): Frame {
  return outlinedBody(BASKET.w, BASKET.h, (p) => {
    // The cloth heaped over the rim.
    p.rect(3, 0, 26, 5, 'h').rect(1, 2, 30, 3, 'h');
    p.hline(5, 0, 8, 'u').hline(2, 2, 2, 'u');
    p.hline(2, 4, 28, 'i');
    // The wicker: rows of woven strands, light and dark in turns, a rim of twisted cane.
    p.rect(0, 5, 32, 11, 'b');
    for (let y = 6; y < 16; y++) {
      for (let x = (y % 2) * 2; x < 32; x += 4) p.rect(x, y, 2, 1, y % 2 === 0 ? 'c' : 'a');
    }
    p.hline(0, 5, 32, 'c').hline(0, 6, 32, 'd');
    p.hline(0, 15, 32, 'a');
    // A ring handle at each end, in the cane.
    for (const x of [0, 28]) p.rect(x, 8, 4, 1, 'a').rect(x, 12, 4, 1, 'a');
  });
}

export const wickerBasket: SpriteSheet = sheet(
  'wickerBasket',
  BASKET.w + 2,
  BASKET.h + 2,
  { x: BASKET.w / 2 + 1, y: BASKET.h },
  { rest: still(basketFrame()) },
);

// ---------------------------------------------------------------------------------------------
// The stool (32×24 solid): a heavy footstool, a leaf-green padded seat on a block of riveted steel
// with a dark cross brace. It is metal and padding where the furniture is wood and fabric, so it
// stands out; the rivets and the heft say it is heavy.

export const STOOL = { w: 32, h: 24 } as const;

function stoolFrame(): Frame {
  return outlinedBody(STOOL.w, STOOL.h, (p) => {
    // The padded seat.
    p.rect(1, 0, 30, 7, 'j').rect(0, 1, 32, 5, 'j');
    p.hline(3, 0, 14, 'u').hline(1, 1, 3, 'u');
    p.hline(1, 6, 30, 'r');
    for (const x of [8, 15, 23]) p.rect(x, 3, 2, 2, 'r');
    // The steel block under it, lit from the top-left.
    p.rect(1, 7, 30, 17, '8');
    p.hline(1, 7, 30, '9').hline(1, 8, 30, '9');
    p.vline(1, 7, 17, '9').vline(30, 9, 15, '7');
    p.hline(1, 22, 30, '7').hline(1, 23, 30, '7');
    // The cross brace, one line each way, dark.
    for (let x = 4; x < 28; x++) {
      const y = 10 + Math.floor(((x - 4) * 10) / 24);
      p.rect(x, y, 1, 2, '7').rect(x, 20 - (y - 10), 1, 2, '7');
    }
    // Rivets at the corners and a band across.
    for (const [x, y] of [
      [3, 10],
      [27, 10],
      [3, 19],
      [27, 19],
    ] as const) {
      p.rect(x, y, 2, 2, 'u');
    }
  });
}

export const stool: SpriteSheet = sheet(
  'stool',
  STOOL.w + 2,
  STOOL.h + 2,
  { x: STOOL.w / 2 + 1, y: STOOL.h },
  { rest: still(stoolFrame()) },
);

// ---------------------------------------------------------------------------------------------
// The ball (12×12): yellow with a blue band that turns as it rolls. It is round and it rolls: the
// only body that does, and the one that cannot be stacked.

export const BALL_SPRITE = { size: 12 } as const;

function ballFrame(phase: number): Frame {
  const size = BALL_SPRITE.size;
  const round = paintFrame(size, size, (p) => {
    p.ellipse(0, 0, size, size, 'v');
    // A band along a diagonal, moved a little on every frame.
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (p.at(x, y) === 'v' && (x * 2 + y + phase * 4) % 12 < 4) p.px(x, y, 'h');
      }
    }
    p.hline(3, 1, 3, 'u').px(2, 2, 'u');
  });
  return outlinedBody(size, size, (p) => {
    p.stamp(round);
  });
}

export const ball: SpriteSheet = sheet(
  'ball',
  BALL_SPRITE.size + 2,
  BALL_SPRITE.size + 2,
  { x: BALL_SPRITE.size / 2 + 1, y: BALL_SPRITE.size },
  {
    rest: still(ballFrame(0)),
    roll: anim(14, true, [ballFrame(0), ballFrame(1), ballFrame(2)]),
  },
);

// ---------------------------------------------------------------------------------------------
// The treat (10×8): a fish biscuit with a bright shine, on the high shelf the whole room is for.

export const TREAT = { w: 10, h: 8 } as const;

function treatFrame(shine: number): Frame {
  return outlinedBody(TREAT.w, TREAT.h, (p) => {
    // The fish: body, a tail on the left, an eye and a gill.
    p.rect(2, 1, 7, 6, 'f').rect(3, 0, 5, 8, 'f').rect(8, 2, 2, 4, 'f');
    p.rect(0, 0, 2, 3, 'f').rect(0, 5, 2, 3, 'f').rect(1, 3, 2, 2, 'f');
    p.hline(4, 6, 4, 'e').vline(3, 2, 4, 'e');
    p.px(7, 2, INK);
    p.hline(3, 1, 3, 'v');
    if (shine === 1) p.rect(4, 2, 2, 2, 'u');
    if (shine === 2) p.rect(5, 3, 2, 2, 'u').px(2, 1, 'u');
  });
}

export const treat: SpriteSheet = sheet(
  'treat',
  TREAT.w + 2,
  TREAT.h + 2,
  { x: TREAT.w / 2 + 1, y: TREAT.h },
  { shine: anim(5, true, [treatFrame(0), treatFrame(1), treatFrame(2), treatFrame(1)]) },
);

// ---------------------------------------------------------------------------------------------
// Push counter pips (8×8): one for each push of par, then red ones for what goes over it. An empty
// ring is a push still to spend, a teal disc one spent, a red square one over par.

function pipFrame(kind: 'left' | 'used' | 'over'): Frame {
  return outlinedBody(6, 6, (p) => {
    if (kind === 'left') {
      p.rect(1, 0, 4, 6, 'o').rect(0, 1, 6, 4, 'o').rect(2, 2, 2, 2, 'p');
    } else if (kind === 'used') {
      p.rect(1, 0, 4, 6, 'g').rect(0, 1, 6, 4, 'g').rect(1, 1, 2, 2, 'u');
    } else {
      p.rect(0, 0, 6, 6, 'e').hline(0, 0, 6, 'f').rect(2, 2, 2, 2, 'u');
    }
  });
}

export const pushPip: SpriteSheet = sheet(
  'pushPip',
  8,
  8,
  { x: 4, y: 4 },
  { left: still(pipFrame('left')), used: still(pipFrame('used')), over: still(pipFrame('over')) },
);

// ---------------------------------------------------------------------------------------------
// Signs over a body (12×12). While a body goes, a white arrow in its direction; when the cat leans
// on one that will not move, why: blocked (an arrow into a wall bar) or loaded (something on it).

function arrowRight(p: Painter, x: number, y: number, colour: string): void {
  p.rect(x, y + 2, 5, 2, colour);
  p.rect(x + 5, y, 1, 6, colour)
    .rect(x + 6, y + 1, 1, 4, colour)
    .rect(x + 7, y + 2, 1, 2, colour);
}

export const pushArrow: SpriteSheet = sheet(
  'pushArrow',
  12,
  8,
  { x: 6, y: 7 },
  {
    go: anim(
      8,
      true,
      [0, 1].map((n) =>
        outlinedBody(10, 6, (p) => {
          arrowRight(p, n, 0, 'u');
        }),
      ),
    ),
  },
);

const blockedFrame = outlinedBody(10, 10, (p) => {
  p.rect(0, 0, 10, 10, 'e');
  arrowRight(p, 0, 3, 'u');
  p.rect(8, 0, 2, 10, 'u');
});

const loadedFrame = outlinedBody(10, 10, (p) => {
  p.rect(0, 0, 10, 10, 'f');
  // An arrow pointing down onto a box.
  p.rect(4, 0, 2, 5, INK).rect(2, 4, 6, 1, INK).rect(3, 5, 4, 1, INK).rect(4, 6, 2, 1, INK);
  p.rect(1, 8, 8, 2, INK);
});

export const refusal: SpriteSheet = sheet(
  'refusal',
  12,
  12,
  { x: 6, y: 11 },
  { blocked: still(blockedFrame), loaded: still(loadedFrame) },
);

// ---------------------------------------------------------------------------------------------
// The owner at the door. The door itself is in the background; these are drawn over it: a light
// under the door with two shadows of shoes that take turns (footsteps), and the keys that hang in
// the lock and swing (the keys).

export const DOOR_W = 32;

function stepsFrame(left: boolean): Frame {
  return paintFrame(DOOR_W, 6, (p) => {
    p.rect(2, 3, DOOR_W - 4, 3, 'v');
    p.hline(2, 3, DOOR_W - 4, 'u');
    // Two shoes' shadows in the light, one at a time in front.
    const a = left ? 6 : 9;
    const b = left ? 17 : 20;
    p.rect(a, 3, 6, 3, INK).rect(b, 3, 6, 3, INK);
    p.rect(a, 2, 3, 1, INK);
    p.rect(b + 3, 2, 3, 1, INK);
  });
}

export const doorSteps: SpriteSheet = sheet(
  'doorSteps',
  DOOR_W,
  6,
  { x: DOOR_W / 2, y: 5 },
  { walk: anim(3, true, [stepsFrame(true), stepsFrame(false)]) },
);

/** Keys on a ring, swung `swing` px to the side; the ring hangs from the top row. */
function keysFrame(swing: number): Frame {
  return outlinedBody(12, 14, (p) => {
    p.rect(3 + swing, 0, 4, 4, 'f').rect(4 + swing, 1, 2, 2, 'p');
    for (const [dx, len, colour] of [
      [0, 8, '9'],
      [2, 10, 'f'],
      [4, 7, '9'],
    ] as const) {
      p.vline(2 + dx + swing, 4, len, colour);
      p.rect(2 + dx + swing, 4 + len - 2, 2, 2, colour);
    }
  });
}

export const doorKeys: SpriteSheet = sheet(
  'doorKeys',
  14,
  16,
  { x: 6, y: 0 },
  {
    jingle: anim(8, true, [keysFrame(-1), keysFrame(0), keysFrame(1), keysFrame(0)]),
  },
);

export const cushionStackSprites: readonly SpriteSheet[] = [
  cushionA,
  cushionB,
  cushionC,
  wickerBasket,
  stool,
  ball,
  treat,
  pushPip,
  pushArrow,
  refusal,
  doorSteps,
  doorKeys,
];
