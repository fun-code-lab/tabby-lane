// The street at night around the lamp, for Moth and Lamp (FR-19): geometry only. One screen of
// 480 px with the lamp in the middle; its bulb is where the street's lamp head is (`STREET_LAMPS`
// in `art/tiles/street.ts`, y 73), so the view can draw this screen from the street. World pixels,
// y grows downwards.
//
//   bench   bins          lamp          bins   postbox
//   ▁▁▁▁    ▆▆             ┃             ▆▆      █
//
// The furniture stands on the pavement behind the cat's walking line, as along the whole street,
// so the cat walks in front of it and lands on its tops (one-way platforms). The postbox is too
// high to reach from the pavement: the cat gets there from the bins beside it.
import type { Rect } from '../../math/rect';
import { CIRCLE_STEPS, circleCos, circleSin } from '../../math/tables';
import type { Solids } from '../../physics/solids';
import { createSolids } from '../../physics/solids';

export const NIGHT_W = 480;
export const NIGHT_H = 270;
/** The pavement: the cat's feet line (the street's `GROUND_Y`). */
export const GROUND_Y = 244;
/** Where the cat starts (feet): under the lamp. */
export const START_X = 240;

/** The lamp's bulb. */
export const LAMP = { x: 240, y: 73 } as const;

/** Moths' centres never leave this box round the lamp. */
export const LAMP_AREA: Rect = { x: 40, y: 64, w: 400, h: 144 };

/** A moth is caught by touching this square round its centre. */
export const MOTH_SIZE = 6;
/** A leaf touches the cat with this square round its centre. */
export const LEAF_SIZE = 8;
/** Leaves come into view at this height and are gone when they reach the pavement. */
export const LEAF_TOP = 24;

/** Furniture the cat can stand on: its top is a one-way platform from `x` to `x + w`. */
export type PerchId = 'bench' | 'binsLeft' | 'binsRight' | 'postbox';
export interface Perch {
  readonly id: PerchId;
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

export const PERCHES: readonly Perch[] = [
  { id: 'bench', x: 56, y: GROUND_Y - 16, w: 48 },
  { id: 'binsLeft', x: 136, y: GROUND_Y - 24, w: 32 },
  { id: 'binsRight', x: 296, y: GROUND_Y - 24, w: 32 },
  { id: 'postbox', x: 344, y: GROUND_Y - 40, w: 24 },
];

const PLANK_H = 4;
const WALL = 16;
/** Side walls reach far above anything the cat can jump to. */
const WALL_TOP = -64;

export const SOLIDS: Solids = createSolids([
  { x: -WALL, y: GROUND_Y, w: NIGHT_W + 2 * WALL, h: WALL, surface: 'stone' },
  { x: -WALL, y: WALL_TOP, w: WALL, h: GROUND_Y - WALL_TOP, surface: 'stone' },
  { x: NIGHT_W, y: WALL_TOP, w: WALL, h: GROUND_Y - WALL_TOP, surface: 'stone' },
  ...PERCHES.map((p) => ({
    x: p.x,
    y: p.y,
    w: p.w,
    h: PLANK_H,
    surface: p.id === 'bench' ? ('wood' as const) : ('metal' as const),
    oneWay: true,
  })),
]);

/** A can lies with its bottom centre at `x`, `y` and is picked up by touching its 8×8 box. */
export interface CanSpot {
  readonly x: number;
  readonly y: number;
}
export const CAN_SIZE = 8;
/**
 * Three cans on high spots (FR-19), each reached only by a full jump from the furniture under it:
 * over the bench, over the left bins and over the postbox.
 */
export const CANS: readonly CanSpot[] = [
  { x: 80, y: 180 },
  { x: 152, y: 172 },
  { x: 356, y: 156 },
];

export const canRect = (can: CanSpot): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE,
  w: CAN_SIZE,
  h: CAN_SIZE,
});

/**
 * The loops moths fly round the lamp: an ellipse, or a figure of eight (x = cos, y = sin 2θ), of
 * half-sizes `rx`, `ry` round `cx`, `cy`. The `high` ones hang by the bulb, out of reach; the
 * others dip over the furniture, where a jump from it reaches their lower part.
 */
export interface Loop {
  readonly id: string;
  readonly shape: 'ellipse' | 'eight';
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly high: boolean;
}

export const LOOPS: readonly Loop[] = [
  { id: 'halo', shape: 'ellipse', cx: 240, cy: 92, rx: 44, ry: 22, high: true },
  { id: 'crown', shape: 'eight', cx: 240, cy: 100, rx: 110, ry: 30, high: true },
  { id: 'leftDip', shape: 'ellipse', cx: 150, cy: 150, rx: 44, ry: 34, high: false },
  { id: 'rightDip', shape: 'ellipse', cx: 340, cy: 140, rx: 40, ry: 40, high: false },
  { id: 'swoop', shape: 'ellipse', cx: 240, cy: 160, rx: 170, ry: 22, high: false },
  { id: 'benchLoop', shape: 'ellipse', cx: 84, cy: 150, rx: 36, ry: 30, high: false },
];

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The 64 points of a loop, one per sample of the circle table. */
export function loopPoints(loop: Loop): Point[] {
  return Array.from({ length: CIRCLE_STEPS }, (_, k) => ({
    x: loop.cx + loop.rx * circleCos(k),
    // sin 2θ = 2 sin θ cos θ: the figure of eight needs no second table.
    y:
      loop.cy + loop.ry * (loop.shape === 'eight' ? 2 * circleSin(k) * circleCos(k) : circleSin(k)),
  }));
}

/** Every loop's points, and the length of the segment from point k to point k + 1 (wrapping). */
export const LOOP_POINTS: readonly (readonly Point[])[] = LOOPS.map(loopPoints);
export const LOOP_SEGMENTS: readonly (readonly number[])[] = LOOP_POINTS.map((points) =>
  points.map((p, k) => {
    const q = points[(k + 1) % points.length] ?? p;
    return Math.sqrt((q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y));
  }),
);
/** Length of one lap of each loop. */
export const LOOP_LENGTHS: readonly number[] = LOOP_SEGMENTS.map((segs) =>
  segs.reduce((a, b) => a + b, 0),
);
