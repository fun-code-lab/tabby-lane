// `npm run sim:difficulty [-- --minigame <id>] [-- --seeds <n>]`: plays every registered minigame
// that has a bot on the ladder seeds and prints its clear rates per difficulty and skill, checked
// against SPEC §8 (FR-7). Exits 1 when a ladder fails, so tuning is measured, not guessed.
import { fileURLToPath } from 'node:url';
import { DIFFICULTIES } from '../src/core/balance/difficulty';
import type { Registry } from '../src/core/framework/registry';
import { registry as gameRegistry } from '../src/core/framework/registry';
import { isMinigameId } from '../src/core/framework/minigame';
import { botFor } from '../tests/support/bots/index';
import type { MinigameBot } from '../tests/support/bots/types';
import type { MinigameId } from '../src/core/framework/minigame';
import {
  LADDER_SEED_COUNT,
  ladderProblems,
  ladderRates,
  ladderSeeds,
  pct,
  REASONABLE_TARGETS,
} from '../tests/support/ladder';

export interface SimOptions {
  /** Only this minigame (default: every registered one with a bot). */
  readonly minigame?: MinigameId;
  readonly seeds?: number;
  readonly registry?: Registry;
  readonly bots?: (id: MinigameId) => MinigameBot<unknown> | undefined;
}

export interface SimReport {
  readonly ok: boolean;
  readonly lines: readonly string[];
}

const cell = (text: string, width: number): string => text.padEnd(width);

export function simDifficulty(options: SimOptions = {}): SimReport {
  const registry = options.registry ?? gameRegistry;
  const bots = options.bots ?? botFor;
  const seeds = ladderSeeds(options.seeds ?? LADDER_SEED_COUNT);
  const defs = registry.list.filter(
    (def) => options.minigame === undefined || def.id === options.minigame,
  );
  if (options.minigame !== undefined && defs.length === 0) {
    return { ok: false, lines: [`sim:difficulty: "${options.minigame}" is not registered.`] };
  }
  const lines: string[] = [];
  let ok = true;
  for (const def of defs) {
    const bot = bots(def.id);
    if (bot === undefined) {
      lines.push(`${def.id}: no bot`, '');
      continue;
    }
    const rates = ladderRates(def, bot, seeds);
    lines.push(`${def.id} (${seeds.length} seeds)`);
    lines.push(`  ${cell('difficulty', 11)}${cell('perfect', 10)}${cell('reasonable', 12)}target`);
    for (const d of DIFFICULTIES) {
      const [min, max] = REASONABLE_TARGETS[d];
      lines.push(
        `  ${cell(d, 11)}${cell(pct(rates.perfect[d].rate), 10)}` +
          `${cell(pct(rates.reasonable[d].rate), 12)}${pct(min)}–${pct(max)}`,
      );
    }
    const problems = ladderProblems(rates);
    if (problems.length > 0) ok = false;
    lines.push(...(problems.length === 0 ? ['  ladder: pass'] : problems.map((p) => `  ✗ ${p}`)));
    lines.push('');
  }
  return { ok, lines };
}

/** Reads `--minigame <id>` and `--seeds <n>`. */
export function parseArgs(argv: readonly string[]): SimOptions {
  const value = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const minigame = value('--minigame');
  const seeds = value('--seeds');
  if (minigame !== undefined && !isMinigameId(minigame)) {
    throw new Error(`unknown minigame "${minigame}"`);
  }
  const count = seeds === undefined ? undefined : Number(seeds);
  if (count !== undefined && !(Number.isInteger(count) && count > 0)) {
    throw new Error(`--seeds needs a positive integer, got "${String(seeds)}"`);
  }
  return {
    ...(minigame === undefined ? {} : { minigame }),
    ...(count === undefined ? {} : { seeds: count }),
  };
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  const report = simDifficulty(parseArgs(process.argv.slice(2)));
  for (const line of report.lines) console.log(line);
  process.exitCode = report.ok ? 0 : 1;
}
