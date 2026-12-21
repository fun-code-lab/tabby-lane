import type { Page } from '@playwright/test';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import { risingWater } from '../src/core/minigames/rising-water';
import { risingWaterBot } from '../tests/support/bots/rising-water';
import { playBot } from '../tests/support/ladder';
import { frames, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

const SEED = 1;
/** The screen is 270 px tall; the camera keeps this much above the cat's feet (render/camera.ts). */
const LOOK_UP = 96;
const VIEW_H = 270;
/** The camera may be a few pixels off while the rumble shakes the shaft. */
const SHAKE = 3;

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

const advance = (page: Page, steps: number): Promise<void> =>
  page.evaluate((n) => window.__tabbylane?.advance(n), steps);

/** Starts an attempt by hand and lets its scene be there to step and to look at. */
async function start(page: Page, difficulty: 'normal' | 'relaxed', seed: number): Promise<void> {
  await page.evaluate(
    (options) => {
      window.__tabbylane?.startMinigame({ id: 'rising-water', ...options });
    },
    { difficulty, seed },
  );
  await frames(page);
}

/** What the camera shows now: the cat has room above it and is in view, the near water too. */
async function expectInView(page: Page, label: string): Promise<void> {
  await frames(page);
  const water = (await page.evaluate(() => window.__tabbylane?.state()))?.risingWater;
  if (!water) throw new Error('no rising-water state');
  const { catY, cameraY, waterY } = water;
  expect(catY - cameraY, `${label}: room above the cat`).toBeGreaterThanOrEqual(
    Math.min(LOOK_UP, catY) - SHAKE,
  );
  expect(catY, `${label}: the cat is in view`).toBeLessThan(cameraY + VIEW_H - SHAKE);
  // The waterline is in view whenever it is near enough for both to fit.
  if (waterY < 832 && waterY - catY <= 150) {
    expect(waterY, `${label}: the waterline is in view`).toBeLessThan(cameraY + VIEW_H - SHAKE);
  }
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(risingWater, risingWaterBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  const reference = createAttempt(risingWater, 'normal', SEED);
  // Stops on the way for a look: the first rumble, the cat on a pipe, and then every 120 steps.
  const looks = new Map<number, string>();
  let rumbled = false;
  let clung = false;
  run.inputs.forEach((input, i) => {
    const events = stepAttempt(reference, input);
    if (!rumbled && events.some((e) => e.type === 'waveRumble')) {
      rumbled = true;
      looks.set(i + 30, 'rumble');
    }
    if (!clung && reference.state.cat.anim === 'climb') {
      clung = true;
      looks.set(i + 8, 'cling');
    }
  });
  expect([rumbled, clung]).toEqual([true, true]);
  for (let step = 120; step < run.inputs.length - 10; step += 120) {
    if (!looks.has(step)) looks.set(step, `climb-${String(step)}`);
  }
  const stops = [...looks.keys()].sort((a, b) => a - b);
  expect(stops.length).toBeGreaterThan(3);

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'rising-water', status: 'running' });
  await expectInView(page, 'start');
  await page.screenshot({ path: testInfo.outputPath('rising-water-start.png') });

  let from = 0;
  for (const stop of stops) {
    await send(page, run.inputs.slice(from, stop));
    from = stop;
    const label = looks.get(stop) ?? String(stop);
    await expectInView(page, label);
    await page.screenshot({ path: testInfo.outputPath(`rising-water-${label}.png`) });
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
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(hashAttempt(reference));

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('rising-water-results.png') });
});

test('the rise is announced before it comes, and the water takes the cat on Relaxed', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await start(page, 'relaxed', SEED);
  // Calm at first: the water is under the shaft's floor.
  let water = (await page.evaluate(() => window.__tabbylane?.state()))?.risingWater;
  expect(water).toMatchObject({ wave: 'calm', waterY: 832, touches: 0 });
  // 3 s of calm, then the rumble: the dashed line and arrows show where the water will stop.
  await advance(page, 180 + 20);
  await frames(page);
  water = (await page.evaluate(() => window.__tabbylane?.state()))?.risingWater;
  expect(water).toMatchObject({ wave: 'rumble', waterY: 832 });
  await page.screenshot({ path: testInfo.outputPath('rising-water-rumble.png') });
  await expectInView(page, 'rumble');

  // The cat waits on the floor: the rise reaches it, and Relaxed tosses it to a ledge.
  await advance(page, 60 + 120 + 180 + 60 + 120);
  await frames(page);
  water = (await page.evaluate(() => window.__tabbylane?.state()))?.risingWater;
  expect(water?.touches).toBeGreaterThanOrEqual(1);
  expect(await page.evaluate(() => window.__tabbylane?.state().status)).toBe('running');
  await expectInView(page, 'after the toss');
  await page.screenshot({ path: testInfo.outputPath('rising-water-tossed.png') });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  await start(page, 'relaxed', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ right: true }, 40);
    window.__tabbylane?.input({}, 30);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.risingWater?.steps).toBe(70);
  expect(moved?.risingWater?.catX).toBeGreaterThan(260);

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
  expect(again?.risingWater).toMatchObject({ steps: 0, catX: 240, catY: 816, waterY: 832 });
  // Back at the bottom of the shaft, the camera too.
  await frames(page);
  expect((await page.evaluate(() => window.__tabbylane?.state()))?.risingWater?.cameraY).toBe(562);
});

test('the manhole opens after two cleared minigames and plays', async ({ page }, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave(['box-trip', 'kitchen']);
    window.__tabbylane?.startStreet({ seed: 1, at: 'manhole', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Manhole' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Rising Water' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('rising-water-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'rising-water', status: 'running' });
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('climb');
});
