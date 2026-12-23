import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page, TestInfo } from '@playwright/test';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
  type Attempt,
} from '../src/core/framework/attempt';
import { MINIGAME_IDS } from '../src/core/framework/minigame';
import type { GameInput } from '../src/core/game-input';
import { vetEscape, type VetEscapeState } from '../src/core/minigames/vet-escape';
import { vetEscapeBot } from '../tests/support/bots/vet-escape';
import { playBot } from '../tests/support/ladder';
import { frames, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

const SEED = 5;

// Review screenshots go to docs/art-review/ (desktop Chromium only; the others keep theirs in the
// test output).
const REVIEW_DIR = fileURLToPath(new URL('../docs/art-review/', import.meta.url));

function shotPath(testInfo: TestInfo, file: string): string {
  if (testInfo.project.name !== 'chromium') return testInfo.outputPath(file);
  mkdirSync(REVIEW_DIR, { recursive: true });
  return REVIEW_DIR + file;
}
const ID = 'vet-escape';

// Trace recording makes WebGL tests 10-30 times slower in software GL (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

/** The ten minigames that open the clinic door (the gate), and not Vet Escape itself. */
const TEN = MINIGAME_IDS.filter((id) => id !== ID).slice(0, 10);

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
      window.__tabbylane?.startMinigame({ id: 'vet-escape', ...options });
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
): Attempt<VetEscapeState> {
  const attempt = createAttempt(vetEscape, difficulty, seed);
  for (const input of inputs) stepAttempt(attempt, input);
  return attempt;
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(vetEscape, vetEscapeBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  // Stops to look at: the end of the waiting room, the storeroom, the corridor, the door.
  const probe = createAttempt(vetEscape, 'normal', SEED);
  const cleared: number[] = [];
  run.inputs.forEach((input, i) => {
    for (const event of stepAttempt(probe, input)) {
      if (event.type === 'sectionCleared') cleared.push(i);
    }
  });
  expect(cleared.length).toBeGreaterThanOrEqual(2);
  const stops = [(cleared[0] ?? 0) + 30, (cleared[1] ?? 0) + 60, run.inputs.length - 20].sort(
    (a, b) => a - b,
  );

  await openGame(page);
  // The ending is for the first clear only: this player has seen it already.
  await page.evaluate((ids) => {
    window.__tabbylane?.writeSave(ids, 0, true);
  }, TEN);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({ screen: 'minigame', minigame: ID, status: 'running' });
  expect(before?.vetEscape).toMatchObject({ room: 'waiting', section: 0, catches: 0, steps: 0 });
  await page.screenshot({ path: shotPath(testInfo, 'vet-escape-waiting.png') });

  let from = 0;
  for (const stop of stops) {
    await send(page, run.inputs.slice(from, stop));
    from = stop;
    await frames(page);
    await page.screenshot({
      path: shotPath(testInfo, `vet-escape-${String(stops.indexOf(stop) + 1)}.png`),
    });
  }
  await send(page, run.inputs.slice(from));

  const finished = await page.evaluate(() => window.__tabbylane?.state());
  expect(finished?.status).toBe('cleared');
  expect(finished?.result).toMatchObject({
    cleared: true,
    steps: run.inputs.length,
    cans: attemptResult(reference(run.inputs, 'normal', SEED)).cans,
  });
  expect(finished?.vetEscape).toMatchObject({ phase: 'cleared', section: 2, catches: 0 });
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(
    hashAttempt(reference(run.inputs, 'normal', SEED)),
  );

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: shotPath(testInfo, 'vet-escape-results.png') });
});

test('a catch in the waiting room restarts only the waiting room', async ({ page }) => {
  await openGame(page);
  await start(page, 'normal', 3);
  // Walking straight on in front of everyone is caught sooner or later.
  await page.evaluate(() => {
    for (let i = 0; i < 40 && window.__tabbylane?.state().vetEscape?.catches === 0; i++) {
      window.__tabbylane.input({ right: true }, 30);
    }
  });
  const caught = await page.evaluate(() => window.__tabbylane?.state());
  expect(caught?.vetEscape?.catches).toBeGreaterThan(0);
  expect(caught?.vetEscape?.section).toBe(0);
  expect(caught?.status).toBe('running');
  await page.evaluate(() => {
    window.__tabbylane?.input({}, 120);
  });
  const again = await page.evaluate(() => window.__tabbylane?.state().vetEscape);
  expect(again).toMatchObject({ phase: 'play', room: 'waiting', section: 0 });
  expect(again?.tries[0]).toBeGreaterThan(1);
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  // A restart plays the difficulty chosen in the settings (Normal), so the test starts there.
  await start(page, 'normal', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ right: true }, 20);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  expect(moved?.vetEscape?.steps).toBe(20);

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
  expect(again?.vetEscape).toMatchObject({ steps: 0, catches: 0, phase: 'play', room: 'waiting' });
});

test('the clinic door opens after ten cleared minigames and plays the finale', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate((ids) => {
    window.__tabbylane?.writeSave(ids);
    window.__tabbylane?.startStreet({ seed: 1, at: 'vet-clinic-door', live: true });
  }, TEN);
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Vet clinic door' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Vet Escape' })).toBeVisible();
  await page.screenshot({ path: shotPath(testInfo, 'vet-escape-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: ID, status: 'running' });
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('finale');
});
