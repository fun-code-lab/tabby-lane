// The street's sprites (P2.S10, FR-3, FR-29): pigeons, a bench, bins, the place markers and their
// glow, the lit window, and the pieces of the laundry line. Drawn from rectangles and ellipses
// (`Painter`), outlined once where they stand in front of the background (docs/art-style.md).
// Anchors are the middle of the bottom row, except the laundry (the clip, middle of the top row).

import {
  outlineFrame,
  paintFrame,
  type Animation,
  type Frame,
  type Painter,
  type SpriteSheet,
} from '../format';

const INK = '0';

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
  animations: Readonly<Record<string, Animation>>,
  anchor = { x: Math.floor(frameW / 2), y: frameH - 1 },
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
// Pigeon (16×16), facing right: grey with a teal-green sheen on the neck.

type PigeonPose = 'up' | 'peck' | 'flyUp' | 'flyDown';

function pigeonFrame(pose: PigeonPose): Frame {
  return outlined(16, 16, (p, x, y) => {
    const flying = pose === 'flyUp' || pose === 'flyDown';
    const dy = flying ? -1 : 0;
    // Tail, body and the lighter back.
    p.rect(x, y + 7 + dy, 4, 3, '7');
    p.ellipse(x + 2, y + 5 + dy, 10, 7, '8');
    p.rect(x + 4, y + 6 + dy, 5, 2, '9');
    p.rect(x + 4, y + 10 + dy, 6, 1, '7');
    if (pose === 'peck') {
      // Head down towards the pavement, the neck leaning forward.
      p.rect(x + 8, y + 4, 3, 3, 'g')
        .rect(x + 10, y + 4, 4, 4, '8')
        .px(x + 12, y + 5, INK);
      p.rect(x + 14, y + 6, 1, 2, 'f');
    } else {
      p.rect(x + 9, y + 3 + dy, 3, 4, 'g').rect(x + 10, y + 1 + dy, 4, 4, '8');
      p.px(x + 12, y + 2 + dy, INK).rect(x + 14, y + 3 + dy, 1, 1, 'f');
    }
    if (pose === 'flyUp') p.rect(x + 3, y - 1, 7, 5, '9').rect(x + 5, y - 1, 3, 2, 'u');
    else if (pose === 'flyDown') p.rect(x + 3, y + 6, 7, 5, '9').rect(x + 5, y + 9, 3, 2, '7');
    else p.rect(x + 3, y + 5, 6, 4, '7').rect(x + 4, y + 5, 4, 2, '8');
    // Legs, only when standing.
    if (!flying) p.rect(x + 6, y + 11, 1, 2, 'e').rect(x + 9, y + 11, 1, 2, 'e');
  });
}

export const pigeon: SpriteSheet = sheet('pigeon', 16, 16, {
  still: still(pigeonFrame('up')),
  peck: loop(5, [pigeonFrame('up'), pigeonFrame('peck'), pigeonFrame('up'), pigeonFrame('peck')]),
  fly: loop(10, [pigeonFrame('flyUp'), pigeonFrame('flyDown')]),
});

// ---------------------------------------------------------------------------------------------
// Bench (48×24) and bins (32×24): street furniture that stands against the buildings.

function benchFrame(): Frame {
  return outlined(
    48,
    24,
    (p, x, y) => {
      // Back rest: two slats between the posts.
      p.rect(x + 2, y, 42, 3, 'm').hline(x + 2, y, 42, 'n');
      p.rect(x + 2, y + 4, 42, 3, 'm').hline(x + 2, y + 4, 42, 'n');
      p.rect(x + 2, y + 2, 2, 12, '3').rect(x + 40, y + 2, 2, 12, '3');
      // Seat, lit from the top left.
      p.rect(x, y + 11, 44, 3, 'f')
        .hline(x, y + 11, 44, 'v')
        .hline(x, y + 13, 44, '3');
      // Cast-iron legs and feet.
      p.rect(x + 4, y + 14, 3, 8, '7').rect(x + 37, y + 14, 3, 8, '7');
      p.rect(x + 3, y + 21, 5, 1, '2').rect(x + 36, y + 21, 5, 1, '2');
    },
    '2',
  );
}

export const bench: SpriteSheet = sheet('bench', 48, 24, { still: still(benchFrame()) });

function binsFrame(): Frame {
  return outlined(32, 24, (p, x, y) => {
    // A steel dustbin with a lid and a handle, lit from the left.
    p.rect(x + 1, y + 3, 12, 19, '8')
      .rect(x + 1, y + 3, 3, 19, '9')
      .rect(x + 10, y + 3, 3, 19, '7');
    p.rect(x, y + 1, 14, 3, '9')
      .hline(x, y + 3, 14, '7')
      .rect(x + 5, y, 4, 1, '7');
    p.hline(x + 1, y + 9, 12, '7').hline(x + 1, y + 15, 12, '7');
    // A green recycling bin beside it, with a slot.
    p.rect(x + 16, y + 5, 13, 17, 'j')
      .rect(x + 16, y + 5, 3, 17, 'g')
      .rect(x + 26, y + 5, 3, 17, 'g');
    p.rect(x + 15, y + 3, 15, 3, 'g').hline(x + 15, y + 3, 15, 'j');
    p.rect(x + 19, y + 9, 7, 2, '0').rect(x + 21, y + 14, 3, 3, 'u');
  });
}

export const bins: SpriteSheet = sheet('bins', 32, 24, { still: still(binsFrame()) });

// ---------------------------------------------------------------------------------------------
// Place markers (16×16): a paw on a lamp-yellow disc where the cat may go in, a padlock where it
// may not (yet). Different silhouettes: they never rely on colour alone (NFR-7).

function pawMarker(): Frame {
  return outlined(16, 16, (p, x, y) => {
    p.ellipse(x, y, 14, 14, 'v').ellipse(x + 1, y + 1, 12, 12, 'v');
    p.rect(x + 2, y + 9, 10, 3, 'f').rect(x + 4, y + 11, 6, 2, 'f');
    p.rect(x + 3, y + 2, 5, 2, 'u');
    // The paw print: a pad and four toes.
    p.ellipse(x + 4, y + 6, 6, 5, INK);
    p.rect(x + 2, y + 4, 2, 2, INK).rect(x + 5, y + 2, 2, 3, INK);
    p.rect(x + 8, y + 2, 2, 3, INK).rect(x + 10, y + 4, 2, 2, INK);
  });
}

function lockMarker(): Frame {
  return outlined(16, 16, (p, x, y) => {
    // The shackle, then the body with a keyhole.
    p.rect(x + 3, y + 1, 8, 2, '9')
      .rect(x + 3, y + 1, 2, 6, '9')
      .rect(x + 9, y + 1, 2, 6, '9');
    p.rect(x + 5, y + 3, 4, 3, '.');
    p.rect(x, y + 6, 14, 8, '8')
      .rect(x, y + 6, 14, 2, '9')
      .rect(x + 11, y + 8, 3, 6, '7');
    p.rect(x + 6, y + 8, 2, 3, INK).rect(x + 6, y + 11, 2, 2, INK);
  });
}

export const placeMarker: SpriteSheet = sheet('placeMarker', 16, 16, {
  open: still(pawMarker()),
  locked: still(lockMarker()),
});

/** A soft glow on the pavement under an open place; the scene draws it translucent. */
export const placeGlow: SpriteSheet = sheet('placeGlow', 48, 16, {
  still: still(paintFrame(48, 16, (p) => p.ellipse(0, 0, 48, 16, 'v'))),
});

// ---------------------------------------------------------------------------------------------
// The light of a street lamp at night (96×184): a cone from the bulb (top middle) to a pool on the
// pavement, in lamp yellow. The scene draws it translucent over the dimmed street, so the cat is
// brightest under a lamp; the anchor is the bulb. 171 px is the drop from the bulb to the pavement.

export const LAMP_CONE_W = 96;
export const LAMP_CONE_H = 184;
/** The drop from the bulb to the middle of the pool of light on the pavement. */
export const LAMP_DROP = 171;

function lampConeFrame(): Frame {
  return paintFrame(LAMP_CONE_W, LAMP_CONE_H, (p) => {
    const cx = LAMP_CONE_W / 2;
    // The cone widens from 8 px at the bulb to 88 px at the pavement (integers only).
    for (let y = 0; y < 168; y++) {
      const half = 4 + Math.floor((y * 40) / 168);
      p.hline(cx - half, y, half * 2, 'v');
    }
    p.ellipse(4, LAMP_DROP - 6, 88, 12, 'v');
  });
}

export const lampCone: SpriteSheet = sheet(
  'lampCone',
  LAMP_CONE_W,
  LAMP_CONE_H,
  { still: still(lampConeFrame()) },
  { x: LAMP_CONE_W / 2, y: 0 },
);

// ---------------------------------------------------------------------------------------------
// Windows of the buildings (32×32): dark glass, or lit. The tilemap carries the dark one and the
// scene puts the lit one over it, so the same piece is drawn by both.

/** A wooden window (32×32): frame, sill and glass; `lit` shows a warm room behind a curtain. */
export function windowPiece(lit: boolean): Frame {
  return paintFrame(32, 32, (p) => {
    p.rect(0, 0, 32, 32, 'm').box(0, 0, 32, 32, '2');
    p.hline(1, 1, 30, 'n').vline(1, 1, 30, 'n');
    if (lit) {
      p.rect(4, 4, 24, 22, 'v').rect(4, 14, 24, 12, 'f').rect(4, 4, 24, 3, 'u');
      // A curtain on the left and a lamp shade on the right, so a lit window is not a flat patch.
      p.rect(4, 4, 7, 22, 'e')
        .rect(4, 4, 2, 22, '3')
        .rect(20, 15, 6, 4, 'u')
        .rect(22, 19, 2, 7, '2');
    } else {
      p.rect(4, 4, 24, 22, 'o')
        .rect(4, 4, 24, 4, 'p')
        .rect(5, 10, 6, 2, 'p')
        .rect(7, 12, 4, 2, 'p');
    }
    // Bars and sill, the same in both.
    p.rect(15, 4, 2, 22, 'm').rect(4, 14, 24, 2, 'm');
    p.rect(0, 26, 32, 4, 'n').hline(0, 26, 32, 'm').hline(0, 29, 32, '2');
  });
}

export const windowLit: SpriteSheet = sheet('windowLit', 32, 32, { lit: still(windowPiece(true)) });

// ---------------------------------------------------------------------------------------------
// The laundry line (16×24 each): a sheet, a shirt and socks hanging from a clip. Two frames each:
// hanging and billowing. The rig `laundry` swings them (`rigs/laundry.ts`).

function cloth(kind: 'sheet' | 'shirt' | 'socks', billow: boolean): Frame {
  const b = billow ? 1 : 0;
  return outlined(
    16,
    24,
    (p, x, y) => {
      // The clip.
      p.rect(x + 6, y, 2, 3, 'f');
      if (kind === 'sheet') {
        p.rect(x + 1, y + 2, 12 + b, 17, 'u').rect(x + 1, y + 2, 12 + b, 2, '9');
        p.rect(x + 1, y + 17, 12 + b, 2, '9').rect(x + 10, y + 4, 3 + b, 13, '9');
      } else if (kind === 'shirt') {
        p.rect(x + 2, y + 2, 10 + b, 13, 'e').rect(x, y + 2, 14 + b, 4, 'e');
        p.rect(x, y + 2, 14 + b, 1, 'f')
          .rect(x + 5, y + 2, 4, 2, 'd')
          .rect(x + 9, y + 6, 3 + b, 9, '3');
      } else {
        p.rect(x + 1, y + 2, 5, 11, 'h')
          .rect(x + 1, y + 12, 8, 3, 'h')
          .rect(x + 1, y + 13, 2, 2, 'u');
        p.rect(x + 8 + b, y + 2, 5, 9, 'j')
          .rect(x + 8 + b, y + 10, 7, 3, 'j')
          .rect(x + 8 + b, y + 2, 5, 2, 'u');
      }
    },
    '2',
  );
}

export const laundry: SpriteSheet = sheet(
  'laundry',
  16,
  24,
  {
    sheet: loop(2, [cloth('sheet', false), cloth('sheet', true)]),
    shirt: loop(2, [cloth('shirt', false), cloth('shirt', true)]),
    socks: loop(2, [cloth('socks', false), cloth('socks', true)]),
  },
  { x: 7, y: 1 },
);

/** Every sprite sheet of the street, in the order they are registered. */
export const streetSprites: readonly SpriteSheet[] = [
  pigeon,
  bench,
  bins,
  placeMarker,
  placeGlow,
  windowLit,
  lampCone,
  laundry,
];
