// The rules of Vet Escape (FR-22), one step at a time: three sections chained with a checkpoint
// between them. The waiting room is crossed by stealth (`waiting.ts`), the storeroom by jumping
// (`storeroom.ts`), the corridor on a trolley (`corridor.ts`). A failure in a section is a catch:
// after a short comic reaction that section starts again from its own door, with its watchers and
// boxes rolled afresh for the new try, and nothing before it is lost; only the time limit ends the
// attempt with a fail. The front door is the clear.
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { VetEscapeBalance } from '../../balance/vet-escape';
import { CAUGHT_STEPS, VET_ESCAPE_BALANCE } from '../../balance/vet-escape';
import type { Cat } from '../../cat/controller';
import { catFeetX, catFeetY } from '../../cat/controller';
import type { CanCollectedEvent, SetbackEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { hashData } from '../../math/hash';
import { createRng } from '../../math/rng';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { Corridor, CorridorEvent } from './corridor';
import { checkCorridorTuning, createCorridor, stepCorridor, trolleyFront } from './corridor';
import type { Storeroom, StoreroomEvent } from './storeroom';
import {
  checkStoreroomTuning,
  createStoreroom,
  createStoreroomCat,
  stepStoreroom,
} from './storeroom';
import type { SectionOutcome, WaitingEvent, WaitingRoom } from './waiting';
import {
  checkWaitingTuning,
  createWaitingCat,
  createWaitingRoom,
  stepWaitingRoom,
  waitingTension,
} from './waiting';
import type { SectionId } from './world';
import {
  CAN_COUNT,
  canRect,
  CORRIDOR_CAN,
  CORRIDOR_START_X,
  ROOM_CANS,
  SECTIONS,
  STOREROOM_EXIT_X,
  STOREROOM_START_X,
  TROLLEY,
  WAITING_EXIT_X,
  WAITING_START_X,
} from './world';

/** `play`: the player moves the cat. `caught`: the comic reaction before the section restarts. */
export type Phase = 'play' | 'caught' | 'cleared';

export type Room = WaitingRoom | Storeroom | Corridor;

/** What caught the cat: a watcher, a falling box, the storeroom floor, or a corridor obstacle. */
export type CatchCause =
  'parrot' | 'receptionist' | 'rabbit' | 'box' | 'floor' | 'bucket' | 'sign' | 'lamp';

export interface VetEscapeState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  /** Steps spent in the current phase. */
  phaseStep: number;
  /** Index in `SECTIONS` of the section the cat is in (its door is the last checkpoint). */
  section: number;
  /** Steps since the current section (re)started: every schedule in it counts from there. */
  sectionStep: number;
  /** How many times each section was started (1 = first time). */
  tries: number[];
  /** Times caught in this attempt (FR-22: mastery needs none). */
  catches: number;
  /** What caught the cat last, if anything. */
  caughtBy: CatchCause | null;
  cat: Cat;
  room: Room;
  /** One flag per can (`ROOM_CANS`, then the corridor's). */
  cans: boolean[];
}

export type VetEscapeEvent =
  | WaitingEvent
  | StoreroomEvent
  | CorridorEvent
  | SetbackEvent
  | CanCollectedEvent
  | {
      readonly type: 'sectionFailed';
      readonly section: SectionId;
      readonly cause: CatchCause;
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'sectionRestart'; readonly section: SectionId }
  | { readonly type: 'sectionCleared'; readonly section: SectionId }
  | { readonly type: 'checkpoint'; readonly section: SectionId }
  | { readonly type: 'escaped' };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const VET_ESCAPE_EVENT_TYPES: readonly VetEscapeEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'noticed',
  'caught',
  'turnStart',
  'turned',
  'dozed',
  'stirred',
  'woke',
  'hid',
  'boxWobble',
  'boxFall',
  'boxLanded',
  'doorReached',
  'setback',
  'canCollected',
  'sectionFailed',
  'sectionRestart',
  'sectionCleared',
  'checkpoint',
  'escaped',
];

export const tuningOf = (s: Pick<VetEscapeState, 'difficulty'>): VetEscapeBalance =>
  byDifficulty(VET_ESCAPE_BALANCE, s.difficulty);

export const sectionId = (s: VetEscapeState): SectionId => SECTIONS[s.section] ?? 'corridor';

/** Throws on a balance entry the rules cannot play. */
export function checkVetEscapeTuning(t: VetEscapeBalance): void {
  if (!Number.isInteger(t.timeLimitSteps) || t.timeLimitSteps <= 0) {
    throw new Error('vet-escape: bad time limit');
  }
  if (!Number.isInteger(t.masterySteps) || t.masterySteps <= 0) {
    throw new Error('vet-escape: bad mastery time');
  }
  checkWaitingTuning(t);
  checkStoreroomTuning(t);
  checkCorridorTuning(t);
}

/**
 * The seed of try `tryNo` (1, 2, …) at section `index`: a section that starts again does not
 * rewind the clinic, so its watchers and boxes are rolled afresh (from the attempt's seed, so the
 * same inputs still give the same run).
 */
export const roomSeed = (seed: number, index: number, tryNo: number): number =>
  createRng(seed).fork(`vet-escape:room:${index}:${tryNo}`).int(0, 0x7fffffff);

/**
 * Section `index` as it begins on try `tryNo`: its room and the cat at its door. The corridor is
 * the same on every try (its obstacles stand still; only the waiting room and the storeroom have
 * schedules).
 */
export function startSection(
  seed: number,
  t: VetEscapeBalance,
  index: number,
  tryNo = 1,
): { room: Room; cat: Cat } {
  const rolled = roomSeed(seed, index, tryNo);
  if (index === 0) return { room: createWaitingRoom(rolled, t), cat: createWaitingCat() };
  if (index === 1) return { room: createStoreroom(rolled, t), cat: createStoreroomCat() };
  return createCorridor(seed, t);
}

export function createVetEscape(seed: number, difficulty: Difficulty): VetEscapeState {
  const t = byDifficulty(VET_ESCAPE_BALANCE, difficulty);
  checkVetEscapeTuning(t);
  const { room, cat } = startSection(seed, t, 0);
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    phaseStep: 0,
    section: 0,
    sectionStep: 0,
    tries: [1, 0, 0],
    catches: 0,
    caughtBy: null,
    cat,
    room,
    cans: Array.from({ length: CAN_COUNT }, () => false),
  };
}

function enterSection(s: VetEscapeState, index: number): void {
  const tryNo = (s.tries[index] ?? 0) + 1;
  const { room, cat } = startSection(s.seed, tuningOf(s), index, tryNo);
  s.section = index;
  s.sectionStep = 0;
  s.room = room;
  s.cat = cat;
  s.tries[index] = tryNo;
}

/** Cans of the section the cat is in, touched by the cat (or the trolley in the corridor). */
function collect(s: VetEscapeState, events: VetEscapeEvent[]): void {
  const boxes = [bodyRect(s.cat.body)];
  if (s.room.kind === 'corridor') boxes.push(bodyRect(s.room.trolley.body));
  const section = sectionId(s);
  const take = (index: number, can: { readonly x: number; readonly y: number }): void => {
    if (s.cans[index] === true) return;
    const r = canRect(can);
    if (!boxes.some((b) => overlaps(b, r))) return;
    s.cans[index] = true;
    events.push({ type: 'canCollected', index, x: can.x, y: can.y });
  };
  ROOM_CANS.forEach((can, index) => {
    if (can.section === section) take(index, can);
  });
  if (s.room.kind === 'corridor') take(CORRIDOR_CAN, s.room.course.can);
}

function stepSection(
  s: VetEscapeState,
  input: GameInput,
  events: VetEscapeEvent[],
): SectionOutcome {
  const t = tuningOf(s);
  // Each section fills its own list (its own event type), then hands it on.
  switch (s.room.kind) {
    case 'waiting': {
      const own: WaitingEvent[] = [];
      const outcome = stepWaitingRoom(s.room, s.cat, input, t, own);
      events.push(...own);
      return outcome;
    }
    case 'storeroom': {
      const own: StoreroomEvent[] = [];
      const outcome = stepStoreroom(s.room, s.cat, input, t, own);
      events.push(...own);
      return outcome;
    }
    case 'corridor': {
      const own: CorridorEvent[] = [];
      const outcome = stepCorridor(s.room, s.cat, input, t, own);
      events.push(...own);
      return outcome;
    }
  }
}

export function stepVetEscape(s: VetEscapeState, input: GameInput): VetEscapeEvent[] {
  const events: VetEscapeEvent[] = [];
  if (s.phase === 'cleared') return events;
  s.steps++;
  s.phaseStep++;
  if (s.phase === 'caught') {
    // The comic reaction: nothing moves; then the section starts again from its door.
    if (s.phaseStep >= CAUGHT_STEPS) {
      enterSection(s, s.section);
      s.phase = 'play';
      s.phaseStep = 0;
      events.push({ type: 'sectionRestart', section: sectionId(s) });
    }
    return events;
  }
  s.sectionStep++;
  const outcome = stepSection(s, input, events);
  if (outcome.kind === 'caught') {
    const x = catFeetX(s.cat);
    const y = catFeetY(s.cat);
    s.catches++;
    s.caughtBy = outcome.cause as CatchCause;
    s.phase = 'caught';
    s.phaseStep = 0;
    s.cat.body.vx = 0;
    s.cat.body.vy = 0;
    events.push(
      { type: 'sectionFailed', section: sectionId(s), cause: s.caughtBy, x, y },
      { type: 'setback', x, y },
    );
    return events;
  }
  collect(s, events);
  if (outcome.kind !== 'exit') return events;
  events.push({ type: 'sectionCleared', section: sectionId(s) });
  if (s.section + 1 < SECTIONS.length) {
    enterSection(s, s.section + 1);
    events.push({ type: 'checkpoint', section: sectionId(s) });
    return events;
  }
  s.phase = 'cleared';
  s.phaseStep = 0;
  events.push({ type: 'escaped' });
  return events;
}

export function vetEscapeResult(s: VetEscapeState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: CAN_COUNT,
    mastery: cleared && s.catches === 0 && s.steps <= tuningOf(s).masterySteps,
    steps: s.steps,
    score: s.catches,
  };
}

/** How far the cat is within the section it is in, 0..1. */
export function sectionProgress(s: VetEscapeState): number {
  const along = (x: number, from: number, to: number): number =>
    Math.min(1, Math.max(0, (x - from) / (to - from)));
  switch (s.room.kind) {
    case 'waiting':
      return along(catFeetX(s.cat), WAITING_START_X, WAITING_EXIT_X);
    case 'storeroom':
      return along(catFeetX(s.cat), STOREROOM_START_X, STOREROOM_EXIT_X);
    case 'corridor':
      return along(trolleyFront(s.room), CORRIDOR_START_X + TROLLEY.w / 2, s.room.course.doorX);
  }
}

/** The whole escape, for the HUD (FR-5): each section is a third. */
export function vetEscapeProgress(s: VetEscapeState): number {
  if (s.phase === 'cleared') return 1;
  return (s.section + sectionProgress(s)) / SECTIONS.length;
}

/** The fullest meter in the waiting room; elsewhere the run itself keeps the music up. */
export function vetEscapeTension(s: VetEscapeState): number {
  return s.room.kind === 'waiting' ? waitingTension(s.room) : 0.5;
}

/** The corridor's course and solids follow from seed and difficulty: left out of the hash. */
export function hashVetEscape(s: VetEscapeState): string {
  const room =
    s.room.kind === 'corridor' ? { ...s.room, course: undefined, solids: undefined } : s.room;
  return hashData({ ...s, room });
}

/** The world x the player is at (the trolley in the corridor). */
export function vetEscapeFocusX(s: VetEscapeState): number {
  if (s.room.kind === 'corridor') return s.room.trolley.body.x + s.room.trolley.body.w / 2;
  return catFeetX(s.cat);
}
