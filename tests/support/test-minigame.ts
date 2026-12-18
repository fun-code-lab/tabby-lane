// A tiny minigame used only by tests of the framework (never registered in the game).
// The cat walks a one-dimensional track: right/left move 1 px per step, cans lie along the way,
// the goal is at the end. Jump makes it stumble (a setback that costs time); action makes it fall
// into a pit (its own failure). The survival variant has no goal: it clears when time runs out.
import type { DifficultyTable } from '../../src/core/balance/difficulty';
import { byDifficulty } from '../../src/core/balance/difficulty';
import type {
  CanCollectedEvent,
  SetbackEvent,
  TimeLostEvent,
} from '../../src/core/framework/events';
import type { BaseBalance, MinigameDef } from '../../src/core/framework/minigame';
import { createRng } from '../../src/core/math/rng';
import { hashData } from '../../src/core/math/hash';

export interface TestBalance extends BaseBalance {
  /** Shortest goal distance; the seed adds 0–`goalSpread`. */
  readonly goal: number;
  readonly goalSpread: number;
  /** Mastery: clear within this many steps without a stumble. */
  readonly parSteps: number;
}

export const TEST_BALANCE: DifficultyTable<TestBalance> = {
  relaxed: { timeLimitSteps: 600, goal: 40, goalSpread: 10, parSteps: 120 },
  normal: { timeLimitSteps: 300, goal: 60, goalSpread: 10, parSteps: 90 },
  challenge: { timeLimitSteps: 200, goal: 80, goalSpread: 10, parSteps: 95 },
};

/** Can positions on the track (all before the shortest goal). */
export const TEST_CANS: readonly number[] = [10, 20, 30];
/** Time a stumble costs. */
export const STUMBLE_STEPS = 60;

export interface TestState {
  readonly tuning: TestBalance;
  readonly goal: number;
  x: number;
  steps: number;
  cans: boolean[];
  stumbles: number;
  fell: boolean;
}

export type TestMinigameDef = MinigameDef<TestState, 'test-minigame'>;

export function testMinigame(options: { readonly survival?: boolean } = {}): TestMinigameDef {
  const survival = options.survival ?? false;
  const reachedGoal = (s: TestState): boolean => !survival && s.x >= s.goal;
  return {
    id: 'test-minigame',
    verb: 'dash',
    balance: TEST_BALANCE,
    survival,
    create(seed, difficulty) {
      const tuning = byDifficulty(TEST_BALANCE, difficulty);
      const rng = createRng(seed).fork('goal');
      return {
        tuning,
        goal: tuning.goal + rng.int(0, tuning.goalSpread),
        x: 0,
        steps: 0,
        cans: TEST_CANS.map(() => false),
        stumbles: 0,
        fell: false,
      };
    },
    step(s, input) {
      const events: (SetbackEvent | TimeLostEvent | CanCollectedEvent)[] = [];
      s.steps++;
      if (input.actionPressed) s.fell = true;
      if (input.jumpPressed) {
        s.stumbles++;
        events.push({ type: 'setback', x: s.x, y: 0 }, { type: 'timeLost', steps: STUMBLE_STEPS });
      }
      if (!s.fell) s.x += (input.right ? 1 : 0) - (input.left ? 1 : 0);
      TEST_CANS.forEach((canX, index) => {
        if (!s.cans[index] && s.x === canX) {
          s.cans[index] = true;
          events.push({ type: 'canCollected', index, x: canX, y: 0 });
        }
      });
      return events;
    },
    status: (s) => (s.fell ? 'failed' : reachedGoal(s) ? 'cleared' : 'running'),
    result: (s) => ({
      cleared: reachedGoal(s),
      cans: s.cans.filter(Boolean).length,
      cansTotal: TEST_CANS.length,
      mastery: s.stumbles === 0 && s.steps <= s.tuning.parSteps,
      steps: s.steps,
      score: s.x,
    }),
    hash: (s) => hashData(s),
  };
}

export const TEST_MINIGAME = testMinigame();
export const SURVIVAL_TEST_MINIGAME = testMinigame({ survival: true });
