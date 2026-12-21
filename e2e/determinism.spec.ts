// The golden runs recorded in Node, played again by the build in each browser through the e2e
// hook: the same seed and inputs must give the same world there too (FR-9, NFR-1).
import type { Page } from '@playwright/test';
import type { GoldenRun, InputRun } from '../tests/golden/format';
import { decodeInput, loadGoldenRuns } from '../tests/golden/format';
import { frames, hookState } from './support/flow';
import { expect, openGame, test } from './support/page';

// Trace recording makes WebGL tests 10-30 times slower in software GL (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

/** Starts what `run` recorded, by hand: nothing moves until the test sends the inputs. */
async function start(page: Page, run: GoldenRun): Promise<void> {
  await page.evaluate(
    (options) => {
      if (options.kind === 'street') window.__tabbylane?.startStreet({ seed: options.seed });
      else {
        window.__tabbylane?.startMinigame({
          id: options.minigame,
          difficulty: options.difficulty,
          seed: options.seed,
        });
      }
    },
    run.kind === 'street'
      ? { kind: run.kind, seed: run.seed }
      : {
          kind: run.kind,
          minigame: run.minigame,
          difficulty: run.difficulty,
          seed: run.seed,
        },
  );
  // Let the scene that was just started be there to step.
  await frames(page);
}

async function play(page: Page, inputs: readonly InputRun[]): Promise<void> {
  await page.evaluate(
    (script) => {
      for (const [input, steps] of script) window.__tabbylane?.input(input, steps);
    },
    inputs.map(([keys, steps]) => [decodeInput(keys), steps] as const),
  );
}

test('the golden hashes match in Chromium and Firefox', async ({ page }) => {
  test.setTimeout(120_000);
  const runs = loadGoldenRuns();
  expect(runs.length).toBeGreaterThan(0);
  await openGame(page);

  for (const { name, run } of runs) {
    await start(page, run);
    await play(page, run.inputs);
    expect(await page.evaluate(() => window.__tabbylane?.hash()), name).toBe(run.hash);
    const state = await hookState(page);
    if (run.kind === 'street') {
      const { steps, catX, catY, nearPlace, entered } = run.result;
      // `night` is the hook's own extra (how dark it is where the cat stands), not part of the result.
      const { night, ...result } = state.street ?? { night: Number.NaN };
      expect(result, name).toEqual({ steps, catX, catY, nearPlace, entered });
      expect(night, name).toBeGreaterThanOrEqual(0);
      expect(night, name).toBeLessThanOrEqual(1);
    } else {
      expect(state.result, name).toEqual(run.result);
    }
  }
});
