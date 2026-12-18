// The difficulty ladder of SPEC §8: bots play a minigame on many seeds and the clear rates are
// checked against fixed thresholds. Used by every `<id>.slow.test.ts` and by `sim:difficulty`.
import type { Difficulty } from '../../src/core/balance/difficulty';
import { DIFFICULTIES } from '../../src/core/balance/difficulty';
import type { FinalResult } from '../../src/core/framework/attempt';
import { attemptResult, createAttempt, stepAttempt } from '../../src/core/framework/attempt';
import type { MinigameDef } from '../../src/core/framework/minigame';
import type { GameInput } from '../../src/core/game-input';
import type { BotSkill, MinigameBot } from './bots/types';
import { BOT_SKILLS } from './bots/types';

/** Seeds per level (SPEC §8). */
export const LADDER_SEED_COUNT = 40;

/** Reasonable-bot clear rate per level (SPEC §8); the perfect bot must clear every seed. */
export const REASONABLE_TARGETS: Readonly<Record<Difficulty, readonly [min: number, max: number]>> =
  {
    relaxed: [0.9, 1],
    normal: [0.35, 0.75],
    challenge: [0.05, 0.4],
  };

export const ladderSeeds = (count: number = LADDER_SEED_COUNT): number[] =>
  Array.from({ length: count }, (_, i) => i + 1);

export interface BotRun {
  readonly result: FinalResult;
  /** Every input the bot gave, so a run can be replayed as a script. */
  readonly inputs: readonly GameInput[];
}

/** One attempt played by a bot until it ends (the time limit guarantees it does). */
export function playBot<S>(
  def: MinigameDef<S, string>,
  bot: MinigameBot<S>,
  skill: BotSkill,
  difficulty: Difficulty,
  seed: number,
): BotRun {
  const attempt = createAttempt(def, difficulty, seed);
  const player = bot.player(skill, seed);
  const inputs: GameInput[] = [];
  while (attempt.status === 'running') {
    const input = player(attempt.state);
    inputs.push(input);
    stepAttempt(attempt, input);
  }
  return { result: attemptResult(attempt), inputs };
}

export interface RateCell {
  readonly cleared: number;
  readonly total: number;
  readonly rate: number;
  /** Seeds the bot did not clear. */
  readonly failedSeeds: readonly number[];
}

export type LadderRates = Readonly<Record<BotSkill, Readonly<Record<Difficulty, RateCell>>>>;

export function clearRate<S>(
  def: MinigameDef<S, string>,
  bot: MinigameBot<S>,
  skill: BotSkill,
  difficulty: Difficulty,
  seeds: readonly number[],
): RateCell {
  const failedSeeds = seeds.filter(
    (seed) => !playBot(def, bot, skill, difficulty, seed).result.cleared,
  );
  const cleared = seeds.length - failedSeeds.length;
  return { cleared, total: seeds.length, rate: cleared / seeds.length, failedSeeds };
}

export function ladderRates<S>(
  def: MinigameDef<S, string>,
  bot: MinigameBot<S>,
  seeds: readonly number[] = ladderSeeds(),
): LadderRates {
  const bySkill = (skill: BotSkill): Record<Difficulty, RateCell> => ({
    relaxed: clearRate(def, bot, skill, 'relaxed', seeds),
    normal: clearRate(def, bot, skill, 'normal', seeds),
    challenge: clearRate(def, bot, skill, 'challenge', seeds),
  });
  const [perfect, reasonable] = BOT_SKILLS.map(bySkill);
  if (perfect === undefined || reasonable === undefined) throw new Error('missing bot skill');
  return { perfect, reasonable };
}

/** What breaks the SPEC §8 ladder; empty when it passes. */
export function ladderProblems(rates: LadderRates): string[] {
  const problems: string[] = [];
  for (const d of DIFFICULTIES) {
    const perfect = rates.perfect[d];
    if (perfect.cleared !== perfect.total) {
      problems.push(`perfect bot fails ${d} on seeds ${perfect.failedSeeds.join(', ')}`);
    }
    const [min, max] = REASONABLE_TARGETS[d];
    const { rate } = rates.reasonable[d];
    if (rate < min || rate > max) {
      problems.push(`reasonable bot clears ${d} ${pct(rate)}, expected ${pct(min)}–${pct(max)}`);
    }
  }
  for (const skill of BOT_SKILLS) {
    for (let i = 1; i < DIFFICULTIES.length; i++) {
      const easier = DIFFICULTIES[i - 1];
      const harder = DIFFICULTIES[i];
      if (easier === undefined || harder === undefined) continue;
      if (rates[skill][harder].rate > rates[skill][easier].rate) {
        problems.push(`${skill} bot clears ${harder} more often than ${easier}`);
      }
    }
  }
  return problems;
}

export const pct = (rate: number): string => `${Math.round(rate * 100)} %`;
