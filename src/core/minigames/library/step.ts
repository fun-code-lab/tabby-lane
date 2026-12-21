// The rules of Quiet, Please (FR-16), one step at a time. The cat climbs over the bookcases to the
// warm radiator. Every landing makes noise by fall height and surface, walking upright makes a
// little, sneaking none (`stealth/noise.ts`). The hush meter fills with noise and drains slowly;
// when it is full the librarian goes "shh!": the cat freezes for a moment, then is put back at the
// last checkpoint with the meter empty (a setback).
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { LibraryBalance, LibrarySurface } from '../../balance/library';
import { LIBRARY_BALANCE, MASTERY_HUSH, SHUSH_STEPS } from '../../balance/library';
import type { Cat, CatEvent } from '../../cat/controller';
import { catFeetX, catFeetY, createCat, stepCat } from '../../cat/controller';
import type { CanCollectedEvent, SetbackEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { createRng } from '../../math/rng';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { NoiseEvent, NoiseMeter } from '../../stealth/noise';
import {
  checkNoiseTable,
  createNoiseMeter,
  footstepNoise,
  landingNoise,
  resetNoiseMeter,
  stepNoiseMeter,
} from '../../stealth/noise';
import type { LedgeId } from './world';
import {
  CANS,
  canRect,
  CHECKPOINTS,
  checkpointY,
  LEDGE_IDS,
  LEDGES,
  PAPER_SLOTS,
  PILES,
  RADIATOR_X,
  RADIATOR_ZONE,
  SOLIDS,
  START_X,
  START_Y,
} from './world';

export type Phase = 'play' | 'cleared';

export interface LibraryState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  cat: Cat;
  /** The hush meter (FR-16). */
  hush: NoiseMeter;
  /** Indices of `PAPER_SLOTS` with a paper stack this attempt, ascending (rolled from the seed). */
  readonly paper: readonly number[];
  /** Index of the last checkpoint reached (`CHECKPOINTS`). */
  checkpoint: number;
  /** Steps left of the librarian's "shh!": the cat cannot be steered; 0 when none. */
  shush: number;
  /** Times the librarian went "shh!" in this attempt. */
  shushes: number;
  /** One flag per can of `CANS`. */
  cans: boolean[];
}

export type LibraryEvent =
  | CatEvent
  | NoiseEvent
  | SetbackEvent
  | CanCollectedEvent
  | {
      /** A landing made noise: `amount` is what it added to the hush meter. */
      readonly type: 'noise';
      readonly x: number;
      readonly y: number;
      readonly surface: LibrarySurface;
      readonly amount: number;
    }
  | {
      /** After the "shh!", the cat is put back at checkpoint `index`. */
      readonly type: 'putBack';
      readonly index: number;
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'checkpoint'; readonly index: number; readonly x: number; readonly y: number }
  | { readonly type: 'radiatorReached'; readonly x: number; readonly y: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const LIBRARY_EVENT_TYPES: readonly LibraryEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'noise',
  'heard',
  'hushed',
  'setback',
  'putBack',
  'checkpoint',
  'canCollected',
  'radiatorReached',
];

export const tuningOf = (s: LibraryState): LibraryBalance =>
  byDifficulty(LIBRARY_BALANCE, s.difficulty);

/** Throws when a balance table is broken (called when an attempt is created). */
export function checkLibraryTuning(t: LibraryBalance): void {
  checkNoiseTable(t.noise);
  if (!(Number.isFinite(t.drain) && t.drain > 0)) throw new Error(`invalid drain ${t.drain}`);
  const counts: readonly [string, number, number][] = [
    ['paperStacks', t.paperStacks, PAPER_SLOTS.length],
    ['wobblyPiles', t.wobblyPiles, PILES.length],
  ];
  for (const [name, n, max] of counts) {
    if (!(Number.isInteger(n) && n >= 0 && n <= max)) throw new Error(`invalid ${name} ${n}`);
  }
}

/** Which paper slots get a stack: `count` of them, rolled from the seed, ascending. */
export function rollPaper(seed: number, count: number): number[] {
  const rng = createRng(seed).fork('library:paper');
  const free = PAPER_SLOTS.map((_slot, i) => i);
  const chosen: number[] = [];
  for (let k = 0; k < count && free.length > 0; k++) {
    chosen.push(...free.splice(rng.int(0, free.length - 1), 1));
  }
  return chosen.sort((a, b) => a - b);
}

const catAt = (x: number, y: number): Cat => createCat(x, y, SOLIDS, { facing: 1 });

export function createLibrary(seed: number, difficulty: Difficulty): LibraryState {
  const tuning = byDifficulty(LIBRARY_BALANCE, difficulty);
  checkLibraryTuning(tuning);
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    cat: catAt(START_X, START_Y),
    hush: createNoiseMeter(),
    paper: rollPaper(seed, tuning.paperStacks),
    checkpoint: 0,
    shush: 0,
    shushes: 0,
    cans: CANS.map(() => false),
  };
}

/**
 * The ledge the cat stands on, or `null` in the air. Standing across two, the one under more of
 * its hitbox (the first in `LEDGES` order on a tie), as the physics picks the ground surface.
 */
export function ledgeUnder(cat: Cat): LedgeId | null {
  const { body } = cat;
  if (!body.grounded) return null;
  const feet = body.y + body.h;
  let best: LedgeId | null = null;
  let support = 0;
  for (const id of LEDGE_IDS) {
    const l = LEDGES[id];
    if (Math.abs(l.y - feet) > 0.01) continue;
    const width = Math.min(body.x + body.w, l.x + l.w) - Math.max(body.x, l.x);
    if (width > support) {
      support = width;
      best = id;
    }
  }
  return best;
}

/** Whether book pile `id` wobbles on this attempt's difficulty (the first `wobblyPiles` do). */
export function isWobbly(s: LibraryState, id: LedgeId): boolean {
  const index = PILES.indexOf(id);
  return index >= 0 && index < tuningOf(s).wobblyPiles;
}

/** Whether paper slot `index` has a paper stack on this attempt. */
export const hasPaper = (s: LibraryState, index: number): boolean => s.paper.includes(index);

/**
 * What the cat's feet are on at `x` on `ledge`: a paper stack lying there, a wobbly pile, or what
 * the ledge is made of.
 */
export function surfaceAt(s: LibraryState, ledge: LedgeId, x: number): LibrarySurface {
  for (const index of s.paper) {
    const slot = PAPER_SLOTS[index];
    if (slot?.ledge === ledge && x >= slot.x && x < slot.x + slot.w) {
      return 'paper';
    }
  }
  if (isWobbly(s, ledge)) return 'pile';
  return LEDGES[ledge].surface;
}

/** The surface under the cat now, or `null` in the air. */
export function surfaceUnder(s: LibraryState): LibrarySurface | null {
  const ledge = ledgeUnder(s.cat);
  return ledge === null ? null : surfaceAt(s, ledge, catFeetX(s.cat));
}

/** The noise of this step's cat events plus its footsteps; pushes a `noise` event per landing. */
function noiseOf(s: LibraryState, catEvents: readonly CatEvent[], events: LibraryEvent[]): number {
  const { noise } = tuningOf(s);
  let total = 0;
  for (const e of catEvents) {
    if (e.type !== 'landed') continue;
    const ledge = ledgeUnder(s.cat);
    const surface = ledge === null ? 'carpet' : surfaceAt(s, ledge, e.x);
    const amount = landingNoise(noise, surface, e.fallHeight);
    total += amount;
    events.push({ type: 'noise', x: e.x, y: e.y, surface, amount });
  }
  const { body } = s.cat;
  total += footstepNoise(noise, surfaceUnder(s), {
    grounded: body.grounded,
    crouched: s.cat.crouched,
    moving: body.vx !== 0,
  });
  return total;
}

/** After the "shh!": back to the last checkpoint, standing, with the meter empty. */
function putBack(s: LibraryState, events: LibraryEvent[]): void {
  const cp = CHECKPOINTS[s.checkpoint] ?? CHECKPOINTS[0];
  if (cp === undefined) throw new Error('library: no checkpoint');
  const y = checkpointY(cp);
  s.cat = catAt(cp.x, y);
  resetNoiseMeter(s.hush);
  events.push({ type: 'putBack', index: s.checkpoint, x: cp.x, y });
}

/** Checkpoints, cans and the radiator, after the cat has moved. */
function reach(s: LibraryState, events: LibraryEvent[]): void {
  const ledge = ledgeUnder(s.cat);
  const at = { x: catFeetX(s.cat), y: catFeetY(s.cat) };
  CHECKPOINTS.forEach((cp, index) => {
    if (index > s.checkpoint && cp.ledge === ledge) {
      s.checkpoint = index;
      events.push({ type: 'checkpoint', index, ...at });
    }
  });
  const rect = bodyRect(s.cat.body);
  CANS.forEach((can, index) => {
    if (!s.cans[index] && overlaps(rect, canRect(can))) {
      s.cans[index] = true;
      events.push({ type: 'canCollected', index, x: can.x, y: can.y });
    }
  });
  if (overlaps(rect, RADIATOR_ZONE)) {
    s.phase = 'cleared';
    events.push({ type: 'radiatorReached', ...at });
  }
}

export function stepLibrary(s: LibraryState, input: GameInput): LibraryEvent[] {
  const events: LibraryEvent[] = [];
  if (s.phase === 'cleared') return events;
  s.steps++;
  const tuning = tuningOf(s);

  if (s.shush > 0) {
    // The "shh!": frozen where it was (a fall still lands, silently: the meter holds full).
    events.push(...stepCat(s.cat, NO_INPUT, SOLIDS));
    s.shush--;
    if (s.shush === 0) putBack(s, events);
    return events;
  }

  const catEvents = stepCat(s.cat, input, SOLIDS);
  events.push(...catEvents);
  const noise = noiseOf(s, catEvents, events);
  const meterEvents = stepNoiseMeter(s.hush, noise, tuning.drain);
  events.push(...meterEvents);
  if (s.hush.full) {
    s.shushes++;
    s.shush = SHUSH_STEPS;
    events.push({ type: 'setback', x: catFeetX(s.cat), y: catFeetY(s.cat) });
    return events;
  }
  reach(s, events);
  return events;
}

export const catCentreX = (s: LibraryState): number => catFeetX(s.cat);

export function libraryResult(s: LibraryState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: CANS.length,
    mastery: cleared && s.hush.peak <= MASTERY_HUSH,
    steps: s.steps,
    score: s.shushes,
  };
}

/** How far the cat is from the door to the radiator (the HUD's goal bar). */
export function libraryProgress(s: LibraryState): number {
  if (s.phase === 'cleared') return 1;
  const along = (catFeetX(s.cat) - START_X) / (RADIATOR_X - START_X);
  return Math.min(1, Math.max(0, along));
}

/** How full the hush meter is (the music's tension). */
export const libraryTension = (s: LibraryState): number => s.hush.level;
