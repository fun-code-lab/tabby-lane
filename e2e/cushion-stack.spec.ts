import type { Page } from '@playwright/test';
import type { Attempt } from '../src/core/framework/attempt';
import {
  attemptResult,
  createAttempt,
  hashAttempt,
  stepAttempt,
} from '../src/core/framework/attempt';
import type { GameInput } from '../src/core/game-input';
import { NO_INPUT } from '../src/core/game-input';
import type { CushionStackState } from '../src/core/minigames/cushion-stack';
import { cushionStack, LAYOUTS } from '../src/core/minigames/cushion-stack';
import { cushionStackBot } from '../tests/support/bots/cushion-stack';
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
      window.__tabbylane?.startMinigame({ id: 'cushion-stack', ...options });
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
): Attempt<CushionStackState> {
  const attempt = createAttempt(cushionStack, difficulty, seed);
  for (const input of inputs) stepAttempt(attempt, input);
  return attempt;
}

test('clears with the perfect script and shows the results card', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(cushionStack, cushionStackBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);
  // Stops to look at: a body being pushed, one landing on another (a stack), and the end.
  const probe = createAttempt(cushionStack, 'normal', SEED);
  const stops = new Map<number, string>();
  let pushes = 0;
  run.inputs.forEach((input, i) => {
    for (const event of stepAttempt(probe, input)) {
      if (event.type === 'pushed') {
        pushes++;
        if (pushes % 3 === 1) stops.set(i + 8, `push-${String(pushes)}`);
      }
      if (event.type === 'bodyLanded' && (event as { on?: number | null }).on != null) {
        stops.set(i + 14, `stacked-${String(i)}`);
      }
    }
  });
  const ordered = [...stops.keys()].sort((a, b) => a - b).filter((n) => n < run.inputs.length - 5);
  expect(ordered.length).toBeGreaterThan(3);

  await openGame(page);
  await start(page, 'normal', SEED);
  const before = await page.evaluate(() => window.__tabbylane?.state());
  expect(before).toMatchObject({
    screen: 'minigame',
    minigame: 'cushion-stack',
    status: 'running',
  });
  expect(before?.cushionStack).toMatchObject({ pushes: 0, par: 12, owner: 'away', cans: 0 });
  expect(before?.cushionStack?.bodies.map((b) => b.kind)).toEqual(['stool', 'basket', 'cushion']);
  await page.screenshot({ path: testInfo.outputPath('cushion-stack-start.png') });

  let from = 0;
  let shots = 0;
  for (const stop of ordered) {
    await send(page, run.inputs.slice(from, stop));
    from = stop;
    await frames(page);
    if (shots < 10) {
      await page.screenshot({
        path: testInfo.outputPath(`cushion-stack-${String(stop)}-${stops.get(stop) ?? 'stop'}.png`),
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
    cans: attemptResult(reference(run.inputs, 'normal', SEED)).cans,
  });
  expect(after?.cushionStack).toMatchObject({
    phase: 'cleared',
    pushes: LAYOUTS['living-room'].par,
  });
  // The same inputs give the same hash in the browser as in Node (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toBe(
    hashAttempt(reference(run.inputs, 'normal', SEED)),
  );

  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: 'Cleared!' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('cushion-stack-results.png') });
});

test('a body that will not move shows why, and a push moves one', async ({ page }, testInfo) => {
  // Relaxed: the cat walks west from the door and pushes the stool along the floor until the
  // armchair is in its way; the next lean is refused ("blocked").
  const probe = createAttempt(cushionStack, 'relaxed', 1);
  const inputs: GameInput[] = [];
  let refused = false;
  let pushedBefore = 0;
  let firstPush = 0;
  while (!refused && inputs.length < 2500) {
    const input = { ...NO_INPUT, left: true };
    inputs.push(input);
    for (const event of stepAttempt(probe, input)) {
      if (event.type === 'pushed') {
        pushedBefore++;
        if (firstPush === 0) firstPush = inputs.length;
      }
      if (event.type === 'pushRefused') refused = true;
    }
  }
  expect(refused).toBe(true);
  expect(pushedBefore).toBeGreaterThanOrEqual(2);

  await openGame(page);
  await start(page, 'relaxed', 1);
  await send(page, inputs.slice(0, firstPush + 20));
  await frames(page);
  const during = (await page.evaluate(() => window.__tabbylane?.state()))?.cushionStack;
  expect(during?.pushes).toBe(
    reference(inputs.slice(0, firstPush + 20), 'relaxed', 1).state.pushes,
  );
  expect(during?.pushes).toBeGreaterThan(0);
  await page.screenshot({ path: testInfo.outputPath('cushion-stack-pushing.png') });
  await send(page, inputs.slice(firstPush + 20));
  await frames(page);
  const blocked = (await page.evaluate(() => window.__tabbylane?.state()))?.cushionStack;
  expect(blocked?.pushes).toBe(pushedBefore);
  await page.screenshot({ path: testInfo.outputPath('cushion-stack-refused.png') });
});

test('the owner’s footsteps and keys come before the time is up', async ({ page }, testInfo) => {
  await openGame(page);
  await start(page, 'relaxed', 2);
  const owner = async (): Promise<string | undefined> =>
    (await page.evaluate(() => window.__tabbylane?.state()))?.cushionStack?.owner;
  // Relaxed gives 90 s: the footsteps are 10 s before the end, the keys 3 s before.
  await page.evaluate(() => {
    window.__tabbylane?.advance(60 * 80 + 10);
  });
  await frames(page);
  expect(await owner()).toBe('footsteps');
  await page.screenshot({ path: testInfo.outputPath('cushion-stack-footsteps.png') });
  await page.evaluate(() => {
    window.__tabbylane?.advance(60 * 7);
  });
  await frames(page);
  expect(await owner()).toBe('keys');
  await page.screenshot({ path: testInfo.outputPath('cushion-stack-keys.png') });
  await page.evaluate(() => {
    window.__tabbylane?.advance(60 * 4);
  });
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state?.status).toBe('failed');
  await waitUi(page, 'results');
});

test('restart returns to the start in under 1 s', async ({ page }) => {
  await openGame(page);
  // A restart plays the difficulty chosen in the settings (Normal), so the test starts there.
  await start(page, 'normal', 3);
  await page.evaluate(() => {
    window.__tabbylane?.input({ right: true }, 60);
  });
  const moved = await page.evaluate(() => window.__tabbylane?.state());
  const startX = LAYOUTS['living-room'].startX;
  // The stool stands next to the door of the room: the cat pushes it, slowly.
  expect(moved?.cushionStack?.catX).toBeGreaterThan(startX + 15);
  expect(moved?.cushionStack?.pushes).toBeGreaterThan(0);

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
  expect(again?.cushionStack).toMatchObject({ steps: 0, catX: startX, pushes: 0 });
});

test('the living-room window opens after five cleared minigames and plays', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.writeSave(['box-trip', 'kitchen', 'kittens', 'kneading', 'cap-golf']);
    window.__tabbylane?.startStreet({ seed: 1, at: 'living-room-window', live: true });
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('heading', { name: 'Living-room window' })).toBeVisible();
  await expect(page.locator('.soon')).toHaveCount(0);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'Cushion Tower' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('cushion-stack-intro.png') });
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state).toMatchObject({ screen: 'minigame', minigame: 'cushion-stack', status: 'running' });
  // It plays the puzzle theme (the same song as Bottle-Cap Golf).
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().audio.song))
    .toBe('puzzle');
});
