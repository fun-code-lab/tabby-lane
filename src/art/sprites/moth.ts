// Sprites of Moth and Lamp (FR-19, FR-29): the moth with its glow, the falling leaf, the sparkle of
// a catch and the pips of the two counters (catches towards the target, and the combo chain).
//
// In the dark a moth and a leaf are told apart three ways, so that none depends on colour alone:
//  - brightness: a moth is the lightest thing in the sky (white and cream wings), a leaf a mid
//    brick red (`tests` compare their luminance);
//  - shape: a moth is symmetric, two rounded wings and a pair of antennae, and flutters in place;
//    a leaf is a pointed, lopsided blade on a stem and tumbles;
//  - a moth wears a pulsing halo of lamp light (`mothGlow`), a leaf has none.
// Anchors are the middle of each sprite, so the view places them by the centre the rules use.

import {
  outlineFrame,
  paintFrame,
  type Animation,
  type Frame,
  type Painter,
  type SpriteSheet,
} from '../format';

const INK = '0';

function anim(fps: number, loop: boolean, frames: readonly Frame[], transform = false): Animation {
  return transform
    ? { fps, loop, frames, frameCount: frames.length, transform: true }
    : { fps, loop, frames, frameCount: frames.length };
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
// The moth (14×12 solid, 16×14 with the outline): four wing positions, up, half, flat, half down.

export const MOTH = { w: 14, h: 12 } as const;

/** [left wing: x, y, w, h] for each of the four flutter frames; the right wing is its mirror. */
const WINGS: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 7, 8],
  [0, 2, 7, 6],
  [0, 4, 7, 5],
  [1, 5, 6, 6],
];

function mothFrame(index: number): Frame {
  const [wx, wy, ww, wh] = WINGS[index] ?? WINGS[0] ?? [0, 0, 7, 8];
  return outlined(MOTH.w, MOTH.h, (p) => {
    for (const mirror of [false, true]) {
      const x = mirror ? MOTH.w - wx - ww : wx;
      // Cream rim, white inside: the wing is paler towards the middle.
      p.ellipse(x, wy, ww, wh, '6');
      p.ellipse(mirror ? x : x + 1, wy + 1, Math.max(2, ww - 1), Math.max(2, wh - 2), 'u');
    }
    // The body, a head with two antennae, and a mustard stripe.
    p.rect(6, 3, 2, 8, 'c').rect(6, 2, 2, 2, 'u');
    p.px(5, 0, 'u').px(8, 0, 'u').px(5, 1, '6').px(8, 1, '6');
    p.hline(6, 6, 2, 'f').hline(6, 8, 2, 'f');
  });
}

export const moth: SpriteSheet = sheet(
  'moth',
  MOTH.w + 2,
  MOTH.h + 2,
  { x: MOTH.w / 2 + 1, y: MOTH.h / 2 + 1 },
  { flutter: anim(14, true, [0, 1, 2, 3].map(mothFrame), true) },
);

// ---------------------------------------------------------------------------------------------
// The glow (26×26): a halo of dithered lamp light that pulses between two radii. It is drawn
// behind the moth, so the moth is a bright body in a bright halo, and nothing else is.

export const GLOW_SIZE = 26;

function glowFrame(inner: number, outer: number): Frame {
  return paintFrame(GLOW_SIZE, GLOW_SIZE, (p) => {
    for (let y = 0; y < GLOW_SIZE; y++) {
      for (let x = 0; x < GLOW_SIZE; x++) {
        const dx = 2 * x + 1 - GLOW_SIZE;
        const dy = 2 * y + 1 - GLOW_SIZE;
        const d2 = dx * dx + dy * dy;
        // Radii are in half pixels (dx, dy are doubled); a checkerboard makes the soft edge.
        if (d2 > outer * outer || d2 < inner * inner) continue;
        if ((x + y) % 2 === 0) p.px(x, y, 'v');
      }
    }
  });
}

export const mothGlow: SpriteSheet = sheet(
  'mothGlow',
  GLOW_SIZE,
  GLOW_SIZE,
  { x: GLOW_SIZE / 2, y: GLOW_SIZE / 2 },
  { pulse: anim(4, true, [glowFrame(14, 25), glowFrame(12, 22), glowFrame(13, 24)], true) },
);

// ---------------------------------------------------------------------------------------------
// The leaf (11×11 solid): a pointed blade of brick red on a stem, with a dark vein. It tumbles as
// it falls, so it is seen edge-on every other frame. Never white, never symmetric, no halo.

export const LEAF = { w: 11, h: 11 } as const;

/**
 * The leaf, its tip towards the top right (`slant` 1) or the top left (`slant` -1). The blade lies
 * along a diagonal: `along` runs from the stem (0) to the tip (16), `across` is the distance from
 * the vein. It is widest a little after the middle, and a narrow one is the leaf seen edge-on.
 */
function leafBlade(p: Painter, slant: 1 | -1, narrow: boolean): void {
  const flip = (x: number): number => (slant === 1 ? x : LEAF.w - 1 - x);
  const reach = narrow ? 2 : 4;
  for (let y = 0; y < LEAF.h; y++) {
    for (let x = 0; x < LEAF.w; x++) {
      const along = x + (LEAF.h - 1 - y);
      const across = x + y - (LEAF.h - 1);
      // The profile: 0 at the stem, up to `reach` by a third of the way, back to 0 at the tip.
      const room = Math.min(along - 2, 17 - along);
      if (room < 0) continue;
      const width = Math.min(reach, 1 + Math.floor(room / 2));
      if (Math.abs(across) > width) continue;
      let colour = 'e';
      if (across === 0) colour = narrow ? 'm' : 'f';
      else if (!narrow && across > 0) colour = 'n';
      p.px(flip(x), y, colour);
    }
  }
  // The stem at the tail.
  p.px(flip(0), LEAF.h - 1, 'm').px(flip(1), LEAF.h - 2, 'm');
}

function leafFrame(slant: 1 | -1, narrow: boolean): Frame {
  return outlined(LEAF.w, LEAF.h, (p) => {
    leafBlade(p, slant, narrow);
  });
}

export const leaf: SpriteSheet = sheet(
  'leaf',
  LEAF.w + 2,
  LEAF.h + 2,
  { x: Math.floor(LEAF.w / 2) + 1, y: Math.floor(LEAF.h / 2) + 1 },
  {
    fall: anim(
      5,
      true,
      [leafFrame(1, false), leafFrame(1, true), leafFrame(-1, false), leafFrame(-1, true)],
      true,
    ),
  },
);

// ---------------------------------------------------------------------------------------------
// The sparkle of a catch (21×21): a star of light that opens and is gone in four frames.

export const SPARKLE_SIZE = 21;

function sparkleFrame(r: number): Frame {
  const mid = (SPARKLE_SIZE - 1) / 2;
  return paintFrame(SPARKLE_SIZE, SPARKLE_SIZE, (p) => {
    // The four arms, thinning towards their tips, and four dots on the diagonals.
    for (let i = 1; i <= r; i++) {
      const colour = i > r - 2 ? 'v' : 'u';
      p.px(mid + i, mid, colour).px(mid - i, mid, colour);
      p.px(mid, mid + i, colour).px(mid, mid - i, colour);
    }
    const d = Math.max(1, Math.floor(r / 2) + 1);
    for (const [sx, sy] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ] as const) {
      p.px(mid + sx * d, mid + sy * d, 'v');
      if (r > 5) p.px(mid + sx * (d + 1), mid + sy * (d + 1), 'f');
    }
    p.rect(mid - 1, mid - 1, 3, 3, 'u');
  });
}

export const catchSparkle: SpriteSheet = sheet(
  'catchSparkle',
  SPARKLE_SIZE,
  SPARKLE_SIZE,
  { x: (SPARKLE_SIZE - 1) / 2, y: (SPARKLE_SIZE - 1) / 2 },
  { pop: anim(16, false, [3, 5, 7, 9].map(sparkleFrame), true) },
);

// ---------------------------------------------------------------------------------------------
// Counter pips (8×8). Catches: a ring still to catch, a lamp-yellow moth disc caught. Combo: a dim
// star, a lit one for each catch of the chain.

function catchPipFrame(caught: boolean): Frame {
  return outlined(6, 6, (p) => {
    if (caught) p.rect(1, 0, 4, 6, 'v').rect(0, 1, 6, 4, 'v').rect(2, 2, 2, 2, 'u');
    else p.rect(1, 0, 4, 6, 'o').rect(0, 1, 6, 4, 'o').rect(2, 2, 2, 2, 'p');
  });
}

export const catchPip: SpriteSheet = sheet(
  'catchPip',
  8,
  8,
  { x: 4, y: 4 },
  { left: still(catchPipFrame(false)), caught: still(catchPipFrame(true)) },
);

function comboStarFrame(lit: boolean): Frame {
  return outlined(7, 7, (p) => {
    const body = lit ? 'f' : 'p';
    p.rect(3, 0, 1, 7, body).rect(0, 3, 7, 1, body).rect(2, 2, 3, 3, body);
    if (lit) p.rect(3, 3, 1, 1, 'u');
  });
}

export const comboStar: SpriteSheet = sheet(
  'comboStar',
  9,
  9,
  { x: 4, y: 4 },
  { dim: still(comboStarFrame(false)), lit: anim(6, true, [comboStarFrame(true)]) },
);

export const mothSprites: readonly SpriteSheet[] = [
  moth,
  mothGlow,
  leaf,
  catchSparkle,
  catchPip,
  comboStar,
];
