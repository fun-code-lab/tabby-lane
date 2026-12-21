import type { Page } from '@playwright/test';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import { NO_INPUT } from '../src/core/game-input';
import { CHECKPOINTS, library, START_X } from '../src/core/minigames/library';
import { libraryBot } from '../tests/support/bots/library';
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
      window.__tabbylane?.startMinigame({ id: 'library', ...options });
    },
    { difficulty, seed },
  );
  await frames(page);
}

/** Running right and jumping all the time: it is loud, and soon the librarian says "shh!". */
const noisy = (i: number): GameInput => ({
  ...NO_INPUT,
  right: true,
  up: i % 40 < 10,
  jumpPressed: i % 40 === 0,
});

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(library, libraryBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  const reference = createAttempt(library, 'normal', SEED);
  // Stops for a look: just after the first landing that rings loud enough to see, and then every
  // 300 steps along the way.
  const looks = new Map<number, string>();
  let ringed = false;
  run.inputs.forEach((input, i) => {
    const events = stepAttempt(reference, input);
    const loud = events.some((e) => e.type === 'noise' && 'amount' in e && Number(e.amount) > 0.1);
    if (loud && !ringed) {
      ringed = true;
      looks.set(i + 10, 'ring');
    }
  });
  expect(ringed).toBe(true);
  for (let step = 300; step < run.inputs.length - 10; step += 300) {
    if (!looks.has(step)) looks.set(step, `along-${String(step)}`);
  }
  const stops = [...looks.keys()].sort((a, b) => a - b);
  expect(stops.length).toBeGreaterThan(1);

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'library', status: 'running' });
  expect(before?.library).toMatchObject({ catX: START_X, hush: 0, shushes: 0, checkpoint: 0 });
  await page.screenshot({ path: testInfo.outputPath('library-start.png') });

  let from = 0;
  for (const stop of stops) {
    await send(page, run.inputs.slice(from, stop));
    from = stop;
    await frames(page);
    await page.screenshot({
      path: testInfo.outputPath(`library-${looks.get(stop) ?? 'stop'}.png`),
    });
  }
  await send(page, run.inputs.slice(from));

  const after = await page.evaluate(() => window.__tabbylane?.state());
  expect(after?.status).toBe('cleared');
  expect(after?.result).toMatchObject({
    cleared: true,
    steps: run.inputs.length,
    cans: attemptResult(reference).cans,
    score: attemptResult(reference).score,
  });
  expect(after?.library).toMatchObject({ phase: 'cleared' });
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(hashAttempt(reference));

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('library-results.png') });
});

test('a full hush meter shows the librarian\'s "shh!" and puts the cat back', async ({
  page,
}, testInfo) => {
  // Find, in Node, the step at which the noisy script fills the meter.
  const reference = createAttempt(library, 'normal', SEED);
  const inputs: GameInput[] = [];
  while (reference.status === 'running' && reference.state.shushes === 0) {
    const input = noisy(inputs.length);
    inputs.push(input);
    stepAttempt(reference, input);
    if (inputs.length > 3000) throw new Error('the noisy script never made the librarian shh');
  }
  const frozen = reference.state;
  expect(frozen.shush).toBeGreaterThan(0);

  await openGame(page);
  await start(page, 'normal', SEED);
  await send(page, inputs);
  await frames(page);
  const during = (await page.evaluate(() => window.__tabbylane?.state()))?.library;
  expect(during).toMatchObject({ shushes: 1, hush: 1 });
  // The meter is full: the "SHH!" is over the frozen cat and the librarian is shushing.
  await page.screenshot({ path: testInfo.outputPath('library-shh.png') });

  // A moment later the cat is back at the last checkpoint, and the meter is empty.
  await page.evaluate(() => {
    window.__tabbylane?.advance(60);
  });
  await frames(page);
  const back = (await page.evaluate(() => window.__tabbylane?.state()))?.library;
  const point = CHECKPOINTS[back?.checkpoint ?? 0];
  expect(back).toMatchObject({ shushes: 1, hush: 0 });
  expect(back?.catX).toBe(point?.x);
  await page.screenshot({ path: testInfo.outputPath('library-put-back.png') });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  await start(page, 'relaxed', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ right: true }, 40);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.library?.catX).toBeGreaterThan(START_X + 20);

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
  expect(again?.library).toMatchObject({ steps: 0, catX: START_X, hush: 0, shushes: 0 });
});

test('the library door opens after four cleared minigames and plays', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave(['box-trip', 'kitchen', 'kittens', 'kneading']);
    window.__tabbylane?.startStreet({ seed: 1, at: 'library-door', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Library door' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Quiet, Please' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('library-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'library', status: 'running' });
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('quiet');
});
