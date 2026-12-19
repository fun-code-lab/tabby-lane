import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import { kitchen } from '../src/core/minigames/kitchen';
import { kitchenBot } from '../tests/support/bots/kitchen';
import { playBot } from '../tests/support/ladder';
import { waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

const SEED = 1;

// Trace recording makes WebGL tests 10-30 times slower in software GL (DECISIONS #37).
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

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(kitchen, kitchenBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  const reference = createAttempt(kitchen, 'normal', SEED);
  for (const input of run.inputs) stepAttempt(reference, input);

  await openGame(page);
  await page.evaluate((seed) => {
    window.__tabbylane?.startMinigame({ id: 'kitchen', difficulty: 'normal', seed });
  }, SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'kitchen', status: 'running' });
  await page.screenshot({ path: testInfo.outputPath('kitchen-start.png') });

  await page.evaluate((script) => {
    for (const [input, steps] of script) window.__tabbylane?.input(input, steps);
  }, runs(run.inputs));

  const after = await page.evaluate(() => window.__tabbylane?.state());
  expect(after?.status).toBe('cleared');
  expect(after?.result).toMatchObject({
    cleared: true,
    steps: run.inputs.length,
    cans: attemptResult(reference).cans,
  });
  expect(after?.kitchen).toMatchObject({ phase: 'cleared', hits: 0 });
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(hashAttempt(reference));

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('kitchen-results.png') });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startMinigame({ id: 'kitchen', difficulty: 'relaxed', seed: 3 });
    window.__tabbylane?.input({ right: true }, 60);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.kitchen?.catX).toBeGreaterThan(80);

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
  expect(again?.kitchen).toMatchObject({ steps: 0, catX: 40, hits: 0 });
});

test('the kitchen window opens after one cleared minigame and plays', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave(['box-trip']);
    window.__tabbylane?.startStreet({ seed: 1, at: 'kitchen-window', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Kitchen window' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Kitchen Chaos' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('kitchen-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'kitchen', status: 'running' });
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('platform');
});
