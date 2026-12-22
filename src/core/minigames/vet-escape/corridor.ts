// Section 3 of Vet Escape (FR-22): the corridor to the front door, an auto-runner. The cat rides the
// vet's instrument trolley in `ride` mode (SPEC §6.4, the runner of Trolley Dash): right pushes and
// left brakes within the level's speed band, jump hops the trolley over mop buckets and wet-floor
// signs, down ducks the cat under examination lamps. Touching any of them is a crash: the vet
// catches the cat. The course is built from the seed (so a restarted corridor is the same one), a
// run-in, segments picked by the level's weights with a rolled gap of empty floor between them, a
// run-out and the front door.
import type { CorridorSegmentKind, VetEscapeBalance } from '../../balance/vet-escape';
import { CORRIDOR_SEGMENT_KINDS } from '../../balance/vet-escape';
import type { Cat, CatEvent, Vehicle } from '../../cat/controller';
import { createRider, createVehicle, stepRider } from '../../cat/controller';
import type { GameInput } from '../../game-input';
import type { Rect } from '../../math/rect';
import { overlaps } from '../../math/rect';
import { createRng } from '../../math/rng';
import { bodyRect } from '../../physics/body';
import type { Solids } from '../../physics/solids';
import type { SectionOutcome } from './waiting';
import type { ObstacleKind } from './world';
import {
  BUCKET,
  CORRIDOR_START_X,
  corridorSolids,
  FLOOR_Y,
  LAMP,
  obstacleRect,
  RUN_IN,
  RUN_OUT,
  SIGN,
  TROLLEY,
} from './world';

/** The corridor's can floats this high above the floor (its bottom): only a full hop reaches it. */
export const CAN_LIFT = 52;

interface Piece {
  readonly kind: ObstacleKind;
  /** Left edge from the segment's start. */
  readonly dx: number;
}

interface Template {
  readonly pieces: readonly Piece[];
  /** Where the segment's can would float (its centre's x from the segment's start). */
  readonly canDx: number;
  readonly length: number;
}

const WIDTH: Readonly<Record<ObstacleKind, number>> = {
  bucket: BUCKET.w,
  sign: SIGN.w,
  lamp: LAMP.w,
};

/** Two obstacles of one segment stand `spacing` px apart, edge to edge. */
function template(kind: CorridorSegmentKind, spacing: number): Template {
  const pair = (first: ObstacleKind, second: ObstacleKind): Template => {
    const dx = WIDTH[first] + spacing;
    return {
      pieces: [
        { kind: first, dx: 0 },
        { kind: second, dx },
      ],
      canDx: dx + WIDTH[second] / 2,
      length: dx + WIDTH[second],
    };
  };
  switch (kind) {
    case 'bucket':
    case 'sign':
      return { pieces: [{ kind, dx: 0 }], canDx: WIDTH[kind] / 2, length: WIDTH[kind] };
    case 'lamp':
      // The can is past the lamp: hop for it too early and the cat hits the lamp.
      return { pieces: [{ kind: 'lamp', dx: 0 }], canDx: LAMP.w + 66, length: LAMP.w + 70 };
    case 'buckets':
      return pair('bucket', 'bucket');
    case 'lampSign':
      return pair('lamp', 'sign');
    case 'signLamp':
      return pair('sign', 'lamp');
  }
}

export interface CorridorObstacle {
  readonly id: number;
  readonly kind: ObstacleKind;
  readonly x: number;
  readonly rect: Rect;
}

export interface CorridorSegment {
  readonly kind: CorridorSegmentKind;
  readonly x: number;
  readonly length: number;
}

export interface CorridorCourse {
  readonly segments: readonly CorridorSegment[];
  readonly obstacles: readonly CorridorObstacle[];
  /** The can's bottom centre. */
  readonly can: { readonly x: number; readonly y: number };
  /** The trolley's front reaching this x is the clear (the clinic's front door). */
  readonly doorX: number;
}

function pickKind(r: number, t: VetEscapeBalance): CorridorSegmentKind {
  const total = CORRIDOR_SEGMENT_KINDS.reduce((sum, k) => sum + t.weights[k], 0);
  let left = r * total;
  for (const kind of CORRIDOR_SEGMENT_KINDS) {
    left -= t.weights[kind];
    if (left < 0 && t.weights[kind] > 0) return kind;
  }
  const last = CORRIDOR_SEGMENT_KINDS.filter((k) => t.weights[k] > 0).at(-1);
  if (last === undefined) throw new Error('vet-escape: no corridor segment has a weight');
  return last;
}

/** Throws on a corridor table the rules cannot play. */
export function checkCorridorTuning(t: VetEscapeBalance): void {
  const { min, cruise, max } = t.band;
  const [g0, g1] = t.gap;
  const ok =
    min > 0 &&
    min <= cruise &&
    cruise <= max &&
    t.courseLength > 0 &&
    Number.isInteger(g0) &&
    Number.isInteger(g1) &&
    g0 >= 0 &&
    g1 >= g0 &&
    t.comboSpacing > 0 &&
    CORRIDOR_SEGMENT_KINDS.some((k) => t.weights[k] > 0) &&
    CORRIDOR_SEGMENT_KINDS.every((k) => t.weights[k] >= 0);
  if (!ok) throw new Error('vet-escape: bad corridor tuning');
}

export function buildCorridor(seed: number, t: VetEscapeBalance): CorridorCourse {
  const rng = createRng(seed).fork('vet-escape:corridor');
  const start = CORRIDOR_START_X + RUN_IN;
  const end = start + t.courseLength;
  const segments: CorridorSegment[] = [];
  const obstacles: CorridorObstacle[] = [];
  const canSpots: number[] = [];
  let x = start;
  for (;;) {
    const kind = pickKind(rng.next(), t);
    const shape = template(kind, t.comboSpacing);
    if (x + shape.length > end) break;
    segments.push({ kind, x, length: shape.length });
    for (const piece of shape.pieces) {
      const px = x + piece.dx;
      obstacles.push({
        id: obstacles.length,
        kind: piece.kind,
        x: px,
        rect: obstacleRect(piece.kind, px),
      });
    }
    canSpots.push(x + shape.canDx);
    x += shape.length + rng.int(t.gap[0], t.gap[1]);
  }
  const canX = canSpots[Math.floor(canSpots.length / 2)];
  const last = segments.at(-1);
  if (canX === undefined || last === undefined)
    throw new Error('vet-escape: the corridor is empty');
  return {
    segments,
    obstacles,
    can: { x: canX, y: FLOOR_Y - CAN_LIFT },
    doorX: last.x + last.length + RUN_OUT,
  };
}

export interface Corridor {
  readonly kind: 'corridor';
  /** Built from seed and difficulty (left out of the hash). */
  readonly course: CorridorCourse;
  readonly solids: Solids;
  trolley: Vehicle;
}

export type CorridorEvent = CatEvent | { readonly type: 'doorReached'; readonly x: number };

export function createCorridor(seed: number, t: VetEscapeBalance): { room: Corridor; cat: Cat } {
  const course = buildCorridor(seed, t);
  const solids = corridorSolids(course.doorX);
  const trolley = createVehicle(CORRIDOR_START_X, FLOOR_Y, TROLLEY, solids, t.band.cruise);
  return { room: { kind: 'corridor', course, solids, trolley }, cat: createRider(trolley) };
}

/** The trolley's front edge (the front door is measured by it). */
export const trolleyFront = (room: Corridor): number => room.trolley.body.x + room.trolley.body.w;

/** The obstacle the trolley or the cat touches, if any. */
export function crashInto(room: Corridor, cat: Cat): CorridorObstacle | null {
  const boxes = [bodyRect(room.trolley.body), bodyRect(cat.body)];
  return room.course.obstacles.find((o) => boxes.some((b) => overlaps(b, o.rect))) ?? null;
}

/** One step of the corridor: the trolley rolls; touching an obstacle is a catch; the door the exit. */
export function stepCorridor(
  room: Corridor,
  cat: Cat,
  input: GameInput,
  t: VetEscapeBalance,
  events: CorridorEvent[],
): SectionOutcome {
  events.push(...stepRider(cat, room.trolley, t.band, input, room.solids));
  const crash = crashInto(room, cat);
  if (crash !== null) return { kind: 'caught', cause: crash.kind };
  if (trolleyFront(room) >= room.course.doorX) {
    events.push({ type: 'doorReached', x: room.course.doorX });
    return { kind: 'exit' };
  }
  return { kind: 'none' };
}
