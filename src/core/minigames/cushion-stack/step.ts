// The rules of Cushion Tower (FR-18), one step at a time. A treat sits on a high shelf. The cat
// pushes cushions, a basket and a heavy stool along the floor and the furniture (`physics/push.ts`:
// one cell per push, never pulled), drops them off ledges so that they stack, and climbs the stack.
// A ball rolls and cannot be stacked. Touching the treat clears the room; the attempt's time limit
// is the owner coming home, announced by footsteps and then the keys in the door.
import type { BodyKind, CushionStackBalance } from '../../balance/cushion-stack';
import {
  BALL,
  BODY_FALL,
  CUSHION_STACK_BALANCE,
  OWNER_FOOTSTEPS_STEPS,
  OWNER_KEYS_STEPS,
  PUSH_SPEED,
} from '../../balance/cushion-stack';
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { Cat, CatEvent } from '../../cat/controller';
import { catFeetX, catFeetY, createCat, stepCat } from '../../cat/controller';
import type { CanCollectedEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { createRng } from '../../math/rng';
import { overlaps } from '../../math/rect';
import { bodyRect, createBody } from '../../physics/body';
import type { PushDir, Pushable, PushRefusal } from '../../physics/push';
import { settlePushable, stepPush } from '../../physics/push';
import type { Ball, BallEvent } from './ball';
import { createBall, stepBall } from './ball';
import type { Layout } from './layouts';
import {
  BODY_SIZE,
  canRect,
  checkLayout,
  FLOOR_Y,
  LAYOUTS,
  layoutSolids,
  treatRect,
} from './layouts';

export type Phase = 'play' | 'cleared';

/** A pushable body of the room. */
export interface StackBody extends Pushable {
  readonly kind: BodyKind;
}

/** How far the owner is (FR-18: the time limit is the owner coming home). */
export type OwnerStage = 'away' | 'footsteps' | 'keys';

export interface CushionStackState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  cat: Cat;
  bodies: StackBody[];
  ball: Ball;
  /** Pushes so far (one per cell a body moved; FR-18 mastery: ≤ par). */
  pushes: number;
  /** The body the cat leant on without moving it last step, or -1 (a push refused once). */
  leaning: number;
  /** One flag per can of the room. */
  cans: boolean[];
  /** Highest feet line the cat has stood on (the HUD's goal bar). */
  bestY: number;
  owner: OwnerStage;
}

export type CushionStackEvent =
  | CatEvent
  | BallEvent
  | CanCollectedEvent
  | {
      /** A push started: body `index` moves one cell towards `dir`; `pushes` is the new count. */
      readonly type: 'pushed';
      readonly index: number;
      readonly kind: BodyKind;
      readonly dir: PushDir;
      readonly x: number;
      readonly y: number;
      readonly pushes: number;
    }
  | {
      /** The cat leans on a body that will not move: something is in the way or on top of it. */
      readonly type: 'pushRefused';
      readonly index: number;
      readonly kind: BodyKind;
      readonly reason: Exclude<PushRefusal, 'unsettled'>;
      readonly x: number;
      readonly y: number;
    }
  | {
      /** A body went over a ledge. */
      readonly type: 'bodyFell';
      readonly index: number;
      readonly kind: BodyKind;
      readonly x: number;
      readonly y: number;
    }
  | {
      /** A body landed; `on` is the body it is stacked on, or `null`. */
      readonly type: 'bodyLanded';
      readonly index: number;
      readonly kind: BodyKind;
      readonly x: number;
      readonly y: number;
      readonly fallHeight: number;
      readonly on: number | null;
    }
  | { readonly type: 'ownerFootsteps' }
  | { readonly type: 'ownerKeys' }
  | { readonly type: 'treatGrabbed'; readonly x: number; readonly y: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const CUSHION_STACK_EVENT_TYPES: readonly CushionStackEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'pushed',
  'pushRefused',
  'bodyFell',
  'bodyLanded',
  'ballKicked',
  'ballBounced',
  'canCollected',
  'ownerFootsteps',
  'ownerKeys',
  'treatGrabbed',
];

export const tuningOf = (s: CushionStackState): CushionStackBalance =>
  byDifficulty(CUSHION_STACK_BALANCE, s.difficulty);

export const layoutOf = (s: CushionStackState): Layout => LAYOUTS[tuningOf(s).layout];

/** Throws when a balance table is broken (called when an attempt is created). */
export function checkCushionStackTuning(t: CushionStackBalance): void {
  if (!Object.hasOwn(LAYOUTS, t.layout)) throw new Error(`unknown layout "${t.layout}"`);
  if (!(Number.isInteger(t.timeLimitSteps) && t.timeLimitSteps > OWNER_FOOTSTEPS_STEPS)) {
    throw new Error(`invalid timeLimitSteps ${t.timeLimitSteps}`);
  }
  checkLayout(LAYOUTS[t.layout]);
}

/** The bodies of a room where they start, resting. */
export function createBodies(layout: Layout): StackBody[] {
  const solids = layoutSolids(layout);
  const bodies: StackBody[] = layout.bodies.map((b) => {
    const { w, h } = BODY_SIZE[b.kind];
    return {
      kind: b.kind,
      body: createBody(b.x, b.y - h, w, h),
      speed: PUSH_SPEED[b.kind],
      move: null,
    };
  });
  for (const b of bodies) settlePushable(b, solids, bodies);
  bodies.forEach((b, i) => {
    if (!b.body.grounded) throw new Error(`${layout.id}: body ${i} (${b.kind}) does not rest`);
  });
  return bodies;
}

export function createCushionStack(seed: number, difficulty: Difficulty): CushionStackState {
  const tuning = byDifficulty(CUSHION_STACK_BALANCE, difficulty);
  checkCushionStackTuning(tuning);
  const layout = LAYOUTS[tuning.layout];
  const solids = layoutSolids(layout);
  const ballX = createRng(seed).fork('cushion-stack:ball').pick(layout.ballSpots);
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    cat: createCat(layout.startX, FLOOR_Y, solids, { facing: 1 }),
    bodies: createBodies(layout),
    ball: createBall(ballX, FLOOR_Y, solids),
    pushes: 0,
    leaning: -1,
    cans: layout.cans.map(() => false),
    bestY: FLOOR_Y,
    owner: 'away',
  };
}

const kindAt = (s: CushionStackState, index: number): BodyKind =>
  s.bodies[index]?.kind ?? 'cushion';

/** Pushes, refusals and what the bodies did this step, as minigame events. */
function pushEvents(
  s: CushionStackState,
  started: number,
  refused: { index: number; reason: PushRefusal } | null,
  dir: PushDir | 0,
  events: CushionStackEvent[],
): void {
  const at = { x: catFeetX(s.cat), y: catFeetY(s.cat) };
  if (started >= 0 && dir !== 0) {
    s.pushes++;
    events.push({
      type: 'pushed',
      index: started,
      kind: kindAt(s, started),
      dir,
      ...at,
      pushes: s.pushes,
    });
  }
  const leaning = refused?.index ?? -1;
  if (refused !== null && refused.reason !== 'unsettled' && leaning !== s.leaning) {
    events.push({
      type: 'pushRefused',
      index: refused.index,
      kind: kindAt(s, refused.index),
      reason: refused.reason,
      ...at,
    });
  }
  s.leaning = leaning;
}

/** Cans, the treat and the best height, after everything has moved. */
function reach(s: CushionStackState, layout: Layout, events: CushionStackEvent[]): void {
  const { body } = s.cat;
  if (body.grounded) s.bestY = Math.min(s.bestY, catFeetY(s.cat));
  const rect = bodyRect(body);
  layout.cans.forEach((can, index) => {
    if (!s.cans[index] && overlaps(rect, canRect(can))) {
      s.cans[index] = true;
      events.push({ type: 'canCollected', index, x: can.x, y: can.y });
    }
  });
  if (overlaps(rect, treatRect(layout.treat))) {
    s.phase = 'cleared';
    events.push({ type: 'treatGrabbed', x: catFeetX(s.cat), y: catFeetY(s.cat) });
  }
}

/** The owner's telegraph: footsteps, then the keys, before the time limit. */
function owner(s: CushionStackState, events: CushionStackEvent[]): void {
  const left = tuningOf(s).timeLimitSteps - s.steps;
  if (s.owner === 'away' && left <= OWNER_FOOTSTEPS_STEPS) {
    s.owner = 'footsteps';
    events.push({ type: 'ownerFootsteps' });
  }
  if (s.owner === 'footsteps' && left <= OWNER_KEYS_STEPS) {
    s.owner = 'keys';
    events.push({ type: 'ownerKeys' });
  }
}

export function stepCushionStack(s: CushionStackState, input: GameInput): CushionStackEvent[] {
  const events: CushionStackEvent[] = [];
  if (s.phase === 'cleared') return events;
  s.steps++;
  const layout = layoutOf(s);
  const solids = layoutSolids(layout);

  const sideways = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  // A cat pressing jump while it leans on a body climbs it instead of pushing it.
  const dir: PushDir | 0 = input.jumpPressed ? 0 : sideways > 0 ? 1 : sideways < 0 ? -1 : 0;
  let catEvents: CatEvent[] = [];
  const push = stepPush(s.bodies, solids, s.cat.body, dir, BODY_FALL, (all) => {
    catEvents = stepCat(s.cat, input, all);
  });
  pushEvents(s, push.started, push.refused, dir, events);
  for (const e of push.events) events.push({ ...e, kind: kindAt(s, e.index) });
  events.push(...catEvents);
  events.push(...stepBall(s.ball, s.cat.body, s.cat.facing, s.bodies, solids, BALL));
  reach(s, layout, events);
  owner(s, events);
  return events;
}

export function cushionStackResult(s: CushionStackState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: s.cans.length,
    mastery: cleared && s.pushes <= layoutOf(s).par,
    steps: s.steps,
    score: s.pushes,
  };
}

/** How high the cat has climbed, from the floor to the treat's shelf (the HUD's goal bar). */
export function cushionStackProgress(s: CushionStackState): number {
  if (s.phase === 'cleared') return 1;
  const goal = FLOOR_Y - layoutOf(s).treat.y;
  return Math.min(1, Math.max(0, (FLOOR_Y - s.bestY) / goal));
}
