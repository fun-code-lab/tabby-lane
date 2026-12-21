// Sprites of Quiet, Please (FR-16, FR-29): the two kinds of book pile the cat can land on, the
// paper stacks that lie on a ledge, the bookmarks that mark the checkpoints, the heat over the
// radiator, the librarian's "SHH!" and the speaker icon of the hush meter. The librarian herself is
// the base human with her own overlays (`./human.ts`); the cans are the shared `can` sheet.
//
// What a surface costs in noise is told by its look: a neat pile is wood-quiet, a crooked pile that
// wobbles is the loudest, loose paper is loud and rustles when it is landed on (`tiles/library.ts`
// explains the rest). Things in front of the background have the 1 px ink outline.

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

const outlined = (w: number, h: number, draw: (p: Painter) => void): Frame =>
  outlineFrame(paintFrame(w, h, draw), INK);

// ---------------------------------------------------------------------------------------------
// Book piles (20×26): six books lying flat, 4 px each, on top of one another. The solid part of a
// pile is 16×24 (`LEDGES.pileA` and `pileB`); the anchor is the middle of its last row.

export const PILE = { w: 20, h: 26, solidW: 16, solidH: 24 } as const;

const COVERS = ['e', 'h', 'f', 'i', 'g', 'j'] as const;

/** One book lying flat: a cover, a spine edge on the left and a strip of pages on the right. */
function book(p: Painter, x: number, y: number, w: number, cover: string): void {
  p.rect(x, y, w, 4, cover);
  p.hline(x, y + 3, w, '2');
  p.vline(x, y, 3, '2');
  p.rect(x + w - 3, y + 1, 3, 2, 'u');
  p.hline(x + 2, y, 3, 'v');
}

/** The pile with each book `offsets[i]` px to the right of its place, from the top down. */
function pileFrame(widths: readonly number[], offsets: readonly number[]): Frame {
  return outlined(PILE.w, PILE.h, (p) => {
    COVERS.forEach((cover, i) => {
      const w = widths[i] ?? PILE.solidW;
      const x = 2 + (PILE.solidW - w) / 2 + (offsets[i] ?? 0);
      book(p, x, 1 + i * 4, w, cover);
    });
  });
}

const NEAT = [16, 16, 16, 16, 16, 16];
const CROOKED = [12, 14, 12, 14, 12, 14];

/** Crooked books that overhang by turns: it looks about to topple, and it sways. */
const sway = (a: number, b: number, c: number): Frame => pileFrame(CROOKED, [a, -b, c, -a, b, -c]);

export const bookPile: SpriteSheet = sheet(
  'bookPile',
  PILE.w,
  PILE.h,
  { x: PILE.w / 2, y: PILE.h - 2 },
  {
    steady: still(pileFrame(NEAT, [0, 0, 0, 0, 0, 0])),
    wobble: anim(6, true, [sway(2, 1, 0), sway(1, 2, 1), sway(0, 1, 2), sway(1, 0, 1)]),
  },
);

// ---------------------------------------------------------------------------------------------
// Paper stacks lying on a ledge: sheets with a line of text each, white against the dark wood.

/** A stack `w` wide and 5 px tall; `skew` pushes the top sheet out (a rustle). */
function paperFrame(w: number, skew: number): Frame {
  return outlined(w + 2, 7, (p) => {
    const x = 1;
    p.hline(x + 1 + skew, 1, w - 2, 'u').hline(x + 3 + skew, 1, Math.max(2, w - 8), '8');
    p.hline(x, 2, w, 'u').hline(x + w - 3, 2, 3, '9');
    p.hline(x, 3, w, '9');
    p.hline(x, 4, w - 1, 'u').hline(x, 5, w, '9');
  });
}

const paperSheet = (id: string, w: number): SpriteSheet =>
  sheet(
    id,
    w + 2,
    7,
    { x: (w + 2) / 2, y: 5 },
    {
      lie: still(paperFrame(w, 0)),
      rustle: anim(10, false, [paperFrame(w, 2), paperFrame(w, -1), paperFrame(w, 0)]),
    },
  );

/** Stacks for the 24 px and the 16 px slots of the rules (`PAPER_SLOTS`). */
export const paperStack: SpriteSheet = paperSheet('paperStack', 24);
export const paperStackSmall: SpriteSheet = paperSheet('paperStackSmall', 16);

// ---------------------------------------------------------------------------------------------
// Bookmarks (8×14): a ribbon flag on a stick that stands on the ledge of a checkpoint. Grey until
// the cat has been there, then red, and it flutters.

const bookmarkFrame = (ribbon: string, shade: string, sag: number): Frame =>
  outlined(8, 14, (p) => {
    p.vline(1, 1, 12, 'c');
    p.rect(2, 1, 4, 3 + sag, ribbon).rect(2, 4 + sag, 3, 2, ribbon);
    p.hline(2, 3 + sag, 4, shade);
    p.px(5, 5 + sag, shade);
  });

export const bookmark: SpriteSheet = sheet(
  'bookmark',
  8,
  14,
  { x: 1, y: 12 },
  {
    idle: still(bookmarkFrame('8', '7', 0)),
    reached: anim(4, true, [bookmarkFrame('e', 'k', 0), bookmarkFrame('e', 'k', 1)]),
  },
);

// ---------------------------------------------------------------------------------------------
// The heat over the radiator (56×24): faint wavy lines that rise. No outline: it is air.

function heatFrame(phase: number): Frame {
  return paintFrame(56, 24, (p) => {
    for (let col = 0; col < 7; col++) {
      for (let row = 0; row < 3; row++) {
        const y = ((row * 8 + phase * 2 + col * 3) % 24) + 0;
        const x = 4 + col * 8 + ((y >> 2) % 2 === 0 ? 0 : 1);
        p.rect(x, y, 2, 4, row === 1 ? 'f' : 'v');
      }
    }
  });
}

export const heat: SpriteSheet = sheet(
  'heat',
  56,
  24,
  { x: 28, y: 23 },
  { rise: anim(6, true, [heatFrame(0), heatFrame(1), heatFrame(2), heatFrame(3)]) },
);

// ---------------------------------------------------------------------------------------------
// The librarian's "SHH!" (40×24): a white speech bubble with a tail pointing down-left, four
// letters made of pixels, in the colours of the librarian's cardigan.

/** Letters 3 px wide, 5 px tall; drawn at twice the size. */
const LETTERS: Readonly<Record<string, readonly string[]>> = {
  S: ['###', '#..', '###', '..#', '###'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  '!': ['.#.', '.#.', '.#.', '...', '.#.'],
};

function bubbleFrame(bob: number): Frame {
  return outlined(40, 24, (p) => {
    p.rect(1, 1 + bob, 38, 14, 'u')
      .rect(2, 0 + bob, 36, 1, 'u')
      .rect(2, 15 + bob, 36, 1, 'u');
    p.hline(1, 14 + bob, 38, '9');
    // The tail, pointing down to the librarian.
    p.rect(6, 16 + bob, 4, 2, 'u')
      .rect(5, 18 + bob, 3, 2, 'u')
      .rect(4, 20 + bob, 2, 1, 'u');
    let x = 5;
    for (const char of 'SHH!') {
      (LETTERS[char] ?? []).forEach((row, y) => {
        for (let i = 0; i < row.length; i++) {
          if (row.charAt(i) === '#') p.rect(x + i * 2, 3 + bob + y * 2, 2, 2, 'e');
        }
      });
      x += 8;
    }
  });
}

export const shhBubble: SpriteSheet = sheet(
  'shhBubble',
  40,
  24,
  { x: 4, y: 22 },
  { pop: anim(8, true, [bubbleFrame(0), bubbleFrame(1)]) },
);

// ---------------------------------------------------------------------------------------------
// The speaker icon of the hush meter (14×12): calm shows a speaker with one arc, loud three red
// arcs. They differ by shape and not only by colour.

const speakerFrame = (arcs: number, colour: string): Frame =>
  outlined(14, 12, (p) => {
    p.rect(1, 4, 3, 4, 'u').rect(4, 3, 2, 6, 'u').rect(6, 2, 1, 8, 'u');
    for (let i = 0; i < arcs; i++) {
      const x = 8 + i * 2;
      p.vline(x, 4 - i, 4 + i * 2, colour);
    }
  });

export const hushIcon: SpriteSheet = sheet(
  'hushIcon',
  14,
  12,
  { x: 7, y: 6 },
  {
    calm: still(speakerFrame(1, 'g')),
    loud: anim(4, true, [speakerFrame(3, 'e'), speakerFrame(3, 'v')]),
  },
);

export const librarySprites: readonly SpriteSheet[] = [
  bookPile,
  paperStack,
  paperStackSmall,
  bookmark,
  heat,
  shhBubble,
  hushIcon,
];
