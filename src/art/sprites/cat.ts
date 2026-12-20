// The protagonist (P1.S4, FR-1, FR-5, FR-29): an orange-brown tabby street cat with darker
// stripes, a cream chest and muzzle, and a notched front ear. 32×32 frames facing right; the
// renderer flips them to face left. Every frame is built from the same parts (tail, legs, torso,
// head) so every frame is the same cat. Follows docs/art-style.md.
//
// Parts are drawn as fills only. A frame is two layers, each outlined in ink as one silhouette:
// the tail behind, then the body (legs, torso and head). The marker `n` in a part is an ear
// notch: it becomes ink and the outline pixel above it is cleared, so the ear shows a small V.

import {
  blankFrame,
  frameFromRows,
  outlineFrame,
  overlay,
  type Animation,
  type Frame,
  type SpriteSheet,
} from '../format';

export const CAT_SIZE = 32;
/** Between the feet, on the bottom row: the ground position. */
export const CAT_ANCHOR = { x: 16, y: 31 } as const;

const INK = '0';
const NOTCH = 'n';

// ---------------------------------------------------------------------------------------------
// Composition helpers

interface Placed {
  readonly part: Frame;
  readonly x: number;
  readonly y: number;
}

const at = (part: Frame, x: number, y: number): Placed => ({ part, x, y });

/** The parts drawn in order on a blank 32×32 frame, without outline. */
function fill(places: readonly Placed[]): Frame {
  let frame = blankFrame(CAT_SIZE, CAT_SIZE);
  for (const place of places) frame = overlay(frame, place.part, place.x, place.y);
  return frame;
}

/** Turns every notch marker into ink and clears the outline pixel right above it. */
function cutNotches(frame: Frame): Frame {
  const rows = [...frame];
  rows.forEach((row, y) => {
    for (let x = row.indexOf(NOTCH); x !== -1; x = row.indexOf(NOTCH, x + 1)) {
      rows[y] = (rows[y] ?? '').slice(0, x) + INK + (rows[y] ?? '').slice(x + 1);
      const above = rows[y - 1];
      if (above?.charAt(x) === INK) rows[y - 1] = `${above.slice(0, x)}.${above.slice(x + 1)}`;
    }
  });
  return frameFromRows(rows);
}

/** The parts drawn in order and outlined as one silhouette. */
function silhouette(places: readonly Placed[]): Frame {
  return cutNotches(outlineFrame(fill(places), INK));
}

/** Layers drawn in order, each over the previous ones. */
function stack(layers: readonly Frame[]): Frame {
  return layers.reduce((under, layer) => overlay(under, layer));
}

const rows = (...lines: string[]): Frame => frameFromRows(lines);

// ---------------------------------------------------------------------------------------------
// Torso (16×8): light from the top-left, stripes in fur-shade, cream chest at the front.

const TORSO = rows(
  '...5555555555...',
  '.55535553555355.',
  '4444344434443446',
  '4444344434443466',
  '4444444444444666',
  '4444444444444666',
  '.444444444446666',
  '..333333333366..',
);

/** Puffed up (fail): fur standing on end along the back and the belly. */
const TORSO_PUFF = rows(
  '..5..5..5..5..5...',
  '.555555555555555..',
  '555533555553355555',
  '544443344444334466',
  '444444344444434666',
  '444444444444444666',
  '444444444444444666',
  '.44444444444446666',
  '.33333333333336666',
  '3.3..3..3..3..3.6.',
);

// ---------------------------------------------------------------------------------------------
// Head (12×10), facing right. Back ear, front ear with the notch, forehead stripes, a lamp-yellow
// eye with a slit pupil, cream muzzle and chin, a brick-red nose.

const HEAD = rows(
  '.5.....5n5..',
  '.55...55355.',
  '.535.553355.',
  '.5535355555.',
  '4443434v044.',
  '4444444v044e',
  '444444446666',
  '34444446666.',
  '.334446666..',
  '..33336666..',
);

/** Eyes closed: a 2 px ink line. */
const HEAD_BLINK = rows(
  '.5.....5n5..',
  '.55...55355.',
  '.535.553355.',
  '.5535355555.',
  '44434344444.',
  '44444440044e',
  '444444446666',
  '34444446666.',
  '.334446666..',
  '..33336666..',
);

/** The front ear flicks forward and down (ear twitch). */
const HEAD_TWITCH = rows(
  '.5..........',
  '.55....55n55',
  '.535.553355.',
  '.5535355555.',
  '4443434v044.',
  '4444444v044e',
  '444444446666',
  '34444446666.',
  '.334446666..',
  '..33336666..',
);

/** Happy: eyes squeezed shut in an arc, mouth open. */
const HEAD_HAPPY = rows(
  '.5.....5n5..',
  '.55...55355.',
  '.535.553355.',
  '.5535355555.',
  '44434340044.',
  '44444404404e',
  '444444446666',
  '3444444466e.',
  '.334446666..',
  '..33336666..',
);

/** Startled (fail): ears flat back, eye wide open with a small pupil, hissing. */
const HEAD_STARTLED = rows(
  '............',
  '.55.........',
  '.53355555...',
  '.5535355554.',
  '4443434vv44.',
  '4444444v044e',
  '444444446666',
  '3444444660e.',
  '.334446666..',
  '..33336666..',
);

// ---------------------------------------------------------------------------------------------
// Tails. The base of each sits behind the torso; the tip is fur-shade with rings along it.

/** Raised, the tip hooked back (idle). Base at its bottom-right corner. */
const TAIL_UP = rows(
  '33....',
  '.33...',
  '.54...',
  '.54...',
  '.33...',
  '.54...',
  '.54...',
  '..33..',
  '..54..',
  '..544.',
  '...544',
  '....44',
);

/** Tail sway frames for the idle rig: tip leaning back, centre (TAIL_UP), forward. */
const TAIL_SWAY_BACK = rows(
  '33....',
  '33....',
  '54....',
  '.54...',
  '.33...',
  '.54...',
  '.54...',
  '..33..',
  '..54..',
  '..544.',
  '...544',
  '....44',
);

const TAIL_SWAY_FORWARD = rows(
  '..33..',
  '..33..',
  '.54...',
  '.54...',
  '.33...',
  '.54...',
  '.54...',
  '..33..',
  '..54..',
  '..544.',
  '...544',
  '....44',
);

/** Held out behind at an angle (walk). Base at its bottom-right corner. */
const TAIL_WALK = rows(
  '.33.......',
  '.33.......',
  '.54.......',
  '..54......',
  '..33......',
  '...54.....',
  '...544....',
  '....33....',
  '.....5444.',
  '.......444',
);

/** Low and level behind (sneak, crouch). Base at its right end. */
const TAIL_LOW = rows('33........', '3355533555', '.344433444');

/** Trailing down behind (jump). Base at its top-right corner. */
const TAIL_TRAIL = rows(
  '......44',
  '.....544',
  '....54..',
  '...33...',
  '..54....',
  '.54.....',
  '33......',
  '33......',
);

/** Bushy and upright (fail). Base at its bottom-right corner. */
const TAIL_PUFF = rows(
  '.5.5...',
  '5555...',
  '53354..',
  '.5445..',
  '54445..',
  '.3333..',
  '54445..',
  '.5444..',
  '54444..',
  '.33335.',
  '..54455',
  '...5444',
  '....444',
);

// ---------------------------------------------------------------------------------------------
// Legs. A leg is 2 px wide; a stroke lists, from the hip down, how far each row is shifted
// forward (+) or back (−). Near legs are fur with a light front edge, far legs are fur-shade.

type Stroke = readonly number[];

const LEG_ORIGIN = 5;

function leg(stroke: Stroke, near: boolean): Frame {
  const colours = near ? '54' : '33';
  return frameFromRows(
    stroke.map((shift) => {
      const left = LEG_ORIGIN + shift;
      return '.'.repeat(left) + colours + '.'.repeat(12 - left - 2);
    }),
  );
}

/** A leg placed with its hip at (hipX, hipY). */
const legAt = (stroke: Stroke, near: boolean, hipX: number, hipY: number): Placed =>
  at(leg(stroke, near), hipX - LEG_ORIGIN, hipY);

// Standing legs: 6 rows from the hip (row 25) to the ground (row 30).
const REACH: Stroke = [0, 0, 1, 1, 2, 2];
const PLANT: Stroke = [0, 0, 0, 0, 0, 0];
const UNDER: Stroke = [0, 0, 0, 0, -1, -1];
const PUSH: Stroke = [0, 0, -1, -1, -2, -2];
const LIFT: Stroke = [0, 0, -1, -1];
const SWING: Stroke = [0, 0, 0, 1];
// Crouched legs: 4 rows from the hip (row 27).
const C_REACH: Stroke = [0, 1, 1, 2];
const C_PLANT: Stroke = [0, 0, 0, 0];
const C_UNDER: Stroke = [0, 0, -1, -1];
const C_PUSH: Stroke = [0, -1, -1, -2];
const C_LIFT: Stroke = [0, 0, -1];
const C_SWING: Stroke = [0, 0, 1];
// In the air.
const STRETCH_FWD: Stroke = [0, 1, 2, 3, 4];
const STRETCH_BACK: Stroke = [0, -1, -2, -3, -4];
const TUCK: Stroke = [0, 0, 1];
const DANGLE: Stroke = [0, 0, 0, 0, 1];
const HANG: Stroke = [0, 0, 0, 0, 0, 1];
// Paw swipe.
const PAW_RAISE: Stroke = [0, 1, 2];

/** Hip x of each leg. Far legs sit between the near ones so all four show. */
const HIP = { nearBack: 8, farBack: 11, farFront: 17, nearFront: 20 } as const;

interface Legs {
  readonly nearBack: Stroke;
  readonly farBack: Stroke;
  readonly farFront: Stroke;
  readonly nearFront: Stroke;
  /** Hip row. */
  readonly y: number;
}

function legs(set: Legs): Placed[] {
  return [
    legAt(set.farBack, false, HIP.farBack, set.y),
    legAt(set.farFront, false, HIP.farFront, set.y),
    legAt(set.nearBack, true, HIP.nearBack, set.y),
    legAt(set.nearFront, true, HIP.nearFront, set.y),
  ];
}

const standing = (y = 25): Legs => ({
  nearBack: PLANT,
  farBack: PLANT,
  farFront: PLANT,
  nearFront: PLANT,
  y,
});

// ---------------------------------------------------------------------------------------------
// Poses

interface Pose {
  readonly tail: Placed;
  readonly legs: readonly Placed[];
  readonly torso: Placed;
  readonly head: Placed;
  /** Drawn after the head, in the body layer (a raised paw). */
  readonly extra?: readonly Placed[];
  /** Shift of the whole frame (shake). */
  readonly dx?: number;
}

/** Rest positions (standing). */
const TORSO_AT = { x: 7, y: 18 } as const;
const HEAD_AT = { x: 19, y: 9 } as const;
const TAIL_UP_AT = { x: 2, y: 8 } as const;

function shift(place: Placed, dx: number): Placed {
  return dx === 0 ? place : at(place.part, place.x + dx, place.y);
}

function draw(pose: Pose): Frame {
  const dx = pose.dx ?? 0;
  const body = [...pose.legs, pose.torso, pose.head, ...(pose.extra ?? [])].map((p) =>
    shift(p, dx),
  );
  return stack([silhouette([shift(pose.tail, dx)]), silhouette(body)]);
}

interface StandOptions {
  readonly head?: Frame;
  readonly tail?: Frame;
}

function stand(options: StandOptions = {}): Pose {
  return {
    tail: at(options.tail ?? TAIL_UP, TAIL_UP_AT.x, TAIL_UP_AT.y),
    legs: legs(standing()),
    torso: at(TORSO, TORSO_AT.x, TORSO_AT.y),
    head: at(options.head ?? HEAD, HEAD_AT.x, HEAD_AT.y),
  };
}

// Walk: contact, down, passing on each side. Diagonal pairs move together.
const WALK_A: readonly Stroke[] = [REACH, PLANT, UNDER, PUSH, LIFT, SWING];
const WALK_B: readonly Stroke[] = [PUSH, LIFT, SWING, REACH, PLANT, UNDER];
const WALK_BOB = [0, 1, 0, 0, 1, 0] as const;

function walkFrame(i: number): Frame {
  const a = WALK_A[i] ?? PLANT;
  const b = WALK_B[i] ?? PLANT;
  const bob = WALK_BOB[i] ?? 0;
  return draw({
    tail: at(TAIL_WALK, 0, 11 + bob),
    legs: legs({ nearFront: a, farBack: a, farFront: b, nearBack: b, y: 25 }),
    torso: at(TORSO, TORSO_AT.x, TORSO_AT.y + bob),
    head: at(HEAD, HEAD_AT.x, HEAD_AT.y + bob),
  });
}

// Sneak: body low, head level with the back, tail low.
const SNEAK_A: readonly Stroke[] = [C_REACH, C_PLANT, C_UNDER, C_PUSH, C_LIFT, C_SWING];
const SNEAK_B: readonly Stroke[] = [C_PUSH, C_LIFT, C_SWING, C_REACH, C_PLANT, C_UNDER];
const SNEAK_BOB = [0, 0, 1, 0, 0, 1] as const;

const CROUCH_TORSO = [0, 1, 2, 3] as const;
const CROUCH_HEAD = [0, 2, 3, 5] as const;

function crouchPose(depth: number, legsSet: Legs, head: Frame = HEAD, bob = 0): Pose {
  // depth 0 = standing, 3 = full crouch.
  const torsoY = TORSO_AT.y + (CROUCH_TORSO[depth] ?? 0) + bob;
  const headY = HEAD_AT.y + (CROUCH_HEAD[depth] ?? 0) + bob;
  const headX = HEAD_AT.x + (depth >= 2 ? 1 : 0);
  return {
    tail:
      depth >= 2 ? at(TAIL_LOW, 0, torsoY + 1) : at(TAIL_UP, TAIL_UP_AT.x, TAIL_UP_AT.y + depth),
    legs: legs(legsSet),
    torso: at(TORSO, TORSO_AT.x, torsoY),
    head: at(head, headX, headY),
  };
}

function sneakFrame(i: number): Frame {
  const a = SNEAK_A[i] ?? C_PLANT;
  const b = SNEAK_B[i] ?? C_PLANT;
  return draw(
    crouchPose(
      3,
      { nearFront: a, farBack: a, farFront: b, nearBack: b, y: 27 },
      HEAD,
      SNEAK_BOB[i] ?? 0,
    ),
  );
}

/** Crouched, standing still: short legs from the hip (row 27) to the ground. */
const CROUCHED_LEGS: Legs = {
  nearBack: C_PLANT,
  farBack: C_PLANT,
  farFront: C_PLANT,
  nearFront: C_PLANT,
  y: 27,
};

// Jump and fall: the body stays at the standing height; only the limbs and the tail change.
function airFrame(kind: 'takeoff' | 'rise' | 'fall0' | 'fall1'): Frame {
  const front = { takeoff: TUCK, rise: STRETCH_FWD, fall0: DANGLE, fall1: DANGLE }[kind];
  const back = { takeoff: STRETCH_BACK, rise: STRETCH_BACK, fall0: TUCK, fall1: TUCK }[kind];
  const lift = kind === 'rise' ? -1 : 0;
  const tail =
    kind === 'takeoff' || kind === 'rise'
      ? at(TAIL_TRAIL, 0, 19 + lift)
      : at(kind === 'fall0' ? TAIL_SWAY_BACK : TAIL_SWAY_FORWARD, TAIL_UP_AT.x, TAIL_UP_AT.y);
  return draw({
    tail,
    legs: legs({ nearFront: front, farFront: front, nearBack: back, farBack: back, y: 25 + lift }),
    torso: at(TORSO, TORSO_AT.x, TORSO_AT.y + lift),
    head: at(HEAD, HEAD_AT.x, HEAD_AT.y + lift - (kind === 'rise' ? 1 : 0)),
  });
}

// Paw: the near front paw rises and swipes forward.
function pawFrame(i: number): Frame {
  const base = stand();
  const others = standing();
  if (i === 0) {
    return draw({ ...base, legs: legs({ ...others, nearFront: LIFT }) });
  }
  if (i === 1) {
    return draw({
      ...base,
      legs: legs(others),
      extra: [legAt(PAW_RAISE, true, 22, 22), legAt(PAW_RAISE, true, 24, 23)],
    });
  }
  return draw({ ...base, legs: legs({ ...others, nearFront: REACH }) });
}

// Fail: puffed fur, ears back, and a shake.
const FAIL_SHAKE = [0, -1, 1, -1, 1, 0] as const;

function failFrame(i: number): Frame {
  return draw({
    tail: at(TAIL_PUFF, 1, 6),
    legs: legs({ ...standing(), nearBack: PUSH, farFront: REACH, nearFront: REACH }),
    torso: at(TORSO_PUFF, 6, 16),
    head: at(HEAD_STARTLED, HEAD_AT.x, HEAD_AT.y + 1),
    dx: FAIL_SHAKE[i] ?? 0,
  });
}

// Cheer: crouch, hop with the tail up, happy eyes, land.
function cheerFrame(i: number): Frame {
  if (i === 0) return draw(crouchPose(1, CROUCHED_LEGS, HEAD_HAPPY));
  if (i === 3) return draw(stand({ head: HEAD_HAPPY }));
  const hop = i === 1 ? -2 : -3;
  return draw({
    tail: at(TAIL_SWAY_FORWARD, TAIL_UP_AT.x, TAIL_UP_AT.y + hop),
    legs: legs({ nearFront: HANG, farFront: HANG, nearBack: HANG, farBack: HANG, y: 25 + hop }),
    torso: at(TORSO, TORSO_AT.x, TORSO_AT.y + hop),
    head: at(HEAD_HAPPY, HEAD_AT.x, HEAD_AT.y + hop),
  });
}

// Land: a squash, then half way back up.
function landFrame(i: number): Frame {
  if (i === 0) {
    return draw({
      tail: at(TAIL_LOW, 0, 22),
      legs: legs({
        nearFront: C_REACH,
        farFront: C_REACH,
        nearBack: C_PUSH,
        farBack: C_PUSH,
        y: 27,
      }),
      torso: at(TORSO, TORSO_AT.x, TORSO_AT.y + 3),
      head: at(HEAD_BLINK, HEAD_AT.x, HEAD_AT.y + 4),
    });
  }
  return draw(crouchPose(1, CROUCHED_LEGS));
}

// ---------------------------------------------------------------------------------------------
// Hiding in a cardboard box: only the eyes peek out from under the lid, and the tail tip sticks
// out behind. Cardboard uses the tan range (b, c, d) with a wall-deep shadow inside.

const BOX = rows(
  '..dddddddddddddddddddd..',
  '.dccccccccccccccccccccd.',
  '.bbbbbbbbbbbbbbbbbbbbbb.',
  '.kkkkkkkkkkkkkkkkkkkkkk.',
  '.kkkkkkkkkkkkkkkkkkkkkk.',
  'dddddddddddddddddddddddd',
  'dccccccccccccccccccccbbb',
  'dccccccccccccccccccccbbb',
  'dbbbbbbbbbbbbbbbbbbbbbbb',
  'dccccccccccccccccccccbbb',
  'dccccccccccccccccccccbbb',
  'dccccccccccccccccccccbbb',
  'dccccccccccccccccccccbbb',
  'dccccccccccccccccccccbbb',
  'dccccccccccccccccccccbbb',
  'bbbbbbbbbbbbbbbbbbbbbbbb',
);

const BOX_AT = { x: 4, y: 15 } as const;
/** Eye pairs in the dark gap (2 rows): looking forward, looking back, blinking. */
const BOX_EYES = [rows('vv..vv', 'v0..v0'), rows('vv..vv', '0v..0v'), rows('kk..kk', '00..00')];
const BOX_TAIL = ['.54', '.33', '.54', '.54'];
const BOX_TAIL_TIP = [
  rows('33.', '33.', '.54', ...BOX_TAIL),
  rows('.33', '.33', '.54', ...BOX_TAIL),
  rows('33.', '.33', '.54', ...BOX_TAIL),
];

function hideFrame(i: number): Frame {
  const tip = BOX_TAIL_TIP[i % BOX_TAIL_TIP.length] ?? blankFrame(3, 3);
  const eyes = BOX_EYES[i % BOX_EYES.length] ?? blankFrame(6, 2);
  return stack([
    silhouette([at(tip, 1, 9)]),
    silhouette([at(BOX, BOX_AT.x, BOX_AT.y)]),
    overlay(blankFrame(CAT_SIZE, CAT_SIZE), eyes, 15, BOX_AT.y + 3),
  ]);
}

// ---------------------------------------------------------------------------------------------
// Carrying (FR-12, `carry` mode): the head held a pixel higher and the tail straight up for
// balance. The kitten hanging from the mouth is its own sprite, drawn by the view.

const CARRY_HEAD_Y = HEAD_AT.y - 1;

function carryIdleFrame(tail: Frame): Frame {
  return draw({ ...stand({ tail }), head: at(HEAD, HEAD_AT.x, CARRY_HEAD_Y) });
}

function carryWalkFrame(i: number): Frame {
  const a = WALK_A[i] ?? PLANT;
  const b = WALK_B[i] ?? PLANT;
  const bob = WALK_BOB[i] ?? 0;
  return draw({
    tail: at(TAIL_UP, TAIL_UP_AT.x, TAIL_UP_AT.y + bob),
    legs: legs({ nearFront: a, farBack: a, farFront: b, nearBack: b, y: 25 }),
    torso: at(TORSO, TORSO_AT.x, TORSO_AT.y + bob),
    head: at(HEAD, HEAD_AT.x, CARRY_HEAD_Y + bob),
  });
}

// ---------------------------------------------------------------------------------------------
// The sheet

const anim = (
  fps: number,
  loop: boolean,
  frames: readonly Frame[],
  transform = false,
): Animation => ({
  fps,
  loop,
  frames,
  frameCount: frames.length,
  ...(transform ? { transform: true as const } : {}),
});

const range = <T>(count: number, fn: (i: number) => T): T[] =>
  Array.from({ length: count }, (_v, i) => fn(i));

/** Every animation the vertical slice needs, with its frame count (PLAN P1.S4). */
export const CAT_ANIMATION_FRAMES = {
  idle: 4,
  walk: 6,
  sneak: 6,
  jumpUp: 2,
  fall: 2,
  land: 2,
  crouch: 3,
  hideBox: 3,
  paw: 3,
  fail: 6,
  cheer: 4,
} as const;

export const cat: SpriteSheet = {
  id: 'cat',
  frameW: CAT_SIZE,
  frameH: CAT_SIZE,
  anchor: CAT_ANCHOR,
  animations: {
    idle: anim(5, true, [
      draw(stand()),
      draw(stand({ tail: TAIL_SWAY_FORWARD })),
      draw(stand()),
      draw(stand({ head: HEAD_BLINK })),
    ]),
    walk: anim(10, true, range(6, walkFrame)),
    sneak: anim(8, true, range(6, sneakFrame)),
    jumpUp: anim(10, false, [airFrame('takeoff'), airFrame('rise')]),
    fall: anim(8, true, [airFrame('fall0'), airFrame('fall1')]),
    land: anim(12, false, [landFrame(0), landFrame(1)], true),
    crouch: anim(12, false, [
      draw(crouchPose(1, CROUCHED_LEGS)),
      draw(crouchPose(2, CROUCHED_LEGS)),
      draw(crouchPose(3, CROUCHED_LEGS)),
    ]),
    hideBox: anim(3, true, range(3, hideFrame)),
    paw: anim(10, false, range(3, pawFrame)),
    fail: anim(12, false, range(6, failFrame)),
    cheer: anim(8, false, range(4, cheerFrame)),
  },
};

/** The cat with a kitten in its mouth (PLAN P3.S5): walk and idle; the air poses are `cat`'s. */
export const catCarry: SpriteSheet = {
  id: 'cat-carry',
  frameW: CAT_SIZE,
  frameH: CAT_SIZE,
  anchor: CAT_ANCHOR,
  animations: {
    idle: anim(3, true, [carryIdleFrame(TAIL_UP), carryIdleFrame(TAIL_SWAY_FORWARD)]),
    walk: anim(8, true, range(6, carryWalkFrame)),
  },
};

// ---------------------------------------------------------------------------------------------
// Rig parts (SPEC §7.2): the standing cat cut into tail, legs and upper body (torso and head),
// each a 32×32 frame at the same origin, so the rig at rest draws exactly `idle` frame 0.

/** The upper body outlined on its own, except where its outline would cover the legs. */
function upperOver(places: readonly Placed[], under: Frame): Frame {
  const outlined = silhouette(places);
  const own = fill(places);
  return frameFromRows(
    outlined.map((row, y) => {
      let out = '';
      for (let x = 0; x < row.length; x++) {
        const below = under[y]?.charAt(x) ?? '.';
        const isOutline = own[y]?.charAt(x) === '.' && row.charAt(x) === INK;
        out += isOutline && below !== '.' ? '.' : row.charAt(x);
      }
      return out;
    }),
  );
}

const restLegs = fill(legs(standing()));
const upper = (head: Frame): Frame =>
  upperOver([at(TORSO, TORSO_AT.x, TORSO_AT.y), at(head, HEAD_AT.x, HEAD_AT.y)], restLegs);

export const catParts: SpriteSheet = {
  id: 'cat-parts',
  frameW: CAT_SIZE,
  frameH: CAT_SIZE,
  anchor: CAT_ANCHOR,
  animations: {
    tail: anim(4, true, [
      silhouette([at(TAIL_UP, TAIL_UP_AT.x, TAIL_UP_AT.y)]),
      silhouette([at(TAIL_SWAY_BACK, TAIL_UP_AT.x, TAIL_UP_AT.y)]),
      silhouette([at(TAIL_SWAY_FORWARD, TAIL_UP_AT.x, TAIL_UP_AT.y)]),
    ]),
    legs: anim(1, false, [silhouette(legs(standing()))]),
    // Rest, ear twitch, blink.
    upper: anim(2, true, [upper(HEAD), upper(HEAD_TWITCH), upper(HEAD_BLINK)]),
  },
};
