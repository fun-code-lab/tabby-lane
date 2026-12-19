// The hazards of Kitchen Chaos (FR-11). Each one runs its own cycle, as data: `idle` → `warn` →
// `active` → `cooldown` → `idle`… It can hit only while `active`, and it always spends its full
// `warnSteps` in `warn` first, so every hit is announced. Idle gaps are rolled from the seed per
// hazard and cycle (`fork('<id>:<cycle>')`), so the schedule never depends on the cat.
import type { HazardKind, HazardTuning, KitchenBalance, StepRange } from '../../balance/kitchen';
import { createRng } from '../../math/rng';
import type { HazardDef } from './world';

export type HazardPhase = 'idle' | 'warn' | 'active' | 'cooldown';

export interface Hazard {
  readonly id: string;
  readonly kind: HazardKind;
  phase: HazardPhase;
  /** Steps spent in the current phase (1 on the first step of a phase). */
  phaseStep: number;
  /** How long the current phase lasts. */
  phaseLength: number;
  /** Cycles started so far (feeds the rolls of the idle gaps). */
  cycle: number;
}

export type HazardEvent =
  | {
      readonly type: 'hazardWarn';
      readonly id: string;
      readonly kind: HazardKind;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'hazardStrike';
      readonly id: string;
      readonly kind: HazardKind;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'hazardCalm';
      readonly id: string;
      readonly kind: HazardKind;
      readonly x: number;
      readonly y: number;
    };

const roll = (seed: number, label: string, [min, max]: StepRange): number =>
  createRng(seed).fork(label).int(min, max);

const isSteps = (n: number, min: number): boolean => Number.isInteger(n) && n >= min;

/** Throws on a broken balance entry: a hazard must warn and strike for at least one step. */
export function checkKitchenTuning(tuning: KitchenBalance): void {
  for (const [kind, t] of Object.entries(tuning.hazards)) {
    const ranges = [t.gap, t.first];
    const ok =
      isSteps(t.warnSteps, 1) &&
      isSteps(t.activeSteps, 1) &&
      isSteps(t.cooldownSteps, 0) &&
      ranges.every(([min, max]) => isSteps(min, 0) && isSteps(max, min));
    if (!ok) throw new Error(`kitchen: bad tuning for the ${kind} hazard`);
  }
  if (!(tuning.broomReach > 0)) throw new Error('kitchen: the broom reach must be positive');
}

export function createHazard(def: HazardDef, seed: number, tuning: KitchenBalance): Hazard {
  const t = tuning.hazards[def.kind];
  return {
    id: def.id,
    kind: def.kind,
    phase: 'idle',
    phaseStep: 0,
    phaseLength: roll(seed, `${def.id}:first`, t.first),
    cycle: 0,
  };
}

function lengthOf(h: Hazard, phase: HazardPhase, t: HazardTuning, seed: number): number {
  switch (phase) {
    case 'warn':
      return t.warnSteps;
    case 'active':
      return t.activeSteps;
    case 'cooldown':
      return t.cooldownSteps;
    case 'idle':
      return roll(seed, `${h.id}:${h.cycle}`, t.gap);
  }
}

const NEXT: Readonly<Record<HazardPhase, HazardPhase>> = {
  idle: 'warn',
  warn: 'active',
  active: 'cooldown',
  cooldown: 'idle',
};

/**
 * Advances a hazard by one step: when its phase has run its length it moves on (skipping phases
 * of length 0). Returns the event of the phase it entered, if any.
 */
export function stepHazard(
  h: Hazard,
  def: HazardDef,
  tuning: KitchenBalance,
  seed: number,
): HazardEvent | null {
  const t = tuning.hazards[h.kind];
  h.phaseStep++;
  if (h.phaseStep <= h.phaseLength) return null;
  let entered: HazardPhase = h.phase;
  // A phase of length 0 is skipped (an idle gap may roll 0); `warnSteps` is never 0
  // (`checkKitchenTuning`), so a hazard never strikes unannounced.
  do {
    entered = NEXT[entered];
    if (entered === 'warn') h.cycle++;
    h.phaseLength = lengthOf(h, entered, t, seed);
  } while (h.phaseLength === 0);
  h.phase = entered;
  h.phaseStep = 1;
  const at = { id: h.id, kind: h.kind, x: def.x, y: def.y };
  if (entered === 'warn') return { type: 'hazardWarn', ...at };
  if (entered === 'active') return { type: 'hazardStrike', ...at };
  if (entered === 'cooldown') return { type: 'hazardCalm', ...at };
  return null;
}
