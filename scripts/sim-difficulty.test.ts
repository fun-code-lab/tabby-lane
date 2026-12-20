import { describe, expect, it } from 'vitest';
import { createRegistry } from '../src/core/framework/registry';
import type { AnyMinigameDef } from '../src/core/framework/minigame';
import { NO_INPUT } from '../src/core/game-input';
import type { MinigameBot } from '../tests/support/bots/types';
import type { TestState } from '../tests/support/test-minigame';
import { TEST_MINIGAME } from '../tests/support/test-minigame';
import { parseArgs, simDifficulty } from './sim-difficulty';

/**
 * The test minigame under a real id, with a bot that walks to the goal: the perfect one at
 * once, the reasonable one only on odd seeds (so its rate is 50 % on every level).
 */
const walker = { ...TEST_MINIGAME, id: 'kitchen' } as unknown as AnyMinigameDef;
const walkerBot: MinigameBot<TestState> = {
  id: 'kitchen',
  player: (skill, seed) => () =>
    skill === 'perfect' || seed % 2 === 1 ? { ...NO_INPUT, right: true } : NO_INPUT,
};
const bots = (): MinigameBot<unknown> => walkerBot as unknown as MinigameBot<unknown>;

describe('sim-difficulty', () => {
  it('prints the rates of a registered minigame', () => {
    const report = simDifficulty({ minigame: 'box-trip', seeds: 1 });
    expect(report.lines[0]).toBe('box-trip (1 seeds)');
    expect(report.lines[1]).toMatch(/difficulty\s+perfect\s+reasonable\s+target/);
    for (const [i, d] of ['relaxed', 'normal', 'challenge'].entries()) {
      expect(report.lines[2 + i]).toMatch(
        new RegExp(`^ {2}${d}\\s+\\d+ %\\s+\\d+ %\\s+\\d+ %–\\d+ %$`),
      );
    }
    // One seed cannot land in every reasonable band, so the verdict is listed either way.
    expect(report.lines.slice(5).some((l) => /ladder: pass|✗/.test(l))).toBe(true);
    // Simulating beside the whole suite takes several times as long as alone (DECISIONS #51).
  }, 30_000);

  it('reports what breaks the ladder, and minigames without a bot', () => {
    const registry = createRegistry([walker]);
    const report = simDifficulty({ registry, bots, seeds: 4 });
    expect(report.ok).toBe(false);
    expect(report.lines).toContain('  normal     100 %     50 %        35 %–75 %');
    expect(report.lines).toContain('  ✗ reasonable bot clears relaxed 50 %, expected 90 %–100 %');
    expect(report.lines).toContain('  ✗ reasonable bot clears challenge 50 %, expected 5 %–40 %');
    const none = simDifficulty({ registry, bots: () => undefined });
    expect(none.lines).toEqual(['kitchen: no bot', '']);
    const missing = simDifficulty({ registry, bots, minigame: 'library' });
    expect(missing).toEqual({ ok: false, lines: ['sim:difficulty: "library" is not registered.'] });
  });

  it('reads --minigame and --seeds', () => {
    expect(parseArgs([])).toEqual({});
    expect(parseArgs(['--minigame', 'box-trip', '--seeds', '5'])).toEqual({
      minigame: 'box-trip',
      seeds: 5,
    });
    expect(() => parseArgs(['--minigame', 'nope'])).toThrow('unknown minigame');
    expect(() => parseArgs(['--seeds', '0'])).toThrow('positive integer');
  });
});
