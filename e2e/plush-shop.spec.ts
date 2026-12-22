import type { Page } from '@playwright/test';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import { NO_INPUT } from '../src/core/game-input';
import { plushShop, START_X } from '../src/core/minigames/plush-shop';
import { plushShopBot } from '../tests/support/bots/plush-shop';
import { playBot } from '../tests/support/ladder';
import { frames, waitUi } from './support/flow';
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

const send = (page: Page, inputs: readonly GameInput[]): Promise<void> =>
  page.evaluate((script) => {
    for (const [input, steps] of script) window.__tabbylane?.input(input, steps);
  }, runs(inputs));

async function start(page: Page, difficulty: 'normal' | 'relaxed', seed: number): Promise<void> {
  await page.evaluate(
    (options) => {
      window.__tabbylane?.startMinigame({ id: 'plush-shop', ...options });
    },
    { difficulty, seed },
  );
  await frames(page);
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(plushShop, plushShopBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  // Stops for a look: while she hums, in the warning, in the look with the cue, and at the end.
  const reference = createAttempt(plushShop, 'normal', SEED);
  const stops = new Map<number, string>();
  run.inputs.forEach((input, i) => {
    const events = stepAttempt(reference, input);
    for (const event of events) {
      if (event.type === 'humStop' && !stops.has(i - 20)) stops.set(Math.max(1, i - 20), 'humming');
      if (event.type === 'humStop') stops.set(i + 10, 'warning');
      if (event.type === 'look')
        stops.set(i + 20, `look-${String((event as { pose?: string }).pose)}`);
    }
  });
  const ordered = [...stops.keys()].sort((a, b) => a - b).filter((n) => n < run.inputs.length - 5);
  expect(ordered.length).toBeGreaterThan(3);

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'plush-shop', status: 'running' });
  expect(before?.plushShop).toMatchObject({ catX: START_X, suspicion: 0, clerk: 'humming' });
  await page.screenshot({ path: testInfo.outputPath('plush-shop-start.png') });

  let from = 0;
  let shots = 0;
  for (const stop of ordered) {
    await send(page, run.inputs.slice(from, stop));
    from = stop;
    await frames(page);
    // A few of the stops are looked at: the first of each kind.
    const label = stops.get(stop) ?? 'stop';
    if (shots < 12 && (shots < 3 || label.startsWith('look-'))) {
      await page.screenshot({
        path: testInfo.outputPath(`plush-shop-${String(stop)}-${label}.png`),
      });
      shots++;
    }
  }
  await send(page, run.inputs.slice(from));

  const after = await page.evaluate(() => window.__tabbylane?.state());
  expect(after?.status).toBe('cleared');
  expect(after?.result).toMatchObject({
    cleared: true,
    steps: run.inputs.length,
    cans: attemptResult(createReference(run.inputs)).cans,
  });
  expect(after?.plushShop).toMatchObject({ phase: 'cleared', suspicion: 0 });
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(
    hashAttempt(createReference(run.inputs)),
  );

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('plush-shop-results.png') });
});

/** The attempt the inputs lead to, played in Node. */
function createReference(inputs: readonly GameInput[]): ReturnType<typeof createAttempt> {
  const attempt = createAttempt(plushShop, 'normal', SEED);
  for (const input of inputs) stepAttempt(attempt, input);
  return attempt;
}

test('walking while she looks raises suspicion, shown on the marks', async ({ page }, testInfo) => {
  // Walking right all the time: the first look sees it.
  const reference = createAttempt(plushShop, 'normal', SEED);
  const inputs: GameInput[] = [];
  while (reference.status === 'running' && reference.state.suspicion === 0) {
    const input = { ...NO_INPUT, right: true };
    inputs.push(input);
    stepAttempt(reference, input);
    if (inputs.length > 3000) throw new Error('walking never made her suspicious');
  }
  await openGame(page);
  await start(page, 'normal', SEED);
  await send(page, inputs);
  await frames(page);
  const during = (await page.evaluate(() => window.__tabbylane?.state()))?.plushShop;
  expect(during).toMatchObject({ suspicion: 1, clerk: 'looking' });
  await page.screenshot({ path: testInfo.outputPath('plush-shop-suspicion.png') });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  await start(page, 'relaxed', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ right: true }, 40);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.plushShop?.catX).toBeGreaterThan(START_X + 20);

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
  expect(again?.plushShop).toMatchObject({ steps: 0, catX: START_X, suspicion: 0 });
});

test('the toy shop window opens after four cleared minigames and plays', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave(['box-trip', 'kitchen', 'kittens', 'kneading']);
    window.__tabbylane?.startStreet({ seed: 1, at: 'toy-shop-window', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Toy shop window' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Strike a Pose' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('plush-shop-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'plush-shop', status: 'running' });
  await expect.poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song)).toBe('shop');
});
