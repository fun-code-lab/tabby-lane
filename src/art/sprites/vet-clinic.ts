// Sprites of Vet Escape (FR-22, FR-29): the pets and the furniture of the waiting room, the falling
// boxes of the storeroom, the buckets, wet-floor signs and examination lamps of the corridor and the
// clinic's front door. The receptionist and the vet are the base human with their own overlays
// (`./human.ts`); the cat, the trolley and its rider and the cans are the shared sheets.
//
// What the player has to read (docs/art-style.md: bright and outlined means "this matters", the
// clinic behind it is dim and has no outline):
//  - furniture a cat can hide behind is solid, 24 px high and outlined, the size of its cover box;
//  - the watchers are told apart by shape: a parrot on a crate, a woman at her counter, a rabbit in
//    its carrier (ears up when awake, folded with a "z" when dozing, one ear up when about to wake);
//  - a box is a plain cardboard cube that shakes before it falls (the shake is the warning);
//  - a bucket and a wet-floor sign are low and yellow (hopped), a lamp hangs from the ceiling on a
//    cable and glows at its foot (ducked).
// Sizes the rules use are repeated in `tests/vet-clinic-geometry.test.ts`, which checks them
// against the rules (art may not import core).

import {
  outlineFrame,
  paintFrame,
  type Animation,
  type Frame,
  type Painter,
  type SpriteSheet,
} from '../format';
import { clinicHumans } from './human';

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

function sheet(
  id: string,
  frameW: number,
  frameH: number,
  anchor: { x: number; y: number },
  animations: Readonly<Record<string, Animation>>,
): SpriteSheet {
  return { id, frameW, frameH, anchor, animations };
}

/** Paint on a canvas with a 1 px margin, then outline the silhouette. */
function outlined(
  width: number,
  height: number,
  draw: (painter: Painter, ox: number, oy: number) => void,
): Frame {
  return outlineFrame(
    paintFrame(width, height, (painter) => {
      draw(painter, 1, 1);
    }),
    INK,
  );
}

/** A prop whose frame is exactly its cover box wide and 24 px high, anchored on its feet. */
const coverSheet = (id: string, w: number, frame: Frame): SpriteSheet =>
  sheet(id, w, COVER_H, { x: w / 2, y: COVER_H - 1 }, { still: still(frame) });

// ---------------------------------------------------------------------------------------------
// Sizes the rules use (`core/minigames/vet-escape/world.ts`)

export const COVER_H = 24;
/** Cover boxes: bench 48, carrier 40, plant 32, counter's cabinet 40, rack 40, rabbit 40, chairs 48. */
export const COVER_WIDTHS = {
  carrier: 40,
  plant: 32,
  cabinet: 40,
  rack: 40,
  rabbit: 40,
  chairs: 48,
} as const;
export const BOX_FRAME = 16;
export const CLINIC_BUCKET = { w: 12, h: 10 } as const;
export const CLINIC_SIGN = { w: 8, h: 12 } as const;
export const CLINIC_LAMP = { w: 8, top: 40, h: 179 } as const;
export const COUNTER_FRAME = { w: 80, h: 48, topRow: 15 } as const;
export const DOOR_FRAME = { w: 48, h: 88 } as const;
export const PARROT_FRAME = { w: 40, h: 51, eyeRow: 10 } as const;
export const RABBIT_FRAME = { w: 40, h: 30, eyeRow: 11 } as const;

// ---------------------------------------------------------------------------------------------
// The parrot on its carrier: a green parrot with a red crest, a white face patch and a hooked
// beak stands on a teal pet carrier (the cover, 40×24 with its outline). `look` bobs its head,
// `turn` (the telegraph) fluffs it up square on, wings out and beak open.

function carrierBody(p: Painter): void {
  p.rect(1, 28, 38, 22, 'g').rect(1, 46, 38, 4, 'r').hline(1, 28, 38, 'j');
  p.rect(5, 32, 22, 13, 'o');
  for (let x = 7; x < 26; x += 3) p.vline(x, 32, 13, '9');
  p.hline(5, 32, 22, '7').hline(5, 44, 22, '7');
  p.rect(30, 35, 5, 7, 'f').rect(31, 36, 3, 2, 'v').px(32, 40, '0');
  p.hline(1, 49, 38, '2');
}

function parrotFrame(dy: number, pose: 'side' | 'front'): Frame {
  return outlined(PARROT_FRAME.w, PARROT_FRAME.h, (p) => {
    carrierBody(p);
    if (pose === 'side') {
      // Tail hanging behind, the wing folded over the body, the belly pale.
      p.rect(10, 18 + dy, 5, 10, 'g').rect(11, 22 + dy, 3, 5, 'r');
      p.ellipse(13, 12 + dy, 15, 16, 'j');
      p.ellipse(19, 15 + dy, 8, 11, 'v');
      p.ellipse(13, 14 + dy, 9, 11, 'g')
        .hline(15, 18 + dy, 5, 'j')
        .hline(15, 21 + dy, 5, 'j');
      p.ellipse(17, 3 + dy, 13, 12, 'j');
      p.rect(20, 1 + dy, 5, 3, 'e').px(19, 3 + dy, 'e');
      p.ellipse(22, 6 + dy, 7, 7, 'u');
      p.rect(24, 9 + dy, 2, 2, INK).px(24, 9 + dy, 'u');
      // The beak, hooked.
      p.rect(28, 7 + dy, 4, 3, 'f')
        .rect(29, 10 + dy, 3, 2, 'f')
        .px(30, 12 + dy, 'f')
        .hline(28, 7 + dy, 4, 'v');
      p.rect(26, 26 + dy, 3, 1, 'f');
    } else {
      // Square on: wings out, head up, beak open, both eyes.
      p.rect(2, 12 + dy, 8, 9, 'g').rect(30, 12 + dy, 8, 9, 'g');
      p.hline(2, 14 + dy, 8, 'j')
        .hline(30, 14 + dy, 8, 'j')
        .hline(2, 17 + dy, 8, 'j')
        .hline(30, 17 + dy, 8, 'j');
      p.ellipse(10, 11 + dy, 20, 17, 'j');
      p.ellipse(14, 14 + dy, 12, 12, 'v');
      p.ellipse(11, 1 + dy, 18, 13, 'j');
      p.rect(16, -1 + dy, 8, 3, 'e').rect(18, 0 + dy, 4, 4, 'e');
      p.rect(13, 5 + dy, 14, 6, 'u');
      p.rect(15, 7 + dy, 3, 3, INK).rect(22, 7 + dy, 3, 3, INK);
      p.px(15, 7 + dy, 'u').px(22, 7 + dy, 'u');
      p.rect(18, 10 + dy, 4, 4, 'f').rect(19, 11 + dy, 2, 2, 'e');
      p.rect(17, 25 + dy, 6, 2, 'f');
    }
  });
}

export const parrotPerch: SpriteSheet = sheet(
  'parrotPerch',
  PARROT_FRAME.w,
  PARROT_FRAME.h,
  { x: PARROT_FRAME.w / 2, y: PARROT_FRAME.h - 1 },
  {
    look: anim(3, true, [parrotFrame(0, 'side'), parrotFrame(1, 'side')]),
    turn: anim(8, true, [parrotFrame(0, 'front'), parrotFrame(1, 'front')], true),
  },
);

// ---------------------------------------------------------------------------------------------
// The rabbit in its carrier: an orchid carrier open at the front (to the left), a white rabbit
// looking out. Awake: ears up and open eyes. Dozing: ears folded, eyes shut and a "z". About to
// wake (`stir`): eyes still shut, one ear coming up.

type RabbitPose = 'awake' | 'doze' | 'stir';

function rabbitFrame(pose: RabbitPose, blink = false): Frame {
  return outlined(RABBIT_FRAME.w, RABBIT_FRAME.h, (p) => {
    // The carrier: a box with a handle, an opening at the front and a grille on the right.
    p.rect(1, 7, 38, 22, 'i').rect(1, 24, 38, 5, 'h').hline(1, 7, 38, 'u');
    p.rect(14, 4, 12, 3, 'f').rect(16, 5, 8, 1, 'o');
    p.rect(3, 9, 20, 17, 'o');
    for (let x = 27; x < 37; x += 3) p.vline(x, 10, 15, '9');
    p.hline(25, 10, 12, '7').hline(25, 24, 12, '7');
    // The rabbit: head and cheek in the opening, a pink nose at the front.
    p.ellipse(4, 11, 15, 14, 'u').ellipse(11, 16, 11, 9, '9');
    p.rect(3, 18, 3, 2, 'e').px(3, 17, 'd');
    if (pose === 'awake') {
      const eye = blink ? 1 : 3;
      p.rect(7, 12 + (3 - eye), 3, eye, INK);
      if (!blink) p.px(7, 12, 'u');
    } else {
      p.hline(6, 13, 4, INK).px(6, 12, INK).px(9, 12, INK);
    }
    // The ears.
    if (pose === 'awake') {
      p.rect(8, 0, 4, 9, 'u').rect(9, 1, 2, 7, 'd').rect(14, 1, 4, 8, 'u').rect(15, 2, 2, 6, 'd');
    } else if (pose === 'stir') {
      p.rect(8, 2, 4, 7, 'u').rect(9, 3, 2, 5, 'd');
      p.rect(14, 7, 5, 2, '9');
    } else {
      p.rect(8, 6, 6, 3, '9').rect(14, 7, 5, 2, '9');
      // A "z" over the carrier.
      p.hline(30, 0, 4, 'u').px(33, 1, 'u').px(32, 2, 'u').px(31, 3, 'u').hline(30, 4, 4, 'u');
    }
  });
}

export const rabbitCarrier: SpriteSheet = sheet(
  'rabbitCarrier',
  RABBIT_FRAME.w,
  RABBIT_FRAME.h,
  { x: RABBIT_FRAME.w / 2, y: RABBIT_FRAME.h - 1 },
  {
    awake: anim(
      1,
      true,
      [...Array.from({ length: 5 }, () => rabbitFrame('awake')), rabbitFrame('awake', true)],
      true,
    ),
    doze: anim(1, true, [rabbitFrame('doze')], true),
    stir: anim(6, true, [rabbitFrame('stir'), rabbitFrame('doze')], true),
  },
);

// ---------------------------------------------------------------------------------------------
// Furniture that is cover: the plant, the filing cabinet in front of the counter, the leaflet
// rack and the chairs. Each fills its cover box (24 px high) so that what hides the cat is plain.

const plantFrame = outlined(COVER_WIDTHS.plant, COVER_H, (p) => {
  p.rect(9, 13, 14, 9, 'e').rect(8, 12, 16, 3, 'e').hline(8, 12, 16, 'u').rect(9, 19, 14, 3, '3');
  p.rect(15, 5, 2, 8, 'g');
  p.ellipse(3, 4, 12, 8, 'j').ellipse(16, 3, 12, 8, 'j').ellipse(9, 1, 14, 8, 'g');
  p.hline(6, 7, 6, 'v').hline(19, 6, 5, 'v').hline(12, 4, 5, 'v');
});

const cabinetFrame = outlined(COVER_WIDTHS.cabinet, COVER_H, (p) => {
  p.rect(1, 1, 38, 22, '8').rect(1, 1, 38, 2, '9').rect(1, 21, 38, 2, '7').vline(37, 3, 18, '7');
  p.hline(1, 11, 38, '7');
  for (const y of [4, 14]) {
    p.rect(15, y, 10, 3, '7').rect(16, y, 8, 2, 'f');
    p.rect(5, y - 1, 5, 4, 'u').rect(6, y, 3, 1, '8');
  }
});

const rackFrame = outlined(COVER_WIDTHS.rack, COVER_H, (p) => {
  p.rect(1, 1, 38, 22, 'f').rect(1, 1, 38, 2, 'v').rect(1, 21, 38, 2, '3');
  p.rect(3, 4, 34, 16, 'o');
  const leaflets = ['e', 'h', 'g', 'i', 'u', 'j'];
  for (let row = 0; row < 2; row++) {
    leaflets.forEach((colour, i) => {
      p.rect(4 + i * 5 + (row % 2), 5 + row * 8, 4, 7, colour).hline(
        4 + i * 5 + (row % 2),
        5 + row * 8,
        4,
        'u',
      );
    });
  }
  p.hline(3, 12, 34, 'f');
});

const chairsFrame = outlined(COVER_WIDTHS.chairs, COVER_H, (p) => {
  for (const x of [1, 25]) {
    p.rect(x, 1, 22, 4, 'h')
      .hline(x, 1, 22, 'u')
      .rect(x + 1, 5, 4, 10, 'p');
    p.rect(x, 10, 22, 5, 'h').hline(x, 10, 22, 'u').hline(x, 14, 22, 'p');
    p.rect(x + 2, 15, 3, 8, '7').rect(x + 17, 15, 3, 8, '7');
  }
});

export const clinicPlant: SpriteSheet = coverSheet('clinicPlant', COVER_WIDTHS.plant, plantFrame);
export const clinicCabinet: SpriteSheet = coverSheet(
  'clinicCabinet',
  COVER_WIDTHS.cabinet,
  cabinetFrame,
);
export const clinicRack: SpriteSheet = coverSheet('clinicRack', COVER_WIDTHS.rack, rackFrame);
export const clinicChairs: SpriteSheet = coverSheet(
  'clinicChairs',
  COVER_WIDTHS.chairs,
  chairsFrame,
);

// ---------------------------------------------------------------------------------------------
// The reception counter (80 wide): a light top (the cat can stand on it), a panelled front, a
// monitor and a bell. Row `COUNTER_FRAME.topRow` is the top surface (y 212).

const counterFrame = outlined(COUNTER_FRAME.w, COUNTER_FRAME.h, (p) => {
  const top = COUNTER_FRAME.topRow;
  // Monitor on the right, bell on the left of it.
  p.rect(54, 2, 18, 11, '9').rect(55, 3, 16, 8, 'p').rect(56, 4, 6, 1, 'h').rect(56, 6, 10, 1, 'h');
  p.rect(61, 13, 4, top - 13, '7');
  p.rect(36, 10, 8, 3, 'f').rect(38, 8, 4, 2, 'v').px(39, 7, 'v');
  // The top (2 px solid) and the front panel.
  p.rect(1, top, 78, 2, 'f').hline(1, top, 78, 'v');
  p.rect(1, top + 2, 78, COUNTER_FRAME.h - top - 4, 'm');
  p.hline(1, top + 2, 78, 'k');
  for (let x = 4; x < 76; x += 24) {
    p.box(x, top + 5, 20, COUNTER_FRAME.h - top - 12, 'k').rect(x + 1, top + 6, 18, 2, 'n');
  }
  p.rect(1, COUNTER_FRAME.h - 4, 78, 3, 'k');
});

export const receptionCounter: SpriteSheet = sheet(
  'receptionCounter',
  COUNTER_FRAME.w,
  COUNTER_FRAME.h,
  { x: COUNTER_FRAME.w / 2, y: COUNTER_FRAME.h - 1 },
  { still: still(counterFrame) },
);

// ---------------------------------------------------------------------------------------------
// The storeroom's boxes (14×14 cardboard cubes with a strip of tape and a label): they shake
// before they fall, tumble while they fall and lie with the flaps open.

type BoxPose = 'still' | 'left' | 'right' | 'fall' | 'lie';

function boxFrame(pose: BoxPose): Frame {
  return outlined(BOX_FRAME, BOX_FRAME, (p) => {
    const dx = pose === 'left' ? -1 : pose === 'right' ? 1 : 0;
    const x = 1 + dx;
    p.rect(x, 1, 14, 14, '5')
      .rect(x, 12, 14, 2, '3')
      .rect(x + 12, 2, 2, 12, '3');
    p.rect(x + 6, 1, 2, 12, '6').hline(x, 1, 14, '6');
    p.rect(x + 1, 6, 4, 4, 'u').hline(x + 2, 7, 2, '8');
    if (pose === 'fall') {
      p.rect(x - 1, 0, 3, 2, '6').rect(x + 12, 0, 3, 2, '6');
    }
    if (pose === 'lie') {
      p.rect(x - 1, 0, 3, 3, '6')
        .rect(x + 12, 0, 3, 3, '6')
        .hline(x + 3, 4, 8, '3');
    }
  });
}

export const vetBox: SpriteSheet = sheet(
  'vetBox',
  BOX_FRAME,
  BOX_FRAME,
  { x: BOX_FRAME / 2, y: BOX_FRAME - 1 },
  {
    still: still(boxFrame('still')),
    wobble: anim(14, true, [boxFrame('left'), boxFrame('right')]),
    fall: still(boxFrame('fall')),
    lie: still(boxFrame('lie')),
  },
);

// ---------------------------------------------------------------------------------------------
// The corridor: a mop bucket (12×10: yellow, a rim of grey water and a wringer), a wet-floor sign
// (8×12: a yellow A-frame with a black "!") and an examination lamp (8 wide, hanging from the
// ceiling on a cable, from `LAMP_TOP` down to 25 px above the floor, glowing at its foot).
// Anchors: the bottom-left of the box the rules use (the lamp: its top-left).

const BUCKET_SHEET = outlined(CLINIC_BUCKET.w + 2, CLINIC_BUCKET.h + 2, (p) => {
  p.rect(1, 2, 12, 8, 'f').rect(1, 8, 12, 2, '3').rect(1, 2, 2, 8, 'v');
  p.rect(0, 1, 14, 2, '8').hline(1, 1, 12, '9');
  p.rect(2, 2, 10, 1, 'h');
  p.rect(10, 4, 2, 4, '7');
});

export const vetBucket: SpriteSheet = sheet(
  'vetBucket',
  CLINIC_BUCKET.w + 2,
  CLINIC_BUCKET.h + 2,
  { x: 1, y: CLINIC_BUCKET.h + 1 },
  { still: still(BUCKET_SHEET) },
);

const SIGN_SHEET = outlined(CLINIC_SIGN.w + 2, CLINIC_SIGN.h + 2, (p) => {
  const widths = [2, 2, 4, 4, 4, 6, 6, 6, 8, 8, 8, 8];
  widths.forEach((w, y) => {
    p.hline(1 + (8 - w) / 2, 1 + y, w, 'f');
  });
  p.vline(1, 9, 3, 'v').px(3, 5, 'v');
  p.rect(4, 4, 2, 4, INK).rect(4, 9, 2, 2, INK);
});

export const vetSign: SpriteSheet = sheet(
  'vetSign',
  CLINIC_SIGN.w + 2,
  CLINIC_SIGN.h + 2,
  { x: 1, y: CLINIC_SIGN.h + 1 },
  { still: still(SIGN_SHEET) },
);

function lampFrame(glow: boolean): Frame {
  const w = CLINIC_LAMP.w + 2;
  const h = CLINIC_LAMP.h + 2;
  return outline(
    paintFrame(w, h, (p) => {
      // The ceiling mount, the cable and a tilted arm, then the shade and the bulb.
      p.rect(1, 1, 8, 3, '7').hline(1, 1, 8, '9');
      p.rect(4, 4, 2, 163, '8').vline(4, 4, 163, '9');
      const foot = h - 13;
      p.rect(3, foot, 4, 2, '7');
      p.rect(1, foot + 2, 8, 5, 'e')
        .hline(1, foot + 2, 8, 'u')
        .rect(8, foot + 3, 1, 4, '3');
      p.rect(2, foot + 7, 6, 4, glow ? 'u' : 'v').rect(3, foot + 11, 4, 1, glow ? 'v' : 'f');
    }),
  );
}

function outline(frame: Frame): Frame {
  return outlineFrame(frame, INK);
}

export const vetLamp: SpriteSheet = sheet(
  'vetLamp',
  CLINIC_LAMP.w + 2,
  CLINIC_LAMP.h + 2,
  { x: 1, y: 1 },
  { glow: anim(2, true, [lampFrame(false), lampFrame(true)]) },
);

// ---------------------------------------------------------------------------------------------
// The clinic's front door (48×88 with its frame): a pair of glass doors with push bars and a green
// exit sign over them. `shut` shows the street as a pale glow behind the glass, `open` swings the
// doors back and shows the evening light. Anchored at its bottom-left, which is the floor line at
// `doorX`.

function doorFrame(open: boolean): Frame {
  return outlined(DOOR_FRAME.w, DOOR_FRAME.h, (p) => {
    const bottom = DOOR_FRAME.h - 3;
    // Frame and the light behind the doors.
    p.rect(1, 12, 46, bottom - 11, 'p').rect(3, 14, 42, bottom - 14, open ? 't' : 'h');
    if (open) {
      p.rect(3, 14, 42, 22, 's').ellipse(24, 40, 16, 14, 'v').ellipse(27, 43, 10, 8, 'u');
      p.hline(3, 54, 42, 'f');
    } else {
      // A pane of glass with two glints.
      p.rect(3, 14, 42, bottom - 14, 'h');
      p.vline(24, 14, bottom - 14, 'p');
      p.hline(7, 20, 8, 'u').hline(9, 23, 4, 'u').hline(28, 20, 8, 'u').hline(30, 23, 4, 'u');
    }
    if (open) {
      // Doors folded back against the walls, with their push bars.
      p.rect(3, 14, 5, bottom - 14, '9').rect(40, 14, 5, bottom - 14, '9');
      p.rect(5, 44, 2, 12, 'f').rect(41, 44, 2, 12, 'f');
    } else {
      p.rect(20, 44, 2, 12, 'f').rect(26, 44, 2, 12, 'f');
    }
    p.rect(1, bottom, 46, 2, 'f').hline(1, bottom, 46, 'v');
    // The exit sign: a green box with a white arrow pointing out.
    p.rect(12, 1, 24, 9, 'j').box(12, 1, 24, 9, 'g').rect(14, 4, 14, 3, 'u');
    p.rect(28, 3, 2, 5, 'u').rect(30, 4, 2, 3, 'u').px(32, 5, 'u');
  });
}

export const clinicDoor: SpriteSheet = sheet(
  'clinicDoor',
  DOOR_FRAME.w,
  DOOR_FRAME.h,
  { x: 0, y: DOOR_FRAME.h - 1 },
  { shut: still(doorFrame(false)), open: still(doorFrame(true)) },
);

// ---------------------------------------------------------------------------------------------
// A warning triangle over the box that is about to fall, and the "caught" bubble: a red cross.

export const boxWarn: SpriteSheet = sheet(
  'boxWarn',
  16,
  16,
  { x: 8, y: 15 },
  {
    blink: anim(6, true, [
      outlined(16, 16, (p) => {
        p.rect(7, 1, 2, 2, 'e').rect(6, 3, 4, 2, 'e').rect(5, 5, 6, 2, 'e').rect(4, 7, 8, 2, 'e');
        p.rect(3, 9, 10, 2, 'e')
          .rect(2, 11, 12, 2, 'e')
          .rect(7, 4, 2, 5, 'u')
          .rect(7, 10, 2, 2, 'u');
      }),
      outlined(16, 16, (p) => {
        p.rect(7, 1, 2, 2, 'f').rect(6, 3, 4, 2, 'f').rect(5, 5, 6, 2, 'f').rect(4, 7, 8, 2, 'f');
        p.rect(3, 9, 10, 2, 'f')
          .rect(2, 11, 12, 2, 'f')
          .rect(7, 4, 2, 5, INK)
          .rect(7, 10, 2, 2, INK);
      }),
    ]),
  },
);

/** Every sheet of Vet Escape: its own, then the people. */
export const vetClinicSprites: readonly SpriteSheet[] = [
  parrotPerch,
  rabbitCarrier,
  clinicPlant,
  clinicCabinet,
  clinicRack,
  clinicChairs,
  receptionCounter,
  vetBox,
  vetBucket,
  vetSign,
  vetLamp,
  clinicDoor,
  boxWarn,
  ...clinicHumans,
];
