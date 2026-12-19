// The rules of The Travelling Box (FR-10), one step at a time. The cat sneaks from the door to the
// open lift past three watchers; a full detection meter means caught: the concierge comes, carries
// the cat back to the last checkpoint and every meter resets.
import type { BoxTripBalance } from '../../balance/box-trip';
import {
  BOX_TRIP_BALANCE,
  CARRY_SPEED,
  CAUGHT_STEPS,
  FETCH_SPEED,
  MASTERY_STEPS,
} from '../../balance/box-trip';
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { Cat, CatEvent } from '../../cat/controller';
import { catFeetX, catFeetY, createCat, stepCat } from '../../cat/controller';
import type { CanCollectedEvent, SetbackEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import { moveBody } from '../../physics/collide';
import type { DetectionEvent } from '../../stealth/detection';
import { checkDetectionTuning, observe, resetMeter, stepMeter } from '../../stealth/detection';
import type { Concealment, Hider, HidingSpot } from '../../stealth/hides';
import { concealment, createSpot, isInside, updateWornBox } from '../../stealth/hides';
import type { Watcher, WatcherEvent, WatcherId } from './watchers';
import { coneOf, createWatchers, stepWatcher } from './watchers';
import {
  BASKET_SPOT,
  BOX_SPOT,
  CANS,
  canRect,
  CHECKPOINTS,
  FIXED_SPOTS,
  FLOOR_Y,
  LIFT_ENTRY_X,
  OCCLUDERS,
  SOLIDS,
  START_X,
} from './world';

/**
 * `play`: the player moves the cat. After a catch: `caught` (the comic reaction), `fetch` (the
 * concierge hurries to the cat), `carry` (back to the last checkpoint). `cleared`: in the lift.
 */
export type Phase = 'play' | 'caught' | 'fetch' | 'carry' | 'cleared';

export interface BoxTripState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  /** Steps spent in the current phase. */
  phaseStep: number;
  cat: Cat;
  /** The box, the basket, then the fixed spots of this difficulty. */
  spots: HidingSpot[];
  /** Concierge, neighbour, courier. */
  watchers: Watcher[];
  /** One flag per can of `CANS`. */
  cans: boolean[];
  /** Index in `CHECKPOINTS` of the last checkpoint reached (0 = the door). */
  checkpoint: number;
  /** Times caught in this attempt. */
  catches: number;
  /** How well the cat is hidden after the last step, and by which spot. */
  cover: Concealment;
  coverSpot: string | null;
  /** The carried spot the cat rides in, if any. */
  riding: string | null;
  /** Where the concierge was when the cat was caught; the concierge walks back there after. */
  returnX: number;
}

export type BoxTripEvent =
  | CatEvent
  | WatcherEvent
  | DetectionEvent
  | SetbackEvent
  | CanCollectedEvent
  | { readonly type: 'hid'; readonly spot: string }
  | { readonly type: 'carryStart'; readonly x: number; readonly y: number }
  | {
      readonly type: 'catDropped';
      readonly x: number;
      readonly y: number;
      readonly checkpoint: number;
    }
  | { readonly type: 'checkpoint'; readonly index: number; readonly x: number }
  | { readonly type: 'liftReached'; readonly x: number; readonly y: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const BOX_TRIP_EVENT_TYPES: readonly BoxTripEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'turnStart',
  'turned',
  'watcherEnter',
  'watcherLeave',
  'spotPicked',
  'spotDropped',
  'noticed',
  'caught',
  'setback',
  'canCollected',
  'hid',
  'carryStart',
  'catDropped',
  'checkpoint',
  'liftReached',
];

export const tuningOf = (s: BoxTripState): BoxTripBalance =>
  byDifficulty(BOX_TRIP_BALANCE, s.difficulty);

export function createBoxTrip(seed: number, difficulty: Difficulty): BoxTripState {
  const tuning = byDifficulty(BOX_TRIP_BALANCE, difficulty);
  checkDetectionTuning(tuning.detection);
  const spots = [BOX_SPOT, BASKET_SPOT, ...tuning.fixedSpots.map((id) => FIXED_SPOTS[id])];
  const watchers = createWatchers();
  const concierge = watchers[0];
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    phaseStep: 0,
    cat: createCat(START_X, FLOOR_Y, SOLIDS, { facing: 1 }),
    spots: spots.map(createSpot),
    watchers,
    cans: CANS.map(() => false),
    checkpoint: 0,
    catches: 0,
    cover: 'exposed',
    coverSpot: null,
    riding: null,
    returnX: concierge?.x ?? 0,
  };
}

export const catCentreX = (s: BoxTripState): number => catFeetX(s.cat);

export function watcherById(s: BoxTripState, id: WatcherId): Watcher {
  const w = s.watchers.find((x) => x.id === id);
  if (w === undefined) throw new Error(`box-trip: no watcher "${id}"`);
  return w;
}

export function spotById(s: BoxTripState, id: string): HidingSpot | undefined {
  return s.spots.find((x) => x.id === id);
}

/** The cat as the stealth rules see it. Riding in a carried spot is not moving by itself. */
function hiderOf(s: BoxTripState): Hider {
  const { body } = s.cat;
  return {
    rect: bodyRect(body),
    facing: s.cat.facing,
    crouched: s.cat.crouched,
    moving: s.riding === null && (body.vx !== 0 || body.vy !== 0),
  };
}

/** The carried spot whose cover holds the cat, if any. */
function carriedSpotWithCat(s: BoxTripState): HidingSpot | null {
  const rect = bodyRect(s.cat.body);
  return s.spots.find((spot) => spot.carried && isInside(spot, rect)) ?? null;
}

function moveCatTo(s: BoxTripState, feetX: number): void {
  s.cat.body.x = feetX - s.cat.body.w / 2;
}

function startCatch(s: BoxTripState, events: BoxTripEvent[]): void {
  s.catches++;
  s.phase = 'caught';
  s.phaseStep = 0;
  const { body } = s.cat;
  body.vx = 0;
  body.vy = 0;
  for (const spot of s.spots) spot.wornOffset = null;
  const concierge = watcherById(s, 'concierge');
  concierge.busy = true;
  concierge.legStep = 0;
  s.returnX = concierge.x;
  s.cover = 'exposed';
  s.coverSpot = null;
  events.push({ type: 'setback', x: catFeetX(s.cat), y: catFeetY(s.cat) });
}

/** Moves `w` towards `x` by at most `speed`, facing the way it goes. Returns true on arrival. */
function hurry(w: Watcher, x: number, speed: number): boolean {
  const dx = x - w.x;
  if (dx !== 0) w.facing = dx > 0 ? 1 : -1;
  w.x = Math.abs(dx) <= speed ? x : w.x + Math.sign(dx) * speed;
  return w.x === x;
}

/** The setback after a catch: reaction, the concierge comes, carries the cat to the checkpoint. */
function stepCarryBack(s: BoxTripState, events: BoxTripEvent[]): void {
  const concierge = watcherById(s, 'concierge');
  s.phaseStep++;
  if (s.phase === 'caught') {
    if (s.phaseStep >= CAUGHT_STEPS) {
      s.phase = 'fetch';
      s.phaseStep = 0;
    }
    return;
  }
  if (s.phase === 'fetch') {
    concierge.action = 'fetch';
    if (hurry(concierge, catCentreX(s), FETCH_SPEED)) {
      s.phase = 'carry';
      s.phaseStep = 0;
      events.push({ type: 'carryStart', x: catFeetX(s.cat), y: catFeetY(s.cat) });
    }
    return;
  }
  // carry
  concierge.action = 'carry';
  const target = CHECKPOINTS[s.checkpoint] ?? START_X;
  const arrived = hurry(concierge, target, CARRY_SPEED);
  moveCatTo(s, concierge.x);
  if (!arrived) return;
  s.cat = createCat(target, FLOOR_Y, SOLIDS, { facing: 1 });
  for (const w of s.watchers) resetMeter(w.meter);
  concierge.busy = false;
  concierge.legs.unshift({ kind: 'walk', toX: s.returnX });
  s.phase = 'play';
  s.phaseStep = 0;
  events.push({ type: 'catDropped', x: target, y: FLOOR_Y, checkpoint: s.checkpoint });
}

/** The player's part of a step: the cat moves (unless it rides in a carried spot). */
function stepPlay(s: BoxTripState, input: GameInput, events: BoxTripEvent[]): void {
  if (s.riding === null) {
    events.push(...stepCat(s.cat, input, SOLIDS));
  } else {
    s.cat.body.vx = 0;
    s.cat.body.vy = 0;
  }
  const hider = hiderOf(s);
  for (const spot of s.spots) {
    if (spot.kind === 'box' && !spot.carried) updateWornBox(spot, hider);
  }
}

/** Detection after everyone moved; returns true when the cat was caught this step. */
function detect(s: BoxTripState, events: BoxTripEvent[]): boolean {
  const tuning = tuningOf(s);
  const hider = hiderOf(s);
  const cover = concealment(hider, s.spots);
  if (cover.level === 'hidden' && cover.spot !== null && s.cover !== 'hidden') {
    events.push({ type: 'hid', spot: cover.spot.id });
  }
  s.cover = cover.level;
  s.coverSpot = cover.spot?.id ?? null;
  let caught = false;
  for (const w of s.watchers) {
    const cone = coneOf(w, tuning);
    const sight = cone === null ? null : observe(cone, hider, cover, OCCLUDERS);
    const meterEvents = stepMeter(w.meter, sight, tuning.detection, w.id);
    events.push(...meterEvents);
    if (meterEvents.some((e) => e.type === 'caught')) caught = true;
  }
  return caught;
}

/** Cans, checkpoints and the lift, after the cat and the spots have moved. */
function collect(s: BoxTripState, events: BoxTripEvent[]): void {
  const rect = bodyRect(s.cat.body);
  CANS.forEach((can, index) => {
    if (!s.cans[index] && overlaps(rect, canRect(can))) {
      s.cans[index] = true;
      events.push({ type: 'canCollected', index, x: can.x, y: can.y });
    }
  });
  const x = catCentreX(s);
  for (let next = s.checkpoint + 1; next < CHECKPOINTS.length; next++) {
    const cp = CHECKPOINTS[next];
    if (cp === undefined || x < cp) break;
    s.checkpoint = next;
    events.push({ type: 'checkpoint', index: next, x: cp });
  }
  if (s.riding === null && x >= LIFT_ENTRY_X) {
    s.phase = 'cleared';
    events.push({ type: 'liftReached', x: catFeetX(s.cat), y: catFeetY(s.cat) });
  }
}

export function stepBoxTrip(s: BoxTripState, input: GameInput): BoxTripEvent[] {
  const events: BoxTripEvent[] = [];
  if (s.phase === 'cleared') return events;
  s.steps++;
  const playing = s.phase === 'play';
  if (playing) stepPlay(s, input, events);
  else stepCarryBack(s, events);

  const ctx = { seed: s.seed, tuning: tuningOf(s), spots: s.spots, cat: s.cat.body };
  for (const w of s.watchers) events.push(...stepWatcher(w, ctx));

  if (s.phase !== 'play') return events;
  const wasRiding = s.riding;
  s.riding = carriedSpotWithCat(s)?.id ?? null;
  if (wasRiding !== null && s.riding === null) moveBody(s.cat.body, SOLIDS); // refresh contacts
  if (detect(s, events)) {
    startCatch(s, events);
    return events;
  }
  collect(s, events);
  return events;
}

export function boxTripResult(s: BoxTripState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: CANS.length,
    mastery: cleared && s.catches === 0 && s.steps <= MASTERY_STEPS,
    steps: s.steps,
    score: s.catches,
  };
}

/** How far the cat is along the lobby, from the door to the lift (the HUD's goal bar). */
/** The fullest detection meter of the watchers in the lobby, 0..1. */
export function boxTripTension(s: BoxTripState): number {
  return s.watchers.reduce((top, w) => (w.present ? Math.max(top, w.meter.level) : top), 0);
}

export function boxTripProgress(s: BoxTripState): number {
  if (s.phase === 'cleared') return 1;
  const along = (catFeetX(s.cat) - START_X) / (LIFT_ENTRY_X - START_X);
  return Math.min(1, Math.max(0, along));
}
