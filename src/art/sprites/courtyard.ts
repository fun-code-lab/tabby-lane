// Props of Kitten Daycare (FR-12, FR-29): the basket (a back and a front, so that rescued kittens
// sit between them), the puddle, the things kittens sniff at, the warning triangle over a kitten
// heading into danger, the arrows and the kitten tags that count losses. Things that can be in
// front of the background have the 1 px ink outline (docs/art-style.md).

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

/** A sheet whose anchor is the middle of its bottom row. */
function sheet(
  id: string,
  frameW: number,
  frameH: number,
  animations: Readonly<Record<string, Animation>>,
): SpriteSheet {
  return { id, frameW, frameH, anchor: { x: frameW / 2, y: frameH - 1 }, animations };
}

const outlined = (w: number, h: number, draw: (p: Painter) => void): Frame =>
  outlineFrame(paintFrame(w, h, draw), INK);

// ---------------------------------------------------------------------------------------------
// The basket (32×24). The back is the handle and the dark inside; the front is the wicker wall.

const basketBack = outlined(32, 24, (p) => {
  // A tall handle arching over the kittens.
  p.rect(2, 9, 2, 9, 'm').rect(28, 9, 2, 9, 'm');
  p.rect(3, 5, 2, 4, 'm').rect(27, 5, 2, 4, 'm');
  p.rect(5, 2, 3, 3, 'm').rect(24, 2, 3, 3, 'm');
  p.rect(8, 1, 16, 2, 'b');
  // The inside.
  p.rect(3, 13, 26, 6, 'k');
});

const basketFront = outlined(32, 24, (p) => {
  p.rect(1, 15, 30, 2, 'd').rect(2, 17, 28, 2, 'c');
  p.rect(3, 19, 26, 4, 'b');
  for (let x = 4; x < 28; x += 4) p.rect(x, 19, 2, 2, 'c').rect(x + 2, 21, 2, 2, 'm');
});

export const basket: SpriteSheet = sheet('basket', 32, 24, {
  back: still(basketBack),
  front: still(basketFront),
});

// ---------------------------------------------------------------------------------------------
// The puddle (32×8): flat water on the flagstones, with a ripple that moves. Its pale rim makes it
// stand out from the stone by shade and not only by hue.

const puddleFrame = (ripple: number): Frame =>
  paintFrame(32, 8, (p) => {
    p.ellipse(0, 1, 32, 6, '8').ellipse(2, 2, 28, 4, 'h').ellipse(5, 3, 22, 2, 'p');
    p.hline(8 + ripple * 3, 3, 4, '9').hline(20 - ripple * 2, 4, 3, '9');
  });

export const puddle: SpriteSheet = sheet('puddle', 32, 8, {
  ripple: anim(2, true, [puddleFrame(0), puddleFrame(1), puddleFrame(2)]),
});

// ---------------------------------------------------------------------------------------------
// What a kitten walks over to and sniffs.

export const flowerPot: SpriteSheet = sheet('flowerPot', 24, 32, {
  still: still(
    outlined(24, 32, (p) => {
      // Leaves and two blooms.
      p.ellipse(3, 6, 10, 12, 'j').ellipse(10, 3, 11, 13, 'j').ellipse(8, 10, 9, 10, 'j');
      p.rect(7, 8, 3, 3, 'i').rect(15, 6, 3, 3, 'v').rect(8, 9, 1, 1, 'u');
      // Terracotta.
      p.rect(4, 18, 16, 3, 'e').rect(6, 21, 12, 10, 'e').rect(15, 21, 3, 10, '3');
      p.hline(4, 20, 16, '3');
    }),
  ),
});

export const flowerBed: SpriteSheet = sheet('flowerBed', 32, 16, {
  still: still(
    outlined(32, 16, (p) => {
      p.rect(2, 11, 28, 4, 'm').hline(2, 11, 28, 'b');
      for (const [x, colour] of [
        [4, 'i'],
        [10, 'u'],
        [16, 'v'],
        [22, 'i'],
        [27, 'u'],
      ] as const) {
        p.vline(x + 1, 6, 5, 'j')
          .rect(x - 1, 8, 2, 2, 'j')
          .rect(x, 4, 3, 3, colour);
        p.px(x + 1, 5, colour === 'v' ? 'e' : 'v');
      }
    }),
  ),
});

export const yarn: SpriteSheet = sheet('yarn', 16, 16, {
  still: still(
    outlined(16, 16, (p) => {
      p.ellipse(2, 4, 11, 11, 'i').hline(4, 7, 6, 'u').hline(3, 10, 8, 'h');
      p.rect(9, 12, 2, 2, 'h').hline(10, 14, 5, 'i');
    }),
  ),
});

export const wateringCan: SpriteSheet = sheet('wateringCan', 24, 16, {
  still: still(
    outlined(24, 16, (p) => {
      p.rect(7, 5, 11, 10, 'g').rect(15, 5, 3, 10, 'r').hline(7, 5, 11, '9');
      // Spout with its rose, and the handle.
      p.rect(4, 7, 3, 2, 'g').rect(2, 5, 3, 2, 'g').rect(1, 3, 3, 3, '9');
      p.rect(9, 1, 8, 2, 'r').rect(9, 2, 2, 3, 'r').rect(18, 6, 4, 2, 'r').rect(20, 8, 2, 5, 'r');
    }),
  ),
});

// ---------------------------------------------------------------------------------------------
// The warning over a kitten heading into danger (16×16): a triangle with a "!", so the shape alone
// says it. Yellow while there is time, red with a white mark when it is close.

const triangle = (fill: string, mark: string, grow: number): Frame =>
  outlined(16, 16, (p) => {
    for (let row = 0; row < 12 + grow; row++) {
      const half = Math.floor((row * 7) / (11 + grow)) + 1;
      p.hline(8 - half, 2 - grow + row, half * 2, fill);
    }
    p.rect(7, 5 - grow, 2, 5, mark).rect(7, 11 - grow, 2, 2, mark);
  });

export const alert: SpriteSheet = sheet('alert', 16, 16, {
  warn: anim(3, true, [triangle('v', INK, 0), triangle('v', INK, 1)]),
  urgent: anim(8, true, [triangle('e', 'u', 1), triangle('v', INK, 1)]),
});

// ---------------------------------------------------------------------------------------------
// Arrows (8×8): which way the kitten is heading, and where to drop the one in the cat's mouth.

export const chevron: SpriteSheet = sheet('chevron', 8, 8, {
  right: still(
    outlined(8, 8, (p) => {
      p.rect(2, 1, 2, 2, 'v').rect(3, 2, 2, 2, 'v').rect(4, 3, 2, 2, 'v');
      p.rect(3, 4, 2, 2, 'v').rect(2, 5, 2, 2, 'v');
    }),
  ),
  down: still(
    outlined(8, 8, (p) => {
      p.rect(1, 2, 2, 2, 'u').rect(2, 3, 2, 2, 'u').rect(3, 4, 2, 2, 'u');
      p.rect(4, 3, 2, 2, 'u').rect(5, 2, 2, 2, 'u');
    }),
  ),
});

// ---------------------------------------------------------------------------------------------
// Kitten tags (16×16): one face per kitten that can still be lost before the attempt fails; a lost
// one is greyed and crossed out.

const face = (coat: string, inside: string): Frame =>
  outlined(16, 16, (p) => {
    p.rect(3, 2, 2, 3, coat).rect(11, 2, 2, 3, coat);
    p.ellipse(2, 3, 12, 11, coat).ellipse(5, 8, 6, 5, inside);
    p.rect(5, 7, 1, 2, INK).rect(10, 7, 1, 2, INK).rect(7, 9, 2, 1, 'e');
  });

const crossed = (): Frame =>
  outlined(16, 16, (p) => {
    p.stamp(face('7', '8'));
    for (let i = 0; i < 11; i++) {
      p.rect(2 + i, 2 + i, 2, 2, 'e').rect(12 - i, 2 + i, 2, 2, 'e');
    }
  });

export const kittenTag: SpriteSheet = sheet('kittenTag', 16, 16, {
  safe: still(face('5', '6')),
  lost: still(crossed()),
});

export const courtyardSprites: readonly SpriteSheet[] = [
  basket,
  puddle,
  flowerPot,
  flowerBed,
  yarn,
  wateringCan,
  alert,
  chevron,
  kittenTag,
];
