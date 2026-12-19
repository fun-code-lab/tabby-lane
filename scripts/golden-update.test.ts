import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadGoldenRuns, replay } from '../tests/golden/format';
import { RECIPES } from '../tests/golden/recipes';
import { updateGoldenRuns } from './golden-update';

const dir = mkdtempSync(join(tmpdir(), 'tabby-golden-'));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/**
 * Recording plays every recipe's bot, so the test grows with each minigame: under 2 s alone with
 * three minigames, past Vitest's 5 s default when the whole suite runs in parallel (DECISIONS #48,
 * as #45 did for the determinism test).
 */
const RECORD_TIMEOUT_MS = 30_000;

describe('golden:update', () => {
  it(
    'writes a run per recipe that replays to what it records',
    { timeout: RECORD_TIMEOUT_MS },
    async () => {
      const files = await updateGoldenRuns(dir);
      expect(files).toHaveLength(RECIPES.length);
      for (const { name, run } of loadGoldenRuns(dir)) {
        expect(replay(run), name).toEqual({ hash: run.hash, result: run.result });
      }
    },
  );
});
