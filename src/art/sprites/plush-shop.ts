// Sprites of Strike a Pose (FR-17, FR-29) apart from the cats and the clerk: the cue panel (what
// the clerk is doing and the pose she wants, told by shape and not only by colour), the suspicion
// marks, the humming notes that float over her and the toy-block stands of the cans.
//
// The cue panel is a 28×28 card, all of its states with the same footprint:
//   hum     a note: she is humming, walk
//   stop    the same note grey and crossed out in red: the humming has stopped, a look is coming
//   sit     a triangle pointing up over a sitting cat (the up key)
//   lie     a triangle pointing down over a lying cat (the down key)
//   paw     a paw print (the action key)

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

// ---------------------------------------------------------------------------------------------
// The cue panel

export const CUE_SIZE = 28;

/** A white card with a rounded corner and the ink outline, `draw` paints on its 26×26 inside. */
function card(draw: (p: Painter) => void): Frame {
  return outlineFrame(
    paintFrame(CUE_SIZE, CUE_SIZE, (p) => {
      p.rect(1, 1, 26, 26, 'u');
      p.px(1, 1, '.').px(26, 1, '.').px(1, 26, '.').px(26, 26, '.');
      p.hline(2, 25, 24, '9').hline(3, 26, 22, '9');
      draw(p);
    }),
    INK,
  );
}

/** An eighth note, its head at (x, y) (the head is 5×4, the stem 10 tall). */
function note(p: Painter, x: number, y: number, colour: string): void {
  p.ellipse(x, y, 5, 4, colour);
  p.vline(x + 4, y - 9, 10, colour);
  p.rect(x + 5, y - 9, 3, 2, colour).rect(x + 7, y - 7, 2, 3, colour);
}

const humFrame = (colour: string): Frame =>
  card((p) => {
    note(p, 6, 17, colour);
    // Two waves of sound.
    p.vline(18, 10, 5, colour).vline(21, 8, 9, colour);
  });

const stopFrame = (cross: string): Frame =>
  card((p) => {
    note(p, 6, 17, '8');
    for (let i = 0; i < 16; i++) {
      p.rect(6 + i, 6 + i, 2, 2, cross).rect(6 + i, 21 - i, 2, 2, cross);
    }
  });

/** A triangle, `up` or down, of height 7 centred on x = 13.5 from row `y`. */
function triangle(p: Painter, y: number, up: boolean, colour: string): void {
  for (let k = 0; k < 7; k++) {
    const row = up ? k : 6 - k;
    p.hline(13 - row, y + k, 2 * row + 2, colour);
  }
}

const SIT_ICON = card((p) => {
  triangle(p, 3, true, 'g');
  p.ellipse(8, 13, 9, 12, '3').ellipse(12, 11, 8, 6, '3');
  p.px(12, 10, '3').px(18, 10, '3').px(13, 9, '3').px(17, 9, '3');
  p.px(17, 12, 'v').vline(17, 17, 7, '6');
});

const LIE_ICON = card((p) => {
  triangle(p, 3, false, 'e');
  p.ellipse(4, 17, 17, 7, '3').ellipse(16, 14, 8, 7, '3');
  p.px(17, 12, '3').px(22, 12, '3').px(18, 11, '3').px(21, 11, '3');
  p.px(21, 15, 'v');
});

const PAW_ICON = card((p) => {
  p.ellipse(8, 13, 11, 9, '3');
  for (const [x, y] of [
    [4, 9],
    [8, 5],
    [14, 5],
    [18, 9],
  ] as const) {
    p.ellipse(x, y, 4, 5, '3');
  }
  p.ellipse(10, 16, 7, 4, 'e');
});

export const poseCue: SpriteSheet = sheet(
  'poseCue',
  CUE_SIZE,
  CUE_SIZE,
  { x: 14, y: 14 },
  {
    hum: anim(3, true, [humFrame('h'), humFrame('i')]),
    stop: anim(4, true, [stopFrame('e'), stopFrame('3')]),
    sit: still(SIT_ICON),
    lie: still(LIE_ICON),
    paw: still(PAW_ICON),
  },
);

// ---------------------------------------------------------------------------------------------
// Suspicion marks (12×12): an empty ring, or a red disc with a white "!" (a different shape, not
// only a different colour).

const suspicionFrame = (on: boolean): Frame =>
  outlineFrame(
    paintFrame(12, 12, (p) => {
      p.ellipse(1, 1, 10, 10, on ? 'e' : '9');
      if (on) {
        p.vline(5, 3, 4, 'u').vline(6, 3, 4, 'u').rect(5, 8, 2, 1, 'u');
      } else {
        p.ellipse(3, 3, 6, 6, '7');
      }
    }),
    INK,
  );

export const suspicionMark: SpriteSheet = sheet(
  'suspicionMark',
  12,
  12,
  { x: 6, y: 6 },
  {
    off: still(suspicionFrame(false)),
    on: anim(4, true, [suspicionFrame(true), suspicionFrame(true)]),
  },
);

// ---------------------------------------------------------------------------------------------
// Humming notes (16×20) floating up over the clerk while she hums.

function notesFrame(lift: number): Frame {
  return outlineFrame(
    paintFrame(16, 20, (p) => {
      note(p, 2, 14 - lift, 'f');
      note(p, 9, 10 + lift, 'e');
    }),
    INK,
  );
}

export const humNotes: SpriteSheet = sheet(
  'humNotes',
  16,
  20,
  { x: 8, y: 19 },
  { float: anim(3, true, [notesFrame(0), notesFrame(1), notesFrame(2), notesFrame(1)]) },
);

// ---------------------------------------------------------------------------------------------
// The stand of a can (20×20): a toy building block, so that the can sits at the height the rules
// give it (`CAN_STAND_H`) and a raised paw can reach it.

export const STAND = { w: 20, h: 20 } as const;

function standFrame(): Frame {
  return outlineFrame(
    paintFrame(STAND.w + 2, STAND.h + 2, (p) => {
      // The block fills rows 1..20: standing with its anchor row (21) on the floor line, its top
      // is `STAND.h` px above it.
      p.rect(1, 1, STAND.w, STAND.h, 'h');
      p.rect(1, 1, STAND.w, 3, 'u').hline(1, 4, STAND.w, '9');
      p.vline(1, 4, STAND.h - 3, 'i');
      p.rect(STAND.w - 2, 4, 3, STAND.h - 3, 'p');
      p.hline(1, STAND.h, STAND.w, 'o');
      // A yellow star on the front.
      p.rect(9, 8, 4, 7, 'f').rect(7, 10, 8, 3, 'f').rect(9, 10, 4, 3, 'v');
    }),
    INK,
  );
}

export const canStand: SpriteSheet = sheet(
  'canStand',
  STAND.w + 2,
  STAND.h + 2,
  { x: (STAND.w + 2) / 2, y: STAND.h + 1 },
  { idle: still(standFrame()) },
);

export const plushShopSprites: readonly SpriteSheet[] = [
  poseCue,
  suspicionMark,
  humNotes,
  canStand,
];
