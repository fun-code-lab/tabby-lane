// The rules of Kitten Daycare (FR-12), one step at a time. Kittens wander towards points of
// interest, hazards among them. Action picks one up by the scruff (one at a time; the cat walks
// in `carry` mode) and drops it in the basket, or sets it down elsewhere. A kitten that reaches a
// hazard is lost; one more lost than the level allows is a fail. Surviving the time is the clear
// (the attempt decides that: `survival`).
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { KittensBalance } from '../../balance/kittens';
import { DROP_REACH, KITTENS_BALANCE, MASTERY_RESCUES, PICK_REACH } from '../../balance/kittens';
import type { Cat, CatEvent } from '../../cat/controller';
import { catFeetX, catFeetY, createCat, stepCat } from '../../cat/controller';
import type { CanCollectedEvent, SetbackEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import type { Rect } from '../../math/rect';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { Kitten, KittenEvent } from './kittens';
import {
  checkKittensTuning,
  createKitten,
  kittenRect,
  putInBasket,
  setDown,
  stepKitten,
} from './kittens';
import { BASKET, CANS, canRect, SOLIDS, START_X, FLOOR_Y } from './world';

export type Phase = 'play' | 'failed';

export interface KittensState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  cat: Cat;
  kittens: Kitten[];
  /** Index of the kitten in the cat's mouth, or `null`. */
  carrying: number | null;
  /** Kittens dropped in the basket in this attempt. */
  rescues: number;
  /** Times a kitten was lost in this attempt (a lost kitten comes back, the loss stays). */
  lost: number;
  /** One flag per can of `CANS`. */
  cans: boolean[];
}

export type KittensEvent =
  | CatEvent
  | KittenEvent
  | SetbackEvent
  | CanCollectedEvent
  | {
      readonly type: 'kittenPicked';
      readonly kitten: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'kittenPutDown';
      readonly kitten: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'kittenRescued';
      readonly kitten: number;
      readonly x: number;
      readonly y: number;
      /** Rescues so far, this one included. */
      readonly rescues: number;
    };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const KITTENS_EVENT_TYPES: readonly KittensEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'kittenCurious',
  'kittenSniff',
  'kittenHopOut',
  'kittenReturned',
  'kittenLost',
  'kittenPicked',
  'kittenPutDown',
  'kittenRescued',
  'setback',
  'canCollected',
];

export const tuningOf = (s: KittensState): KittensBalance =>
  byDifficulty(KITTENS_BALANCE, s.difficulty);

export function createKittens(seed: number, difficulty: Difficulty): KittensState {
  const tuning = byDifficulty(KITTENS_BALANCE, difficulty);
  checkKittensTuning(tuning);
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    cat: createCat(START_X, FLOOR_Y, SOLIDS, { facing: 1 }),
    kittens: Array.from({ length: tuning.kittens }, (_, id) => createKitten(id, seed, tuning)),
    carrying: null,
    rescues: 0,
    lost: 0,
    cans: CANS.map(() => false),
  };
}

/** The box the cat reaches with its mouth: its hitbox widened by `PICK_REACH` on each side. */
export function reachRect(s: KittensState): Rect {
  const r = bodyRect(s.cat.body);
  return { x: r.x - PICK_REACH, y: r.y, w: r.w + 2 * PICK_REACH, h: r.h };
}

/** Whether the cat is close enough to the basket to drop a kitten in it. */
export function atBasket(s: KittensState): boolean {
  const r = bodyRect(s.cat.body);
  const zone = {
    x: BASKET.x - DROP_REACH,
    y: BASKET.y - DROP_REACH,
    w: BASKET.w + 2 * DROP_REACH,
    h: BASKET.h + 2 * DROP_REACH,
  };
  return overlaps(r, zone);
}

/** Kittens the cat can pick up now: free (wandering or sniffing) and within reach. */
export function kittensInReach(s: KittensState): Kitten[] {
  const reach = reachRect(s);
  return s.kittens.filter(
    (k) => (k.mode === 'wander' || k.mode === 'sniff') && overlaps(reach, kittenRect(k)),
  );
}

/** Where a carried kitten hangs: from the cat's mouth, in front of it. */
const MOUTH_DX = 8;
const MOUTH_DY = 8;
function holdCarried(s: KittensState): void {
  if (s.carrying === null) return;
  const k = s.kittens[s.carrying];
  if (k === undefined) return;
  k.x = catFeetX(s.cat) + s.cat.facing * MOUTH_DX;
  k.y = catFeetY(s.cat) - MOUTH_DY;
  k.facing = s.cat.facing;
}

/** Adds a kitten's event; a loss is counted and is a setback (FR-5's comic reaction). */
function record(s: KittensState, e: KittenEvent, events: KittensEvent[]): void {
  events.push(e);
  if (e.type === 'kittenLost') {
    s.lost++;
    events.push({ type: 'setback', x: e.x, y: e.y });
  }
}

/** Action: pick up the nearest kitten in reach, or drop the carried one (in the basket if there). */
function act(s: KittensState, events: KittensEvent[]): void {
  const tuning = tuningOf(s);
  const at = { x: catFeetX(s.cat), y: catFeetY(s.cat) };
  if (s.carrying !== null) {
    const k = s.kittens[s.carrying];
    s.carrying = null;
    s.cat.baseMode = 'platform';
    if (k === undefined) return;
    if (atBasket(s)) {
      putInBasket(k, s.seed, tuning);
      s.rescues++;
      events.push({ type: 'kittenRescued', kitten: k.id, x: k.x, y: k.y, rescues: s.rescues });
    } else {
      events.push({ type: 'kittenPutDown', kitten: k.id, ...at });
      const x = at.x + s.cat.facing * MOUTH_DX;
      for (const e of setDown(k, x, s.seed, tuning, false)) record(s, e, events);
    }
    return;
  }
  const near = kittensInReach(s);
  let best: Kitten | undefined;
  for (const k of near) {
    if (best === undefined || Math.abs(k.x - at.x) < Math.abs(best.x - at.x)) best = k;
  }
  if (best === undefined) return;
  best.mode = 'carried';
  best.threat = null;
  s.carrying = best.id;
  s.cat.baseMode = 'carry';
  events.push({ type: 'kittenPicked', kitten: best.id, ...at });
}

/** The kittens' own step: timers, walking, and losses. The cat plays no part in it. */
export function advanceKittens(s: KittensState, events: KittensEvent[] = []): KittensEvent[] {
  const tuning = tuningOf(s);
  for (const k of s.kittens) {
    for (const e of stepKitten(k, s.seed, tuning)) record(s, e, events);
  }
  if (s.lost > tuning.lostAllowed) s.phase = 'failed';
  return events;
}

function collect(s: KittensState, events: KittensEvent[]): void {
  const rect = bodyRect(s.cat.body);
  CANS.forEach((can, index) => {
    if (!s.cans[index] && overlaps(rect, canRect(can))) {
      s.cans[index] = true;
      events.push({ type: 'canCollected', index, x: can.x, y: can.y });
    }
  });
}

export function stepKittens(s: KittensState, input: GameInput): KittensEvent[] {
  const events: KittensEvent[] = [];
  if (s.phase === 'failed') return events;
  s.steps++;
  events.push(...stepCat(s.cat, input, SOLIDS));
  // The cat acts before the kittens move: a kitten picked up on the edge of a hazard is saved.
  if (input.actionPressed) act(s, events);
  holdCarried(s);
  advanceKittens(s, events);
  collect(s, events);
  return events;
}

export function kittensResult(s: KittensState): AttemptResult {
  // `cleared` and `steps` are replaced by the attempt (a survival clear is decided by the clock).
  const alive = s.phase !== 'failed';
  return {
    cleared: alive,
    cans: s.cans.filter(Boolean).length,
    cansTotal: CANS.length,
    mastery: alive && s.lost === 0 && s.rescues >= MASTERY_RESCUES,
    steps: s.steps,
    score: s.rescues,
  };
}
