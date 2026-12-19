// The regression baseline (SPEC §8): every recorded run must still end as it did. A change here
// needs `npm run golden:update` and a `DECISIONS.md` entry explaining why the new result is right.
import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../../src/core/balance/difficulty';
import { registry } from '../../src/core/framework/registry';
import { loadGoldenRuns, replay } from './format';

const runs = loadGoldenRuns();

describe('golden runs', () => {
  it('every golden run gives its recorded hash', () => {
    expect(runs.length).toBeGreaterThan(0);
    for (const { name, run } of runs) {
      expect(replay(run), name).toEqual({ hash: run.hash, result: run.result });
    }
  });

  it('there is a cleared run of every minigame on every difficulty, and one of the street', () => {
    const recorded = runs.map(({ run }) =>
      run.kind === 'street' ? 'street' : `${run.minigame} ${run.difficulty}`,
    );
    const wanted = registry.list.flatMap((def) => DIFFICULTIES.map((d) => `${def.id} ${d}`));
    expect(recorded).toEqual(expect.arrayContaining([...wanted, 'street']));
    for (const { name, run } of runs) {
      if (run.kind === 'minigame') expect(run.result.cleared, name).toBe(true);
    }
  });
});
