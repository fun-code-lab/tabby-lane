import type { Page } from '@playwright/test';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import { NO_INPUT } from '../src/core/game-input';
import { capGolf } from '../src/core/minigames/cap-golf';
import { capGolfBot } from '../tests/support/bots/cap-golf';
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

const advance = (page: Page, steps: number): Promise<void> =>
  page.evaluate((n) => window.__tabbylane?.advance(n), steps);

/** Starts an attempt by hand and lets its scene be there to step and to look at. */
async function start(page: Page, difficulty: 'normal' | 'relaxed', seed: number): Promise<void> {
  await page.evaluate(
    (options) => {
      window.__tabbylane?.startMinigame({ id: 'cap-golf', ...options });
    },
    { difficulty, seed },
  );
  await frames(page);
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(capGolf, capGolfBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  const reference = createAttempt(capGolf, 'normal', SEED);
  // Stops on the way for a look: a cap in the air after each hole's first swat.
  const stops: number[] = [];
  let seen = -1;
  run.inputs.forEach((input, i) => {
    const events = stepAttempt(reference, input);
    if (events.some((e) => e.type === 'swat') && reference.state.hole > seen) {
      seen = reference.state.hole;
      stops.push(i + 10);
    }
  });
  expect(stops).toHaveLength(3);

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: 'cap-golf', status: 'running' });
  await page.screenshot({ path: testInfo.outputPath('cap-golf-start.png') });

  let from = 0;
  for (const [hole, stop] of stops.entries()) {
    await send(page, run.inputs.slice(from, stop));
    from = stop;
    await frames(page);
    expect((await page.evaluate(() => window.__tabbylane?.state()))?.capGolf?.hole).toBe(hole);
    await page.screenshot({ path: testInfo.outputPath(`cap-golf-hole-${String(hole + 1)}.png`) });
  }
  await send(page, run.inputs.slice(from));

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
  await page.screenshot({ path: testInfo.outputPath('cap-golf-results.png') });
});

test('the aim and the power can be read, and the dog is seen coming', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await start(page, 'normal', SEED);
  // Two angles up, then hold the swat until the bar is well filled.
  await page.evaluate(() => {
    const hook = window.__tabbylane;
    for (let i = 0; i < 2; i++) {
      hook?.input({ up: true }, 1);
      hook?.input({}, 1);
    }
  });
  await frames(page);
  await page.screenshot({ path: testInfo.outputPath('cap-golf-aim.png') });
  await page.evaluate(() => {
    window.__tabbylane?.input({ action: true, actionPressed: true }, 22);
  });
  await frames(page);
  const charging = await page.evaluate(() => window.__tabbylane?.state());
  expect(charging?.capGolf).toMatchObject({ phase: 'charge', angle: 2 });
  expect(charging?.capGolf?.power).toBeGreaterThan(0.5);
  await page.screenshot({ path: testInfo.outputPath('cap-golf-power.png') });

  // Left alone, the cap lies on the tee until the dog comes for it.
  const idle = createAttempt(capGolf, 'normal', SEED);
  let sniffs = 0;
  for (let step = 1; sniffs === 0 && step <= 1200; step++) {
    const events = stepAttempt(idle, NO_INPUT);
    if (events.some((e) => e.type === 'dogSniff')) sniffs = step;
  }
  expect(sniffs).toBeGreaterThan(0);
  await page.evaluate(() => window.__tabbylane?.restart());
  await frames(page);
  await advance(page, sniffs - 30);
  await frames(page);
  await page.screenshot({ path: testInfo.outputPath('cap-golf-dog-coming.png') });
  await advance(page, 40);
  await frames(page);
  expect((await page.evaluate(() => window.__tabbylane?.state()))?.capGolf?.dog).toBe('sniff');
  await page.screenshot({ path: testInfo.outputPath('cap-golf-dog-sniffs.png') });
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  await start(page, 'relaxed', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ action: true, actionPressed: true }, 40);
    window.__tabbylane?.input({}, 30);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.capGolf?.strokes).toBe(1);
  expect(moved?.capGolf?.capX).toBeGreaterThan(56);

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
  expect(again?.capGolf).toMatchObject({ steps: 0, hole: 0, strokes: 0, capX: 56 });
});

test('the hallway cat flap opens after three cleared minigames and plays', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave(['box-trip', 'kitchen', 'kittens']);
    window.__tabbylane?.startStreet({ seed: 1, at: 'hallway-cat-flap', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Hallway cat flap' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Bottle-Cap Golf' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('cap-golf-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'cap-golf', status: 'running' });
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('puzzle');
});
