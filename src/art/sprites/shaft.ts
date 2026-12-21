// Sprites of Rising Water (FR-15, FR-29): the moving platforms and the crate on its chain, the
// lifebuoy (a ring on the wall to count them, and the one that floats after it saves the cat) and
// the splash of the water. What is told apart differs by shape and not only by colour: a moving
// platform has yellow ends, a crate hangs from a chain, a lifebuoy is a ring with a hole. Things in
// front of the background have the 1 px outline.

import {
  outlineFrame,
  paintFrame,
  swapColours,
  type Animation,
  type Frame,
  type Painter,
  type SpriteSheet,
} from '../format';

const COCOA = '2';
const INK = '0';

function anim(fps: number, loop: boolean, frames: readonly Frame[], transform = false): Animation {
  return {
    fps,
    loop,
    frames,
    frameCount: frames.length,
    ...(transform ? { transform: true } : {}),
  };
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

// ---------------------------------------------------------------------------------------------
// Moving platforms (the width depends on the level): a plank 8 px thick, as the rules say, with a
// light top, a shaded underside and yellow caps at both ends. The frame is 66×10: the plank and
// its outline; the anchor is its top-left corner, which is where the rules put the platform.

export const PLATFORM_WIDTHS = [64, 48, 40] as const;
export const PLATFORM_THICKNESS = 8;
const PLATFORM_FRAME = { w: 66, h: 10 } as const;

function plankFrame(w: number): Frame {
  return outlineFrame(
    paintFrame(PLATFORM_FRAME.w, PLATFORM_FRAME.h, (p) => {
      p.rect(1, 1, w, PLATFORM_THICKNESS, 'n');
      p.hline(1, 1, w, 'b').hline(1, 2, w, 'b').hline(1, 7, w, 'm').hline(1, 8, w, 'm');
      // Boards.
      for (let x = 17; x < w - 2; x += 16) p.vline(x, 3, 4, 'm');
      // The yellow ends: a pair of bands and a rivet.
      for (const x of [1, w - 3]) p.rect(x, 1, 3, PLATFORM_THICKNESS, 'f').vline(x + 1, 3, 4, 'v');
    }),
    COCOA,
  );
}

export const shaftPlatform: SpriteSheet = sheet(
  'shaftPlatform',
  PLATFORM_FRAME.w,
  PLATFORM_FRAME.h,
  { x: 1, y: 1 },
  Object.fromEntries(PLATFORM_WIDTHS.map((w) => [`w${String(w)}`, still(plankFrame(w))])),
);

// ---------------------------------------------------------------------------------------------
// The crate (48 wide): the lid is the solid top; the rest is only to be seen. It hangs from a
// chain the view draws from the top of the shaft to its middle.

export const CRATE_FRAME = { w: 50, h: 26 } as const;

function crateFrame(): Frame {
  return outlineFrame(
    paintFrame(CRATE_FRAME.w, CRATE_FRAME.h, (p) => {
      const w = 48;
      const h = 24;
      p.rect(1, 1, w, h, 'n');
      p.hline(1, 1, w, 'b').hline(1, 2, w, 'b');
      // The lid's edge is the solid part; below it, boards and a brace.
      p.hline(1, 9, w, 'm').hline(1, 10, w, 'k');
      for (const x of [13, 25, 37]) p.vline(x, 11, h - 10, 'm');
      for (let i = 0; i < 20; i++) p.rect(5 + i, 12 + Math.floor((i * 11) / 20), 2, 1, 'm');
      p.hline(1, h, w, 'm');
      // Iron straps at the corners.
      for (const x of [1, w - 3]) p.rect(x, 1, 3, h, '7').vline(x, 1, h, '8');
      // The chain's eye, on the lid.
      p.rect(23, 1, 4, 2, '9');
    }),
    COCOA,
  );
}

export const shaftCrate: SpriteSheet = sheet(
  'shaftCrate',
  CRATE_FRAME.w,
  CRATE_FRAME.h,
  { x: 1, y: 1 },
  { hang: still(crateFrame()) },
);

// ---------------------------------------------------------------------------------------------
// The lifebuoy (16×16): a red ring with four white bands and a hole. `ready` is one still to use,
// `spent` the same in grey, `float` the one that bobs on the water after a save.

function ringFrame(lift: number): Frame {
  return outlineFrame(
    paintFrame(16, 16, (p: Painter) => {
      const y = 2 + lift;
      p.ellipse(1, y, 14, 12, 'e').ellipse(5, y + 3, 6, 6, '.');
      // The white bands: top, bottom, left and right.
      p.rect(6, y, 4, 3, 'u').rect(6, y + 9, 4, 3, 'u');
      p.rect(1, y + 4, 3, 4, 'u').rect(12, y + 4, 3, 4, 'u');
      p.hline(3, y + 1, 3, '9').hline(2, y + 2, 2, '9');
    }),
    INK,
  );
}

const SPENT: Readonly<Record<string, string>> = { e: '7', u: '8', '9': '8' };

export const lifebuoy: SpriteSheet = sheet(
  'lifebuoy',
  16,
  16,
  { x: 8, y: 14 },
  {
    ready: still(ringFrame(0)),
    spent: still(swapColours(ringFrame(0), SPENT)),
    float: anim(3, true, [ringFrame(0), ringFrame(1)]),
  },
);

// ---------------------------------------------------------------------------------------------
// The splash (24×20), at the water's surface: a crown of drops that rises and falls back.

function splashFrame(step: number): Frame {
  return paintFrame(24, 20, (p) => {
    const base = 19;
    const spread = [2, 5, 7, 8][step] ?? 8;
    const rise = [2, 8, 11, 6][step] ?? 6;
    // The sheet of water under the drops.
    p.hline(12 - spread, base, spread * 2, 'u');
    if (step < 3) p.hline(12 - spread + 1, base - 1, spread * 2 - 2, 'g');
    for (const side of [-1, 1] as const) {
      // Two drops fly out and up on each side, and fall back in the last frame.
      p.rect(12 + side * Math.round(spread * 0.5), base - rise, 2, 2, 'u');
      p.rect(12 + side * spread - (side === 1 ? 1 : 0), base - Math.round(rise * 0.6), 2, 2, 'g');
    }
    p.rect(11, base - Math.round(rise * 1.3), 2, 3, 'u');
  });
}

export const splash: SpriteSheet = sheet(
  'splash',
  24,
  20,
  { x: 12, y: 19 },
  { splash: anim(14, false, [0, 1, 2, 3].map(splashFrame), true) },
);

export const shaftSprites: readonly SpriteSheet[] = [shaftPlatform, shaftCrate, lifebuoy, splash];
