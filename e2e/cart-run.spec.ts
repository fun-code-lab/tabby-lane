import type { Page } from '@playwright/test';
import type { Attempt } from '../src/core/framework/attempt';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import type { CartRunState } from '../src/core/minigames/cart-run';
import { cartRun } from '../src/core/minigames/cart-run';
import { cartRunBot } from '../tests/support/bots/cart-run';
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
      window.__tabbylane?.startMinigame({ id: 'cart-run', ...options });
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
): Attempt<CartRunState> {
  const attempt = createAttempt(cartRun, difficulty, seed);
  for (const input of inputs) stepAttempt(attempt, input);
  return attempt;
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(cartRun, cartRunBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  // Stops to look at: ducking, mid-hop, the lights of a car, the car out in the lane, a can.
  const probe = createAttempt(cartRun, 'normal', SEED);
  const first = new Map<string, number>();
  run.inputs.forEach((input, i) => {
    for (const event of stepAttempt(probe, input)) {
      if (!first.has(event.type)) first.set(event.type, i);
    }
  });
  const after = (type: string, steps: number): number => (first.get(type) ?? 0) + steps;
  const stops = [
    after('crouched', 6),
    after('jumped', 8),
    after('carLights', 20),
    after('carReversing', 10),
    after('canCollected', 3),
  ].sort((a, b) => a - b);
  expect(first.has('carLights')).toBe(true);

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'cart-run', status: 'running' });
  expect(before?.cartRun).toMatchObject({ phase: 'ride', wobbles: 0, cans: 0, steps: 0 });
  await page.screenshot({ path: testInfo.outputPath('cart-run-start.png') });

  let from = 0;
  for (const stop of stops) {
    await send(page, run.inputs.slice(from, stop));
    from = stop;
    await frames(page);
    await page.screenshot({ path: testInfo.outputPath(`cart-run-${String(stop)}.png`) });
  }
  await send(page, run.inputs.slice(from));

  const finished = await page.evaluate(() => window.__tabbylane?.state());
  expect(finished?.status).toBe('cleared');
  expect(finished?.result).toMatchObject({
    cleared: true,
    steps: run.inputs.length,
    cans: attemptResult(reference(run.inputs, 'normal', SEED)).cans,
  });
  expect(finished?.cartRun).toMatchObject({ phase: 'cleared', wobbles: 0 });
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(
    hashAttempt(reference(run.inputs, 'normal', SEED)),
  );

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('cart-run-results.png') });
});

test('a trolley left to roll wobbles into things and the third wobble tips it', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await openGame(page);
  await start(page, 'normal', SEED);
  let sawWobble = false;
  for (let i = 0; i < 40; i++) {
    await page.evaluate(() => {
      window.__tabbylane?.input({}, 30);
    });
    const state = await page.evaluate(() => window.__tabbylane?.state());
    if (!sawWobble && (state?.cartRun?.wobbleLeft ?? 0) > 0) {
      sawWobble = true;
      await frames(page);
      await page.screenshot({ path: testInfo.outputPath('cart-run-wobble.png') });
    }
    if (state?.cartRun?.phase === 'tipped') break;
  }
  expect(sawWobble).toBe(true);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state?.cartRun).toMatchObject({ phase: 'tipped', wobbles: 3 });
  expect(state?.status).toBe('failed');
  await frames(page);
  await page.screenshot({ path: testInfo.outputPath('cart-run-tipped.png') });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  // A restart plays the difficulty chosen in the settings (Normal), so the test starts there.
  await start(page, 'normal', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ right: true }, 60);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.cartRun?.steps).toBe(60);
  expect(moved?.cartRun?.trolleyX).toBeGreaterThan(100);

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
  expect(again?.cartRun).toMatchObject({ steps: 0, wobbles: 0, phase: 'ride' });
  expect(again?.cartRun?.trolleyX).toBe(36);
});

test('the car park ramp opens after six cleared minigames and plays the dash', async ({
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
    ]);
    window.__tabbylane?.startStreet({ seed: 1, at: 'car-park-ramp', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Car park ramp' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Trolley Dash' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('cart-run-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'cart-run', status: 'running' });
  await expect.poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song)).toBe('dash');
});
