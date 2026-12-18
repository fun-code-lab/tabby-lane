// Lobby props (P1.S6, FR-10, FR-29): the desk, the lift, the hiding spots and the small things of
// the building lobby. Drawn from rectangles and ellipses (`Painter`), outlined once with ink where
// they stand in front of the background (docs/art-style.md). Every prop is a sheet whose size is a
// multiple of 8 and whose anchor is the middle of its bottom row (where it touches the floor).
//
// Hiding spots (the box, the plant, the basket and the pram) each have a clear dark opening, wide
// and tall enough for the 32×32 cat (about 24 × 16 px when it creeps).

import {
  outlineFrame,
  paintFrame,
  type Animation,
  type Frame,
  type Painter,
  type SpriteSheet,
} from '../format';

const INK = '0';

const still = (frame: Frame): Animation => ({
  fps: 1,
  loop: false,
  frames: [frame],
  frameCount: 1,
});

function prop(
  id: string,
  frameW: number,
  frameH: number,
  animations: Readonly<Record<string, Animation>>,
): SpriteSheet {
  return {
    id,
    frameW,
    frameH,
    anchor: { x: Math.floor(frameW / 2), y: frameH - 1 },
    animations,
  };
}

/** Paint on a canvas with a 1 px margin, then outline the silhouette in ink. */
function outlinedProp(
  width: number,
  height: number,
  draw: (painter: Painter, ox: number, oy: number) => void,
  ink = INK,
): Frame {
  const raw = paintFrame(width, height, (painter) => {
    draw(painter, 1, 1);
  });
  return outlineFrame(raw, ink);
}

// ---------------------------------------------------------------------------------------------
// Desk (64×24): the concierge's reception desk, seen from the front.

function deskFrame(): Frame {
  return outlinedProp(64, 24, (p, x, y) => {
    // Top surface, lit from the top left.
    p.rect(x, y + 2, 62, 5, 'n')
      .hline(x, y + 2, 62, 'c')
      .hline(x + 1, y + 3, 60, 'n');
    p.hline(x, y + 6, 62, 'm');
    // Front: raised panels between posts.
    p.rect(x, y + 7, 62, 14, 'm');
    p.rect(x, y + 7, 62, 2, 'l');
    for (const px of [x + 2, x + 22, x + 42]) {
      p.rect(px, y + 10, 18, 8, 'l').box(px, y + 10, 18, 8, '2');
      p.hline(px + 1, y + 11, 16, 'n').vline(px + 1, y + 11, 6, 'n');
    }
    p.rect(x, y + 19, 62, 2, '2');
    // Things on the desk: a bell, a ledger and a lamp.
    p.ellipse(x + 8, y, 7, 3, 'f');
    p.rect(x + 22, y + 1, 12, 2, 'u').hline(x + 22, y + 2, 12, '9');
    p.rect(x + 46, y, 2, 2, 'v').rect(x + 46, y + 1, 2, 1, 'f');
  });
}

export const desk: SpriteSheet = prop('desk', 64, 24, { still: still(deskFrame()) });

// ---------------------------------------------------------------------------------------------
// Lift (48×64): a brass frame and steel doors; closed, opening and open.

function liftFrame(opening: number): Frame {
  // `opening` is the gap between the doors, in px (0 closed, 24 open).
  return paintFrame(48, 64, (p) => {
    // Brass frame, lit from the top left.
    p.rect(0, 0, 48, 64, 'f');
    p.box(0, 0, 48, 64, INK);
    p.hline(1, 1, 46, 'v').vline(1, 1, 62, 'v');
    p.hline(1, 62, 46, '3').vline(46, 1, 62, '3');
    // Floor indicator on top: a dark window with lit lamps.
    p.rect(14, 4, 20, 8, '2').box(14, 4, 20, 8, INK);
    p.rect(17, 7, 3, 2, opening > 0 ? 'v' : 'f')
      .rect(22, 7, 3, 2, 'f')
      .rect(27, 7, 3, 2, 'f');
    // The opening in the frame.
    p.rect(6, 16, 36, 46, '2').box(6, 16, 36, 46, INK);
    // Inside the lift: back wall and warm light, visible when the doors are apart.
    p.rect(7, 17, 34, 45, 'l').rect(7, 17, 34, 3, 'v').rect(7, 20, 34, 2, 'n');
    p.rect(7, 56, 34, 6, 'n').hline(7, 56, 34, 'm');
    p.rect(12, 28, 24, 2, 'm').hline(12, 28, 24, 'n');
    // Two steel doors, each from its side towards the middle.
    const half = 17 - Math.floor(opening / 2);
    if (half > 0) {
      p.rect(7, 17, half, 45, '8').vline(7, 17, 45, '9').hline(7, 17, half, '9');
      p.vline(7 + half - 1, 17, 45, '7').hline(7, 61, half, '7');
      p.rect(41 - half, 17, half, 45, '8').vline(41 - half, 17, 45, '7');
      p.hline(41 - half, 17, half, '9')
        .vline(40, 17, 45, '7')
        .hline(41 - half, 61, half, '7');
    }
    // Call button panel on the right of the frame.
    p.rect(43, 30, 3, 6, '2').px(44, 32, 'v').px(44, 34, 'e');
  });
}

export const lift: SpriteSheet = prop('lift', 48, 64, {
  closed: still(liftFrame(0)),
  open: still(liftFrame(24)),
  opening: {
    fps: 6,
    loop: false,
    frames: [liftFrame(0), liftFrame(8), liftFrame(16), liftFrame(24)],
    frameCount: 4,
  },
});

// ---------------------------------------------------------------------------------------------
// Plant (40×40): a bush whose low leaves hang over a dark hollow (hiding spot).

function plantFrame(): Frame {
  return outlinedProp(40, 40, (p, x, y) => {
    // Canopy: overlapping blobs, lit from the top left.
    p.ellipse(x + 3, y + 8, 30, 28, 'g');
    p.ellipse(x + 2, y + 3, 18, 18, 'j').ellipse(x + 14, y + 0, 20, 20, 'j');
    p.ellipse(x + 22, y + 10, 14, 16, 'j').ellipse(x + 0, y + 16, 14, 16, 'j');
    // Shaded leaves low on the right and at the bottom.
    p.ellipse(x + 24, y + 22, 14, 16, 'g').ellipse(x + 2, y + 26, 12, 12, 'g');
    // A hollow under the leaves: the opening the cat creeps into.
    p.rect(x + 10, y + 24, 20, 14, '2');
    p.ellipse(x + 10, y + 22, 20, 12, '2');
    p.rect(x + 10, y + 30, 20, 8, '2');
    // Hanging leaves in front of the hollow's sides.
    p.rect(x + 8, y + 24, 3, 14, 'j').rect(x + 29, y + 24, 3, 14, 'g');
    p.rect(x + 11, y + 22, 4, 4, 'j').rect(x + 25, y + 22, 4, 4, 'g');
    // Leaf veins (dark runs, not single pixels).
    p.hline(x + 6, y + 10, 4, 'g')
      .hline(x + 16, y + 6, 5, 'g')
      .hline(x + 26, y + 14, 4, 'j');
    // Ground under the hollow.
    p.rect(x + 8, y + 38, 24, 1, 'k');
  });
}

export const plant: SpriteSheet = prop('plant', 40, 40, { still: still(plantFrame()) });

// ---------------------------------------------------------------------------------------------
// Laundry basket (40×32): wicker with a pile of clothes and an arched opening in the front.

function basketFrame(): Frame {
  return outlinedProp(40, 32, (p, x, y) => {
    // The pile on top.
    p.ellipse(x + 2, y + 2, 16, 12, 'u')
      .ellipse(x + 14, y, 14, 12, 'h')
      .ellipse(x + 24, y + 4, 12, 10, 'e');
    p.hline(x + 4, y + 8, 10, '9').hline(x + 16, y + 6, 9, 'p');
    // The wicker body, lit from the top left.
    p.rect(x, y + 10, 38, 18, 'b');
    p.hline(x, y + 10, 38, 'c').hline(x, y + 11, 38, 'c');
    p.rect(x + 30, y + 12, 8, 16, 'a');
    // Weave: horizontal bands.
    for (const by of [y + 14, y + 18, y + 22, y + 26]) p.hline(x, by, 38, 'a');
    p.hline(x, y + 27, 38, '3');
    // The arched opening in the front: dark inside, room for the cat.
    p.rect(x + 7, y + 17, 22, 11, '2');
    p.ellipse(x + 7, y + 13, 22, 12, '2');
    p.hline(x + 6, y + 28, 24, 'm');
    // The rim above the opening.
    p.hline(x + 5, y + 12, 26, 'c').hline(x + 6, y + 13, 24, 'b');
  });
}

export const laundryBasket: SpriteSheet = prop('laundryBasket', 40, 32, {
  still: still(basketFrame()),
});

// ---------------------------------------------------------------------------------------------
// Pram (48×40): a hood and a body over two wheels; the dark hollow under the hood is the opening.

function pramFrame(): Frame {
  return outlinedProp(48, 40, (p, x, y) => {
    // Handle at the left.
    p.rect(x, y + 2, 8, 3, 'f')
      .vline(x + 2, y + 4, 22, '8')
      .hline(x + 2, y + 25, 8, '8');
    // The hood: a half disc over the hollow, lit from the top left.
    p.ellipse(x + 8, y + 0, 30, 26, 'h');
    p.rect(x + 8, y + 13, 30, 14, 'h');
    p.hline(x + 12, y + 3, 14, 'u').hline(x + 10, y + 5, 6, 'u');
    // The hollow under the hood.
    p.rect(x + 13, y + 11, 24, 15, '2');
    p.ellipse(x + 13, y + 8, 24, 14, '2');
    p.rect(x + 13, y + 16, 24, 10, '2');
    // A rolled blanket peeks at the bottom of the hollow, leaving room above it.
    p.rect(x + 14, y + 24, 22, 2, 'u');
    // The body: deep periwinkle with a white trim.
    p.rect(x + 8, y + 26, 34, 8, 'h')
      .hline(x + 8, y + 26, 34, 'u')
      .hline(x + 8, y + 33, 34, 'p');
    p.vline(x + 38, y + 27, 6, 'p');
    // The frame and wheels.
    p.rect(x + 12, y + 34, 2, 2, '8').rect(x + 34, y + 34, 2, 2, '8');
    p.ellipse(x + 8, y + 32, 10, 9, '2').ellipse(x + 30, y + 32, 10, 9, '2');
    p.ellipse(x + 11, y + 35, 4, 3, '8');
    p.ellipse(x + 33, y + 35, 4, 3, '8');
  });
}

export const pram: SpriteSheet = prop('pram', 48, 40, { still: still(pramFrame()) });

// ---------------------------------------------------------------------------------------------
// Cardboard box (32×24): lying on its side, its open face to the viewer. The cardboard matches the
// cat's `hideBox` frames (tan skin range `b` `c` `d`, dark `k` inside).

function boxFrame(): Frame {
  return outlinedProp(32, 24, (p, x, y) => {
    // Top flap and fold.
    p.rect(x, y, 30, 3, 'd').hline(x, y + 2, 30, 'c');
    // Body, lit from the top left.
    p.rect(x, y + 3, 30, 19, 'c').vline(x, y + 3, 19, 'd');
    p.rect(x + 26, y + 3, 4, 19, 'b')
      .hline(x, y + 20, 30, 'b')
      .hline(x, y + 21, 30, 'b');
    // The opening: dark, wider than the cat.
    p.rect(x + 3, y + 5, 22, 14, 'k');
    p.rect(x + 3, y + 5, 22, 3, '2').rect(x + 3, y + 8, 3, 11, '2');
    // Tape across the top.
    p.rect(x + 12, y, 6, 3, 'f');
  });
}

export const cardboardBox: SpriteSheet = prop('cardboardBox', 32, 24, { still: still(boxFrame()) });

// ---------------------------------------------------------------------------------------------
// Trolley (40×32): a platform trolley with a red handle, to wheel the box away.

function trolleyFrame(): Frame {
  return outlinedProp(40, 32, (p, x, y) => {
    // Handle: a red grip on two steel uprights.
    p.rect(x, y, 10, 3, 'e')
      .vline(x + 1, y + 3, 22, '8')
      .vline(x + 8, y + 3, 4, '8');
    // The platform, lit from the top left.
    p.rect(x, y + 20, 36, 4, '8')
      .hline(x, y + 20, 36, '9')
      .hline(x, y + 23, 36, '7');
    p.rect(x + 4, y + 24, 28, 2, '7');
    // Wheels.
    p.ellipse(x + 3, y + 22, 9, 9, '2').ellipse(x + 25, y + 22, 9, 9, '2');
    p.ellipse(x + 6, y + 25, 3, 3, '8').ellipse(x + 28, y + 25, 3, 3, '8');
  });
}

export const trolley: SpriteSheet = prop('trolley', 40, 32, { still: still(trolleyFrame()) });

// ---------------------------------------------------------------------------------------------
// Can (8×8): the collectible tin; a glint travels across it.

function canFrame(glint: number): Frame {
  return outlineFrame(
    paintFrame(8, 8, (p) => {
      p.rect(1, 1, 6, 6, '8').hline(1, 1, 6, '9').hline(1, 6, 6, '7');
      p.hline(1, 3, 6, 'e').hline(1, 4, 6, 'e');
      p.px(1 + glint, 2, 'u');
    }),
    INK,
  );
}

export const can: SpriteSheet = prop('can', 8, 8, {
  shine: { fps: 4, loop: true, frames: [canFrame(0), canFrame(1), canFrame(2)], frameCount: 3 },
});

// ---------------------------------------------------------------------------------------------
// Mailboxes (48×32): two rows of steel boxes on the wall, with a red flag and a letter.

function mailboxesFrame(): Frame {
  return paintFrame(48, 32, (p) => {
    p.rect(0, 0, 48, 32, '2').box(0, 0, 48, 32, INK);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const bx = 2 + col * 15;
        const by = 2 + row * 15;
        p.rect(bx, by, 13, 13, '8').hline(bx, by, 13, '9').vline(bx, by, 13, '9');
        p.hline(bx, by + 12, 13, '7').vline(bx + 12, by, 13, '7');
        // Slot, name tag and key hole.
        p.rect(bx + 2, by + 3, 9, 2, '2')
          .rect(bx + 2, by + 7, 6, 3, 'u')
          .px(bx + 10, by + 9, '0');
      }
    }
    // One flag raised and a letter peeking out of the slot.
    p.rect(14, 0, 2, 4, 'e').rect(40, 17, 3, 2, 'u');
  });
}

export const mailboxes: SpriteSheet = prop('mailboxes', 48, 32, {
  still: still(mailboxesFrame()),
});

// ---------------------------------------------------------------------------------------------
// Lamp (16×40): a brass standing lamp; the shade flickers between two warm tones.

function lampFrame(glow: boolean): Frame {
  return outlinedProp(16, 40, (p, x, y) => {
    // The shade: a trapezoid of light.
    p.rect(x + 2, y, 10, 2, glow ? 'u' : 'v');
    p.rect(x + 1, y + 2, 12, 4, glow ? 'v' : 'f').rect(x, y + 6, 14, 3, 'f');
    p.hline(x, y + 8, 14, '3');
    // The pole and the base.
    p.rect(x + 6, y + 9, 2, 26, 'f').vline(x + 6, y + 9, 26, 'v');
    p.rect(x + 2, y + 35, 10, 2, 'f').hline(x + 2, y + 36, 10, '3');
  });
}

export const lamp: SpriteSheet = prop('lamp', 16, 40, {
  glow: { fps: 2, loop: true, frames: [lampFrame(false), lampFrame(true)], frameCount: 2 },
});

/** The lobby props, in the order they are registered. */
export const lobbyProps: readonly SpriteSheet[] = [
  desk,
  lift,
  plant,
  laundryBasket,
  pram,
  cardboardBox,
  trolley,
  can,
  mailboxes,
  lamp,
];
