import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadGoldenRuns, replay } from '../tests/golden/format';
import { RECIPES } from '../tests/golden/recipes';
import { updateGoldenRuns } from './golden-update';

const dir = mkdtempSync(join(tmpdir(), 'tabby-golden-'));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/**
 * Recording plays a recipe's bot: under half a second alone, a few times that when the whole suite
 * runs in parallel, past Vitest's 5 s default (DECISIONS #48, as #45 did for the determinism
 * test). One test per recipe, so the time a test takes no longer grows with each minigame added
 * (DECISIONS #70).
 */
const RECORD_TIMEOUT_MS = 30_000;

describe('golden:update', () => {
  describe.each(RECIPES)('$name', (recipe) => {
    it('writes a run that replays to what it records', { timeout: RECORD_TIMEOUT_MS }, async () => {
      const files = await updateGoldenRuns(dir, [recipe]);
      expect(files).toEqual([resolve(dir, `${recipe.name}.json`)]);
      const written = loadGoldenRuns(dir).find(({ name }) => name === recipe.name);
      expect(written, recipe.name).toBeDefined();
      if (written === undefined) return;
      const { name, run } = written;
      expect(replay(run), name).toEqual({ hash: run.hash, result: run.result });
    });
  });

  // Runs after the recipes above (tests in a file run in order): every recipe left one file.
  it('leaves a run per recipe and nothing else', () => {
    expect(loadGoldenRuns(dir).map(({ name }) => name)).toEqual(
      RECIPES.map(({ name }) => name).sort(),
    );
  });
});
