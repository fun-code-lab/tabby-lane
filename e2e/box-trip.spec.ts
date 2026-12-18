import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import { boxTrip } from '../src/core/minigames/box-trip';
import { boxTripBot } from '../tests/support/bots/box-trip';
import { playBot } from '../tests/support/ladder';
import { expect, openGame, test } from './support/page';

const SEED = 1;

// Trace recording takes screenshots of the moving WebGL canvas all the time; in software GL that
// made every test here 10-30 times slower (DECISIONS #37). The failure screenshots stay.
test.use({ trace: 'off', screenshot: 'only-on-failure' });

/** Consecutive equal inputs become one `[input, steps]` run; a press stays a run of one step. */
function runs(inputs: readonly GameInput[]): [GameInput, number][] {
  const out: [GameInput, number][] = [];
  for (const input of inputs) {
    const last = out[out.length - 1];
    const pressed = input.jumpPressed || input.actionPressed;
    if (last && !pressed && JSON.stringify(last[0]) === JSON.stringify(input)) last[1]++;
    else out.push([input, 1]);
  }
  return out;
}

test('clears with the perfect script', async ({ page }, testInfo) => {
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(boxTrip, boxTripBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  const reference = createAttempt(boxTrip, 'normal', SEED);
  for (const input of run.inputs) stepAttempt(reference, input);

  await openGame(page);
  await page.evaluate(
    (options) => {
      window.__tabbylane?.startMinigame(options);
    },
    { id: 'box-trip' as const, difficulty: 'normal' as const, seed: SEED },
  );
  await page.locator('#app canvas').waitFor();

  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'box-trip', status: 'running' });

  await page.evaluate((script) => {
    for (const [input, steps] of script) window.__tabbylane?.input(input, steps);
  }, runs(run.inputs));
  await page.screenshot({ path: testInfo.outputPath('box-trip-cleared.png') });

  const after = await page.evaluate(() => window.__tabbylane?.state());
  expect(after?.status).toBe('cleared');
  expect(after?.result).toMatchObject({
    cleared: true,
    steps: run.inputs.length,
    cans: attemptResult(reference).cans,
  });
  expect(after?.boxTrip?.phase).toBe('cleared');
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(hashAttempt(reference));
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startMinigame({ id: 'box-trip', difficulty: 'relaxed', seed: 3 });
    window.__tabbylane?.input({ right: true }, 120);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.boxTrip?.catX).toBeGreaterThan(100);

  const ms = await page.evaluate(async () => {
    const start = performance.now();
    window.__tabbylane?.restart();
    // The scene restarts on the next frame: wait for it to draw.
    await new Promise<void>((done) =>
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          done();
        });
      }),
    );
    return performance.now() - start;
  });
  expect(ms).toBeLessThan(1000);
  const again = await page.evaluate(() => window.__tabbylane?.state());
  expect(again).toMatchObject({ status: 'running', attempts: 2, seed: 3 });
  expect(again?.boxTrip).toMatchObject({ steps: 0, catX: 32, catches: 0 });
});
