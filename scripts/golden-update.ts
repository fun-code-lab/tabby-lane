// `npm run golden:update`: records every golden run again from its recipe
// (`tests/golden/recipes.ts`) and writes `tests/golden/runs/<name>.json`. A golden run changes only
// with a `DECISIONS.md` entry saying why the new result is right (SPEC §8).
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { registry } from '../src/core/framework/registry';
import type { GameInput } from '../src/core/game-input';
import { botFor } from '../tests/support/bots/index';
import { gameInputs } from '../tests/support/game-input';
import { playBot } from '../tests/support/ladder';
import type { GoldenRun, GoldenScript } from '../tests/golden/format';
import { encodeInputs, GOLDEN_DIR, replay } from '../tests/golden/format';
import type { Recipe } from '../tests/golden/recipes';
import { RECIPES } from '../tests/golden/recipes';

function recordedInputs(recipe: Recipe): readonly GameInput[] {
  if (recipe.kind === 'street') return gameInputs(recipe.script);
  const bot = botFor(recipe.minigame);
  if (bot === undefined) throw new Error(`${recipe.name}: "${recipe.minigame}" has no bot`);
  const def = registry.get(recipe.minigame);
  return playBot(def, bot, recipe.skill, recipe.difficulty, recipe.seed).inputs;
}

/** The golden run of `recipe` as the code behaves now. */
export function recordGolden(recipe: Recipe): GoldenRun {
  const inputs = encodeInputs(recordedInputs(recipe));
  const draft: GoldenScript =
    recipe.kind === 'street'
      ? { kind: recipe.kind, seed: recipe.seed, inputs }
      : {
          kind: recipe.kind,
          minigame: recipe.minigame,
          difficulty: recipe.difficulty,
          seed: recipe.seed,
          inputs,
        };
  const run = { ...draft, ...replay(draft) } as GoldenRun;
  if (run.kind === 'minigame' && !run.result.cleared) {
    throw new Error(`${recipe.name}: the bot does not clear it; choose another seed`);
  }
  return run;
}

/** Writes the runs of `recipes` into `dir`; returns the files written. */
export async function updateGoldenRuns(
  dir: string = GOLDEN_DIR,
  recipes: readonly Recipe[] = RECIPES,
): Promise<string[]> {
  mkdirSync(dir, { recursive: true });
  const config = await resolveConfig(resolve(GOLDEN_DIR, 'run.json'));
  const files: string[] = [];
  for (const recipe of recipes) {
    const file = resolve(dir, `${recipe.name}.json`);
    const text = JSON.stringify(recordGolden(recipe), null, 2);
    writeFileSync(file, await format(text, { ...config, parser: 'json' }), 'utf8');
    files.push(file);
  }
  return files;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const file of await updateGoldenRuns()) console.log(`recorded ${file}`);
}
