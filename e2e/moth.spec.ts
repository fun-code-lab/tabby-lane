import type { Page } from '@playwright/test';
import type { Attempt } from '../src/core/framework/attempt';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import type { MothState } from '../src/core/minigames/moth';
import { moth } from '../src/core/minigames/moth';
import { mothBot } from '../tests/support/bots/moth';
import { playBot } from '../tests/support/ladder';
import { frames, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

const SEED = 5;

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

const send = (page: Page, inputs: readonly GameInput[]): Promise<void> =>
  page.evaluate((script) => {
    for (const [input, steps] of script) window.__tabbylane?.input(input, steps);
  }, runs(inputs));

async function start(page: Page, difficulty: 'normal' | 'relaxed', seed: number): Promise<void> {
  await page.evaluate(
    (options) => {
      window.__tabbylane?.startMinigame({ id: 'moth', ...options });
    },
    { difficulty, seed },
  );
  await frames(page);
}

/** The attempt the inputs lead to, played in Node. */
function reference(
  inputs: readonly GameInput[],
  difficulty: 'normal' | 'relaxed',
  seed: number,
): Attempt<MothState> {
  const attempt = createAttempt(moth, difficulty, seed);
  for (const input of inputs) stepAttempt(attempt, input);
  return attempt;
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(moth, mothBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  // Stops to look at: just after a catch (the sparkle) and one with a leaf in the sky.
  const probe = createAttempt(moth, 'normal', SEED);
  const stops: number[] = [];
  run.inputs.forEach((input, i) => {
    for (const event of stepAttempt(probe, input)) {
      if (event.type === 'mothCaught' && stops.length < 6) stops.push(i + 3);
    }
  });
  expect(stops.length).toBeGreaterThan(2);

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'moth', status: 'running' });
  expect(before?.moth).toMatchObject({ catches: 0, combo: 0, phase: 'play', cans: 0 });
  expect(before?.moth?.moths.length).toBe(2);
  await page.screenshot({ path: testInfo.outputPath('moth-start.png') });

  let from = 0;
  for (const stop of stops) {
    await send(page, run.inputs.slice(from, stop));
    from = stop;
    await frames(page);
    await page.screenshot({ path: testInfo.outputPath(`moth-${String(stop)}.png`) });
  }
  await send(page, run.inputs.slice(from));

  const after = await page.evaluate(() => window.__tabbylane?.state());
  expect(after?.status).toBe('cleared');
  expect(after?.result).toMatchObject({
    cleared: true,
    steps: run.inputs.length,
    cans: attemptResult(reference(run.inputs, 'normal', SEED)).cans,
  });
  expect(after?.moth?.catches).toBeGreaterThanOrEqual(8);
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(
    hashAttempt(reference(run.inputs, 'normal', SEED)),
  );

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('moth-results.png') });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  // A restart plays the difficulty chosen in the settings (Normal), so the test starts there.
  await start(page, 'normal', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ right: true }, 60);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.moth?.steps).toBe(60);
  expect(moved?.moth?.catX).toBeGreaterThan(260);

  const ms = await page.evaluate(async () => {
    const begin = performance.now();
    window.__tabbylane?.restart();
    // The scene restarts on the next frame: wait for it to draw.
    await new Promise<void>((done) =>
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          done();
        });
      }),
    );
    return performance.now() - begin;
  });
  expect(ms).toBeLessThan(1000);
  const again = await page.evaluate(() => window.__tabbylane?.state());
  expect(again).toMatchObject({ status: 'running', attempts: 2, seed: 3 });
  expect(again?.moth).toMatchObject({ steps: 0, catX: 240, catches: 0 });
});

test('the street lamp opens after three cleared minigames and plays the night chase', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave(['box-trip', 'kitchen', 'kittens']);
    window.__tabbylane?.startStreet({ seed: 1, at: 'street-lamp', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Street lamp' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Moth and Lamp' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('moth-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'moth', status: 'running' });
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('night-chase');
});
