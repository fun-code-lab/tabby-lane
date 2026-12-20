// The dog of Bottle-Cap Golf (FR-14): now and then it crosses the hall along the floor. When it
// comes to the cap resting on the floor it stops, sniffs it and nudges it on, once per crossing.
// When it comes and which way it walks are rolled from the attempt's seed for each crossing, never
// from what the cat does.
import type { CapGolfBalance, StepRange } from '../../balance/cap-golf';
import { DOG_NUDGE_STEPS, DOG_SNIFF_STEPS, DOG_SPEED, NUDGE_SPEED } from '../../balance/cap-golf';
import { createRng } from '../../math/rng';
import type { Cap, Facing } from './cap';
import { CAP_W } from './cap';
import type { Course } from './world';
import { floorAt, HALL_W } from './world';

/** The dog's box (its sprite is 40×32, drawn around it). */
export const DOG_W = 28;
export const DOG_H = 16;
const HALF = DOG_W / 2;
const EPS = 1e-6;

export type DogMode = 'away' | 'walk' | 'sniff' | 'nudge';

export interface Dog {
  mode: DogMode;
  /** Centre of its feet. */
  x: number;
  y: number;
  dir: Facing;
  /** Steps left: before it comes (`away`), of sniffing, or of the nudge. */
  timer: number;
  /** Crossings started so far: each one rolls its own timing and way. */
  crossings: number;
  /** Whether it has nudged the cap in this crossing. */
  nudged: boolean;
}

export type DogEvent =
  | { readonly type: 'dogEnter'; readonly x: number; readonly dir: Facing }
  | { readonly type: 'dogSniff'; readonly x: number; readonly y: number }
  | {
      readonly type: 'dogNudge';
      readonly x: number;
      readonly y: number;
      readonly dir: Facing;
    }
  | { readonly type: 'dogLeave'; readonly x: number };

const roll = (seed: number, label: string, range: StepRange): number =>
  createRng(seed).fork(label).int(range[0], range[1]);

export function createDog(seed: number, tuning: CapGolfBalance): Dog {
  return {
    mode: 'away',
    x: -HALF,
    y: 0,
    dir: 1,
    timer: roll(seed, 'dog:first', tuning.dogFirst),
    crossings: 0,
    nudged: false,
  };
}

/** Sends the dog out of the hall (a new hole); the next crossing comes after a rolled gap. */
export function sendDogAway(dog: Dog, seed: number, tuning: CapGolfBalance): void {
  if (dog.mode === 'away') return;
  dog.mode = 'away';
  dog.timer = roll(seed, `dog:gap:${String(dog.crossings)}`, tuning.dogGap);
}

/** Whether the dog's nose is at the cap (the cap ahead of it, within reach). */
function atCap(dog: Dog, cap: Cap): boolean {
  if (dog.dir === 1) return dog.x < cap.x && dog.x + HALF >= cap.x - CAP_W / 2;
  return dog.x > cap.x && dog.x - HALF <= cap.x + CAP_W / 2;
}

/** Whether a resting cap lies on the floor, where the dog can reach it (not on the furniture). */
export const capOnFloor = (cap: Cap, course: Course): boolean =>
  !cap.moving && Math.abs(cap.y - floorAt(course.floor, cap.x)) < EPS;

/**
 * One step of the dog. `cap` is the cap if the dog may touch it now (resting, in play), else
 * `null`. A nudge sets the cap moving. Returns what happened.
 */
export function stepDog(
  dog: Dog,
  cap: Cap | null,
  course: Course,
  seed: number,
  tuning: CapGolfBalance,
): DogEvent[] {
  const events: DogEvent[] = [];
  const reachable = cap !== null && capOnFloor(cap, course) ? cap : null;
  switch (dog.mode) {
    case 'away': {
      if (--dog.timer > 0) break;
      const rng = createRng(seed).fork(`dog:way:${String(dog.crossings)}`);
      dog.crossings++;
      dog.dir = rng.next() < 0.5 ? 1 : -1;
      dog.x = dog.dir === 1 ? -HALF : HALL_W + HALF;
      dog.y = floorAt(course.floor, dog.x);
      dog.mode = 'walk';
      dog.nudged = false;
      events.push({ type: 'dogEnter', x: dog.x, dir: dog.dir });
      break;
    }
    case 'walk': {
      if (!dog.nudged && reachable !== null && atCap(dog, reachable)) {
        dog.mode = 'sniff';
        dog.timer = DOG_SNIFF_STEPS;
        events.push({ type: 'dogSniff', x: reachable.x, y: reachable.y });
        break;
      }
      dog.x += dog.dir * DOG_SPEED;
      dog.y = floorAt(course.floor, dog.x);
      if (dog.x < -HALF || dog.x > HALL_W + HALF) {
        events.push({ type: 'dogLeave', x: dog.x });
        dog.mode = 'away';
        dog.timer = roll(seed, `dog:gap:${String(dog.crossings)}`, tuning.dogGap);
      }
      break;
    }
    case 'sniff': {
      // The cat swatted the cap away while the dog sniffed: it walks on.
      if (reachable === null || !atCap(dog, reachable)) {
        dog.mode = 'walk';
        break;
      }
      if (--dog.timer > 0) break;
      reachable.vx = dog.dir * NUDGE_SPEED;
      reachable.vy = 0;
      reachable.grounded = true;
      reachable.moving = true;
      reachable.rollSteps = 0;
      dog.nudged = true;
      dog.mode = 'nudge';
      dog.timer = DOG_NUDGE_STEPS;
      events.push({ type: 'dogNudge', x: reachable.x, y: reachable.y, dir: dog.dir });
      break;
    }
    case 'nudge': {
      if (--dog.timer <= 0) dog.mode = 'walk';
      break;
    }
  }
  return events;
}
