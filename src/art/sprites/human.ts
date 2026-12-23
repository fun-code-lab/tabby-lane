// The base human and its variants (P1.S5, FR-10, FR-29): one 32×48 body facing right (the renderer
// flips it to face left) and the three watchers of the lobby made from it: the concierge, the
// neighbour and the courier (the cook and the librarian are made the same way, further down).
// Follows docs/art-style.md ("Humans: palette swaps and overlays").
//
// The base is drawn once with one canonical colour per material:
//   skin  `d` light, `c` base, `b` shade      hair  `3` base, `2` shade (also the eyebrow)
//   coat  `e` base, `k` shade                 legs  `h` base, `p` shade
// Fixed colours never swapped: ink `0`, shoes `m`/`l`, the notice mark `v`, an open mouth `l`.
// A variant is `swapColours` of those ranges over every base frame plus overlay parts (a cap, a
// bun, a parcel) drawn with their own outline, so the three watchers differ by silhouette and not
// only by colour. No frame of a variant is drawn by hand.
//
// Proportions are slightly comic: a big head (14 px of 43) and short legs, so the 32×32 cat reads
// at a good scale beside them.

import {
  blankFrame,
  flipFrame,
  frameFromRows,
  outlineFrame,
  overlay,
  swapColours,
  type Animation,
  type Frame,
  type SpriteSheet,
} from '../format';

export const HUMAN_WIDTH = 32;
export const HUMAN_HEIGHT = 48;
/** Between the feet, on the bottom row: the ground position. */
export const HUMAN_ANCHOR = { x: 16, y: 47 } as const;

/** Every animation of the base human, with its frame count (PLAN P1.S5). */
export const HUMAN_ANIMATION_FRAMES = {
  idle: 2,
  walk: 4,
  turn: 2,
  notice: 2,
  carry: 2,
} as const;

const INK = '0';

// ---------------------------------------------------------------------------------------------
// Painting helpers

/** x, y, width, height, character. */
type Rect = readonly [number, number, number, number, string];

/** A frame painted from rectangles, drawn in order. */
function paint(width: number, height: number, rects: readonly Rect[]): Frame {
  const grid = Array.from({ length: height }, () => Array.from({ length: width }, () => '.'));
  for (const [x, y, w, h, char] of rects) {
    for (let py = y; py < y + h; py++) {
      for (let px = x; px < x + w; px++) {
        const row = grid[py];
        if (row === undefined || px < 0 || px >= width) throw new Error('rect outside the part');
        row[px] = char;
      }
    }
  }
  return frameFromRows(grid.map((row) => row.join('')));
}

const rows = (...lines: string[]): Frame => frameFromRows(lines);

const flipVertical = (frame: Frame): Frame => frameFromRows([...frame].reverse());

/** An outline in ink around the fills of a part (for overlays, which carry their own). */
const outlined = (part: Frame): Frame => outlineFrame(padded(part, 1), INK);

/** A part with `margin` transparent pixels on every side (room for the outline). */
function padded(part: Frame, margin: number): Frame {
  const width = (part[0]?.length ?? 0) + margin * 2;
  const side = '.'.repeat(margin);
  const blank = '.'.repeat(width);
  return frameFromRows([
    ...Array.from({ length: margin }, () => blank),
    ...part.map((row) => side + row + side),
    ...Array.from({ length: margin }, () => blank),
  ]);
}

/**
 * Lean a part: row `y` is shifted by an amount that goes linearly from `from` (top row) to `to`
 * (bottom row). Returns the wider part and the x offset to add to its position.
 */
function lean(part: Frame, from: number, to: number): { part: Frame; dx: number } {
  const height = part.length;
  const shifts = part.map((_row, y) =>
    height < 2 ? from : Math.round(from + ((to - from) * y) / (height - 1)),
  );
  const low = Math.min(...shifts);
  const width = (part[0]?.length ?? 0) + Math.max(...shifts) - low;
  return {
    dx: low,
    part: frameFromRows(
      part.map((row, y) => {
        const left = (shifts[y] ?? 0) - low;
        return '.'.repeat(left) + row + '.'.repeat(width - left - row.length);
      }),
    ),
  };
}

interface Placed {
  readonly part: Frame;
  readonly x: number;
  readonly y: number;
}

const at = (part: Frame, x: number, y: number): Placed => ({ part, x, y });

/** The parts drawn in order on a blank frame, without outline. */
function fill(places: readonly Placed[]): Frame {
  let frame = blankFrame(HUMAN_WIDTH, HUMAN_HEIGHT);
  for (const place of places) frame = overlay(frame, place.part, place.x, place.y);
  return frame;
}

/** The parts drawn in order and outlined as one silhouette. */
const silhouette = (places: readonly Placed[]): Frame => outlineFrame(fill(places), INK);

// ---------------------------------------------------------------------------------------------
// Parts of the base body. Light from the top-left; shade on the right and at the bottom.

/** Head 14×14 facing right: hair at the back and on top, ear, brow, one eye, nose, mouth. */
const HEAD = rows(
  '...33333333...',
  '..3333333333..',
  '.3333333333333',
  '.22333333dccc.',
  '.2233333ccccc.',
  '.223333cccccc.',
  '.3333bbcc22cc.',
  '.3333bbccc0cc.',
  '.3333bbccccccc',
  '.3333bbcccccb.',
  '..3333cccccbb.',
  '...33cccccccc.',
  '....3ccccccc..',
  '.....cccbbb...',
);

/** Mouth open (surprise): two dark rows in the middle of the face. */
const HEAD_OPEN = rows(...HEAD.slice(0, 10), '..3333cccccll.', '...33cccccllc.', ...HEAD.slice(12));

/** Eyes shut: a 2 px line down the face, which reads as a level line once the human lies down. */
const HEAD_CLOSED = rows(...HEAD.slice(0, 8), '.3333bbccc0ccc', ...HEAD.slice(9));

/** Startled awake: a wide white eye with a pupil, mouth open. */
const HEAD_WIDE = rows(
  ...HEAD_OPEN.slice(0, 7),
  '.3333bbccu0ccc',
  '.3333bbccuuccc',
  ...HEAD_OPEN.slice(9),
);

/** Asleep and mumbling: eyes shut, mouth open. */
const HEAD_MUMBLE = rows(...HEAD_CLOSED.slice(0, 10), ...HEAD_OPEN.slice(10));

/** The back of the head (the clerk with her back turned): hair all over, a strip of neck. */
const HEAD_BACK = rows(
  '...33333333...',
  '..3333333333..',
  '.333333333333.',
  '.333333333333.',
  '.332333333233.',
  '.333333333333.',
  '.333333333333.',
  '.332333333233.',
  '.333333333333.',
  '.333333333333.',
  '..3333333333..',
  '..3333333333..',
  '...33333333...',
  '.....bbbb.....',
);

const HEAD_AT = { x: 9, y: 4 } as const;
const TORSO_AT = { x: 10, y: 18 } as const;

/** Jacket with a shaded edge and hem, then the hips in trousers. 12×16. */
const TORSO = paint(12, 16, [
  [1, 0, 10, 1, 'e'],
  [0, 1, 12, 11, 'e'],
  [11, 1, 1, 11, 'k'],
  [0, 12, 12, 1, 'k'],
  [0, 13, 12, 3, 'h'],
  [11, 13, 1, 3, 'p'],
  [5, 0, 4, 1, 'b'],
]);

const NECK = paint(4, 4, [[0, 0, 4, 4, 'b']]);

/** A sleeve with dark edges and a fist. 4×10. */
const ARM_DOWN = paint(4, 10, [
  [0, 0, 4, 8, 'e'],
  [0, 0, 1, 8, 'k'],
  [3, 0, 1, 8, 'k'],
  [1, 8, 3, 2, 'c'],
  [3, 9, 1, 1, 'b'],
]);

/** The arm seen from behind the body, darker. */
const farArm = (arm: Frame): Frame => swapColours(arm, { e: 'k', c: 'b' });

/** Upper arm down, forearm forward at chest height. 11×4. */
const ARM_CARRY = paint(11, 4, [
  [0, 0, 4, 2, 'e'],
  [0, 2, 8, 2, 'e'],
  [0, 0, 1, 4, 'k'],
  [0, 3, 8, 1, 'k'],
  [8, 1, 3, 3, 'c'],
  [10, 3, 1, 1, 'b'],
]);

/** A leg seen from the side: trousers and a shoe pointing right. 8×13. */
const LEG = paint(8, 13, [
  [0, 0, 5, 10, 'h'],
  [4, 0, 1, 10, 'p'],
  [0, 10, 5, 1, 'm'],
  [0, 11, 7, 1, 'm'],
  [0, 12, 7, 1, 'l'],
]);

/** A leg seen from the front. 5×13. */
const LEG_FRONT = paint(5, 13, [
  [0, 0, 5, 10, 'h'],
  [4, 0, 1, 10, 'p'],
  [0, 10, 5, 2, 'm'],
  [0, 12, 5, 1, 'l'],
]);

const farLeg = (leg: Frame): Frame => swapColours(leg, { h: 'p', m: 'l' });

/** The "!" of the notice frames: lamp yellow with its own outline. 6×12. */
const MARK = outlined(
  paint(4, 10, [
    [0, 0, 4, 6, 'v'],
    [0, 7, 4, 3, 'v'],
  ]),
);

// ---------------------------------------------------------------------------------------------
// Poses

type ArmPose = 'down' | 'forward' | 'back' | 'up' | 'carry';
type Stance = 'side' | 'front';

interface Pose {
  readonly stance: Stance;
  /** Torso, arms and head sink by this many pixels (breathing, walk bob). */
  readonly sink: number;
  /** Extra offset of the head only. */
  readonly head: readonly [number, number];
  readonly open?: true;
  /** Eyes shut, or startled wide open (the sleeper). */
  readonly closed?: true;
  readonly wide?: true;
  /** Seen from behind: only with the `front` stance. */
  readonly back?: true;
  readonly near: ArmPose;
  readonly far: ArmPose;
  /** Horizontal offset and lift of each foot. */
  readonly nearLeg: readonly [number, number];
  readonly farLeg: readonly [number, number];
  /** The "!" and its y. */
  readonly mark?: number;
}

/** Where the parts that overlays attach to ended up in a frame. */
interface Anchors {
  readonly head: { readonly x: number; readonly y: number };
  readonly torso: { readonly x: number; readonly y: number };
}

interface Drawn {
  readonly frame: Frame;
  readonly anchors: Anchors;
}

function armPart(arm: ArmPose, far: boolean, sink: number): Placed {
  const shoulder = { x: 14, y: 19 + sink };
  let placed: Placed;
  switch (arm) {
    case 'down':
      placed = at(ARM_DOWN, shoulder.x, shoulder.y);
      break;
    case 'forward': {
      const leaned = lean(ARM_DOWN, 0, 3);
      placed = at(leaned.part, shoulder.x + leaned.dx, shoulder.y);
      break;
    }
    case 'back': {
      const leaned = lean(ARM_DOWN, 0, -3);
      placed = at(leaned.part, shoulder.x + leaned.dx, shoulder.y);
      break;
    }
    case 'up': {
      // Raised in alarm: the fist is up beside the face, the sleeve starts at the shoulder.
      const leaned = lean(flipVertical(ARM_DOWN), 4, 0);
      placed = at(leaned.part, shoulder.x + 3 + leaned.dx, shoulder.y - 3);
      break;
    }
    case 'carry':
      placed = at(ARM_CARRY, shoulder.x - 2, shoulder.y + 2);
      break;
  }
  return far ? at(farArm(placed.part), placed.x, placed.y) : placed;
}

function drawPose(pose: Pose): Drawn {
  const head = {
    x: HEAD_AT.x + pose.head[0],
    y: HEAD_AT.y + pose.head[1] + pose.sink,
  };
  const torso = { x: TORSO_AT.x, y: TORSO_AT.y + pose.sink };
  // The soles end on row 46; the outline under them is the anchor row.
  const groundY = HUMAN_HEIGHT - 14;
  const headPart =
    pose.back === true
      ? HEAD_BACK
      : pose.closed === true
        ? pose.open === true
          ? HEAD_MUMBLE
          : HEAD_CLOSED
        : pose.wide === true
          ? HEAD_WIDE
          : pose.open === true
            ? HEAD_OPEN
            : HEAD;

  let behind: Frame;
  let front: Frame;
  if (pose.stance === 'front') {
    // Both arms hang at the sides, the legs side by side; the head stays in three quarters.
    behind = blankFrame(HUMAN_WIDTH, HUMAN_HEIGHT);
    front = silhouette([
      at(LEG_FRONT, 10, groundY),
      at(LEG_FRONT, 16, groundY),
      at(NECK, 15, 16 + pose.sink),
      at(TORSO, torso.x, torso.y),
      at(ARM_DOWN, 6, 19 + pose.sink),
      at(ARM_DOWN, 22, 19 + pose.sink),
      at(headPart, head.x, head.y),
    ]);
  } else {
    const [nearDx, nearLift] = pose.nearLeg;
    const [farDx, farLift] = pose.farLeg;
    behind = silhouette([
      armPart(pose.far, true, pose.sink),
      at(farLeg(LEG), 12 + farDx, groundY - farLift),
    ]);
    front = silhouette([
      at(LEG, 14 + nearDx, groundY - nearLift),
      at(NECK, 15, 16 + pose.sink),
      at(TORSO, torso.x, torso.y),
      armPart(pose.near, false, pose.sink),
      at(headPart, head.x, head.y),
    ]);
  }
  let frame = overlay(behind, front);
  if (pose.mark !== undefined) frame = overlay(frame, MARK, 23, pose.mark);
  return { frame, anchors: { head, torso } };
}

const STAND = { nearLeg: [0, 0], farLeg: [0, 0] } as const;

const POSES: Readonly<Record<string, readonly Pose[]>> = {
  // Breathing: the upper body sinks one pixel.
  idle: [
    { stance: 'side', sink: 0, head: [0, 0], near: 'down', far: 'down', ...STAND },
    { stance: 'side', sink: 1, head: [0, 0], near: 'down', far: 'down', ...STAND },
  ],
  // Contact, passing, contact, passing: the body is lowest on the contact poses.
  walk: [
    {
      stance: 'side',
      sink: 1,
      head: [0, 0],
      near: 'back',
      far: 'forward',
      nearLeg: [3, 0],
      farLeg: [-3, 1],
    },
    {
      stance: 'side',
      sink: 0,
      head: [0, 0],
      near: 'down',
      far: 'down',
      nearLeg: [1, 2],
      farLeg: [0, 0],
    },
    {
      stance: 'side',
      sink: 1,
      head: [0, 0],
      near: 'forward',
      far: 'back',
      nearLeg: [-3, 1],
      farLeg: [3, 0],
    },
    {
      stance: 'side',
      sink: 0,
      head: [0, 0],
      near: 'down',
      far: 'down',
      nearLeg: [0, 0],
      farLeg: [1, 2],
    },
  ],
  // Turning: square to the camera, then facing left (see `buildBase`).
  turn: [{ stance: 'front', sink: 0, head: [0, 0], near: 'down', far: 'down', ...STAND }],
  // Alarm: the head jerks up, an arm flies up and the "!" pops above.
  notice: [
    { stance: 'side', sink: 0, head: [0, -1], near: 'up', far: 'down', mark: 2, ...STAND },
    {
      stance: 'side',
      sink: 0,
      head: [0, -1],
      near: 'up',
      far: 'up',
      open: true,
      mark: 1,
      ...STAND,
    },
  ],
  // Both forearms out in front at chest height, holding something (variants add the object).
  carry: [
    { stance: 'side', sink: 0, head: [0, 0], near: 'carry', far: 'carry', ...STAND },
    { stance: 'side', sink: 1, head: [0, 0], near: 'carry', far: 'carry', ...STAND },
  ],
};

// ---------------------------------------------------------------------------------------------
// The base sheet and the variants

interface BaseFrame extends Drawn {
  /** Mirrored left to right: overlays are placed mirrored too. */
  readonly mirrored: boolean;
}

function buildBase(): Record<string, readonly BaseFrame[]> {
  const out: Record<string, BaseFrame[]> = {};
  for (const [name, poses] of Object.entries(POSES)) {
    out[name] = poses.map((pose) => ({ ...drawPose(pose), mirrored: false }));
  }
  // The second frame of the turn is the standing human facing left.
  const idle = out.idle?.[0];
  if (idle === undefined) throw new Error('no idle pose');
  out.turn?.push({
    frame: flipFrame(idle.frame),
    anchors: idle.anchors,
    mirrored: true,
  });
  return out;
}

const BASE = buildBase();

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

function sheetOf(
  id: string,
  frames: (name: string, index: number, base: BaseFrame) => Frame,
): SpriteSheet {
  const of = (name: keyof typeof HUMAN_ANIMATION_FRAMES): readonly Frame[] =>
    (BASE[name] ?? []).map((base, index) => frames(name, index, base));
  return {
    id,
    frameW: HUMAN_WIDTH,
    frameH: HUMAN_HEIGHT,
    anchor: HUMAN_ANCHOR,
    animations: {
      idle: anim(3, true, of('idle')),
      walk: anim(8, true, of('walk')),
      // Square on, then facing the other way: a deliberate shape change.
      turn: anim(6, false, of('turn'), true),
      notice: anim(4, true, of('notice')),
      carry: anim(4, true, of('carry')),
    },
  };
}

/** The base human: every animation, in the canonical colours. */
export const human: SpriteSheet = sheetOf('human', (_name, _index, base) => base.frame);

// --- Variants ---------------------------------------------------------------------------------

/** What an overlay part is attached to. */
type Attach = 'head' | 'torso';

interface OverlaySpec {
  readonly name: string;
  readonly attach: Attach;
  /** Fills only: the outline is added. In the colours of the finished variant. */
  readonly part: Frame;
  /** Position of the part's top-left corner relative to its attachment, per animation. */
  readonly place: (animation: string, index: number) => readonly [number, number] | undefined;
}

export interface HumanVariant {
  readonly id: string;
  /** Palette swap of the skin, hair and clothes ranges applied to every base frame. */
  readonly swap: Readonly<Record<string, string>>;
  readonly overlays: readonly OverlaySpec[];
}

const everywhere = (dx: number, dy: number) => (): readonly [number, number] => [dx, dy];

// Skin tones: the canonical one is tan.
const FAIR = { d: 'u', c: 'd', b: 'c' } as const;
const DEEP = { d: 'c', c: 'b', b: 'a' } as const;

/** Concierge: tall peaked cap with a gold band, gold buttons and shoulder braid. */
const CONCIERGE_CAP = paint(19, 8, [
  [1, 0, 14, 4, 'e'],
  [14, 0, 1, 4, 'k'],
  [1, 4, 14, 2, 'f'],
  [10, 1, 2, 2, 'v'],
  [10, 6, 9, 2, 'k'],
  [3, 6, 7, 1, 'e'],
]);
const CONCIERGE_BRAID = paint(12, 14, [
  [0, 0, 3, 2, 'f'],
  [9, 0, 3, 2, 'f'],
  [5, 3, 2, 2, 'f'],
  [5, 7, 2, 2, 'f'],
  [5, 11, 2, 2, 'f'],
]);

/** Neighbour: a bun at the back of the head, grey; and a cardigan edge. */
const bun = (hair: string, shade: string): Frame =>
  paint(9, 8, [
    [2, 0, 5, 1, hair],
    [1, 1, 7, 6, hair],
    [2, 7, 5, 1, hair],
    [6, 2, 2, 5, shade],
  ]);

/** Courier: a low rounded cap with a short bill, and a parcel held against the body. */
const COURIER_CAP = paint(17, 5, [
  [2, 0, 9, 1, 'e'],
  [1, 1, 11, 3, 'e'],
  [11, 1, 1, 3, 'k'],
  [2, 3, 10, 1, 'k'],
  [12, 3, 5, 2, 'k'],
  [5, 1, 3, 1, 'u'],
]);
const PARCEL = paint(11, 9, [
  [0, 0, 11, 9, '5'],
  [0, 8, 11, 1, '3'],
  [10, 0, 1, 9, '3'],
  [4, 0, 2, 9, '6'],
  [0, 4, 11, 1, '6'],
  [7, 5, 3, 2, 'u'],
]);

const parcelAt = (animation: string, index: number): readonly [number, number] =>
  animation === 'carry' ? [3, 3 + (index === 1 ? 1 : 0)] : [5, 8];

const CONCIERGE: HumanVariant = {
  id: 'concierge',
  // Dark brown hair, the canonical tan skin and the red coat.
  swap: { '3': 'm' },
  overlays: [
    { name: 'cap', attach: 'head', part: CONCIERGE_CAP, place: everywhere(-2, -2) },
    { name: 'braid', attach: 'torso', part: CONCIERGE_BRAID, place: everywhere(0, 3) },
  ],
};

const NEIGHBOUR: HumanVariant = {
  id: 'neighbour',
  // Fair skin, grey hair, an orchid cardigan over a teal skirt.
  swap: { ...FAIR, '3': '8', '2': '7', e: 'i', k: 'l', h: 'g', p: 'r' },
  overlays: [{ name: 'bun', attach: 'head', part: bun('8', '7'), place: everywhere(-3, -2) }],
};

const COURIER: HumanVariant = {
  id: 'courier',
  // Deep skin, fair hair, a teal jacket.
  swap: { ...DEEP, '3': 'f', '2': '3', e: 'g', k: 'r' },
  overlays: [
    { name: 'cap', attach: 'head', part: COURIER_CAP, place: everywhere(-1, -2) },
    { name: 'parcel', attach: 'torso', part: PARCEL, place: parcelAt },
  ],
};

export const HUMAN_VARIANTS: readonly HumanVariant[] = [CONCIERGE, NEIGHBOUR, COURIER];

/** The pixels a variant frame may differ from the swapped base: the boxes of its overlays. */
export interface PlacedBox {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const placements = new Map<string, PlacedBox[]>();

function placeOverlays(
  variant: HumanVariant,
  animation: string,
  index: number,
  base: BaseFrame,
): Frame {
  const boxes: PlacedBox[] = [];
  let frame = swapColours(base.frame, variant.swap);
  for (const spec of variant.overlays) {
    const offset = spec.place(animation, index);
    if (offset === undefined) continue;
    const part = outlined(spec.part);
    const anchor = spec.attach === 'head' ? base.anchors.head : base.anchors.torso;
    // `padded` added a 1 px margin for the outline.
    let x = anchor.x + offset[0] - 1;
    const y = anchor.y + offset[1] - 1;
    const w = part[0]?.length ?? 0;
    let drawn = part;
    if (base.mirrored) {
      drawn = flipFrame(part);
      x = HUMAN_WIDTH - (anchor.x + offset[0] - 1) - w;
    }
    frame = overlay(frame, drawn, x, y);
    boxes.push({ name: spec.name, x, y, w, h: part.length });
  }
  placements.set(`${variant.id}/${animation}/${String(index)}`, boxes);
  return frame;
}

function variantSheet(variant: HumanVariant): SpriteSheet {
  return sheetOf(variant.id, (name, index, base) => placeOverlays(variant, name, index, base));
}

/** The overlay boxes of one frame of a variant (empty for the base human). */
export function overlayBoxes(id: string, animation: string, index: number): readonly PlacedBox[] {
  return placements.get(`${id}/${animation}/${String(index)}`) ?? [];
}

// --- The cook of Kitchen Chaos ----------------------------------------------------------------

/** Cook: a tall white chef hat and a white apron over a blue shirt. */
const CHEF_HAT = paint(14, 6, [
  [1, 0, 4, 1, 'u'],
  [8, 0, 4, 1, 'u'],
  [0, 1, 14, 3, 'u'],
  [12, 1, 2, 3, '9'],
  [2, 4, 10, 2, '9'],
  [2, 4, 8, 1, 'u'],
]);
const APRON = paint(8, 17, [
  [3, 0, 4, 7, 'u'],
  [6, 0, 1, 7, '9'],
  [0, 7, 8, 1, '8'],
  [1, 8, 7, 9, 'u'],
  [6, 8, 2, 9, '9'],
  [3, 10, 3, 3, '9'],
]);

const COOK: HumanVariant = {
  id: 'cook',
  swap: { e: 'h', k: 'p', h: '7', p: 'r' },
  overlays: [
    { name: 'hat', attach: 'head', part: CHEF_HAT, place: everywhere(0, -3) },
    { name: 'apron', attach: 'torso', part: APRON, place: everywhere(5, 3) },
  ],
};

/**
 * The broom sweep, three frames: the wind-up with both arms back, the swing through, and the
 * follow-through bent forward. The broom itself is a sprite of its own (`./kitchen.ts`).
 */
const SWEEP_POSES: readonly Pose[] = [
  { stance: 'side', sink: 0, head: [-1, 0], near: 'back', far: 'back', ...STAND },
  { stance: 'side', sink: 1, head: [0, 0], near: 'carry', far: 'carry', ...STAND },
  {
    stance: 'side',
    sink: 2,
    head: [1, 0],
    near: 'forward',
    far: 'forward',
    nearLeg: [2, 0],
    farLeg: [-2, 0],
  },
];

function cookSheet(): SpriteSheet {
  const base = variantSheet(COOK);
  const idle = base.animations.idle;
  if (idle === undefined) throw new Error('no idle animation');
  const sweep = SWEEP_POSES.map((pose, index) =>
    placeOverlays(COOK, 'sweep', index, { ...drawPose(pose), mirrored: false }),
  );
  return { ...base, animations: { idle, sweep: anim(8, false, sweep, true) } };
}

export const cook: SpriteSheet = cookSheet();

// --- The librarian of Quiet, Please ---------------------------------------------------------------

/**
 * Librarian: round glasses with a thin temple, a tall dark bun, a green cardigan open over a white
 * blouse, and a book held at the chest while she reads. When the cat is noisy she looks up, and
 * then raises a finger to her lips ("shh!").
 */
const GLASSES = paint(9, 4, [
  [4, 0, 5, 1, 'f'],
  [0, 1, 5, 1, 'f'],
  [5, 1, 3, 1, 'u'],
  [4, 1, 1, 3, 'f'],
  [8, 1, 1, 3, 'f'],
  [5, 2, 1, 1, 'u'],
  [6, 2, 1, 1, '0'],
  [7, 2, 1, 1, 'u'],
  [4, 3, 5, 1, 'f'],
]);
const LIBRARIAN_BUN = paint(8, 5, [
  [2, 0, 4, 1, 'k'],
  [1, 1, 6, 3, 'k'],
  [2, 4, 4, 1, 'k'],
  [5, 1, 2, 3, '2'],
]);
const CARDIGAN = paint(5, 13, [
  [0, 0, 5, 4, 'u'],
  [1, 4, 4, 2, 'u'],
  [2, 6, 3, 1, 'u'],
  [3, 2, 1, 1, 'f'],
  [3, 7, 2, 2, 'f'],
  [3, 10, 2, 2, 'f'],
]);
const BOOK = paint(10, 7, [
  [0, 0, 10, 7, 'e'],
  [0, 6, 10, 1, 'k'],
  [9, 0, 1, 7, 'k'],
  [1, 1, 8, 1, 'f'],
  [1, 5, 8, 1, 'u'],
]);
const FINGER = paint(2, 6, [[0, 0, 2, 6, 'd']]);

const LIBRARIAN: HumanVariant = {
  id: 'librarian',
  // Fair skin, dark hair, a green cardigan over a brown skirt.
  swap: { ...FAIR, '3': 'k', e: 'j', k: 'r', h: 'm', p: 'l' },
  overlays: [
    { name: 'bun', attach: 'head', part: LIBRARIAN_BUN, place: everywhere(3, -3) },
    { name: 'glasses', attach: 'head', part: GLASSES, place: everywhere(4, 5) },
    { name: 'cardigan', attach: 'torso', part: CARDIGAN, place: everywhere(6, 1) },
    {
      name: 'book',
      attach: 'torso',
      part: BOOK,
      place: (animation, index) =>
        animation === 'idle' ? [5, 4 + (index === 1 ? 1 : 0)] : undefined,
    },
    {
      name: 'finger',
      attach: 'head',
      part: FINGER,
      place: (animation, index) => (animation === 'shush' ? [13, 7 + index] : undefined),
    },
  ],
};

/** Reading, looking up at a noise, and the finger to the lips. Two frames each. */
const LIBRARIAN_POSES: Readonly<Record<string, readonly Pose[]>> = {
  idle: [
    { stance: 'side', sink: 0, head: [1, 1], near: 'carry', far: 'carry', ...STAND },
    { stance: 'side', sink: 1, head: [1, 1], near: 'carry', far: 'carry', ...STAND },
  ],
  listen: [
    { stance: 'side', sink: 0, head: [1, 0], near: 'forward', far: 'down', ...STAND },
    { stance: 'side', sink: 1, head: [1, 0], near: 'forward', far: 'down', ...STAND },
  ],
  shush: [
    { stance: 'side', sink: 0, head: [1, 0], open: true, near: 'up', far: 'down', ...STAND },
    { stance: 'side', sink: 0, head: [2, 0], open: true, near: 'up', far: 'down', ...STAND },
  ],
};

function librarianSheet(): SpriteSheet {
  const animations: Record<string, Animation> = {};
  for (const [name, poses] of Object.entries(LIBRARIAN_POSES)) {
    const frames = poses.map((pose, index) =>
      placeOverlays(LIBRARIAN, name, index, { ...drawPose(pose), mirrored: false }),
    );
    animations[name] = anim(name === 'shush' ? 6 : 3, true, frames);
  }
  return {
    id: 'librarian',
    frameW: HUMAN_WIDTH,
    frameH: HUMAN_HEIGHT,
    anchor: HUMAN_ANCHOR,
    animations,
  };
}

export const librarian: SpriteSheet = librarianSheet();

// --- The clerk of Strike a Pose -------------------------------------------------------------

/**
 * Clerk: a red beret with a pompom, blond hair in a ponytail (seen when her back is turned), a
 * purple smock and a yellow bow tie. She hums with her back to the window (`idle`), turns
 * sideways when the humming stops (`warn`), looks at the window (`look`) and, when the cat gives
 * herself away, jumps with a "!" (`caught`).
 */
const BERET = paint(12, 5, [
  [5, 0, 2, 1, 'f'],
  [2, 1, 8, 1, 'e'],
  [0, 2, 12, 2, 'e'],
  [1, 4, 10, 1, 'k'],
  [8, 2, 4, 2, 'k'],
]);
const PONYTAIL = paint(4, 9, [
  [0, 0, 4, 2, 'f'],
  [0, 2, 4, 5, 'f'],
  [3, 2, 1, 5, '3'],
  [1, 7, 2, 2, 'f'],
]);
const BOW_TIE = paint(6, 4, [
  [0, 0, 2, 3, 'f'],
  [4, 0, 2, 3, 'f'],
  [2, 1, 2, 1, 'e'],
]);

const CLERK: HumanVariant = {
  id: 'clerk',
  // Warm tan skin, blond hair, a purple smock over slate trousers.
  swap: { d: 'c', c: 'b', b: 'a', '3': 'f', '2': '3', e: 'i', k: 'o', h: 'r', p: 'o' },
  overlays: [
    { name: 'beret', attach: 'head', part: BERET, place: everywhere(1, -3) },
    {
      name: 'ponytail',
      attach: 'head',
      part: PONYTAIL,
      place: (animation) => (animation === 'idle' ? [-1, 6] : undefined),
    },
    {
      name: 'bowtie',
      attach: 'torso',
      part: BOW_TIE,
      place: (animation) => (animation === 'idle' ? undefined : [5, -2]),
    },
  ],
};

const CLERK_POSES: Readonly<Record<string, readonly Pose[]>> = {
  // Back turned, humming: a slow sway.
  idle: [
    { stance: 'front', back: true, sink: 0, head: [0, 0], near: 'down', far: 'down', ...STAND },
    { stance: 'front', back: true, sink: 1, head: [1, 0], near: 'down', far: 'down', ...STAND },
  ],
  // Half turned: about to look.
  warn: [
    { stance: 'side', sink: 0, head: [1, 0], near: 'down', far: 'down', ...STAND },
    { stance: 'side', sink: 1, head: [1, 0], near: 'down', far: 'down', ...STAND },
  ],
  // Facing the window.
  look: [
    { stance: 'front', sink: 0, head: [0, 0], near: 'down', far: 'down', ...STAND },
    { stance: 'front', sink: 1, head: [0, 0], near: 'down', far: 'down', ...STAND },
  ],
  // She has seen something.
  caught: [
    {
      stance: 'front',
      sink: 0,
      head: [0, 0],
      open: true,
      mark: 2,
      near: 'down',
      far: 'down',
      ...STAND,
    },
    {
      stance: 'front',
      sink: 0,
      head: [0, 0],
      open: true,
      mark: 1,
      near: 'down',
      far: 'down',
      ...STAND,
    },
  ],
};

function clerkSheet(): SpriteSheet {
  const animations: Record<string, Animation> = {};
  for (const [name, poses] of Object.entries(CLERK_POSES)) {
    const frames = poses.map((pose, index) =>
      placeOverlays(CLERK, name, index, { ...drawPose(pose), mirrored: false }),
    );
    animations[name] = anim(name === 'caught' ? 6 : name === 'idle' ? 2 : 3, true, frames);
  }
  return {
    id: 'clerk',
    frameW: HUMAN_WIDTH,
    frameH: HUMAN_HEIGHT,
    anchor: HUMAN_ANCHOR,
    animations,
  };
}

export const clerk: SpriteSheet = clerkSheet();

// --- The builder of The Hoist -------------------------------------------------------------

/**
 * Builder: a yellow hard hat with a ridge and a brim, a mustard work jacket and dark trousers. He
 * stands at the foot of the site watching the climb (`idle`), looks up at it with his head back
 * (`look`) and throws both arms up when the cat reaches the top (`cheer`).
 */
const HARD_HAT = paint(15, 6, [
  [4, 0, 6, 1, 'f'],
  [2, 1, 10, 1, 'v'],
  [1, 2, 12, 2, 'v'],
  [11, 1, 1, 3, 'f'],
  [6, 1, 2, 3, 'u'],
  [0, 4, 15, 2, 'f'],
]);

const BUILDER: HumanVariant = {
  id: 'builder',
  // Deep skin, a mustard jacket, dusk-blue trousers.
  swap: { ...DEEP, '3': 'm', e: 'f', k: 'n', h: 'p', p: 'o' },
  overlays: [{ name: 'hardhat', attach: 'head', part: HARD_HAT, place: everywhere(-1, -3) }],
};

const BUILDER_POSES: Readonly<Record<string, readonly Pose[]>> = {
  idle: [
    { stance: 'side', sink: 0, head: [0, 0], near: 'down', far: 'down', ...STAND },
    { stance: 'side', sink: 1, head: [0, 0], near: 'down', far: 'down', ...STAND },
  ],
  // Face to the camera: looking up at the scaffold.
  look: [
    { stance: 'front', sink: 0, head: [0, 0], near: 'down', far: 'down', ...STAND },
    { stance: 'front', sink: 1, head: [0, 0], near: 'down', far: 'down', ...STAND },
  ],
  cheer: [
    { stance: 'side', sink: 0, head: [0, 0], open: true, near: 'up', far: 'up', ...STAND },
    { stance: 'side', sink: 1, head: [0, 0], open: true, near: 'up', far: 'up', ...STAND },
  ],
};

function builderSheet(): SpriteSheet {
  const animations: Record<string, Animation> = {};
  for (const [name, poses] of Object.entries(BUILDER_POSES)) {
    const frames = poses.map((pose, index) =>
      placeOverlays(BUILDER, name, index, { ...drawPose(pose), mirrored: false }),
    );
    animations[name] = anim(name === 'cheer' ? 5 : 2, true, frames);
  }
  return {
    id: 'builder',
    frameW: HUMAN_WIDTH,
    frameH: HUMAN_HEIGHT,
    anchor: HUMAN_ANCHOR,
    animations,
  };
}

export const builder: SpriteSheet = builderSheet();

// --- The receptionist, the vet and the street's wavers (Vet Escape and the ending) ---------------

/**
 * Receptionist: dark hair, a grey headset with a microphone, a teal blouse and a badge. She sits
 * behind the counter in the waiting room (the counter hides her legs): she types (`idle`, side on),
 * is half turned while she is about to look the other way (`turn`) and jumps with a "!" when the
 * cat gives herself away (`caught`).
 */
const HEADSET = paint(14, 11, [
  [3, 0, 8, 1, '8'],
  [2, 1, 1, 3, '8'],
  [11, 1, 1, 2, '8'],
  [0, 4, 4, 4, '7'],
  [1, 4, 2, 4, '9'],
  [3, 8, 6, 1, '7'],
  [9, 8, 3, 1, '7'],
  [11, 9, 2, 1, '7'],
  [12, 10, 1, 1, '9'],
]);
const BADGE = paint(4, 4, [
  [0, 0, 4, 4, 'u'],
  [0, 3, 4, 1, '9'],
  [1, 1, 2, 1, 'h'],
]);

const RECEPTIONIST: HumanVariant = {
  id: 'receptionist',
  // Fair skin, near-black hair, a teal blouse over a dusk-blue skirt.
  swap: { ...FAIR, '3': '2', e: 'g', k: 'r', h: 'p', p: 'o' },
  overlays: [
    { name: 'headset', attach: 'head', part: HEADSET, place: everywhere(-1, -1) },
    { name: 'badge', attach: 'torso', part: BADGE, place: everywhere(6, 2) },
  ],
};

const RECEPTIONIST_POSES: Readonly<Record<string, readonly Pose[]>> = {
  // Typing: both forearms out in front, the head nodding.
  idle: [
    { stance: 'side', sink: 0, head: [1, 0], near: 'carry', far: 'carry', ...STAND },
    { stance: 'side', sink: 1, head: [1, 0], near: 'carry', far: 'carry', ...STAND },
  ],
  // Square on: she is turning round (the old look still counts until it ends).
  turn: [
    { stance: 'front', sink: 0, head: [0, 0], near: 'down', far: 'down', ...STAND },
    { stance: 'front', sink: 1, head: [0, 0], near: 'down', far: 'down', ...STAND },
  ],
  caught: [
    {
      stance: 'front',
      sink: 0,
      head: [0, 0],
      open: true,
      mark: 2,
      near: 'up',
      far: 'down',
      ...STAND,
    },
    {
      stance: 'front',
      sink: 0,
      head: [0, 0],
      open: true,
      mark: 1,
      near: 'up',
      far: 'up',
      ...STAND,
    },
  ],
};

/**
 * Vet: a white coat over a green shirt, a round head mirror on a band and a stethoscope round the
 * neck. She stands in the door of the exam room (`idle`) and points when the cat is caught
 * (`caught`).
 */
const HEAD_MIRROR = paint(12, 6, [
  [1, 0, 9, 1, 'u'],
  [0, 1, 1, 2, 'u'],
  [10, 1, 1, 1, 'u'],
  [5, 1, 3, 3, '9'],
  [6, 2, 1, 1, 'u'],
]);
const STETHOSCOPE = paint(6, 10, [
  [0, 0, 1, 7, '7'],
  [5, 0, 1, 7, '7'],
  [1, 7, 4, 1, '7'],
  [2, 8, 2, 2, '9'],
]);
const COAT = paint(4, 14, [
  [0, 0, 4, 14, 'u'],
  [3, 0, 1, 14, '9'],
  [0, 13, 4, 1, '9'],
]);

const VET: HumanVariant = {
  id: 'vet',
  // Deep skin, dark hair, a white coat over a green shirt.
  swap: { ...DEEP, '3': 'k', e: 'j', k: 'r', h: 'm', p: 'l' },
  overlays: [
    { name: 'mirror', attach: 'head', part: HEAD_MIRROR, place: everywhere(1, -3) },
    { name: 'stethoscope', attach: 'torso', part: STETHOSCOPE, place: everywhere(1, -1) },
    { name: 'coat', attach: 'torso', part: COAT, place: everywhere(8, 0) },
  ],
};

const VET_POSES: Readonly<Record<string, readonly Pose[]>> = {
  idle: [
    { stance: 'side', sink: 0, head: [0, 0], near: 'down', far: 'down', ...STAND },
    { stance: 'side', sink: 1, head: [0, 0], near: 'down', far: 'down', ...STAND },
  ],
  // Pointing at the cat with a "!" over her head.
  caught: [
    {
      stance: 'side',
      sink: 0,
      head: [0, 0],
      open: true,
      mark: 2,
      near: 'up',
      far: 'down',
      ...STAND,
    },
    {
      stance: 'side',
      sink: 0,
      head: [0, 0],
      open: true,
      mark: 1,
      near: 'up',
      far: 'down',
      ...STAND,
    },
  ],
};

/** Waving at the cat: one arm up, swinging between two heights. */
const WAVE_POSES: readonly Pose[] = [
  { stance: 'side', sink: 0, head: [0, 0], open: true, near: 'up', far: 'down', ...STAND },
  { stance: 'side', sink: 1, head: [0, 0], open: true, near: 'forward', far: 'down', ...STAND },
];

function posedSheet(
  variant: HumanVariant,
  poses: Readonly<Record<string, readonly Pose[]>>,
  fps: (name: string) => number,
): SpriteSheet {
  const animations: Record<string, Animation> = {};
  for (const [name, list] of Object.entries(poses)) {
    const frames = list.map((pose, index) =>
      placeOverlays(variant, name, index, { ...drawPose(pose), mirrored: false }),
    );
    animations[name] = anim(fps(name), true, frames);
  }
  return {
    id: variant.id,
    frameW: HUMAN_WIDTH,
    frameH: HUMAN_HEIGHT,
    anchor: HUMAN_ANCHOR,
    animations,
  };
}

export const receptionist: SpriteSheet = posedSheet(RECEPTIONIST, RECEPTIONIST_POSES, (name) =>
  name === 'caught' ? 6 : name === 'turn' ? 4 : 3,
);
export const vet: SpriteSheet = posedSheet(VET, VET_POSES, (name) => (name === 'caught' ? 6 : 2));

/**
 * The street's people at the ending: the lobby's three and the cook wave, with what they carry
 * left out (a courier waves with the parcel under his arm).
 */
const waver = (variant: HumanVariant, id: string): SpriteSheet =>
  posedSheet(
    {
      ...variant,
      id,
      overlays: variant.overlays.filter((o) => o.name !== 'parcel'),
    },
    { wave: WAVE_POSES },
    () => 3,
  );

export const waveConcierge: SpriteSheet = waver(CONCIERGE, 'wave-concierge');
export const waveNeighbour: SpriteSheet = waver(NEIGHBOUR, 'wave-neighbour');
export const waveCourier: SpriteSheet = waver(COURIER, 'wave-courier');
export const waveCook: SpriteSheet = waver(COOK, 'wave-cook');

/** The people of the clinic and the ones who wave in the ending, one sheet each. */
export const clinicHumans: readonly SpriteSheet[] = [
  receptionist,
  vet,
  waveConcierge,
  waveNeighbour,
  waveCourier,
  waveCook,
];

// --- The sleeper of Biscuit Making -------------------------------------------------------------

export const SLEEPER_WIDTH = HUMAN_HEIGHT;
export const SLEEPER_HEIGHT = HUMAN_WIDTH;
/** The middle of the body, on the row of its back: where it rests on the mattress. */
export const SLEEPER_ANCHOR = { x: 24, y: 22 } as const;

/** The owner: a teal top, dark hair, and socks (nobody naps in their shoes). */
// The dark sole and the open mouth share `l`, which therefore stays.
const SLEEPER_SWAP = { '3': 'm', e: 'g', k: 'r', m: '9' } as const;

/** A quarter turn anticlockwise: a human facing right now lies on their back, head to the left. */
export function layDown(frame: Frame): Frame {
  const width = frame[0]?.length ?? 0;
  return frameFromRows(
    Array.from({ length: width }, (_row, y) =>
      frame.map((row) => row.charAt(width - 1 - y)).join(''),
    ),
  );
}

/** The stir poses: deep asleep, shifting and mumbling, and wide awake. */
const SLEEPER_POSES = {
  asleep: {
    stance: 'side',
    sink: 0,
    head: [0, 0],
    closed: true,
    near: 'down',
    far: 'down',
    nearLeg: [0, 0],
    farLeg: [3, 0],
  },
  stirring: {
    stance: 'side',
    sink: 0,
    head: [1, 0],
    closed: true,
    open: true,
    near: 'forward',
    far: 'down',
    nearLeg: [2, 0],
    farLeg: [4, 0],
  },
  awake: {
    stance: 'side',
    sink: 0,
    head: [2, 0],
    wide: true,
    near: 'up',
    far: 'up',
    nearLeg: [3, 0],
    farLeg: [-1, 0],
  },
} as const satisfies Readonly<Record<string, Pose>>;

const sleeperFrame = (pose: Pose): Frame =>
  layDown(swapColours(drawPose(pose).frame, SLEEPER_SWAP));

/** The base human lying down (FR-13), 48×32: one still frame for each stir pose. */
export const sleeper: SpriteSheet = {
  id: 'sleeper',
  frameW: SLEEPER_WIDTH,
  frameH: SLEEPER_HEIGHT,
  anchor: SLEEPER_ANCHOR,
  animations: {
    asleep: anim(1, false, [sleeperFrame(SLEEPER_POSES.asleep)]),
    stirring: anim(1, false, [sleeperFrame(SLEEPER_POSES.stirring)]),
    awake: anim(1, false, [sleeperFrame(SLEEPER_POSES.awake)]),
  },
};

export const concierge: SpriteSheet = variantSheet(CONCIERGE);
export const neighbour: SpriteSheet = variantSheet(NEIGHBOUR);
export const courier: SpriteSheet = variantSheet(COURIER);

/** The base human, the three watchers of the lobby, the cook, the librarian, the clerk and the builder. */
export const humanSheets: readonly SpriteSheet[] = [
  human,
  concierge,
  neighbour,
  courier,
  cook,
  librarian,
  clerk,
  builder,
];
