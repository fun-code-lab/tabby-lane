// The den's sprites (P5.S2, FR-23, FR-29): the cardboard box of the alley, the eight things the cat
// can buy for it, the cat curling up and its sleeping marks. Everything is drawn from rectangles
// and ellipses (`Painter`) and outlined once where it stands in front of the background
// (docs/art-style.md). Items are one sheet each, `den-<item>`, anchored where they touch the
// floor (the wall things at the point they hang from).

import {
  outlineFrame,
  paintFrame,
  type Animation,
  type Frame,
  type Painter,
  type SpriteSheet,
} from '../format';
import { cat, catKit } from './cat';

const INK = '0';
/** Cocoa ink: the outline of wooden and cardboard things, softer than ink. */
const COCOA = '2';

const loop = (fps: number, frames: readonly Frame[]): Animation => ({
  fps,
  loop: true,
  frames,
  frameCount: frames.length,
});
const still = (frame: Frame): Animation => ({
  fps: 1,
  loop: false,
  frames: [frame],
  frameCount: 1,
});

function sheet(
  id: string,
  frameW: number,
  frameH: number,
  anchor: { readonly x: number; readonly y: number },
  animations: Readonly<Record<string, Animation>>,
): SpriteSheet {
  return { id, frameW, frameH, anchor, animations };
}

/** Paint on a canvas with a 1 px margin, then outline the silhouette. */
function outlined(
  width: number,
  height: number,
  draw: (painter: Painter, ox: number, oy: number) => void,
  ink = INK,
): Frame {
  return outlineFrame(
    paintFrame(width, height, (painter) => {
      draw(painter, 1, 1);
    }),
    ink,
  );
}

// ---------------------------------------------------------------------------------------------
// The box (232×152), seen from the front with the front wall cut away: a cardboard back and
// sides, dark inside, two flaps folded out at the top. The lip that hides the items' feet is its
// own sheet, drawn in front of them.

export const DEN_BOX_W = 232;
export const DEN_BOX_H = 128;
/** Height of the front lip, and of the front-left corner flap that lies on the pavement. */
export const DEN_LIP_H = 16;

function boxFrame(): Frame {
  return outlined(
    DEN_BOX_W,
    DEN_BOX_H,
    (p, x, y) => {
      const w = DEN_BOX_W - 2;
      const h = DEN_BOX_H - 2;
      // Flaps folded out from the top edge, one leaning left and one right, in two steps each.
      p.rect(x + 2, y + 6, 40, 10, 'b')
        .rect(x + 8, y, 30, 7, 'b')
        .hline(x + 8, y, 30, 'c');
      p.rect(x + w - 42, y + 6, 40, 10, 'b').rect(x + w - 38, y, 30, 7, 'b');
      p.hline(x + w - 38, y, 30, 'c').rect(x + w - 42, y + 14, 40, 2, 'a');
      p.rect(x + 2, y + 14, 40, 2, 'a');
      // The walls: cardboard, lit from the top left, with a darker right side.
      p.rect(x, y + 16, w, h - 16, 'b')
        .hline(x, y + 16, w, 'c')
        .rect(x, y + 16, 3, h - 16, 'c');
      p.rect(x + w - 4, y + 16, 4, h - 16, 'a');
      // The inside of the box: dark, with a lighter floor strip.
      p.rect(x + 8, y + 24, w - 16, h - 24, 'l').rect(x + 8, y + 24, w - 16, 3, 'k');
      p.rect(x + 8, y + 24, 3, h - 24, 'k').rect(x + w - 11, y + 24, 3, h - 24, 'k');
      p.rect(x + 11, y + h - 30, w - 22, 30, 'm').hline(x + 11, y + h - 30, w - 22, 'l');
      // Packing tape across the top of the back wall and a printed label on the right wall.
      p.rect(x + 14, y + 30, w - 28, 4, 'f').hline(x + 14, y + 30, w - 28, 'v');
    },
    COCOA,
  );
}

/** The front lip (232×16): the bottom edge of the cut-away front, in front of the items' feet. */
function lipFrame(): Frame {
  return outlined(
    DEN_BOX_W,
    DEN_LIP_H,
    (p, x, y) => {
      const w = DEN_BOX_W - 2;
      p.rect(x, y + 2, w, DEN_LIP_H - 4, 'b').hline(x, y + 2, w, 'c');
      p.rect(x, y + DEN_LIP_H - 4, w, 2, 'a');
      // Two creases where the front wall was cut.
      p.rect(x + 6, y + 4, 3, 8, 'a').rect(x + w - 9, y + 4, 3, 8, 'a');
      // A piece of tape stuck on it.
      p.rect(x + 90, y + 4, 30, 5, 'f').hline(x + 90, y + 4, 30, 'v');
    },
    COCOA,
  );
}

export const denBox: SpriteSheet = sheet(
  'den-box',
  DEN_BOX_W,
  DEN_BOX_H,
  { x: 0, y: DEN_BOX_H - 1 },
  { still: still(boxFrame()) },
);

export const denBoxLip: SpriteSheet = sheet(
  'den-box-lip',
  DEN_BOX_W,
  DEN_LIP_H,
  { x: 0, y: DEN_LIP_H - 1 },
  { still: still(lipFrame()) },
);

/** The box as it stands in the street's alley (40×32): on its side, a dark opening, a paw sign. */
function streetBoxFrame(): Frame {
  return outlined(
    40,
    32,
    (p, x, y) => {
      p.rect(x + 1, y + 6, 36, 23, 'b')
        .rect(x + 1, y + 6, 36, 2, 'c')
        .rect(x + 33, y + 8, 4, 21, 'a');
      // The flaps, one up and one hanging.
      p.rect(x + 2, y + 1, 16, 6, 'c').rect(x + 20, y + 3, 14, 4, 'b');
      p.rect(x + 3, y + 26, 12, 3, 'a');
      // The opening: dark, with a lighter floor, where the cat goes in.
      p.rect(x + 6, y + 11, 22, 17, 'k')
        .rect(x + 6, y + 11, 22, 2, '2')
        .rect(x + 6, y + 23, 22, 5, 'l');
      // Tape and a mustard paw print above the opening.
      p.rect(x + 12, y + 8, 12, 2, 'f');
      p.rect(x + 29, y + 13, 5, 4, 'f')
        .px(x + 29, y + 12, 'f')
        .px(x + 31, y + 12, 'f')
        .px(x + 33, y + 12, 'f');
    },
    COCOA,
  );
}

export const denBoxStreet: SpriteSheet = sheet(
  'den-box-street',
  40,
  32,
  { x: 20, y: 31 },
  { still: still(streetBoxFrame()) },
);

// ---------------------------------------------------------------------------------------------
// The eight items. Sizes are multiples of 8 (a prop of the alley).

/** Blanket (56×16): a folded woollen blanket, striped, fringed at both ends. */
const blanket: SpriteSheet = sheet(
  'den-blanket',
  56,
  16,
  { x: 28, y: 15 },
  {
    still: still(
      outlined(56, 16, (p, x, y) => {
        p.rect(x + 2, y + 3, 50, 9, 'e')
          .ellipse(x, y + 1, 54, 8, 'e')
          .rect(x + 2, y + 7, 50, 5, 'e');
        for (const sx of [8, 20, 32, 44]) p.rect(x + sx, y + 2, 3, 10, 'f');
        p.hline(x + 3, y + 2, 48, 'f').hline(x + 2, y + 11, 50, '3');
        // Fringe at the ends.
        for (const fx of [0, 2, 4]) p.px(x + fx, y + 12, 'u').px(x + 53 - fx, y + 12, 'u');
      }),
    ),
  },
);

/** Bowl (24×16): a teal food bowl with kibble and a fish painted on its side. */
const bowl: SpriteSheet = sheet(
  'den-bowl',
  24,
  16,
  { x: 12, y: 15 },
  {
    still: still(
      outlined(24, 16, (p, x, y) => {
        p.ellipse(x + 1, y + 3, 20, 5, 'u');
        p.rect(x + 2, y + 4, 18, 2, 'b')
          .px(x + 5, y + 3, 'a')
          .px(x + 9, y + 4, 'a')
          .px(x + 13, y + 3, 'a');
        p.px(x + 17, y + 4, 'a');
        p.rect(x + 1, y + 6, 20, 6, 'g')
          .rect(x + 3, y + 12, 16, 1, 'g')
          .rect(x + 1, y + 6, 20, 1, 'u');
        p.rect(x + 3, y + 8, 3, 2, 'u')
          .rect(x + 6, y + 8, 4, 2, 'u')
          .px(x + 10, y + 7, 'u')
          .px(x + 10, y + 10, 'u');
        p.rect(x + 17, y + 7, 3, 4, '2');
      }),
    ),
  },
);

/** Scratching post (24×56): a wooden base, a rope-wound post, a little perch on top. */
const scratchingPost: SpriteSheet = sheet(
  'den-scratching-post',
  24,
  56,
  { x: 12, y: 55 },
  {
    still: still(
      outlined(
        24,
        56,
        (p, x, y) => {
          p.rect(x, y + 47, 22, 7, 'm')
            .hline(x, y + 47, 22, 'n')
            .hline(x, y + 53, 22, 'l');
          p.rect(x + 7, y + 9, 8, 38, 'c');
          for (let row = 11; row < 46; row += 4)
            p.hline(x + 7, y + row, 8, 'a').hline(x + 7, y + row + 2, 8, 'b');
          p.rect(x + 7, y + 9, 2, 38, 'd');
          p.rect(x + 2, y + 3, 18, 7, 'm')
            .hline(x + 2, y + 3, 18, 'n')
            .hline(x + 2, y + 9, 18, 'l');
          p.rect(x + 4, y, 14, 3, 'e').hline(x + 4, y, 14, 'f');
        },
        COCOA,
      ),
    ),
  },
);

/** Lamp (16×48): a standing lamp with a mustard shade that glows warm. */
const lamp: SpriteSheet = sheet(
  'den-lamp',
  16,
  48,
  { x: 8, y: 47 },
  {
    still: still(
      outlined(16, 48, (p, x, y) => {
        p.rect(x + 1, y + 42, 12, 4, '7')
          .hline(x + 1, y + 42, 12, '8')
          .rect(x + 6, y + 14, 2, 28, '8');
        p.rect(x + 6, y + 14, 1, 28, '9');
        // The shade: a trapezoid of mustard with a bright bulb showing under it.
        p.rect(x + 3, y + 3, 8, 3, 'f')
          .rect(x + 1, y + 6, 12, 4, 'f')
          .rect(x, y + 10, 14, 4, 'f');
        p.rect(x + 3, y + 3, 3, 11, 'v').hline(x, y + 13, 14, '3');
        p.rect(x + 4, y + 14, 6, 2, 'u');
      }),
    ),
  },
);

/** Plant (24×32): a leafy plant in a brick-red pot. */
const plant: SpriteSheet = sheet(
  'den-plant',
  24,
  32,
  { x: 12, y: 31 },
  {
    still: still(
      outlined(24, 32, (p, x, y) => {
        p.rect(x + 5, y + 20, 14, 10, 'e')
          .rect(x + 4, y + 19, 16, 3, 'e')
          .hline(x + 4, y + 19, 16, 'f');
        p.rect(x + 5, y + 27, 14, 3, '3').rect(x + 5, y + 21, 3, 8, 'f');
        // Leaves: three fans of green, the lit side lighter.
        p.ellipse(x + 2, y + 6, 9, 13, 'j')
          .ellipse(x + 12, y + 4, 9, 14, 'j')
          .ellipse(x + 6, y, 11, 14, 'j');
        p.rect(x + 11, y + 12, 2, 8, 'j')
          .px(x + 5, y + 9, 'g')
          .px(x + 6, y + 10, 'g')
          .px(x + 15, y + 8, 'g');
        p.px(x + 16, y + 9, 'g')
          .px(x + 10, y + 5, 'g')
          .px(x + 11, y + 6, 'g')
          .px(x + 8, y + 3, 'u');
        p.px(x + 4, y + 7, 'u').px(x + 14, y + 5, 'u');
      }),
    ),
  },
);

/** Cushion (32×16): a round orchid cushion with a button. */
const cushion: SpriteSheet = sheet(
  'den-cushion',
  32,
  16,
  { x: 16, y: 15 },
  {
    still: still(
      outlined(32, 16, (p, x, y) => {
        p.ellipse(x, y + 3, 30, 11, 'i').rect(x + 2, y + 11, 26, 2, 'i');
        p.ellipse(x + 3, y + 4, 24, 4, 'h').rect(x + 6, y + 5, 18, 1, 'i');
        p.hline(x + 3, y + 12, 24, '3')
          .rect(x + 14, y + 6, 3, 3, 'f')
          .px(x + 15, y + 7, 'v');
        p.px(x + 2, y + 9, 'u')
          .px(x + 3, y + 8, 'u')
          .px(x + 27, y + 9, '3')
          .px(x + 28, y + 8, '3');
      }),
    ),
  },
);

/** Poster (24×32): a paper poster of a big fish on blue, taped at the corners. Anchor: centre. */
const poster: SpriteSheet = sheet(
  'den-poster',
  24,
  32,
  { x: 12, y: 16 },
  {
    still: still(
      outlined(
        24,
        32,
        (p, x, y) => {
          p.rect(x, y, 22, 30, 'u')
            .rect(x + 2, y + 2, 18, 22, 'h')
            .rect(x + 2, y + 2, 18, 4, 'g');
          // The fish: a mustard body, a tail and an eye.
          p.ellipse(x + 4, y + 9, 12, 8, 'f')
            .rect(x + 15, y + 10, 4, 6, 'f')
            .px(x + 18, y + 9, 'f')
            .px(x + 18, y + 16, 'f');
          p.px(x + 7, y + 11, INK).hline(x + 5, y + 14, 8, 'e');
          p.rect(x + 3, y + 20, 5, 1, 'u')
            .rect(x + 10, y + 19, 2, 1, 'u')
            .rect(x + 15, y + 21, 3, 1, 'u');
          // The title block and the tape.
          p.rect(x + 3, y + 26, 16, 2, '7').rect(x + 3, y + 28, 10, 1, '8');
          p.rect(x - 1, y - 1, 5, 3, 'v').rect(x + 18, y - 1, 5, 3, 'v');
        },
        COCOA,
      ),
    ),
  },
);

/** Toy mouse (16×32): a grey felt mouse on a string, hanging from the top of the box. */
function mouseFrame(sway: -1 | 0 | 1): Frame {
  return outlined(16, 32, (p, x, y) => {
    const s = sway;
    p.vline(x + 7 + s, y, 12, '9');
    p.ellipse(x + 3 + s, y + 12, 10, 8, '8').ellipse(x + 3 + s, y + 12, 10, 3, '9');
    p.ellipse(x + 9 + s, y + 11, 4, 4, 'i')
      .px(x + 10 + s, y + 12, 'e')
      .px(x + 5 + s, y + 15, INK);
    p.px(x + 4 + s, y + 14, INK).px(x + 3 + s, y + 18, 'e');
    // The tail: a curl of string below.
    p.px(x + 5 + s, y + 20, '7')
      .px(x + 5, y + 21, '7')
      .px(x + 6 + s, y + 22, '7')
      .px(x + 7 + s * 2, y + 23, '7');
    p.px(x + 8 + s * 2, y + 24, '7');
  });
}

const toyMouse: SpriteSheet = sheet(
  'den-toy-mouse',
  16,
  32,
  { x: 8, y: 0 },
  {
    still: still(mouseFrame(0)),
    swing: loop(2, [mouseFrame(0), mouseFrame(1), mouseFrame(0), mouseFrame(-1)]),
  },
);

export const denItemSheets: readonly SpriteSheet[] = [
  blanket,
  bowl,
  scratchingPost,
  lamp,
  plant,
  cushion,
  poster,
  toyMouse,
];

/** The sheet id of the den item `id` (the art knows the ids only as strings). */
export const denItemSheetId = (id: string): string => `den-${id}`;

// ---------------------------------------------------------------------------------------------
// The cat curling up (32×32, the cat's own frame and anchor): standing, lowering, lying down,
// half curled, curled with the tail round the nose, the eyes closed. The rig `cat-curl` plays it.

const FRAME = 32;
const fur = (p: Painter, x: number, y: number, w: number, h: number): void => {
  p.ellipse(x, y, w, h, '4').ellipse(x + 1, y, w - 2, Math.max(2, Math.floor(h / 3)), '5');
  p.hline(x + 3, y + h - 2, w - 6, '3').hline(x + 5, y + h - 1, w - 10, '3');
};

/** A cat that has just lain down (legs tucked, head up). */
function lyingFrame(): Frame {
  return catKit.stack([
    catKit.silhouette([
      catKit.at(catKit.TAIL_LOW, 0, 27),
      catKit.at(catKit.TORSO, 6, 23),
      catKit.at(catKit.HEAD, 19, 16),
    ]),
  ]);
}

/** The cat lowering itself: short legs, the belly nearly on the ground. */
function lowerFrame(): Frame {
  const legs = paintFrame(FRAME, FRAME, (p) => {
    for (const lx of [8, 11, 17, 20]) p.rect(lx, 28, 3, 3, '4').hline(lx, 30, 3, '3');
  });
  return catKit.stack([
    catKit.silhouette([
      catKit.at(catKit.TAIL_LOW, 0, 25),
      catKit.at(legs, 0, 0),
      catKit.at(catKit.TORSO, 6, 21),
      catKit.at(catKit.HEAD, 19, 13),
    ]),
  ]);
}

/** Half curled: the back rounds up, the head turns in, the tail comes forward. */
function halfCurledFrame(): Frame {
  return outlineFrame(
    paintFrame(FRAME, FRAME, (p) => {
      p.rect(2, 26, 12, 3, '4').rect(3, 27, 11, 1, '3');
      fur(p, 3, 17, 26, 12);
      p.rect(8, 19, 3, 5, '3').rect(13, 18, 3, 6, '3').rect(18, 19, 3, 5, '3');
      p.stamp(catKit.HEAD, 17, 15);
    }),
    INK,
  );
}

/** Curled up: a round body, the tail wrapped along the front, the head resting on it. */
function curledFrame(open: boolean): Frame {
  return outlineFrame(
    paintFrame(FRAME, FRAME, (p) => {
      fur(p, 2, 17, 28, 13);
      // Stripes over the back.
      p.rect(7, 19, 2, 5, '3')
        .rect(12, 18, 2, 6, '3')
        .rect(17, 18, 2, 6, '3')
        .rect(22, 19, 2, 5, '3');
      // The tail along the belly, its dark tip reaching the face.
      p.rect(5, 26, 22, 4, '4').rect(5, 26, 22, 1, '5').hline(6, 29, 20, '3');
      p.rect(9, 27, 2, 3, '3')
        .rect(15, 27, 2, 3, '3')
        .rect(21, 27, 2, 3, '3')
        .rect(26, 26, 3, 4, '3');
      // The head on the paws, at the front.
      p.stamp(open ? catKit.HEAD : catKit.HEAD_BLINK, 16, open ? 17 : 19);
    }),
    INK,
  );
}

const curlFrames: readonly Frame[] = [
  cat.animations.idle?.frames[0] ?? lyingFrame(),
  lowerFrame(),
  lyingFrame(),
  halfCurledFrame(),
  curledFrame(true),
  curledFrame(false),
];

export const CURL_FRAMES = curlFrames.length;
/** The last frame of `curlUp`: the cat asleep. */
export const CURL_ASLEEP = CURL_FRAMES - 1;

export const catCurl: SpriteSheet = sheet(
  'cat-curl',
  FRAME,
  FRAME,
  { x: 16, y: 31 },
  {
    curlUp: {
      fps: 6,
      loop: false,
      frames: curlFrames,
      frameCount: curlFrames.length,
      transform: true,
    },
  },
);

// ---------------------------------------------------------------------------------------------
// Sleeping marks (16×16): a small z, then a bigger one, then both, rising over the cat's head.

function zFrame(size: 'small' | 'big' | 'both'): Frame {
  return paintFrame(16, 16, (p) => {
    // A z: a bar on top, a diagonal from the top right to the bottom left, a bar below.
    const z = (ox: number, oy: number, n: number): void => {
      p.hline(ox, oy, n, 'u').hline(ox, oy + n - 1, n, 'u');
      for (let i = 1; i < n - 1; i++) p.px(ox + n - 1 - i, oy + i, 'u');
    };
    if (size === 'small') z(2, 8, 5);
    else if (size === 'big') z(4, 5, 7);
    else {
      z(1, 9, 5);
      z(7, 2, 7);
    }
  });
}

export const denZzz: SpriteSheet = sheet(
  'den-zzz',
  16,
  16,
  { x: 8, y: 15 },
  {
    // The marks grow from one small z to two: a deliberate change of shape.
    z: { ...loop(2, [zFrame('small'), zFrame('big'), zFrame('both')]), transform: true as const },
  },
);

/** Every sprite sheet of the den, in the order they are registered. */
export const denSprites: readonly SpriteSheet[] = [
  denBox,
  denBoxLip,
  denBoxStreet,
  ...denItemSheets,
  catCurl,
  denZzz,
];
