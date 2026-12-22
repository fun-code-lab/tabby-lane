// The three poses of Strike a Pose (FR-17, FR-29): the cat sitting (up), lying (down) and sitting
// with a paw raised (action), and the plush cats of the shop window that copy them.
//
// Every pose is a side view facing right in a 32×32 frame, with the feet on the anchor row like
// the rest of the cat. The real cat and the plushies share one silhouette per pose, built from
// the same parts, so that at a glance they are the same animal; they differ only close up:
//   the cat    yellow slit-pupil eyes, tabby stripes, a notched ear, and it is alive (it blinks,
//              breathes and flicks its tail);
//   a plush    black button eyes with a shine, no stripes, a stitched seam down the belly and a
//              stitched mouth, a sewn-on patch, sometimes a bow, and it never moves.
// Plushies come in three colourings (`plushA`, `plushB`, `plushC`); the first is the cat's own.

import {
  paintFrame,
  swapColours,
  type Animation,
  type Frame,
  type Painter,
  type SpriteSheet,
} from '../format';
import { CAT_ANCHOR, CAT_SIZE, catKit, type Placed } from './cat';

const {
  at,
  silhouette,
  stack,
  rows,
  anim,
  HEAD,
  HEAD_BLINK,
  TORSO,
  TAIL_UP,
  TAIL_SWAY_BACK,
  TAIL_SWAY_FORWARD,
  TAIL_LOW,
} = catKit;

export type PoseName = 'sit' | 'lie' | 'paw';

// ---------------------------------------------------------------------------------------------
// What makes a plush a plush

/** The head of a plush: no notch, no forehead stripes, button eyes and a stitched mouth. */
const HEAD_PLUSH = rows(
  '.5.....555..',
  '.55...55555.',
  '.555.555555.',
  '.5555555555.',
  '4444444u044.',
  '444444400440',
  '444444446666',
  '34444446262.',
  '.334446666..',
  '..33336666..',
);

/** The lying body of a plush: no stripes, a dotted seam down the middle. */
const TORSO_PLUSH = rows(
  '...5555555555...',
  '.55555535555555.',
  '4444444444444446',
  '4444444434444466',
  '4444444444444666',
  '4444444434444666',
  '.444444444446666',
  '..333333333366..',
);

/** A sewn-on patch, 4×4, with a stitch in each corner. */
const patch = (colour: string): Frame =>
  rows('2cc2', 'cccc', 'cccc', '2cc2').map((row) => row.replaceAll('c', colour));

/** A bow, 5×3, with its knot. */
const bow = (colour: string): Frame =>
  rows('cc.cc', 'ccfcc', 'cc.cc').map((row) => row.replaceAll('c', colour));

export interface Look {
  readonly plush: boolean;
  /** Palette swap of the fur colours. */
  readonly swap: Readonly<Record<string, string>>;
  /** Colour of the sewn-on patch and the bow of a plush; `null` for none. */
  readonly patch: string | null;
  readonly bow: string | null;
}

const CAT_LOOK: Look = { plush: false, swap: {}, patch: null, bow: null };

/** The three colourings of the plushies: the cat's own, grey and cream. */
export const PLUSH_LOOKS: Readonly<Record<'plushA' | 'plushB' | 'plushC', Look>> = {
  plushA: { plush: true, swap: {}, patch: 'h', bow: null },
  plushB: { plush: true, swap: { '3': '7', '4': '8', '5': '9', '6': 'u' }, patch: 'e', bow: 'e' },
  plushC: { plush: true, swap: { '3': '5', '4': '6', '5': 'u', '6': 'u' }, patch: 'g', bow: 'h' },
};

// ---------------------------------------------------------------------------------------------
// Painting helpers: marks only go over fur, so they follow the shape of the body

/** Paints `colour` over the pixels of the box that are `base`. */
function over(p: Painter, x: number, y: number, w: number, h: number, colour: string): void {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) if (p.at(i, j) === '4') p.px(i, j, colour);
  }
}

/** Paints `colour` over the fur inside the ellipse of the box (x, y, w, h). */
function tint(p: Painter, x: number, y: number, w: number, h: number, colour: string): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const dx = 2 * i + 1 - w;
      const dy = 2 * j + 1 - h;
      if (dx * dx * h * h + dy * dy * w * w <= w * w * h * h && p.at(x + i, y + j) === '4') {
        p.px(x + i, y + j, colour);
      }
    }
  }
}

/** Dark bars across the back of the cat. */
function stripes(p: Painter, bars: readonly (readonly [number, number, number])[]): void {
  for (const [x, y, w] of bars) over(p, x, y, w, 1, '3');
}

// ---------------------------------------------------------------------------------------------
// Sitting: the back and the haunch are two overlapping eggs, the front legs go straight down.

function sitShape(p: Painter, raised: boolean): void {
  p.ellipse(6, 12, 11, 19, '4');
  p.ellipse(3, 19, 13, 12, '4');
  // The far front leg, in shade, and the hind foot.
  p.rect(16, 23, 2, 8, '3');
  p.rect(8, 29, 5, 2, '4');
  if (!raised) p.rect(13, 22, 3, 9, '4');
  else p.rect(13, 22, 3, 3, '4');
  tint(p, 12, 13, 6, 14, '6');
  // Light along the back, shade under the haunch.
  over(p, 7, 14, 1, 5, '5');
  over(p, 5, 20, 4, 1, '5');
  over(p, 3, 28, 9, 3, '3');
  // Cream paws on the floor.
  p.hline(8, 30, 5, '6');
  p.hline(16, 30, 3, '6');
  if (!raised) {
    p.vline(13, 22, 8, '5');
    p.hline(12, 30, 4, '6');
  }
}

/** The raised paw: the forearm goes forward and up, the pad towards the viewer. */
function pawArm(p: Painter, lift: number): void {
  p.rect(13, 20, 4, 3, '4').hline(13, 20, 4, '5');
  p.rect(16, 18 - lift, 3, 4, '4');
  p.rect(18, 15 - lift, 4, 4, '6');
  p.px(19, 17 - lift, 'e')
    .px(20, 17 - lift, 'e')
    .px(19, 18 - lift, '3')
    .px(20, 18 - lift, '3');
}

function sitBody(look: Look, raised: boolean, lift = 0): Frame {
  return paintFrame(CAT_SIZE, CAT_SIZE, (p) => {
    sitShape(p, raised);
    if (!look.plush) {
      stripes(p, [
        [7, 16, 3],
        [6, 19, 4],
        [4, 23, 5],
        [4, 26, 4],
      ]);
    } else {
      // A dotted seam down the belly of the haunch and a patch on it.
      for (let y = 22; y <= 28; y += 2) over(p, 9, y, 1, 1, '3');
      p.stamp(patch(look.patch ?? 'h'), 5, 20);
    }
    if (raised) pawArm(p, lift);
  });
}

// ---------------------------------------------------------------------------------------------
// Lying: a loaf on the floor with the head up and both forearms stretched out in front.

function lieShape(p: Painter): void {
  p.ellipse(4, 21, 9, 10, '4');
  p.rect(14, 27, 13, 3, '4').hline(14, 27, 13, '5');
  p.rect(25, 27, 4, 4, '6');
  p.px(26, 30, '3').px(28, 30, '3');
  p.hline(14, 30, 11, '3');
}

function lieBody(): Frame {
  return paintFrame(CAT_SIZE, CAT_SIZE, (p) => {
    lieShape(p);
  });
}

// ---------------------------------------------------------------------------------------------
// Frames

const headOf = (look: Look, blink: boolean): Frame =>
  look.plush ? HEAD_PLUSH : blink ? HEAD_BLINK : HEAD;

const torsoOf = (look: Look): Frame => (look.plush ? TORSO_PLUSH : TORSO);

const tint16 = (frame: Frame, look: Look): Frame => swapColours(frame, look.swap);

/** The head of `look` with its fur colours swapped. */
const headPart = (look: Look, blink: boolean): Frame => tint16(headOf(look, blink), look);

/** A frame from layers: the tail behind, then the body, outlined each as one silhouette. */
function compose(look: Look, tail: Placed, body: readonly Placed[]): Frame {
  return stack([
    silhouette([at(tint16(tail.part, look), tail.x, tail.y)]),
    silhouette(body.map((place) => at(tint16(place.part, look), place.x, place.y))),
  ]);
}

const bowAt = (look: Look, x: number, y: number): Placed[] =>
  look.bow === null ? [] : [at(bow(look.bow), x, y)];

function sitFrame(
  look: Look,
  options: { head?: 'open' | 'blink'; tail?: Frame; raised?: boolean; lift?: number } = {},
): Frame {
  const raised = options.raised === true;
  const tail = options.tail ?? TAIL_UP;
  return compose(look, at(tail, 0, 19), [
    at(sitBody(look, raised, options.lift ?? 0), 0, 0),
    at(headPart(look, options.head === 'blink'), 11, 4),
    ...bowAt(look, 12, 11),
  ]);
}

function lieFrame(
  look: Look,
  options: { head?: 'open' | 'blink'; breath?: number; tail?: Frame } = {},
): Frame {
  const breath = options.breath ?? 0;
  return compose(look, at(options.tail ?? TAIL_LOW, 0, 27), [
    at(lieBody(), 0, 0),
    at(torsoOf(look), 5, 23),
    ...(look.plush ? [at(patch(look.patch ?? 'h'), 7, 25)] : []),
    at(headPart(look, options.head === 'blink'), 14, 13 + breath),
    ...bowAt(look, 15, 21 + breath),
  ]);
}

// ---------------------------------------------------------------------------------------------
// Sheets

/** The cat: alive in each pose (it blinks, breathes and flicks its tail). */
export const catPose: SpriteSheet = {
  id: 'cat-pose',
  frameW: CAT_SIZE,
  frameH: CAT_SIZE,
  anchor: CAT_ANCHOR,
  animations: {
    sit: anim(3, true, [
      sitFrame(CAT_LOOK),
      sitFrame(CAT_LOOK, { tail: TAIL_SWAY_FORWARD }),
      sitFrame(CAT_LOOK, { tail: TAIL_SWAY_BACK }),
      sitFrame(CAT_LOOK, { head: 'blink' }),
    ]),
    lie: anim(2, true, [
      lieFrame(CAT_LOOK),
      lieFrame(CAT_LOOK, { breath: 1 }),
      lieFrame(CAT_LOOK),
      lieFrame(CAT_LOOK, { head: 'blink' }),
    ]),
    paw: anim(4, true, [
      sitFrame(CAT_LOOK, { raised: true, lift: 0 }),
      sitFrame(CAT_LOOK, { raised: true, lift: 1 }),
      sitFrame(CAT_LOOK, { raised: true, lift: 0 }),
      sitFrame(CAT_LOOK, { raised: true, lift: 0, head: 'blink' }),
    ]),
  },
};

const still = (frame: Frame): Animation => anim(1, false, [frame]);

function plushSheet(id: string, look: Look): SpriteSheet {
  return {
    id,
    frameW: CAT_SIZE,
    frameH: CAT_SIZE,
    anchor: CAT_ANCHOR,
    animations: {
      sit: still(sitFrame(look)),
      lie: still(lieFrame(look)),
      paw: still(sitFrame(look, { raised: true })),
    },
  };
}

/** The plush cats of the window, one sheet per colouring; none of them moves. */
export const plushSheets: readonly SpriteSheet[] = [
  plushSheet('plushA', PLUSH_LOOKS.plushA),
  plushSheet('plushB', PLUSH_LOOKS.plushB),
  plushSheet('plushC', PLUSH_LOOKS.plushC),
];

export const poseSheets: readonly SpriteSheet[] = [catPose, ...plushSheets];
