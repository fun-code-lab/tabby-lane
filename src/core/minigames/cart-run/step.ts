// The rules of Trolley Dash (FR-20), one step at a time. The cat rides a shopping trolley down the
// car park ramp (`ride` mode): right pushes and left brakes within the level's speed band, jump
// hops the trolley over cones and kerbs, down ducks under barriers. A puddle slows the trolley
// down. A reversing car shows its lights for the warning time, then backs out across the lane,
// waits and pulls back in. Touching a cone, a kerb, a barrier or a car in the lane is a wobble;
// the third wobble tips the trolley over (fail). The trolley's front reaching the gate is the clear.
import type { CartRunBalance } from '../../balance/cart-run';
import {
  CAR_REVERSE_STEPS,
  CART_RUN_BALANCE,
  PUDDLE_DRAG,
  WOBBLE_LIMIT,
  WOBBLE_STEPS,
} from '../../balance/cart-run';
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { Cat, CatEvent, Vehicle } from '../../cat/controller';
import { createRider, createVehicle, stepRider } from '../../cat/controller';
import type { CanCollectedEvent, SetbackEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import type { Rect } from '../../math/rect';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { Solids } from '../../physics/solids';
import type { Course } from './course';
import { buildCourse } from './course';
import type { ObstacleKind } from './world';
import { canRect, carRect, GROUND_Y, rampSolids, START_X, TROLLEY } from './world';

export type Phase = 'ride' | 'cleared' | 'tipped';

/**
 * A car's stage: in its bay; lights on (the warning); backing out into the lane, waiting there;
 * pulling back into its bay; back in it for good.
 */
export type CarPhase = 'parked' | 'lights' | 'out' | 'back' | 'done';

export interface CarState {
  phase: CarPhase;
  /** Steps since the phase began. */
  phaseStep: number;
  /** How far out of its bay: 0 parked, 1 right across the lane. */
  depth: number;
  /** Already wobbled the trolley (a thing is touched once). */
  hit: boolean;
}

export interface CartRunState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  /** Built from seed and difficulty (left out of the hash, `hashCartRun`). */
  readonly course: Course;
  readonly solids: Solids;
  steps: number;
  phase: Phase;
  trolley: Vehicle;
  cat: Cat;
  wobbles: number;
  /** Steps left of the current wobble (no control, nothing else wobbles the trolley). */
  wobbleLeft: number;
  /** One flag per obstacle of the course: touched already. */
  hit: boolean[];
  cars: CarState[];
  /** The puddle the trolley's wheels are in, or -1. */
  puddle: number;
  /** One flag per can of the course. */
  cans: boolean[];
}

export type CartRunEvent =
  | CatEvent
  | CanCollectedEvent
  | SetbackEvent
  | { readonly type: 'carLights'; readonly car: number; readonly x: number }
  | { readonly type: 'carReversing'; readonly car: number; readonly x: number }
  | { readonly type: 'carReturning'; readonly car: number; readonly x: number }
  | { readonly type: 'carParked'; readonly car: number; readonly x: number }
  | { readonly type: 'splashed'; readonly puddle: number; readonly x: number; readonly y: number }
  | {
      readonly type: 'wobbled';
      readonly what: ObstacleKind | 'car';
      /** Wobbles so far, this one included. */
      readonly wobbles: number;
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'tipped'; readonly x: number; readonly y: number }
  | { readonly type: 'gateReached'; readonly x: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const CART_RUN_EVENT_TYPES: readonly CartRunEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'carLights',
  'carReversing',
  'carReturning',
  'carParked',
  'splashed',
  'wobbled',
  'setback',
  'tipped',
  'canCollected',
  'gateReached',
];

export const tuningOf = (s: Pick<CartRunState, 'difficulty'>): CartRunBalance =>
  byDifficulty(CART_RUN_BALANCE, s.difficulty);

const isRange = (r: readonly [number, number], min: number): boolean =>
  Number.isInteger(r[0]) && Number.isInteger(r[1]) && r[0] >= min && r[0] <= r[1];

/** Throws on a balance entry the rules cannot play. */
export function checkCartRunTuning(t: CartRunBalance): void {
  const problems: string[] = [];
  if (!Number.isInteger(t.timeLimitSteps) || t.timeLimitSteps <= 0) problems.push('timeLimitSteps');
  const { min, cruise, max } = t.band;
  if (!(min > 0 && min <= cruise && cruise <= max)) problems.push('band');
  if (!(t.courseLength > 0)) problems.push('courseLength');
  if (!isRange(t.gap, 0)) problems.push('gap');
  if (!(t.comboSpacing > 0)) problems.push('comboSpacing');
  if (!Object.values(t.weights).some((w) => w > 0) || Object.values(t.weights).some((w) => w < 0))
    problems.push('weights');
  if (!Number.isInteger(t.warningSteps) || t.warningSteps < 1) problems.push('warningSteps');
  if (!Number.isInteger(t.carOutSteps) || t.carOutSteps < 0) problems.push('carOutSteps');
  if (!Number.isInteger(t.reactSteps) || t.reactSteps < 0) problems.push('reactSteps');
  if (!Number.isInteger(t.carSlack) || t.carSlack < 0) problems.push('carSlack');
  if (problems.length > 0) throw new Error(`invalid cart-run tuning: ${problems.join(', ')}`);
}

export function createCartRun(seed: number, difficulty: Difficulty): CartRunState {
  const t = byDifficulty(CART_RUN_BALANCE, difficulty);
  checkCartRunTuning(t);
  const course = buildCourse(seed, t);
  const solids = rampSolids(course.gateX);
  const trolley = createVehicle(START_X, GROUND_Y, TROLLEY, solids, t.band.cruise);
  return {
    seed,
    difficulty,
    course,
    solids,
    steps: 0,
    phase: 'ride',
    trolley,
    cat: createRider(trolley),
    wobbles: 0,
    wobbleLeft: 0,
    hit: course.obstacles.map(() => false),
    cars: course.cars.map(() => ({ phase: 'parked', phaseStep: 0, depth: 0, hit: false })),
    puddle: -1,
    cans: course.cans.map(() => false),
  };
}

/** The trolley's front edge (the gate and the cars' triggers are measured by it). */
export const trolleyFront = (s: CartRunState): number => s.trolley.body.x + s.trolley.body.w;

/** Whether car `car` blocks the lane now: at least half way out of its bay. */
export const carBlocks = (car: CarState): boolean =>
  (car.phase === 'out' || car.phase === 'back') && car.depth >= 0.5;

function advanceCar(
  s: CartRunState,
  index: number,
  t: CartRunBalance,
  events: CartRunEvent[],
): void {
  const car = s.cars[index];
  const def = s.course.cars[index];
  if (car === undefined || def === undefined) return;
  const next = (phase: CarPhase): void => {
    car.phase = phase;
    car.phaseStep = 0;
  };
  switch (car.phase) {
    case 'parked':
      if (trolleyFront(s) >= def.triggerX) {
        next('lights');
        events.push({ type: 'carLights', car: index, x: def.x });
      }
      break;
    case 'lights':
      car.phaseStep++;
      if (car.phaseStep >= t.warningSteps) {
        next('out');
        events.push({ type: 'carReversing', car: index, x: def.x });
      }
      break;
    case 'out':
      car.phaseStep++;
      if (car.phaseStep >= CAR_REVERSE_STEPS + t.carOutSteps) {
        next('back');
        events.push({ type: 'carReturning', car: index, x: def.x });
      }
      break;
    case 'back':
      car.phaseStep++;
      if (car.phaseStep >= CAR_REVERSE_STEPS) {
        next('done');
        events.push({ type: 'carParked', car: index, x: def.x });
      }
      break;
    case 'done':
      break;
  }
  car.depth =
    car.phase === 'out'
      ? Math.min(1, car.phaseStep / CAR_REVERSE_STEPS)
      : car.phase === 'back'
        ? Math.max(0, 1 - car.phaseStep / CAR_REVERSE_STEPS)
        : 0;
}

/** The trolley's wheels in a puddle slow it down; entering one splashes. */
function roll(s: CartRunState, t: CartRunBalance, events: CartRunEvent[]): void {
  const body = s.trolley.body;
  const centre = body.x + body.w / 2;
  const index = body.grounded
    ? s.course.puddles.findIndex((p) => centre >= p.x && centre <= p.x + p.w)
    : -1;
  if (index >= 0) {
    if (index !== s.puddle)
      events.push({ type: 'splashed', puddle: index, x: centre, y: GROUND_Y });
    s.trolley.speed = Math.max(t.band.min, s.trolley.speed - PUDDLE_DRAG);
  }
  s.puddle = index;
}

/** Touching an obstacle or a car in the lane wobbles the trolley (once per thing). */
function touch(s: CartRunState, t: CartRunBalance, events: CartRunEvent[]): void {
  if (s.wobbleLeft > 0) return;
  const boxes: readonly Rect[] = [bodyRect(s.trolley.body), bodyRect(s.cat.body)];
  const touches = (r: Rect): boolean => boxes.some((b) => overlaps(b, r));
  let what: ObstacleKind | 'car' | null = null;
  for (const o of s.course.obstacles) {
    if (s.hit[o.id] !== true && touches(o.rect)) {
      s.hit[o.id] = true;
      what = o.kind;
      break;
    }
  }
  for (let index = 0; what === null && index < s.course.cars.length; index++) {
    const def = s.course.cars[index];
    const car = s.cars[index];
    if (def === undefined || car === undefined || car.hit || !carBlocks(car)) continue;
    if (touches(carRect(def.x))) {
      car.hit = true;
      what = 'car';
    }
  }
  if (what === null) return;
  s.wobbles++;
  s.wobbleLeft = WOBBLE_STEPS;
  s.trolley.speed = t.band.min;
  const body = s.trolley.body;
  const x = body.x + body.w / 2;
  const y = body.y + body.h;
  events.push({ type: 'wobbled', what, wobbles: s.wobbles, x, y }, { type: 'setback', x, y });
  if (s.wobbles >= WOBBLE_LIMIT) {
    s.phase = 'tipped';
    events.push({ type: 'tipped', x, y });
  }
}

function collect(s: CartRunState, events: CartRunEvent[]): void {
  const boxes = [bodyRect(s.trolley.body), bodyRect(s.cat.body)];
  s.course.cans.forEach((can, index) => {
    if (s.cans[index] === true) return;
    const r = canRect(can);
    if (boxes.some((b) => overlaps(b, r))) {
      s.cans[index] = true;
      events.push({ type: 'canCollected', index, x: can.x, y: can.y });
    }
  });
}

export function stepCartRun(s: CartRunState, input: GameInput): CartRunEvent[] {
  const events: CartRunEvent[] = [];
  if (s.phase !== 'ride') return events;
  const t = tuningOf(s);
  s.steps++;
  // While it wobbles the cat holds on: no control.
  const control = s.wobbleLeft > 0 ? NO_INPUT : input;
  if (s.wobbleLeft > 0) s.wobbleLeft--;
  events.push(...stepRider(s.cat, s.trolley, t.band, control, s.solids));
  roll(s, t, events);
  s.course.cars.forEach((_, index) => {
    advanceCar(s, index, t, events);
  });
  touch(s, t, events);
  collect(s, events);
  // A trolley tipped by this step's wobble is not cleared by it.
  if (s.wobbles < WOBBLE_LIMIT && trolleyFront(s) >= s.course.gateX) {
    s.phase = 'cleared';
    events.push({ type: 'gateReached', x: s.course.gateX });
  }
  return events;
}

/** Share of the ramp rolled so far, for the HUD (FR-5). */
export function cartRunProgress(s: CartRunState): number {
  const from = START_X + TROLLEY.w / 2;
  return Math.max(0, Math.min(1, (trolleyFront(s) - from) / (s.course.gateX - from)));
}

export function cartRunResult(s: CartRunState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: s.course.cans.length,
    mastery: cleared && s.wobbles === 0,
    steps: s.steps,
    score: s.wobbles,
  };
}
