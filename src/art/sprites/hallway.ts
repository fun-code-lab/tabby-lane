// Sprites of Bottle-Cap Golf (FR-14, FR-29): the bottle cap with its spin cycle, the dog that
// crosses the hallway, the aim arrow in its five positions with the dots of the others, the flag
// of the holes and the pips that count strokes. What must be told apart differs by shape and not
// only by colour. Things in front of the background have the 1 px ink outline.

import {
  frameFromRows,
  outlineFrame,
  overlay,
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
// The bottle cap (8×8), side on: a red top with a white glint over a crimped silver skirt. As it
// spins the glint and the teeth of the skirt go round.

const capFrame = (glint: number, teeth: number): Frame =>
  outlined(8, 8, (p) => {
    p.hline(2, 3, 4, 'e').rect(1, 4, 6, 2, 'e');
    p.hline(1 + glint, 4, 2, 'u');
    for (let x = 1; x < 7; x++) p.px(x, 6, (x + teeth) % 2 === 0 ? '9' : '8');
  });

export const bottleCap: SpriteSheet = sheet(
  'bottleCap',
  8,
  8,
  { x: 4, y: 7 },
  {
    rest: still(capFrame(1, 0)),
    spin: anim(14, true, [capFrame(0, 0), capFrame(1, 1), capFrame(3, 0), capFrame(4, 1)]),
  },
);

// ---------------------------------------------------------------------------------------------
// The dog (40×32), facing right: a long, low, shaggy mutt with a brown saddle, a floppy ear, a
// curled tail and a red collar. Body and head are separate so that the head can reach the floor.

export const DOG_FRAME = { w: 40, h: 32 } as const;

/** Head (14×10): the ear hangs at the back, the black nose sticks out in front. */
const DOG_HEAD = frameFromRows([
  '....66666.....',
  '..33366666....',
  '.33336660666..',
  '333336660666..',
  '33333666666666',
  '33333666666600',
  '.3333666666600',
  '.333.6666666..',
  '.33...666ee...',
  '..........e...',
]);

/** Eyes shut while sniffing, the tongue put away. */
const DOG_HEAD_SNIFF = frameFromRows([
  '....66666.....',
  '..33366666....',
  '.33336666666..',
  '333336600666..',
  '33333666666666',
  '33333666666600',
  '.3333666666600',
  '.333.6666666..',
  '.33...6666....',
  '..............',
]);

interface DogPose {
  readonly head: Frame;
  readonly headX: number;
  readonly headY: number;
  /** How far each leg's foot is ahead of its hip: far hind, far fore, near hind, near fore. */
  readonly legs: readonly [number, number, number, number];
  /** The raised leg in a stride (index into `legs`), or -1. */
  readonly lifted: number;
  readonly bob: number;
  readonly wag: number;
}

const HIPS = [12, 26, 9, 23] as const;
const LEG_TOP = 22;

function dogLeg(p: Painter, hip: number, lean: number, lifted: boolean, colour: string): void {
  const rows = lifted ? 7 : 9;
  for (let i = 0; i < rows; i++) {
    p.rect(hip + Math.round((lean * i) / 7), LEG_TOP + i, 3, 1, colour);
  }
  // The paw.
  p.rect(hip + Math.round((lean * (rows - 1)) / 7), LEG_TOP + rows - 1, 4, 1, colour);
}

function dogFrame(pose: DogPose): Frame {
  const { bob, wag } = pose;
  // Far legs, behind the body, in a darker coat.
  const back = paintFrame(DOG_FRAME.w, DOG_FRAME.h, (p) => {
    for (const i of [0, 1] as const) {
      dogLeg(p, HIPS[i], pose.legs[i], pose.lifted === i, 'b');
    }
  });
  const body = paintFrame(DOG_FRAME.w, DOG_FRAME.h, (p) => {
    // A tail curled up over the back.
    p.rect(5, 10 + bob + wag, 3, 7, '3').rect(6, 8 + bob + wag, 4, 3, '6');
    p.ellipse(6, 13 + bob, 24, 11, '6');
    p.ellipse(9, 13 + bob, 16, 7, '3');
    p.hline(10, 22 + bob, 16, 'd');
    for (const i of [2, 3] as const) {
      dogLeg(p, HIPS[i], pose.legs[i], pose.lifted === i, '6');
    }
  });
  const head = paintFrame(DOG_FRAME.w, DOG_FRAME.h, (p) => {
    // The neck, with the collar, reaching from the chest to the head.
    const fromX = 24;
    const fromY = 15 + bob;
    for (let i = 0; i <= 6; i++) {
      const x = fromX + Math.round(((pose.headX + 2 - fromX) * i) / 6);
      const y = fromY + Math.round(((pose.headY + 3 - fromY) * i) / 6);
      p.rect(x, y, 6, 6, i === 3 || i === 4 ? 'e' : '6');
    }
    p.stamp(pose.head, pose.headX, pose.headY);
  });
  return outlineFrame(overlay(overlay(back, outlineFrame(body, INK)), head), INK);
}

const walkPose = (
  legs: readonly [number, number, number, number],
  lifted: number,
  bob: number,
  wag: number,
): DogPose => ({ head: DOG_HEAD, headX: 24, headY: 7 + bob, legs, lifted, bob, wag });

const sniffPose = (dy: number, wag: number): DogPose => ({
  head: DOG_HEAD_SNIFF,
  headX: 25,
  headY: 20 + dy,
  legs: [0, 1, 0, 1],
  lifted: -1,
  bob: 1,
  wag,
});

const nudgePose = (headX: number, headY: number): DogPose => ({
  head: DOG_HEAD_SNIFF,
  headX,
  headY,
  legs: [-2, 1, -2, 1],
  lifted: -1,
  bob: 1,
  wag: 0,
});

export const dog: SpriteSheet = sheet(
  'dog',
  DOG_FRAME.w,
  DOG_FRAME.h,
  { x: DOG_FRAME.w / 2, y: DOG_FRAME.h - 1 },
  {
    walk: anim(10, true, [
      dogFrame(walkPose([3, -2, -2, 3], -1, 0, 0)),
      dogFrame(walkPose([1, -1, -1, 1], 1, 0, 1)),
      dogFrame(walkPose([-1, 1, 1, -1], 1, 1, 1)),
      dogFrame(walkPose([-2, 3, 3, -2], -1, 0, 0)),
      dogFrame(walkPose([-1, 1, 1, -1], 0, 0, -1)),
      dogFrame(walkPose([1, -1, -1, 1], 0, 1, -1)),
    ]),
    sniff: anim(5, true, [dogFrame(sniffPose(0, 0)), dogFrame(sniffPose(-1, 1))]),
    nudge: anim(8, false, [dogFrame(nudgePose(23, 19)), dogFrame(nudgePose(25, 21))]),
  },
);

// ---------------------------------------------------------------------------------------------
// The aim arrow (64×32), from the cap at its anchor towards the right; the view flips it to aim
// left. One animation per angle. The directions are the rules' five (0°, 15°, 30°, 45°, 60°) in
// hundredths, checked against them in the view's tests.

export const ARROW_DIRECTIONS: readonly (readonly [number, number])[] = [
  [100, 0],
  [97, -26],
  [87, -50],
  [71, -71],
  [50, -87],
];
export const ARROW_ANCHOR = { x: 32, y: 27 } as const;
const SHAFT_FROM = 9;
const SHAFT_TO = 22;
const HEAD_LENGTH = 7;

function arrowFrame([dx, dy]: readonly [number, number]): Frame {
  // The level arrow is lifted clear of the floor.
  const lift = dy === 0 ? -2 : 0;
  return outlined(64, 32, (p) => {
    const at = (along: number, across: number): readonly [number, number] => [
      ARROW_ANCHOR.x + Math.round((dx * along - dy * across) / 100),
      ARROW_ANCHOR.y + lift + Math.round((dy * along + dx * across) / 100),
    ];
    for (let along = SHAFT_FROM * 2; along <= SHAFT_TO * 2; along++) {
      const [x, y] = at(along / 2, 0);
      p.rect(x - 1, y - 1, 3, 3, 'v');
    }
    for (let i = 0; i <= HEAD_LENGTH * 2; i++) {
      const half = (HEAD_LENGTH * 2 - i) / 3;
      for (let j = -Math.floor(half * 2); j <= Math.floor(half * 2); j++) {
        const [x, y] = at(SHAFT_TO + i / 2, j / 2);
        p.rect(x, y, 2, 2, 'v');
      }
    }
  });
}

export const aimArrow: SpriteSheet = sheet(
  'aimArrow',
  64,
  32,
  ARROW_ANCHOR,
  Object.fromEntries(ARROW_DIRECTIONS.map((d, i) => [`a${String(i)}`, still(arrowFrame(d))])),
);

/** A dot where each of the other angles would point. */
export const aimDot: SpriteSheet = sheet(
  'aimDot',
  8,
  8,
  { x: 4, y: 4 },
  {
    dot: still(
      outlined(8, 8, (p) => {
        p.rect(3, 3, 3, 3, '9');
      }),
    ),
  },
);

// ---------------------------------------------------------------------------------------------
// The flag (16×16): a red pennant on the furniture of the hole being played; over the hallway,
// three markers for the three holes (an empty cup, the flag, a tick).

const flag = (wave: number): Frame =>
  outlined(16, 16, (p) => {
    p.vline(4, 1, 14, 'u').rect(2, 14, 6, 1, '9');
    p.rect(5, 2 + wave, 5, 6, 'e')
      .rect(10, 3, 4, 4, 'e')
      .rect(10, 3 + wave, 3, 4, 'e');
  });

export const golfFlag: SpriteSheet = sheet(
  'golfFlag',
  16,
  16,
  { x: 4, y: 15 },
  {
    wave: anim(3, true, [flag(0), flag(1)]),
  },
);

export const holeMarker: SpriteSheet = sheet(
  'holeMarker',
  16,
  16,
  { x: 8, y: 8 },
  {
    todo: still(
      outlined(16, 16, (p) => {
        p.ellipse(2, 8, 12, 6, '8').ellipse(4, 9, 8, 4, '1');
      }),
    ),
    now: still(flag(0)),
    done: still(
      outlined(16, 16, (p) => {
        for (let i = 0; i < 4; i++) p.rect(2 + i, 7 + i, 3, 3, 'j');
        for (let i = 0; i < 8; i++) p.rect(5 + i, 10 - i, 3, 3, 'j');
      }),
    ),
  },
);

// ---------------------------------------------------------------------------------------------
// Stroke pips (8×8): a full disc for a stroke still to play, a hollow ring for one played.

export const strokePip: SpriteSheet = sheet(
  'strokePip',
  8,
  8,
  { x: 4, y: 4 },
  {
    left: still(
      outlined(8, 8, (p) => {
        p.ellipse(1, 1, 6, 6, 'v').rect(2, 2, 2, 2, 'u');
      }),
    ),
    used: still(
      outlined(8, 8, (p) => {
        p.ellipse(1, 1, 6, 6, '7').ellipse(3, 3, 2, 2, '.');
      }),
    ),
  },
);

export const hallwaySprites: readonly SpriteSheet[] = [
  bottleCap,
  dog,
  aimArrow,
  aimDot,
  golfFlag,
  holeMarker,
  strokePip,
];
