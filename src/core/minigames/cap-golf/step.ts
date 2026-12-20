// The rules of Bottle-Cap Golf (FR-14), one step at a time. Three holes in a row: up and down
// choose one of five angles, left and right the side to swat towards, holding action charges the
// power bar (it rises and falls) and releasing swats. While the cap moves the cat watches; when it
// rests, the cat walks up to it. A cap that stays in the gap under the furniture is holed. The
// three holes must be holed within their par plus the level's allowance, before the time ends.
import type { CapGolfBalance } from '../../balance/cap-golf';
import {
  AIM_ANGLES,
  CAP_GOLF_BALANCE,
  CAT_STAND_DX,
  CAT_WALK_SPEED,
  HOLE_PAUSE_STEPS,
} from '../../balance/cap-golf';
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { CanCollectedEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { hashData } from '../../math/hash';
import type { Cap, CapEvent, Facing } from './cap';
import { isCaptured, isResting, launchCap, restingCap, stepCap } from './cap';
import type { Dog, DogEvent } from './dog';
import { createDog, sendDogAway, stepDog } from './dog';
import type { Course } from './world';
import { courseFor, floorAt, gapCentre, HALL_W, HOLE_COUNT } from './world';

export type Phase =
  /** The cat stands by the resting cap: aim, turn, start charging. */
  | 'aim'
  /** Action is held: the power bar rises and falls. */
  | 'charge'
  /** The cap is moving (swatted or nudged by the dog). */
  | 'roll'
  /** The cat walks up to the resting cap. */
  | 'walk'
  /** The cap is in the gap; the next hole comes after a short pause. */
  | 'holed'
  | 'cleared'
  | 'failed';

export interface CapGolfState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  /** Steps spent in the current phase. */
  phaseSteps: number;
  /** The hole being played, 0 to 2. */
  hole: number;
  cap: Cap;
  /** The cat's feet and the side it swats towards. */
  catX: number;
  catY: number;
  facing: Facing;
  /** Index of `AIM_ANGLES`: 0 is along the floor, 4 the steepest lob. */
  angle: number;
  /** The power bar, 0 to 1, and the way it is moving. */
  power: number;
  powerDir: Facing;
  /** Strokes played on each hole. */
  strokes: number[];
  /** Up and down held in the previous step (an angle changes on the press). */
  heldUp: boolean;
  heldDown: boolean;
  dog: Dog;
  /** One flag per can (one can per hole). */
  cans: boolean[];
}

export type CapGolfEvent =
  | CapEvent
  | DogEvent
  | CanCollectedEvent
  | { readonly type: 'holeStart'; readonly hole: number; readonly x: number; readonly y: number }
  | { readonly type: 'angleChanged'; readonly angle: number }
  | { readonly type: 'facingChanged'; readonly facing: Facing }
  | { readonly type: 'chargeStart'; readonly x: number; readonly y: number }
  | {
      readonly type: 'swat';
      readonly x: number;
      readonly y: number;
      readonly facing: Facing;
      readonly angle: number;
      readonly power: number;
      /** Strokes on this hole, this one included. */
      readonly stroke: number;
    }
  | { readonly type: 'capStop'; readonly x: number; readonly y: number }
  | { readonly type: 'catReady'; readonly x: number; readonly y: number }
  | {
      readonly type: 'capHoled';
      readonly hole: number;
      readonly x: number;
      readonly y: number;
      /** Strokes it took on this hole. */
      readonly strokes: number;
      readonly par: number;
    }
  /** Every stroke allowed is played and the holes are not all holed: the attempt fails. */
  | { readonly type: 'outOfStrokes'; readonly strokes: number; readonly limit: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const CAP_GOLF_EVENT_TYPES: readonly CapGolfEvent['type'][] = [
  'holeStart',
  'angleChanged',
  'facingChanged',
  'chargeStart',
  'swat',
  'capBounce',
  'capLand',
  'capDrop',
  'capStop',
  'catReady',
  'capHoled',
  'dogEnter',
  'dogSniff',
  'dogNudge',
  'dogLeave',
  'canCollected',
  'outOfStrokes',
];

export const tuningOf = (s: CapGolfState): CapGolfBalance =>
  byDifficulty(CAP_GOLF_BALANCE, s.difficulty);

/** The hole being played. */
export const courseOf = (s: CapGolfState): Course => courseFor(s.difficulty, s.hole);

export const parTotal = (tuning: CapGolfBalance): number =>
  tuning.par.reduce((sum, p) => sum + p, 0);

/** The most strokes the clear allows: par of the three holes plus the allowance. */
export const strokeLimit = (s: CapGolfState): number =>
  parTotal(tuningOf(s)) + tuningOf(s).allowance;

export const totalStrokes = (s: CapGolfState): number => s.strokes.reduce((sum, n) => sum + n, 0);

const isInt = (n: number): boolean => Number.isInteger(n);

/** Refuses a broken balance entry. */
export function checkCapGolfTuning(t: CapGolfBalance): void {
  const problems: string[] = [];
  if (!isInt(t.timeLimitSteps) || t.timeLimitSteps <= 0) problems.push('time limit');
  if (t.par.some((p) => !isInt(p) || p < 1)) problems.push('par');
  if (!isInt(t.allowance) || t.allowance < 0) problems.push('allowance');
  if (!(t.powerSpeed > 0 && t.powerSpeed <= 0.5)) problems.push('power speed');
  for (const [name, [min, max]] of [
    ['dog first', t.dogFirst],
    ['dog gap', t.dogGap],
  ] as const) {
    if (!isInt(min) || !isInt(max) || min < 1 || max < min) problems.push(name);
  }
  if (problems.length > 0) throw new Error(`cap-golf tuning: bad ${problems.join(', ')}`);
}

/** The power bar after one more step of charging: up to 1, then back down to 0, and so on. */
export function nextPower(power: number, dir: Facing, speed: number): [number, Facing] {
  const p = power + dir * speed;
  if (p > 1) return [2 - p, -1];
  if (p < 0) return [-p, 1];
  return [p, dir];
}

/** The power after holding action for `steps` steps (the press included) from an empty bar. */
export function powerAfter(steps: number, speed: number): number {
  let power = 0;
  let dir: Facing = 1;
  for (let i = 0; i < steps; i++) [power, dir] = nextPower(power, dir, speed);
  return power;
}

/** The side of the cap facing the gap. */
const towardGap = (course: Course, x: number): Facing => (x <= gapCentre(course) ? 1 : -1);

const STAND_MIN = 10;
/** Where the cat stands to swat the cap towards `facing`. */
export function standX(capX: number, facing: Facing): number {
  const x = capX - facing * CAT_STAND_DX;
  return Math.min(HALL_W - STAND_MIN, Math.max(STAND_MIN, x));
}

/** The cat's feet height at `x` next to the cap: on the floor, or on the furniture with the cap. */
function standY(course: Course, cap: Cap, x: number): number {
  const floor = floorAt(course.floor, cap.x);
  return cap.y < floor - 1e-6 ? cap.y : floorAt(course.floor, x);
}

/** Puts the cap on hole `hole`'s tee and the cat beside it, ready to aim. */
function startHole(s: CapGolfState, hole: number): void {
  s.hole = hole;
  const course = courseOf(s);
  s.cap = restingCap(course.tee.x, course.tee.y);
  s.facing = towardGap(course, s.cap.x);
  s.catX = standX(s.cap.x, s.facing);
  s.catY = standY(course, s.cap, s.catX);
  s.phase = 'aim';
  s.phaseSteps = 0;
  s.power = 0;
  s.powerDir = 1;
}

export function createCapGolf(seed: number, difficulty: Difficulty): CapGolfState {
  const tuning = byDifficulty(CAP_GOLF_BALANCE, difficulty);
  checkCapGolfTuning(tuning);
  const course = courseFor(difficulty, 0);
  const s: CapGolfState = {
    seed,
    difficulty,
    steps: 0,
    phase: 'aim',
    phaseSteps: 0,
    hole: 0,
    cap: restingCap(course.tee.x, course.tee.y),
    catX: 0,
    catY: 0,
    facing: 1,
    angle: 0,
    power: 0,
    powerDir: 1,
    strokes: Array.from({ length: HOLE_COUNT }, () => 0),
    heldUp: false,
    heldDown: false,
    dog: createDog(seed, tuning),
    cans: Array.from({ length: HOLE_COUNT }, () => false),
  };
  startHole(s, 0);
  return s;
}

function setPhase(s: CapGolfState, phase: Phase): void {
  s.phase = phase;
  s.phaseSteps = 0;
}

/** Up and down change the angle on the press, within the five presets. */
function aimInput(s: CapGolfState, input: GameInput, events: CapGolfEvent[]): void {
  const up = input.up && !s.heldUp;
  const down = input.down && !s.heldDown;
  s.heldUp = input.up;
  s.heldDown = input.down;
  if (s.phase !== 'aim' && s.phase !== 'walk') return;
  const angle = Math.min(
    AIM_ANGLES.length - 1,
    Math.max(0, s.angle + (up ? 1 : 0) - (down ? 1 : 0)),
  );
  if (angle !== s.angle) {
    s.angle = angle;
    events.push({ type: 'angleChanged', angle });
  }
}

/** Left or right turns the cat to swat that way: it steps round to the other side of the cap. */
function turnInput(s: CapGolfState, input: GameInput, events: CapGolfEvent[]): void {
  const want: Facing | null =
    input.left && !input.right ? -1 : input.right && !input.left ? 1 : null;
  if (want === null || want === s.facing) return;
  s.facing = want;
  s.catX = standX(s.cap.x, want);
  s.catY = standY(courseOf(s), s.cap, s.catX);
  events.push({ type: 'facingChanged', facing: want });
}

function walk(s: CapGolfState, events: CapGolfEvent[]): void {
  const course = courseOf(s);
  const target = standX(s.cap.x, s.facing);
  const dx = target - s.catX;
  if (Math.abs(dx) <= CAT_WALK_SPEED) {
    s.catX = target;
    s.catY = standY(course, s.cap, target);
    setPhase(s, 'aim');
    events.push({ type: 'catReady', x: s.catX, y: s.catY });
    return;
  }
  s.catX += dx > 0 ? CAT_WALK_SPEED : -CAT_WALK_SPEED;
  s.catY = floorAt(course.floor, s.catX);
}

function swat(s: CapGolfState, events: CapGolfEvent[]): void {
  const stroke = (s.strokes[s.hole] ?? 0) + 1;
  s.strokes[s.hole] = stroke;
  events.push({
    type: 'swat',
    x: s.cap.x,
    y: s.cap.y,
    facing: s.facing,
    angle: s.angle,
    power: s.power,
    stroke,
  });
  launchCap(s.cap, s.facing, s.angle, s.power);
  s.power = 0;
  s.powerDir = 1;
  setPhase(s, 'roll');
}

/** No stroke left while a hole is still to play: the attempt fails. */
function outOfStrokes(s: CapGolfState, events: CapGolfEvent[]): boolean {
  const limit = strokeLimit(s);
  const total = totalStrokes(s);
  if (total < limit) return false;
  setPhase(s, 'failed');
  events.push({ type: 'outOfStrokes', strokes: total, limit });
  return true;
}

/** The cap stayed in the gap. */
function holed(s: CapGolfState, events: CapGolfEvent[]): void {
  const par = tuningOf(s).par[s.hole] ?? 0;
  s.cap.vx = 0;
  s.cap.vy = 0;
  s.cap.moving = false;
  events.push({
    type: 'capHoled',
    hole: s.hole,
    x: s.cap.x,
    y: s.cap.y,
    strokes: s.strokes[s.hole] ?? 0,
    par,
  });
  if (s.hole === HOLE_COUNT - 1) {
    setPhase(s, 'cleared');
    return;
  }
  if (!outOfStrokes(s, events)) setPhase(s, 'holed');
}

/** The cap came to rest outside the gap: the cat walks up to it, if a stroke is left. */
function rested(s: CapGolfState, events: CapGolfEvent[]): void {
  events.push({ type: 'capStop', x: s.cap.x, y: s.cap.y });
  if (outOfStrokes(s, events)) return;
  s.facing = towardGap(courseOf(s), s.cap.x);
  setPhase(s, 'walk');
}

export function stepCapGolf(s: CapGolfState, input: GameInput): CapGolfEvent[] {
  const events: CapGolfEvent[] = [];
  if (s.phase === 'cleared' || s.phase === 'failed') return events;
  const tuning = tuningOf(s);
  s.steps++;
  s.phaseSteps++;

  aimInput(s, input, events);
  switch (s.phase) {
    case 'holed':
      if (s.phaseSteps >= HOLE_PAUSE_STEPS) {
        startHole(s, s.hole + 1);
        sendDogAway(s.dog, s.seed, tuning);
        events.push({ type: 'holeStart', hole: s.hole, x: s.cap.x, y: s.cap.y });
      }
      break;
    case 'walk':
      walk(s, events);
      break;
    case 'aim':
      turnInput(s, input, events);
      if (input.actionPressed) {
        setPhase(s, 'charge');
        s.power = 0;
        s.powerDir = 1;
        [s.power, s.powerDir] = nextPower(s.power, s.powerDir, tuning.powerSpeed);
        events.push({ type: 'chargeStart', x: s.catX, y: s.catY });
      }
      break;
    case 'charge':
      if (input.action) [s.power, s.powerDir] = nextPower(s.power, s.powerDir, tuning.powerSpeed);
      else swat(s, events);
      break;
    case 'roll':
      break;
  }

  const course = courseOf(s);
  if (s.cap.moving) {
    const capEvents: CapEvent[] = [];
    const touched = stepCap(s.cap, course, capEvents);
    events.push(...capEvents);
    if (touched && s.cans[s.hole] === false) {
      s.cans[s.hole] = true;
      events.push({ type: 'canCollected', index: s.hole, x: s.cap.x, y: s.cap.y });
    }
    if (isCaptured(s.cap, course)) holed(s, events);
    else if (isResting(s.cap)) rested(s, events);
  }

  const inPlay = s.phase === 'aim' || s.phase === 'charge' || s.phase === 'walk';
  const dogEvents = stepDog(s.dog, inPlay ? s.cap : null, course, s.seed, tuning);
  events.push(...dogEvents);
  if (s.cap.moving && inPlay) {
    // The dog nudged the cap: whatever the cat was doing waits until it rests again.
    s.power = 0;
    s.powerDir = 1;
    setPhase(s, 'roll');
  }
  return events;
}

/** Holes holed so far, for the HUD (FR-5). */
export function capGolfProgress(s: CapGolfState): number {
  const done = s.phase === 'cleared' ? HOLE_COUNT : s.hole + (s.phase === 'holed' ? 1 : 0);
  return done / HOLE_COUNT;
}

export function capGolfResult(s: CapGolfState): AttemptResult {
  const cleared = s.phase === 'cleared';
  const total = totalStrokes(s);
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: HOLE_COUNT,
    mastery: cleared && total <= parTotal(tuningOf(s)),
    steps: s.steps,
    score: total,
  };
}

export const hashCapGolf = (s: CapGolfState): string => hashData(s);
