// Bot for Biscuit Making (SPEC §8): presses one paw per beat, alternating.
// - `perfect` presses the expected paw exactly on every beat (the chart is in the state).
// - `reasonable` aims at every beat with timing noise from a seeded generator: a player's spread
//   of ±SPREAD steps (two uniform rolls added, so most presses land near the beat), wider on a
//   beat that breaks the rhythm it has settled into (a drift, a snore's double, the beat after a
//   sigh). Now and then, on a snore's quick double, it uses the same paw twice.
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import type { Rng } from '../../../src/core/math/rng';
import { createRng } from '../../../src/core/math/rng';
import type { Chart, KneadingState, Paw } from '../../../src/core/minigames/kneading';
import { expectedPaw } from '../../../src/core/minigames/kneading';
import type { BotSkill, MinigameBot } from './types';

/** The reasonable bot's timing spread on a beat that keeps the rhythm, in steps either side. */
export const SPREAD = 9;
/** Its spread on a beat that comes sooner or later than the rhythm so far said. */
export const SURPRISE_SPREAD = 14;
/** Chance that it presses the same paw again on a snore's double beat. */
export const DOUBLE_SLIP = 0.1;
/** A beat whose gap from the one before changes by at least this much breaks the rhythm. */
export const SURPRISE_STEPS = 4;
/** Planned presses are at least this far apart, so every press is a new key-down. */
const MIN_PRESS_GAP = 2;

interface Plan {
  readonly step: number;
  /** Press the paw of the last hit again (a slip). */
  readonly slip: boolean;
}

/** Whether beat `i` breaks the rhythm of the two beats before it (by `SURPRISE_STEPS` or more). */
export function isSurprise(chart: Chart, i: number): boolean {
  const at = (k: number): number | undefined => chart.beats[k]?.step;
  const [a, b, c] = [at(i - 2), at(i - 1), at(i)];
  if (a === undefined || b === undefined || c === undefined) return false;
  return Math.abs(c - b - (b - a)) >= SURPRISE_STEPS;
}

/** A roll in [-spread, spread], most likely near 0 (two uniform rolls added). */
const noise = (rng: Rng, spread: number): number =>
  Math.round((rng.next() + rng.next() - 1) * spread);

function plan(chart: Chart, skill: BotSkill, rng: Rng): Plan[] {
  const plans: Plan[] = [];
  let last = -Infinity;
  for (const beat of chart.beats) {
    let step = beat.step;
    let slip = false;
    if (skill === 'reasonable') {
      step += noise(rng, isSurprise(chart, beat.index) ? SURPRISE_SPREAD : SPREAD);
      slip = beat.double && rng.next() < DOUBLE_SLIP;
    }
    step = Math.max(step, last + MIN_PRESS_GAP, 1);
    plans.push({ step, slip });
    last = step;
  }
  return plans;
}

const pawInput = (paw: Paw): GameInput => ({
  ...NO_INPUT,
  left: paw === 'left',
  right: paw === 'right',
});

export const kneadingBot: MinigameBot<KneadingState> = {
  id: 'kneading',
  player(skill: BotSkill, seed: number) {
    const rng = createRng(seed).fork(`kneading-bot:${skill}`);
    let plans: Plan[] | null = null;
    let next = 0;
    return (s: KneadingState): GameInput => {
      plans ??= plan(s.chart, skill, rng);
      const t = s.steps + 1;
      while ((plans[next]?.step ?? Infinity) < t) next++;
      const p = plans[next];
      if (p?.step !== t) return NO_INPUT;
      next++;
      const paw = p.slip && s.lastPaw !== null ? s.lastPaw : expectedPaw(s);
      return pawInput(paw);
    };
  },
};
