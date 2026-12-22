// Sprites of Trolley Dash (FR-20, FR-29): the trolley, the cat riding in it, the cones, kerbs,
// barrier poles, puddles and reversing cars of the ramp, the gate at the bottom and the marks of
// the wobble counter.
//
// What the player has to read at speed, on a phone (docs/art-style.md: bright and outlined means
// "this is in the way", the car park behind it is dim and has no outline):
//  - a cone is a small red-and-white spire, a kerb a low yellow-and-black block: both are hopped;
//  - a barrier is a tall red-and-white pole hanging from the ceiling with a yellow plate and a
//    blinking lamp at its foot, and a gap under it: it is ducked;
//  - a puddle is a flat pale-blue ellipse on the floor: it only slows the trolley down;
//  - a car is seen from behind in its bay. Its tail lights are red; the white reverse lamps blink on
//    for the warning time, with a warning triangle over the car, and they stay on while it backs out.
// Anchors are the bottom-left of the solid box the rules use for obstacles, so the view places each
// at the rule's `x` and the ramp's `y`. Sizes are repeated in `tests/car-park-geometry.test.ts`,
// which checks them against the rules (art may not import core).

import {
  frameFromRows,
  outlineFrame,
  paintFrame,
  type Animation,
  type Frame,
  type Painter,
  type SpriteSheet,
} from '../format';
import { CAT_ANCHOR, CAT_SIZE, catKit, type Placed } from './cat';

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

/** A frame set into one with a 1 px margin all round, then outlined. */
function outlinedFrame(inner: Frame): Frame {
  const w = inner[0]?.length ?? 0;
  return outlineFrame(
    paintFrame(w + 2, inner.length + 2, (p) => {
      p.stamp(inner, 1, 1);
    }),
    INK,
  );
}

/** A part painted on its own canvas, then set into a frame with a 1 px margin and outlined. */
function outlined(w: number, h: number, draw: (p: Painter) => void): Frame {
  return outlinedFrame(paintFrame(w, h, draw));
}

// ---------------------------------------------------------------------------------------------
// Sizes the rules use (`core/minigames/cart-run/world.ts`)

export const CONE = { w: 8, h: 12 } as const;
export const KERB = { w: 12, h: 6 } as const;
/** The barrier's pole: 6 wide, from the ceiling (y 44) to 25 px above the ramp. */
export const BARRIER = { w: 6, h: 175, top: 44 } as const;
export const CAR = { w: 72, h: 40 } as const;
export const TROLLEY = { w: 24, h: 18 } as const;

// ---------------------------------------------------------------------------------------------
// The cone: a red spire with two white bands on a black foot.

const CONE_WIDTHS = [2, 2, 4, 4, 4, 6, 6, 6, 6, 8, 8, 8] as const;
const CONE_BANDS = new Set([3, 7]);

export const cone: SpriteSheet = sheet(
  'cone',
  CONE.w + 2,
  CONE.h + 2,
  { x: 1, y: CONE.h + 1 },
  {
    stand: still(
      outlined(CONE.w, CONE.h, (p) => {
        CONE_WIDTHS.forEach((w, y) => {
          const x = (CONE.w - w) / 2;
          p.hline(x, y, w, y >= 10 ? '1' : CONE_BANDS.has(y) ? 'u' : 'e');
          if (y < 10 && !CONE_BANDS.has(y)) p.px(x + w - 1, y, 'k');
        });
      }),
    ),
  },
);

// ---------------------------------------------------------------------------------------------
// The kerb: a low block striped yellow and black, with a light top edge.

export const kerb: SpriteSheet = sheet(
  'kerb',
  KERB.w + 2,
  KERB.h + 2,
  { x: 1, y: KERB.h + 1 },
  {
    block: still(
      outlined(KERB.w, KERB.h, (p) => {
        for (let y = 0; y < KERB.h; y++) {
          for (let x = 0; x < KERB.w; x++) p.px(x, y, ((x + y) >> 1) % 2 === 0 ? 'f' : '1');
        }
        p.hline(0, 0, KERB.w, 'v');
      }),
    ),
  },
);

// ---------------------------------------------------------------------------------------------
// The barrier: a red-and-white pole hanging from the ceiling. A yellow plate with a down arrow is
// fixed to it above head height, and a lamp blinks at its foot, over the gap the cat ducks through.

const POLE_X = 5;
const PLATE = { x: 1, y: 150, w: 14, h: 13 } as const;
const LAMP_Y = BARRIER.h - 6;

function barrierFrame(lampOn: boolean): Frame {
  return paintFrame(16, BARRIER.h + 2, (p) => {
    const solid = paintFrame(16, BARRIER.h, (q) => {
      // The pole, its bracket on the ceiling, red and white bands with a shaded edge.
      for (let y = 0; y < BARRIER.h; y++) {
        q.hline(POLE_X, y, BARRIER.w, ((y >> 3) & 1) === 0 ? 'e' : 'u');
        q.px(POLE_X + BARRIER.w - 1, y, ((y >> 3) & 1) === 0 ? 'k' : '9');
      }
      q.rect(POLE_X - 2, 0, BARRIER.w + 4, 4, 'o');
      // The plate: yellow with a black arrow pointing down (duck).
      q.rect(PLATE.x, PLATE.y, PLATE.w, PLATE.h, 'f').box(PLATE.x, PLATE.y, PLATE.w, PLATE.h, '1');
      q.vline(PLATE.x + 7, PLATE.y + 2, 6, '1');
      q.hline(PLATE.x + 4, PLATE.y + 7, 7, '1').hline(PLATE.x + 5, PLATE.y + 8, 5, '1');
      q.hline(PLATE.x + 6, PLATE.y + 9, 3, '1').px(PLATE.x + 7, PLATE.y + 10, '1');
      // The lamp at the foot.
      q.rect(POLE_X, LAMP_Y, BARRIER.w, 6, lampOn ? 'v' : 'm');
      if (lampOn) q.rect(POLE_X + 1, LAMP_Y + 1, 2, 2, 'u');
    });
    // Ink down both sides of the pole and under its foot; the plate has its own border.
    p.vline(POLE_X - 1, 5, BARRIER.h - 4, INK).vline(POLE_X + BARRIER.w, 5, BARRIER.h - 4, INK);
    p.hline(POLE_X, BARRIER.h + 1, BARRIER.w, INK);
    p.stamp(solid, 0, 1);
  });
}

export const barrier: SpriteSheet = sheet(
  'barrier',
  16,
  BARRIER.h + 2,
  { x: POLE_X, y: 1 },
  { blink: anim(3, true, [barrierFrame(true), barrierFrame(false)], true) },
);

// ---------------------------------------------------------------------------------------------
// The puddle: a flat ellipse on the floor, pale blue with a white glint that slides. Two lengths
// (48 and 40 px, as the rules have them), both in one 48×12 frame; its left edge is the anchor.

export const PUDDLE_FRAME = { w: 48, h: 12 } as const;

function puddleFrame(width: number, glint: number): Frame {
  return paintFrame(PUDDLE_FRAME.w, PUDDLE_FRAME.h, (p) => {
    p.ellipse(0, 3, width, 8, 'h').ellipse(2, 4, width - 4, 6, 's');
    p.hline(glint, 6, 6, 'u').hline(glint + 9, 8, 3, 'u');
    p.hline(5, 10, width - 10, 'r');
  });
}

export const rampPuddle: SpriteSheet = sheet(
  'rampPuddle',
  PUDDLE_FRAME.w,
  PUDDLE_FRAME.h,
  { x: 0, y: PUDDLE_FRAME.h - 1 },
  {
    wide: anim(3, true, [puddleFrame(48, 10), puddleFrame(48, 20), puddleFrame(48, 30)]),
    small: anim(3, true, [puddleFrame(40, 8), puddleFrame(40, 17), puddleFrame(40, 26)]),
  },
);

// ---------------------------------------------------------------------------------------------
// The cars, seen from behind in their bay (72×40 solid): a cabin with its rear window, a body, a
// plate, tail lights (red, always) over reverse lamps (white when on) and two tyres.

interface CarColours {
  readonly base: string;
  readonly light: string;
  readonly dark: string;
}

type Lamps = 'off' | 'on' | 'flare';

function carFrame(c: CarColours, lamps: Lamps): Frame {
  return outlined(CAR.w, CAR.h, (p) => {
    // The cabin and its glass.
    p.rect(12, 0, 48, 2, c.base).rect(10, 2, 52, 14, c.base).hline(12, 0, 48, c.light);
    p.rect(14, 3, 44, 10, 'o').hline(16, 5, 12, 'p').hline(20, 7, 6, 'p');
    // The body, lit along its top and shaded along its foot.
    p.rect(2, 16, 68, 17, c.base).hline(2, 16, 68, c.light).hline(2, 32, 68, c.dark);
    // The bumper, the plate and the tyres.
    p.rect(0, 30, 72, 6, '7').hline(0, 30, 72, '8');
    p.rect(26, 21, 20, 8, 'u')
      .rect(29, 24, 3, 3, 'o')
      .rect(34, 24, 3, 3, 'o')
      .rect(39, 24, 3, 3, 'o');
    p.rect(5, 35, 12, 5, '1').rect(55, 35, 12, 5, '1');
    // The lamps: a dark surround, red on top and the reverse lamp under it.
    for (const x of [3, 57]) {
      if (lamps === 'flare') p.rect(x - 2, 16, 16, 12, 'v');
      p.rect(x - 1, 17, 14, 10, 'o').rect(x, 18, 12, 4, 'e');
      p.rect(x, 22, 12, 4, lamps === 'off' ? '7' : 'u');
      if (lamps !== 'off') p.hline(x + 1, 23, 4, 'v');
    }
  });
}

const CAR_COLOURS: Readonly<Record<'carA' | 'carB' | 'carC', CarColours>> = {
  carA: { base: 'e', light: '5', dark: 'k' },
  carB: { base: 'h', light: '9', dark: 'p' },
  carC: { base: 'g', light: '9', dark: 'r' },
};

function carSheet(id: keyof typeof CAR_COLOURS): SpriteSheet {
  const colours = CAR_COLOURS[id];
  return sheet(
    id,
    CAR.w + 2,
    CAR.h + 2,
    { x: 1, y: CAR.h + 1 },
    {
      parked: still(carFrame(colours, 'off')),
      // Blinking on and off for the warning time, then on while it backs out.
      warn: anim(5, true, [carFrame(colours, 'on'), carFrame(colours, 'off')], true),
      out: still(carFrame(colours, 'flare')),
    },
  );
}

export const carA = carSheet('carA');
export const carB = carSheet('carB');
export const carC = carSheet('carC');
export const CAR_SHEETS = ['carA', 'carB', 'carC'] as const;

// ---------------------------------------------------------------------------------------------
// The warning triangle over a car about to reverse: it blinks between yellow and red.

const WARN = { w: 16, h: 14 } as const;

function warnFrame(fill: string, mark: string): Frame {
  return outlined(WARN.w, WARN.h, (p) => {
    for (let y = 0; y < WARN.h; y++) {
      const half = Math.floor((y * 8) / WARN.h) + 1;
      p.hline(8 - half, y, half * 2, fill);
    }
    p.vline(7, 4, 5, mark).vline(8, 4, 5, mark).rect(7, 10, 2, 2, mark);
  });
}

export const carWarn: SpriteSheet = sheet(
  'carWarn',
  WARN.w + 2,
  WARN.h + 2,
  { x: WARN.w / 2 + 1, y: WARN.h + 1 },
  { blink: anim(5, true, [warnFrame('v', '1'), warnFrame('e', 'u')], true) },
);

// ---------------------------------------------------------------------------------------------
// The trolley (24×18 box, a handle behind it): a steel basket with a mesh front, a chassis and two
// wheels that turn. Seen from the side, rolling to the right. The cat sits in it, its lower half
// behind the mesh; the rim is where the cat's body ends.

const HANDLE = 6;
const LIFT = 3;
const T_W = HANDLE + TROLLEY.w;
const T_H = LIFT + TROLLEY.h;

function wheel(p: Painter, x: number, y: number, phase: number): void {
  p.ellipse(x, y, 6, 6, '1').ellipse(x + 1, y + 1, 4, 4, '7');
  if (phase === 0) p.hline(x + 1, y + 3, 4, '9').px(x + 2, y + 2, '8');
  else p.vline(x + 3, y + 1, 4, '9').px(x + 2, y + 3, '8');
}

function trolleyInner(phase: number): Frame {
  return paintFrame(T_W, T_H, (p) => {
    const bx = HANDLE;
    const by = LIFT;
    // The basket's front: a rim, then a mesh of wire squares.
    p.rect(bx, by + 4, TROLLEY.w, 9, '8')
      .hline(bx, by + 4, TROLLEY.w, '9')
      .hline(bx, by + 5, 24, '8');
    for (let x = 0; x < TROLLEY.w; x += 3) p.vline(bx + x, by + 5, 8, '7');
    for (let y = 8; y < 13; y += 3) p.hline(bx, by + y, TROLLEY.w, '7');
    p.vline(bx + TROLLEY.w - 1, by + 5, 8, '7').hline(bx, by + 12, TROLLEY.w, '7');
    // The chassis, then the wheels under it.
    p.hline(bx + 2, by + 13, 20, '7')
      .rect(bx + 4, by + 13, 2, 3, '7')
      .rect(bx + 17, by + 13, 2, 3, '7');
    wheel(p, bx + 2, by + 12, phase);
    wheel(p, bx + 16, by + 12, phase);
    // The handle: a bar over the back of the basket with a red grip, and its post.
    p.vline(bx + 1, by + 1, 4, '9')
      .hline(1, by + 1, bx + 1, '9')
      .hline(1, by + 1, 3, 'e');
  });
}

/** Lifts the columns of a frame by 0..2 rows, as a trolley rocks on two wheels. */
function rocked(frame: Frame, lift: (x: number) => number): Frame {
  const rows = frame.map((row) => row.split(''));
  const out = frame.map((row) => '.'.repeat(row.length).split(''));
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < (rows[y]?.length ?? 0); x++) {
      const target = out[y - lift(x)];
      const char = rows[y]?.[x];
      if (target !== undefined && char !== undefined && char !== '.') target[x] = char;
    }
  }
  return frameFromRows(out.map((row) => row.join('')));
}

/** The same frame turned over and set back on the floor (the trolley tipped on its back). */
function overturned(frame: Frame): Frame {
  const flipped = [...frame].reverse();
  const empty = '.'.repeat(frame[0]?.length ?? 0);
  return frameFromRows([empty, empty, empty, ...flipped.slice(0, flipped.length - 3)]);
}

const trolleyRoll = (phase: number): Frame => outlinedFrame(trolleyInner(phase));
const trolleyTilt = (front: boolean): Frame =>
  outlinedFrame(
    rocked(trolleyInner(0), (x) => {
      const at = front ? x - HANDLE : T_W - 1 - x;
      return at > 14 ? 2 : at > 8 ? 1 : 0;
    }),
  );

export const rampTrolley: SpriteSheet = sheet(
  'rampTrolley',
  T_W + 2,
  T_H + 2,
  { x: HANDLE + 1, y: T_H + 1 },
  {
    roll: anim(8, true, [trolleyRoll(0), trolleyRoll(1)]),
    tilt: anim(12, true, [trolleyTilt(true), trolleyTilt(false)], true),
    tipped: still(outlinedFrame(overturned(trolleyInner(0)))),
  },
);

// Three trolleys nested in their bay, at the start of the ramp.
const BAY_STEP = 7;

export const rampTrolleyBay: SpriteSheet = (() => {
  const w = T_W + BAY_STEP * 2;
  const inner = paintFrame(w, T_H, (p) => {
    for (const shift of [0, BAY_STEP, BAY_STEP * 2]) p.stamp(trolleyInner(0), shift, 0);
  });
  return sheet(
    'rampTrolleyBay',
    w + 2,
    T_H + 2,
    { x: 0, y: T_H + 1 },
    { nested: still(outlinedFrame(inner)) },
  );
})();

// ---------------------------------------------------------------------------------------------
// The gate at the bottom of the ramp: a chequered pole from the ceiling to the floor, the finish
// line. The checks scroll by in two frames.

const GATE = { w: 6, h: 200 } as const;

function gateFrame(shift: number): Frame {
  return outlined(GATE.w, GATE.h, (p) => {
    for (let y = 0; y < GATE.h; y++) {
      for (let x = 0; x < GATE.w; x++) {
        p.px(x, y, (((x >> 1) + ((y + shift) >> 2)) & 1) === 0 ? 'u' : '1');
      }
    }
  });
}

export const gate: SpriteSheet = sheet(
  'gate',
  GATE.w + 2,
  GATE.h + 2,
  { x: 1, y: 1 },
  { check: anim(3, true, [gateFrame(0), gateFrame(2)]) },
);

// ---------------------------------------------------------------------------------------------
// The wobble counter: three marks, each a teal wheel while the trolley holds and a red cross once
// it has wobbled.

function markFrame(hit: boolean): Frame {
  return outlined(10, 10, (p) => {
    if (hit) {
      for (let i = 0; i < 10; i++)
        p.px(i, i, 'e')
          .px(9 - i, i, 'e')
          .px(i + 1, i, 'e')
          .px(8 - i, i, 'e');
    } else {
      p.ellipse(0, 0, 10, 10, 'g').ellipse(3, 3, 4, 4, 'o').px(1, 3, 'u').px(2, 2, 'u');
    }
  });
}

export const wobbleMark: SpriteSheet = sheet(
  'wobbleMark',
  12,
  12,
  { x: 6, y: 6 },
  { ok: still(markFrame(false)), hit: still(markFrame(true)) },
);

// ---------------------------------------------------------------------------------------------
// The cat riding (32×32, feet on the anchor row like every cat frame): the rider sits low, its feet
// 6 px below the trolley's top, so the basket hides everything under the rim (row 29 of the frame).
// `ride` leans into the wind with its ears back and its paws on the rim; `duck` is flat; `hopUp`
// and `hopDown` stretch and brace; `startle` is a wobble.

const { at, silhouette, stack, rows, HEAD, HEAD_STARTLED, TORSO, TAIL_UP, TAIL_LOW } = catKit;

/** Ears flat back against the wind, the eye open: the top of the startled head over the normal face. */
const HEAD_WIND = rows(...HEAD_STARTLED.slice(0, 4), ...HEAD.slice(4));

/** A front leg reaching down to the rim, a cream paw at its end. */
const ARM = rows('54', '54', '66');

interface RidePose {
  readonly tail: Placed;
  readonly body: readonly Placed[];
}

function ridePose(pose: RidePose): Frame {
  return stack([silhouette([pose.tail]), silhouette(pose.body)]);
}

function rideFrame(bob: number): Frame {
  return ridePose({
    tail: at(TAIL_LOW, 0 + bob, 22 + bob),
    body: [at(TORSO, 7, 22 + bob), at(ARM, 24, 26), at(HEAD_WIND, 20, 14 + bob)],
  });
}

const duckFrame = (): Frame =>
  ridePose({
    tail: at(TAIL_LOW, 0, 27),
    body: [at(TORSO, 7, 24), at(HEAD_WIND, 19, 19)],
  });

const hopFrame = (rising: boolean): Frame =>
  ridePose({
    tail: at(TAIL_UP, 2, rising ? 14 : 11),
    body: [
      at(TORSO, 7, rising ? 20 : 22),
      at(ARM, 25, rising ? 18 : 26),
      at(rising ? HEAD_WIND : HEAD, 20, rising ? 10 : 12),
    ],
  });

const startleFrame = (dx: number): Frame =>
  ridePose({
    tail: at(TAIL_UP, 2 + dx, 14),
    body: [at(TORSO, 7 + dx, 22), at(ARM, 24 + dx, 26), at(HEAD_STARTLED, 20 + dx, 15)],
  });

export const catRide: SpriteSheet = sheet('cat-ride', CAT_SIZE, CAT_SIZE, CAT_ANCHOR, {
  ride: anim(8, true, [rideFrame(0), rideFrame(1)], true),
  duck: still(duckFrame()),
  hopUp: still(hopFrame(true)),
  hopDown: still(hopFrame(false)),
  startle: anim(14, true, [startleFrame(0), startleFrame(1)], true),
});

export const carParkSprites: readonly SpriteSheet[] = [
  cone,
  kerb,
  barrier,
  rampPuddle,
  carA,
  carB,
  carC,
  carWarn,
  rampTrolley,
  rampTrolleyBay,
  gate,
  wobbleMark,
  catRide,
];
