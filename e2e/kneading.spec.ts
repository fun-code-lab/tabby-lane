import type { Page } from '@playwright/test';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import { NO_INPUT } from '../src/core/game-input';
import { kneading } from '../src/core/minigames/kneading';
import { kneadingBot } from '../tests/support/bots/kneading';
import { playBot } from '../tests/support/ladder';
import { frames, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

const SEED = 1;

// Trace recording makes WebGL tests 10-30 times slower in software GL (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

/** Consecutive equal inputs become one `[input, steps]` run: a held paw stays one press. */
function runs(inputs: readonly GameInput[]): [GameInput, number][] {
  const out: [GameInput, number][] = [];
  for (const input of inputs) {
    const last = out[out.length - 1];
    if (last && JSON.stringify(last[0]) === JSON.stringify(input)) last[1]++;
    else out.push([input, 1]);
  }
  return out;
}

const send = (page: Page, inputs: readonly GameInput[]): Promise<void> =>
  page.evaluate((script) => {
    for (const [input, steps] of script) window.__tabbylane?.input(input, steps);
  }, runs(inputs));

const advance = (page: Page, steps: number): Promise<void> =>
  page.evaluate((n) => window.__tabbylane?.advance(n), steps);

/** Starts an attempt by hand and lets its scene be there to step and to look at. */
async function start(page: Page, difficulty: 'normal' | 'relaxed', seed: number): Promise<void> {
  await page.evaluate(
    (options) => {
      window.__tabbylane?.startMinigame({ id: 'kneading', ...options });
    },
    { difficulty, seed },
  );
  await frames(page);
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(kneading, kneadingBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  const reference = createAttempt(kneading, 'normal', SEED);
  for (const input of run.inputs) stepAttempt(reference, input);
  // Stop half-way, just after a press, for a look at the paw going down.
  const half = run.inputs.findIndex(
    (input, i) => i > run.inputs.length / 2 && (input.left || input.right),
  );

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'kneading', status: 'running' });

  await send(page, run.inputs.slice(0, half + 1));
  await frames(page);
  await page.screenshot({ path: testInfo.outputPath('kneading-press.png') });
  await send(page, run.inputs.slice(half + 1));

  const after = await page.evaluate(() => window.__tabbylane?.state());
  expect(after?.status).toBe('cleared');
  expect(after?.result).toMatchObject({
    cleared: true,
    mastery: true,
    steps: run.inputs.length,
    cans: attemptResult(reference).cans,
    score: attemptResult(reference).score,
  });
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(hashAttempt(reference));

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('kneading-results.png') });
});

test('the next beat can be read on screen, and too many mistakes wake the owner', async ({
  page,
}, testInfo) => {
  const chart = createAttempt(kneading, 'normal', SEED).state.chart;
  const first = chart.beats[0]?.step ?? 0;

  await openGame(page);
  await start(page, 'normal', SEED);
  // The ring on its way, half way there, and on the beat.
  for (const [name, until] of [
    ['far', 50],
    ['near', 20],
    ['beat', 0],
  ] as const) {
    const now = (await page.evaluate(() => window.__tabbylane?.state()))?.kneading?.steps ?? 0;
    await advance(page, first - until - now);
    await frames(page);
    await page.screenshot({ path: testInfo.outputPath(`kneading-${name}.png`) });
  }
  // Nobody presses: the stir meter fills until the owner stirs, then wakes.
  const idle = createAttempt(kneading, 'normal', SEED);
  let stirred = 0;
  let woke = 0;
  for (let step = 1; woke === 0 && step <= 2400; step++) {
    const events = stepAttempt(idle, NO_INPUT);
    if (events.some((e) => e.type === 'ownerStirs')) stirred = step;
    if (events.some((e) => e.type === 'ownerWoke')) woke = step;
  }
  expect(woke).toBeGreaterThan(stirred);

  await advance(page, stirred + 10 - first);
  await frames(page);
  await page.screenshot({ path: testInfo.outputPath('kneading-stirring.png') });
  await advance(page, woke - stirred - 10);
  await frames(page);
  const failed = await page.evaluate(() => window.__tabbylane?.state());
  expect(failed?.status).toBe('failed');
  expect(failed?.kneading?.stir).toBeGreaterThan(0.99);
  await page.screenshot({ path: testInfo.outputPath('kneading-woke.png') });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  await start(page, 'relaxed', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ left: true }, 200);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.kneading?.steps).toBe(200);
  expect(moved?.kneading?.stir).toBeGreaterThan(0);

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
  expect(again?.kneading).toMatchObject({ steps: 0, judged: 0, hits: 0, stir: 0 });
});

test('the bedroom window opens after two cleared minigames and plays', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave(['box-trip', 'kitchen']);
    window.__tabbylane?.startStreet({ seed: 1, at: 'bedroom-window', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Bedroom window' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Biscuit Making' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('kneading-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'kneading', status: 'running' });
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('kneading');
});
