import type { Page } from '@playwright/test';
import type { Attempt } from '../src/core/framework/attempt';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import type { HoistState } from '../src/core/minigames/hoist';
import { hoist } from '../src/core/minigames/hoist';
import { hoistBot } from '../tests/support/bots/hoist';
import { playBot } from '../tests/support/ladder';
import { frames, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

const SEED = 5;
const ID = 'hoist';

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
      window.__tabbylane?.startMinigame({ id: 'hoist', ...options });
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
): Attempt<HoistState> {
  const attempt = createAttempt(hoist, difficulty, seed);
  for (const input of inputs) stepAttempt(attempt, input);
  return attempt;
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(hoist, hoistBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  // Stops to look at: on a ladder, aboard the cage, a bucket's shadow, a can, the top.
  const probe = createAttempt(hoist, 'normal', SEED);
  const first = new Map<string, number>();
  run.inputs.forEach((input, i) => {
    for (const event of stepAttempt(probe, input)) {
      if (!first.has(event.type)) first.set(event.type, i);
    }
  });
  const after = (type: string, steps: number): number => (first.get(type) ?? 0) + steps;
  const stops = [
    after('grabbed', 6),
    after('boarded', 12),
    after('bucketShadow', 20),
    after('canCollected', 3),
    run.inputs.length - 20,
  ].sort((a, b) => a - b);
  expect(first.has('boarded') || first.has('grabbed')).toBe(true);

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: ID, status: 'running' });
  expect(before?.hoist).toMatchObject({ phase: 'play', hits: 0, cans: 0, steps: 0, floor: 0 });
  await page.screenshot({ path: testInfo.outputPath('hoist-start.png') });

  let from = 0;
  for (const stop of stops) {
    await send(page, run.inputs.slice(from, stop));
    from = stop;
    await frames(page);
    await page.screenshot({ path: testInfo.outputPath(`hoist-${String(stop)}.png`) });
  }
  await send(page, run.inputs.slice(from));

  const finished = await page.evaluate(() => window.__tabbylane?.state());
  expect(finished?.status).toBe('cleared');
  expect(finished?.result).toMatchObject({
    cleared: true,
    steps: run.inputs.length,
    cans: attemptResult(reference(run.inputs, 'normal', SEED)).cans,
  });
  expect(finished?.hoist).toMatchObject({ phase: 'cleared', floor: 8 });
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(
    hashAttempt(reference(run.inputs, 'normal', SEED)),
  );

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('hoist-results.png') });
});

test('the hoist runs on its own and the climb starts on the ground', async ({ page }) => {
  await openGame(page);
  await start(page, 'normal', 3);
  const a = await page.evaluate(() => window.__tabbylane?.state().hoist);
  await page.evaluate(() => {
    window.__tabbylane?.input({}, 120);
  });
  const b = await page.evaluate(() => window.__tabbylane?.state().hoist);
  expect(a?.cageY).not.toBe(b?.cageY);
  expect(b).toMatchObject({ steps: 120, floor: 0, hits: 0, phase: 'play' });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  // A restart plays the difficulty chosen in the settings (Normal), so the test starts there.
  await start(page, 'normal', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ right: true }, 60);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.hoist?.steps).toBe(60);
  expect(moved?.hoist?.catX).toBeGreaterThan(110);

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
  expect(again?.hoist).toMatchObject({ steps: 0, hits: 0, phase: 'play', floor: 0 });
  expect(again?.hoist?.catX).toBe(96);
});

test('the building site fence opens after seven cleared minigames and plays the climb', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave([
      'box-trip',
      'kitchen',
      'kittens',
      'kneading',
      'cap-golf',
      'rising-water',
      'library',
    ]);
    window.__tabbylane?.startStreet({ seed: 1, at: 'building-site-fence', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Building site fence' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'The Hoist' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('hoist-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: ID, status: 'running' });
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('climb');
});
