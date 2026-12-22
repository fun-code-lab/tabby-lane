// The rules of Moth and Lamp (FR-19), one step at a time. The cat walks and jumps as everywhere
// (`platform` mode); touching a moth while in the air catches it. Leaves are decoys: touching one
// in the air knocks it away and changes nothing else. Catches less than 3 s apart chain a combo.
// The clear is counted when the time is up: catches by then must reach the level's target (so the
// player can go on for mastery after reaching it).
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { MothBalance } from '../../balance/moth';
import { COMBO_STEPS, MASTERY_CATCHES, MASTERY_COMBO, MOTH_BALANCE } from '../../balance/moth';
import type { Cat, CatEvent } from '../../cat/controller';
import { createCat, stepCat } from '../../cat/controller';
import type { CanCollectedEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { Flight, FlightEvent } from './flight';
import { advanceFlight, createFlight, leafRect, mothRect, removeMoth } from './flight';
import { CANS, canRect, GROUND_Y, SOLIDS, START_X } from './world';

export type Phase = 'play' | 'cleared';

export interface MothState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  cat: Cat;
  flight: Flight;
  catches: number;
  /** Catches in the current chain (0 when none is running). */
  combo: number;
  /** Longest chain so far. */
  bestCombo: number;
  /** Step of the last catch, or `null`. */
  lastCatch: number | null;
  /** Leaves knocked away (decoys: worth nothing). */
  leavesSwiped: number;
  /** One flag per can of `CANS`. */
  cans: boolean[];
}

export type MothEvent =
  | CatEvent
  | FlightEvent
  | CanCollectedEvent
  | {
      readonly type: 'mothCaught';
      readonly slot: number;
      readonly x: number;
      readonly y: number;
      /** Catches so far and the current chain, this catch included. */
      readonly catches: number;
      readonly combo: number;
    }
  | { readonly type: 'leafSwiped'; readonly leaf: number; readonly x: number; readonly y: number }
  | { readonly type: 'comboEnded'; readonly combo: number }
  | { readonly type: 'goalReached'; readonly catches: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const MOTH_EVENT_TYPES: readonly MothEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'mothArrived',
  'mothCaught',
  'leafFell',
  'leafSwiped',
  'leafLanded',
  'comboEnded',
  'goalReached',
  'canCollected',
];

export const tuningOf = (s: Pick<MothState, 'difficulty'>): MothBalance =>
  byDifficulty(MOTH_BALANCE, s.difficulty);

const isRange = (r: readonly [number, number], min: number): boolean =>
  Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[0] >= min && r[0] <= r[1];

/** Throws on a balance entry the rules cannot play. */
export function checkMothTuning(t: MothBalance): void {
  const problems: string[] = [];
  if (!Number.isInteger(t.timeLimitSteps) || t.timeLimitSteps <= 0) problems.push('timeLimitSteps');
  if (!Number.isInteger(t.catchTarget) || t.catchTarget < 1) problems.push('catchTarget');
  if (!Number.isInteger(t.moths) || t.moths < 1) problems.push('moths');
  if (!(t.mothSpeed > 0)) problems.push('mothSpeed');
  if (!(t.jitter >= 0)) problems.push('jitter');
  if (!isRange(t.laps, 0) || !(t.laps[0] > 0)) problems.push('laps');
  if (!isRange(t.respawnSteps, 1)) problems.push('respawnSteps');
  if (t.leafEvery !== null && !isRange(t.leafEvery, 1)) problems.push('leafEvery');
  if (!(t.leafFall > 0)) problems.push('leafFall');
  if (problems.length > 0) throw new Error(`invalid moth tuning: ${problems.join(', ')}`);
}

export function createMothGame(seed: number, difficulty: Difficulty): MothState {
  const t = byDifficulty(MOTH_BALANCE, difficulty);
  checkMothTuning(t);
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    cat: createCat(START_X, GROUND_Y, SOLIDS, { facing: 1 }),
    flight: createFlight(seed, t),
    catches: 0,
    combo: 0,
    bestCombo: 0,
    lastCatch: null,
    leavesSwiped: 0,
    cans: CANS.map(() => false),
  };
}

/** Moths and leaves touched by the cat in the air are caught or knocked away. */
function catchInAir(s: MothState, t: MothBalance, events: MothEvent[]): void {
  if (s.cat.body.grounded) return;
  const rect = bodyRect(s.cat.body);
  for (const m of s.flight.moths) {
    if (!m.flying || !overlaps(rect, mothRect(m))) continue;
    removeMoth(m, s.seed, t);
    s.catches++;
    s.combo = s.lastCatch !== null && s.steps - s.lastCatch < COMBO_STEPS ? s.combo + 1 : 1;
    s.lastCatch = s.steps;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    events.push({
      type: 'mothCaught',
      slot: m.slot,
      x: m.x,
      y: m.y,
      catches: s.catches,
      combo: s.combo,
    });
    if (s.catches === t.catchTarget) events.push({ type: 'goalReached', catches: s.catches });
  }
  const kept = s.flight.leaves.filter((leaf) => {
    if (!overlaps(rect, leafRect(leaf))) return true;
    s.leavesSwiped++;
    events.push({ type: 'leafSwiped', leaf: leaf.id, x: leaf.x, y: leaf.y });
    return false;
  });
  s.flight.leaves = kept;
}

function collect(s: MothState, events: MothEvent[]): void {
  const rect = bodyRect(s.cat.body);
  CANS.forEach((can, index) => {
    if (!s.cans[index] && overlaps(rect, canRect(can))) {
      s.cans[index] = true;
      events.push({ type: 'canCollected', index, x: can.x, y: can.y });
    }
  });
}

/** Steps left of the current combo's 3 s (0 when no chain is running). */
export const comboLeft = (s: MothState): number =>
  s.combo === 0 || s.lastCatch === null ? 0 : Math.max(0, COMBO_STEPS - (s.steps - s.lastCatch));

export function stepMoth(s: MothState, input: GameInput): MothEvent[] {
  const events: MothEvent[] = [];
  if (s.phase !== 'play') return events;
  const t = tuningOf(s);
  s.steps++;
  events.push(...stepCat(s.cat, input, SOLIDS));
  events.push(...advanceFlight(s.flight, s.seed, t));
  // A chain whose 3 s have run out ends before this step's catches are counted.
  if (s.combo > 0 && comboLeft(s) === 0) {
    if (s.combo >= 2) events.push({ type: 'comboEnded', combo: s.combo });
    s.combo = 0;
  }
  catchInAir(s, t, events);
  collect(s, events);
  // The clear is judged when the time is up; short of the target, the attempt times out.
  if (s.steps >= t.timeLimitSteps && s.catches >= t.catchTarget) s.phase = 'cleared';
  return events;
}

/** Share of the level's target caught so far, for the HUD (FR-5). */
export const mothProgress = (s: MothState): number =>
  Math.min(1, s.catches / tuningOf(s).catchTarget);

export function mothResult(s: MothState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: CANS.length,
    mastery: cleared && (s.catches >= MASTERY_CATCHES || s.bestCombo >= MASTERY_COMBO),
    steps: s.steps,
    score: s.catches,
  };
}
