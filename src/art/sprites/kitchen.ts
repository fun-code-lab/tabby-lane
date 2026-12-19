// Props and hazards of Kitchen Chaos (FR-11, FR-29): the fish, the falling pot and its shadow, the
// swinging pan, the steam of the hob and the kettle, and the broom's head. The cook is made from
// the base human (`./human.ts`). Things that can be in front of the background have the 1 px ink
// outline (docs/art-style.md); shadows, glows and steam are light effects and have none.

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
  return {
    fps,
    loop,
    frames,
    frameCount: frames.length,
    ...(transform ? { transform: true as const } : {}),
  };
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
// The fish on its plate (24×16): the goal.

const fishFrame = (glint: number): Frame =>
  outlined(24, 16, (p) => {
    // Plate.
    p.rect(2, 12, 20, 2, 'u').rect(4, 14, 16, 1, '9');
    // Body, tail to the right, belly in white.
    p.ellipse(3, 4, 15, 8, 'g').rect(17, 6, 2, 4, 'g').rect(19, 4, 3, 8, 'g');
    p.rect(19, 7, 1, 2, 'r').hline(6, 9, 9, '9').hline(7, 10, 7, '9');
    p.hline(7, 5, 6, 't').rect(6, 7, 2, 2, 'u').rect(7, 7, 1, 2, INK);
    // A glint that travels along the back.
    if (glint > 0) p.rect(4 + glint * 4, 2, 2, 2, 'v');
  });

export const fish: SpriteSheet = sheet('fish', 24, 16, {
  shine: anim(4, true, [fishFrame(0), fishFrame(1), fishFrame(2), fishFrame(3)]),
});

// ---------------------------------------------------------------------------------------------
// The pot (32×24): a red cooking pot with a lid, and what is left of it after the fall.

const potFrame = outlined(32, 24, (p) => {
  // Lid and knob.
  p.rect(14, 2, 4, 3, '8').rect(8, 5, 16, 3, '9').hline(8, 7, 16, '8');
  // Body with a shaded right side and two handles.
  p.rect(7, 9, 18, 13, 'e').rect(21, 9, 4, 13, '3').hline(7, 21, 18, '3');
  p.rect(9, 11, 3, 8, '5').hline(7, 9, 18, 'f');
  p.rect(3, 11, 4, 3, '7').rect(25, 11, 4, 3, '7');
});

const shards = (spread: number): Frame =>
  outlined(32, 24, (p) => {
    p.rect(8 - spread, 19, 6, 4, 'e')
      .rect(15, 20, 5, 3, '3')
      .rect(20 + spread, 18, 5, 5, 'e');
    p.rect(11 - spread, 13 + spread, 3, 3, '9').rect(19 + spread, 12 + spread * 2, 4, 2, '8');
  });

export const pot: SpriteSheet = sheet('pot', 32, 24, {
  still: still(potFrame),
  shards: anim(6, false, [shards(0), shards(2)], true),
});

// The shadow that announces a pot: it grows as the fall comes. A lamp-yellow rim makes it read on
// any surface (not by colour alone: it also grows).

const shadowFrame = (w: number): Frame =>
  paintFrame(32, 8, (p) => {
    const x = 16 - w / 2;
    p.ellipse(x, 1, w, 6, 'v').ellipse(x + 2, 2, w - 4, 4, INK);
  });

export const potShadow: SpriteSheet = sheet('potShadow', 32, 8, {
  small: still(shadowFrame(12)),
  medium: still(shadowFrame(20)),
  large: still(shadowFrame(28)),
});

// ---------------------------------------------------------------------------------------------
// The frying pan (24×32), hanging by its handle: the chain is drawn by the view.

const panFrame = outlined(24, 32, (p) => {
  // Handle with its hanging hole.
  p.rect(10, 1, 4, 12, '7').vline(10, 1, 12, '8').rect(11, 3, 2, 2, INK);
  // The dish: a steel rim around a dark inside, lit from the top left.
  p.ellipse(2, 11, 20, 20, '8').ellipse(4, 13, 16, 16, '7').ellipse(5, 14, 14, 14, '1');
  p.hline(8, 16, 5, 'p').vline(7, 18, 5, 'p');
  p.hline(7, 12, 6, 'u');
});

export const pan: SpriteSheet = sheet('pan', 24, 32, { still: still(panFrame) });

// ---------------------------------------------------------------------------------------------
// Steam (16×48): a short hiss while it warns, a full column while it can scald, then wisps.

/** A round puff: white at the top left, grey at the bottom right. */
function puff(p: Painter, x: number, y: number, size: number): void {
  p.ellipse(x, y, size, size, '8').ellipse(x, y, size - 1, size - 1, '9');
  p.ellipse(x + 1, y + 1, size - 4, size - 4, 'u');
}

const steamFrame = (puffs: readonly (readonly [number, number, number])[]): Frame =>
  paintFrame(16, 48, (p) => {
    for (const [x, y, size] of puffs) puff(p, x, y, size);
  });

const HISS = [
  steamFrame([
    [3, 40, 8],
    [7, 35, 6],
  ]),
  steamFrame([
    [5, 39, 8],
    [2, 34, 6],
  ]),
];

/** The column: puffs climbing, each frame a third of a puff higher. */
const JET = [0, 3, 6].map((rise) =>
  paintFrame(16, 48, (p) => {
    p.rect(6, 4, 4, 44, '9');
    for (let i = 0; i < 6; i++) {
      const y = 40 - i * 9 - rise;
      puff(p, i % 2 === 0 ? 1 : 4, Math.max(0, y), 11);
    }
    puff(p, 3, 37, 11);
  }),
);

const WISPS = [
  steamFrame([
    [2, 26, 7],
    [8, 12, 6],
    [4, 2, 5],
  ]),
  steamFrame([
    [6, 18, 6],
    [3, 4, 5],
  ]),
];

export const steamJet: SpriteSheet = sheet('steamJet', 16, 48, {
  hiss: anim(8, true, HISS, true),
  jet: anim(10, true, JET),
  wisps: anim(6, false, WISPS, true),
});

// The glow under a jet that is about to blow (24×8): it flickers between two heats.

const glowFrame = (hot: boolean): Frame =>
  paintFrame(24, 8, (p) => {
    p.ellipse(1, 2, 22, 6, hot ? 'f' : 'e').ellipse(5, 3, 14, 4, hot ? 'v' : 'f');
    if (hot) p.rect(10, 4, 4, 2, 'u');
  });

export const burnerGlow: SpriteSheet = sheet('burnerGlow', 24, 8, {
  glow: anim(8, true, [glowFrame(false), glowFrame(true)], true),
});

// The kettle on its shelf (32×16): its lid and spout are where the steam comes out.

const kettleFrame = (lift: number): Frame =>
  outlined(32, 16, (p) => {
    p.ellipse(8, 5, 16, 14, 'g').rect(8, 12, 16, 3, 'g').hline(8, 14, 16, 'r');
    p.rect(20, 9, 3, 5, 'r').rect(11, 8, 2, 4, 't');
    // Spout to the left, handle to the right.
    p.rect(5, 8, 4, 3, 'g').rect(3, 6, 3, 3, 'g').rect(24, 8, 4, 2, '2').rect(26, 9, 2, 5, '2');
    p.rect(13, 3 - lift, 6, 3, '2').rect(15, 2 - lift, 2, 1, '2');
  });

export const kettle: SpriteSheet = sheet('kettle', 32, 16, {
  still: still(kettleFrame(0)),
  rattle: anim(12, true, [kettleFrame(0), kettleFrame(1)]),
});

// ---------------------------------------------------------------------------------------------
// The head of the broom (16×16): straw bristles under a red binding. The handle is a line the view
// draws from the cook's hands, so the broom can reach as far as the difficulty says.

const broomHeadFrame = outlined(16, 16, (p) => {
  p.rect(6, 1, 4, 5, 'b');
  p.rect(4, 5, 8, 3, 'e').hline(4, 7, 8, '3');
  for (let i = 0; i < 7; i++)
    p.rect(3 - Math.floor(i / 3), 8 + i, 10 + Math.floor(i / 3) * 2, 1, 'f');
  for (const x of [4, 7, 10]) p.vline(x, 10, 5, 'b');
});

export const broomHead: SpriteSheet = sheet('broomHead', 16, 16, { still: still(broomHeadFrame) });

export const kitchenSprites: readonly SpriteSheet[] = [
  fish,
  pot,
  potShadow,
  pan,
  steamJet,
  burnerGlow,
  kettle,
  broomHead,
];
