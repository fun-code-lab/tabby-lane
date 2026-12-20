import type { Page } from '@playwright/test';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import { NO_INPUT } from '../src/core/game-input';
import { kittens } from '../src/core/minigames/kittens';
import { kittensBot } from '../tests/support/bots/kittens';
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

/** Starts an attempt by hand and lets its scene be there to step and to look at. */
async function start(page: Page, difficulty: 'normal' | 'relaxed', seed: number): Promise<void> {
  await page.evaluate(
    (options) => {
      window.__tabbylane?.startMinigame({ id: 'kittens', ...options });
    },
    { difficulty, seed },
  );
  await frames(page);
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(kittens, kittensBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  const reference = createAttempt(kittens, 'normal', SEED);
  for (const input of run.inputs) stepAttempt(reference, input);
  // Half-way through, stop while a kitten hangs from the cat's mouth, for a look at it.
  const carrying = createAttempt(kittens, 'normal', SEED);
  let held = 0;
  let cut = 0;
  for (const [i, input] of run.inputs.entries()) {
    stepAttempt(carrying, input);
    held = carrying.state.carrying === null ? 0 : held + 1;
    if (held === 20 && i > run.inputs.length / 3) {
      cut = i + 1;
      break;
    }
  }
  expect(cut).toBeGreaterThan(0);

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'kittens', status: 'running' });
  await page.screenshot({ path: testInfo.outputPath('kittens-start.png') });

  await send(page, run.inputs.slice(0, cut));
  await frames(page);
  expect(
    (await page.evaluate(() => window.__tabbylane?.state()))?.kittens?.carrying,
  ).not.toBeNull();
  await page.screenshot({ path: testInfo.outputPath('kittens-carry.png') });
  await send(page, run.inputs.slice(cut));

  const after = await page.evaluate(() => window.__tabbylane?.state());
  expect(after?.status).toBe('cleared');
  expect(after?.result).toMatchObject({
    cleared: true,
    steps: run.inputs.length,
    cans: attemptResult(reference).cans,
    score: attemptResult(reference).score,
  });
  expect(after?.kittens).toMatchObject({ lost: 0 });
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(hashAttempt(reference));

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('kittens-results.png') });
});

test('a kitten heading to a hazard is marked, and a lost one is counted', async ({
  page,
}, testInfo) => {
  // Nobody helps: find the first warning, the first urgent one and the first loss.
  const idle = createAttempt(kittens, 'normal', SEED);
  let warned = 0;
  let lostAt = 0;
  for (let step = 1; step <= 2700 && lostAt === 0; step++) {
    const events = stepAttempt(idle, NO_INPUT);
    if (warned === 0 && idle.state.kittens.some((k) => k.threat !== null)) warned = step;
    if (events.some((e) => e.type === 'kittenLost')) lostAt = step;
  }
  expect(warned).toBeGreaterThan(0);
  expect(lostAt).toBeGreaterThan(warned + 60);
  // A look a moment after that loss, as the kitten runs off (others may be gone by then too).
  const later = createAttempt(kittens, 'normal', SEED);
  for (let step = 0; step < lostAt + 12; step++) stepAttempt(later, NO_INPUT);

  await openGame(page);
  await start(page, 'normal', SEED);
  const advance = (steps: number): Promise<void> =>
    page.evaluate((n) => window.__tabbylane?.advance(n), steps);
  await advance(warned + 30);
  await frames(page);
  const heading = await page.evaluate(() => window.__tabbylane?.state());
  expect(heading?.kittens?.kittens.some((k) => k.threat !== null)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('kittens-warning.png') });
  await advance(lostAt - warned - 60);
  await frames(page);
  await page.screenshot({ path: testInfo.outputPath('kittens-urgent.png') });
  await advance(30 + 12);
  await frames(page);
  expect((await page.evaluate(() => window.__tabbylane?.state()))?.kittens?.lost).toBe(
    later.state.lost,
  );
  await page.screenshot({ path: testInfo.outputPath('kittens-lost.png') });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  await start(page, 'relaxed', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ right: true }, 60);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.kittens?.catX).toBeGreaterThan(240);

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
  expect(again?.kittens).toMatchObject({ steps: 0, catX: 208, rescues: 0, lost: 0 });
});

test('the courtyard gate opens after one cleared minigame and plays', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave(['box-trip']);
    window.__tabbylane?.startStreet({ seed: 1, at: 'courtyard-gate', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Courtyard gate' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Kitten Daycare' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('kittens-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'kittens', status: 'running' });
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('herding');
});
