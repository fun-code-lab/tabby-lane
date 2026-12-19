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

describe('golden:update', () => {
  it('writes a run per recipe that replays to what it records', async () => {
    const files = await updateGoldenRuns(dir);
    expect(files).toHaveLength(RECIPES.length);
    for (const { name, run } of loadGoldenRuns(dir)) {
      expect(replay(run), name).toEqual({ hash: run.hash, result: run.result });
    }
  });
});
