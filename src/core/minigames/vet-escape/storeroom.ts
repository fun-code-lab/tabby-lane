// Section 2 of Vet Escape (FR-22): the storeroom, crossed by jumping from shelving unit to shelving
// unit. The vet nurse restocks down on the floor, so a cat that touches it is caught. Boxes wait on
// the top shelf over some units (`boxShelves`): each wobbles for `boxWarnSteps` (the announcement),
// then falls onto its unit with the cat's gravity; a falling box that hits the cat knocks it down
// (caught). A box then lies on its unit, harmless, and is gone. Box schedules are rolled from the
// seed and never depend on the cat. Plain data only, so a state can be cloned and hashed.
import type { BoxShelfId, Range, VetEscapeBalance } from '../../balance/vet-escape';
import { BOX_GRAVITY, BOX_LIE_STEPS } from '../../balance/vet-escape';
import type { Cat, CatEvent } from '../../cat/controller';
import { catFeetX, createCat, stepCat } from '../../cat/controller';
import type { GameInput } from '../../game-input';
import type { Rect } from '../../math/rect';
import { overlaps } from '../../math/rect';
import { createRng } from '../../math/rng';
import { bodyRect } from '../../physics/body';
import type { SectionOutcome } from './waiting';
import {
  BOX_FROM_Y,
  BOX_SIZE,
  boxRestY,
  boxX,
  FLOOR_Y,
  shelfById,
  STOREROOM_EXIT_X,
  STOREROOM_SOLIDS,
  STOREROOM_START_X,
} from './world';

/** Waiting on the top shelf; wobbling (the warning); falling (the only phase that hits); lying. */
export type BoxPhase = 'idle' | 'wobble' | 'falling' | 'lying';

export interface FallingBox {
  readonly shelf: BoxShelfId;
  phase: BoxPhase;
  phaseStep: number;
  /** How long the current phase lasts (`falling`: until it lands). */
  phaseLength: number;
  /** Boxes dropped so far (feeds the rolls of the idle gaps). */
  drops: number;
  /** Top of the box and its speed. */
  y: number;
  vy: number;
}

export interface Storeroom {
  readonly kind: 'storeroom';
  /** Seed of this try at the room (`roomSeed`): every box is rolled from it. */
  readonly seed: number;
  boxes: FallingBox[];
}

export type StoreroomEvent =
  | CatEvent
  | {
      readonly type: 'boxWobble';
      readonly shelf: BoxShelfId;
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'boxFall'; readonly shelf: BoxShelfId; readonly x: number; readonly y: number }
  | {
      readonly type: 'boxLanded';
      readonly shelf: BoxShelfId;
      readonly x: number;
      readonly y: number;
    };

const roll = (seed: number, label: string, [min, max]: Range): number =>
  createRng(seed).fork(`vet-escape:${label}`).int(min, max);

/** Throws on a storeroom table the rules cannot play: a box must wobble for at least one step. */
export function checkStoreroomTuning(t: VetEscapeBalance): void {
  const range = ([min, max]: Range): boolean =>
    Number.isInteger(min) && Number.isInteger(max) && min >= 0 && max >= min;
  const ok =
    Number.isInteger(t.boxWarnSteps) &&
    t.boxWarnSteps >= 1 &&
    range(t.boxFirst) &&
    range(t.boxGap) &&
    new Set(t.boxShelves).size === t.boxShelves.length;
  if (!ok) throw new Error('vet-escape: bad storeroom tuning');
}

function createBox(shelf: BoxShelfId, seed: number, t: VetEscapeBalance): FallingBox {
  return {
    shelf,
    phase: 'idle',
    phaseStep: 0,
    phaseLength: roll(seed, `box:${shelf}:first`, t.boxFirst),
    drops: 0,
    y: BOX_FROM_Y,
    vy: 0,
  };
}

export function createStoreroom(seed: number, t: VetEscapeBalance): Storeroom {
  return { kind: 'storeroom', seed, boxes: t.boxShelves.map((id) => createBox(id, seed, t)) };
}

export const createStoreroomCat = (): Cat =>
  createCat(STOREROOM_START_X, shelfById('doorstep').top, STOREROOM_SOLIDS, { facing: 1 });

/** Advances a box by one step; returns the event of a phase it entered, if any. */
export function stepBox(b: FallingBox, seed: number, t: VetEscapeBalance): StoreroomEvent | null {
  const shelf = shelfById(b.shelf);
  const x = boxX(shelf);
  b.phaseStep++;
  if (b.phase === 'falling') {
    b.vy += BOX_GRAVITY;
    b.y = Math.min(boxRestY(shelf), b.y + b.vy);
    if (b.y < boxRestY(shelf)) return null;
    b.phase = 'lying';
    b.phaseStep = 1;
    b.phaseLength = BOX_LIE_STEPS;
    b.vy = 0;
    return { type: 'boxLanded', shelf: b.shelf, x, y: shelf.top };
  }
  if (b.phaseStep <= b.phaseLength) return null;
  b.phaseStep = 1;
  if (b.phase === 'idle') {
    b.drops++;
    b.phase = 'wobble';
    b.phaseLength = t.boxWarnSteps;
    return { type: 'boxWobble', shelf: b.shelf, x, y: BOX_FROM_Y + BOX_SIZE };
  }
  if (b.phase === 'wobble') {
    b.phase = 'falling';
    b.phaseLength = 0;
    b.y = BOX_FROM_Y;
    b.vy = 0;
    return { type: 'boxFall', shelf: b.shelf, x, y: BOX_FROM_Y + BOX_SIZE };
  }
  // Lying: gone; a new box waits on the top shelf until the next drop.
  b.phase = 'idle';
  b.phaseLength = roll(seed, `box:${b.shelf}:${b.drops}`, t.boxGap);
  b.y = BOX_FROM_Y;
  if (b.phaseLength === 0) return stepBox(b, seed, t);
  return null;
}

/** The box a falling box hits with, or `null` when it cannot hit. */
export function boxHitRect(b: FallingBox): Rect | null {
  if (b.phase !== 'falling') return null;
  const x = boxX(shelfById(b.shelf));
  return { x: x - BOX_SIZE / 2, y: b.y, w: BOX_SIZE, h: BOX_SIZE };
}

/** The cat stands on the storeroom floor (not on a shelf). */
export const onFloor = (cat: Cat): boolean =>
  cat.body.grounded && cat.body.y + cat.body.h >= FLOOR_Y - 1e-6;

/**
 * One step of the storeroom: the cat moves, the boxes follow their schedules; a falling box on the
 * cat or the cat on the floor is a catch; the far door is the exit.
 */
export function stepStoreroom(
  room: Storeroom,
  cat: Cat,
  input: GameInput,
  t: VetEscapeBalance,
  events: StoreroomEvent[],
): SectionOutcome {
  events.push(...stepCat(cat, input, STOREROOM_SOLIDS));
  for (const b of room.boxes) {
    const e = stepBox(b, room.seed, t);
    if (e !== null) events.push(e);
  }
  const rect = bodyRect(cat.body);
  for (const b of room.boxes) {
    const hit = boxHitRect(b);
    if (hit !== null && overlaps(rect, hit)) return { kind: 'caught', cause: 'box' };
  }
  if (onFloor(cat)) return { kind: 'caught', cause: 'floor' };
  if (catFeetX(cat) >= STOREROOM_EXIT_X) return { kind: 'exit' };
  return { kind: 'none' };
}
