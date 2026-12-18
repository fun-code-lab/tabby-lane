import { describe, expect, it } from 'vitest';
import { TEST_MINIGAME } from '../../../tests/support/test-minigame';
import type { MinigameDef } from '../framework/minigame';
import { registry } from '../framework/registry';
import {
  byDifficulty,
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  isDifficulty,
  missingDifficulties,
} from './difficulty';

/** Problems of a minigame's balance tables: a missing level or a bad time limit. */
function tableProblems(def: MinigameDef<unknown, string>): string[] {
  const problems = missingDifficulties(def.balance).map((d) => `${def.id}: no "${d}" table`);
  for (const d of DIFFICULTIES) {
    if (!Object.hasOwn(def.balance, d)) continue;
    const limit = def.balance[d].timeLimitSteps;
    if (!Number.isInteger(limit) || limit <= 0) problems.push(`${def.id}: bad time limit on ${d}`);
  }
  return problems;
}

describe('difficulty', () => {
  it('every registered minigame has the three tables', () => {
    for (const def of registry.list) expect(tableProblems(def)).toEqual([]);
    // The check itself: the test minigame passes, broken tables are caught.
    expect(tableProblems(TEST_MINIGAME)).toEqual([]);
    const twoLevels = {
      relaxed: TEST_MINIGAME.balance.relaxed,
      normal: TEST_MINIGAME.balance.normal,
    };
    const missing = { ...TEST_MINIGAME, balance: twoLevels } as unknown as MinigameDef<
      unknown,
      string
    >;
    expect(tableProblems(missing)).toEqual(['test-minigame: no "challenge" table']);
    const zero = {
      ...TEST_MINIGAME,
      balance: { ...TEST_MINIGAME.balance, relaxed: { timeLimitSteps: 0 } },
    };
    expect(tableProblems(zero)).toEqual(['test-minigame: bad time limit on relaxed']);
  });

  it('lists the three levels from easiest to hardest, Normal by default', () => {
    expect(DIFFICULTIES).toEqual(['relaxed', 'normal', 'challenge']);
    expect(DEFAULT_DIFFICULTY).toBe('normal');
  });

  it('byDifficulty picks the entry of a level and refuses a missing one', () => {
    const table = { relaxed: 1, normal: 2, challenge: 3 };
    expect(DIFFICULTIES.map((d) => byDifficulty(table, d))).toEqual([1, 2, 3]);
    const broken = { relaxed: 1, normal: 2 } as unknown as typeof table;
    expect(() => byDifficulty(broken, 'challenge')).toThrow(/"challenge"/);
  });

  it('isDifficulty accepts only the three names', () => {
    for (const d of DIFFICULTIES) expect(isDifficulty(d)).toBe(true);
    for (const v of ['easy', 'Normal', '', 1, null, undefined, {}])
      expect(isDifficulty(v)).toBe(false);
  });

  it('missingDifficulties reports absent and undefined levels', () => {
    expect(missingDifficulties({ relaxed: 1, normal: 2, challenge: 3 })).toEqual([]);
    expect(missingDifficulties({ normal: 2, challenge: undefined })).toEqual([
      'relaxed',
      'challenge',
    ]);
  });
});
