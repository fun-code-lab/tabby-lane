// The rules of Strike a Pose (FR-17), one step at a time. The cat walks along the toy shop window
// to the stockroom door. The clerk hums with her back turned; when the humming stops she turns
// round a moment later and looks. From the first step of a look the cat must not walk, and from
// the end of the pose window on it must hold the pose of the plushies around it (the cue): up sits,
// down lies, action raises a paw, each only while held. Walking or the wrong pose raises her
// suspicion by 1, at most once per look; at `SUSPICION_LIMIT` she catches the cat (fail).
import { PLATFORM_MOVE } from '../../balance/cat';
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { PlushShopBalance } from '../../balance/plush-shop';
import {
  CAN_PAW_STEPS,
  CAN_REACH,
  PLUSH_SHOP_BALANCE,
  SUSPICION_LIMIT,
} from '../../balance/plush-shop';
import type { CanCollectedEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { createRng } from '../../math/rng';
import type { Clerk, ClerkEvent } from './clerk';
import { createClerk, stepClerk } from './clerk';
import type { Pose } from './world';
import {
  CANS,
  CAT_HALF_W,
  FLOOR_Y,
  POSES,
  SECTION_COUNT,
  sectionAt,
  SHOP_W,
  START_X,
  STOCKROOM_X,
} from './world';

export type Phase = 'play' | 'cleared' | 'caught';

/** What the cat is doing: standing (or walking), or holding one of the three poses. */
export type CatPose = 'stand' | Pose;

export interface ShopCat {
  /** Centre of the feet; the feet are always on the floor (`FLOOR_Y`). */
  x: number;
  vx: number;
  facing: 1 | -1;
  pose: CatPose;
  /** Whether `x` changed in the last step (walking or sliding to a stop). */
  moved: boolean;
  /** Steps the cat has kept pawing at the can it is under (0 when it is not). */
  pawSteps: number;
}

export interface PlushShopState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  cat: ShopCat;
  clerk: Clerk;
  /** The pose of the plush cats of each section (`SECTION_COUNT`), rolled from the seed. */
  readonly sections: readonly Pose[];
  /** The clerk's suspicion (FR-17); `SUSPICION_LIMIT` = caught. */
  suspicion: number;
  /** One flag per can of `CANS`. */
  cans: boolean[];
}

export type SuspicionReason = 'moved' | 'pose';

export type PlushShopEvent =
  | ClerkEvent
  | CanCollectedEvent
  /** The cat took pose `pose` (from standing or from another pose). */
  | { readonly type: 'posed'; readonly pose: Pose; readonly x: number }
  /** The clerk saw something: the cat walked during a look, or held the wrong pose. */
  | {
      readonly type: 'suspicion';
      readonly level: number;
      readonly reason: SuspicionReason;
      readonly x: number;
      readonly y: number;
    }
  /** The last straw: the clerk catches the cat (the attempt fails). */
  | { readonly type: 'caught'; readonly x: number; readonly y: number }
  | { readonly type: 'stockroomReached'; readonly x: number; readonly y: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const PLUSH_SHOP_EVENT_TYPES: readonly PlushShopEvent['type'][] = [
  'humStop',
  'look',
  'lookEnd',
  'posed',
  'suspicion',
  'caught',
  'canCollected',
  'stockroomReached',
];

export const tuningOf = (s: PlushShopState): PlushShopBalance =>
  byDifficulty(PLUSH_SHOP_BALANCE, s.difficulty);

const isStepCount = (n: number, min: number): boolean => Number.isInteger(n) && n >= min;

/** Throws when a balance table is broken (called when an attempt is created). */
export function checkPlushShopTuning(t: PlushShopBalance): void {
  const [min, max] = t.humSteps;
  if (!(isStepCount(min, 1) && isStepCount(max, min))) {
    throw new Error(`invalid humSteps ${min}–${max}`);
  }
  if (!isStepCount(t.warningSteps, 1)) throw new Error(`invalid warningSteps ${t.warningSteps}`);
  if (!isStepCount(t.lookSteps, 1)) throw new Error(`invalid lookSteps ${t.lookSteps}`);
  if (!(isStepCount(t.poseWindowSteps, 1) && t.poseWindowSteps < t.lookSteps)) {
    throw new Error(`invalid poseWindowSteps ${t.poseWindowSteps}`);
  }
}

/** The pose of every section: rolled from the seed, never the same as the section before. */
export function rollSections(seed: number): Pose[] {
  const rng = createRng(seed).fork('plush-shop:sections');
  const poses: Pose[] = [];
  for (let i = 0; i < SECTION_COUNT; i++) {
    const before = poses[i - 1];
    poses.push(rng.pick(POSES.filter((p) => p !== before)));
  }
  return poses;
}

export function createPlushShop(seed: number, difficulty: Difficulty): PlushShopState {
  const tuning = byDifficulty(PLUSH_SHOP_BALANCE, difficulty);
  checkPlushShopTuning(tuning);
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    cat: { x: START_X, vx: 0, facing: 1, pose: 'stand', moved: false, pawSteps: 0 },
    clerk: createClerk(seed, tuning),
    sections: rollSections(seed),
    suspicion: 0,
    cans: CANS.map(() => false),
  };
}

/** The pose of the plushies around `x` (what the cue shows when she looks). */
export function poseAt(s: PlushShopState, x: number): Pose {
  const pose = s.sections[sectionAt(x)];
  if (pose === undefined) throw new Error(`plush-shop: no section at ${x}`);
  return pose;
}

/** The pose a held button asks for (action, then up, then down), or `stand` without one. */
export function poseOf(input: GameInput): CatPose {
  if (input.action) return 'paw';
  if (input.up) return 'sit';
  if (input.down) return 'lie';
  return 'stand';
}

/** The input that holds `pose` (for bots and tests). */
export function inputFor(pose: Pose): GameInput {
  return {
    left: false,
    right: false,
    up: pose === 'sit',
    down: pose === 'lie',
    action: pose === 'paw',
    jumpPressed: false,
    actionPressed: false,
  };
}

/** Moves the cat: a pose stops it at once; standing, it walks with left/right or slides to a stop. */
function stepShopCat(cat: ShopCat, input: GameInput, events: PlushShopEvent[]): void {
  const pose = poseOf(input);
  if (pose !== 'stand' && pose !== cat.pose) events.push({ type: 'posed', pose, x: cat.x });
  cat.pose = pose;
  const { walkSpeed, accel, brake } = PLATFORM_MOVE;
  const dir = pose === 'stand' ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0;
  if (pose !== 'stand') {
    cat.vx = 0;
  } else if (dir !== 0) {
    cat.facing = dir > 0 ? 1 : -1;
    cat.vx = Math.max(-walkSpeed, Math.min(walkSpeed, cat.vx + dir * accel));
  } else if (cat.vx > 0) {
    cat.vx = Math.max(0, cat.vx - brake);
  } else {
    cat.vx = Math.min(0, cat.vx + brake);
  }
  const before = cat.x;
  const x = Math.max(CAT_HALF_W, Math.min(SHOP_W - CAT_HALF_W, cat.x + cat.vx));
  if (x !== cat.x + cat.vx) cat.vx = 0;
  cat.x = x;
  cat.moved = cat.x !== before;
}

/**
 * Judges the cat while the clerk looks: +1 suspicion for walking or the wrong pose, once a look.
 * Returns whether she caught it.
 */
function judge(s: PlushShopState, events: PlushShopEvent[]): boolean {
  const { clerk, cat } = s;
  if (clerk.phase !== 'looking' || clerk.suspicious) return false;
  let reason: SuspicionReason | null = null;
  if (cat.moved) reason = 'moved';
  else if (clerk.phaseStep >= tuningOf(s).poseWindowSteps && cat.pose !== clerk.cue) {
    reason = 'pose';
  }
  if (reason === null) return false;
  clerk.suspicious = true;
  s.suspicion++;
  events.push({ type: 'suspicion', level: s.suspicion, reason, x: cat.x, y: FLOOR_Y });
  if (s.suspicion >= SUSPICION_LIMIT) {
    s.phase = 'caught';
    events.push({ type: 'caught', x: cat.x, y: FLOOR_Y });
    return true;
  }
  return false;
}

/** A raised paw under a can, kept up for `CAN_PAW_STEPS`, knocks it down. */
function pawCans(s: PlushShopState, events: PlushShopEvent[]): void {
  const { cat } = s;
  const index = CANS.findIndex((can, i) => !s.cans[i] && Math.abs(can.x - cat.x) <= CAN_REACH);
  const can = CANS[index];
  if (cat.pose !== 'paw' || can === undefined) {
    cat.pawSteps = 0;
    return;
  }
  cat.pawSteps++;
  if (cat.pawSteps < CAN_PAW_STEPS) return;
  s.cans[index] = true;
  cat.pawSteps = 0;
  events.push({ type: 'canCollected', index, x: can.x, y: can.y });
}

export function stepPlushShop(s: PlushShopState, input: GameInput): PlushShopEvent[] {
  const events: PlushShopEvent[] = [];
  if (s.phase !== 'play') return events;
  s.steps++;
  // The clerk first: on the step she turns, the cue is the pose by the cat before it moves.
  events.push(
    ...stepClerk(s.clerk, s.seed, tuningOf(s), () => ({
      pose: poseAt(s, s.cat.x),
      section: sectionAt(s.cat.x),
    })),
  );
  stepShopCat(s.cat, input, events);
  if (judge(s, events)) return events;
  pawCans(s, events);
  if (s.cat.x >= STOCKROOM_X) {
    s.phase = 'cleared';
    events.push({ type: 'stockroomReached', x: s.cat.x, y: FLOOR_Y });
  }
  return events;
}

export const catX = (s: PlushShopState): number => s.cat.x;

export function plushShopResult(s: PlushShopState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: CANS.length,
    mastery: cleared && s.suspicion === 0,
    steps: s.steps,
    score: s.suspicion,
  };
}

/** How far the cat is from where it came in to the stockroom door (the HUD's goal bar). */
export function plushShopProgress(s: PlushShopState): number {
  if (s.phase === 'cleared') return 1;
  const along = (s.cat.x - START_X) / (STOCKROOM_X - START_X);
  return Math.min(1, Math.max(0, along));
}

/** How close the clerk is to catching the cat (the music's tension). */
export const plushShopTension = (s: PlushShopState): number => s.suspicion / SUSPICION_LIMIT;
