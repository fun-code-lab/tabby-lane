// The whole game in one pass (P5.S5): a save with ten cleared minigames, from the title to the vet
// clinic, the ending, the credits, and back to the den with the hook only.
import type { Page } from '@playwright/test';
import { MINIGAME_IDS } from '../src/core/framework/minigame';
import type { GameInput } from '../src/core/game-input';
import { vetEscape } from '../src/core/minigames/vet-escape';
import { vetEscapeBot } from '../tests/support/bots/vet-escape';
import { playBot } from '../tests/support/ladder';
import { frames, hookState, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

const SEED = 5;

// Real-time WebGL in software GL: no traces (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

const TEN = MINIGAME_IDS.filter((id) => id !== 'vet-escape').slice(0, 10);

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

/** Opens the place under the cat with the action key and waits for its card. */
async function openCard(page: Page): Promise<void> {
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
}

test('from title to ending with the hook', async ({ page }) => {
  test.setTimeout(300_000);
  // The perfect bot plays Normal in Node; the browser replays its inputs through the hook.
  const run = playBot(vetEscape, vetEscapeBot, 'perfect', 'normal', SEED);
  expect(run.result.cleared).toBe(true);

  // A save with ten clears and 12 cans, found by the game after a reload: the title offers it.
  await openGame(page);
  await page.evaluate((ids) => {
    window.__tabbylane?.writeSave(ids, 12);
  }, TEN);
  await page.reload();
  await page.waitForFunction(() => window.__tabbylane?.ready === true);
  await waitUi(page, 'title');
  expect((await hookState(page)).progress).toMatchObject({ cleared: 10 });
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('street');

  // The clinic door is open: the card offers Play, and the intro leads into the minigame.
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('vet-clinic-door');
  });
  await frames(page);
  await openCard(page);
  await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(1);
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await waitUi(page, 'intro');
  await page.getByRole('button', { name: 'Go!' }).click();
  await waitUi(page, null);
  expect(await hookState(page)).toMatchObject({ screen: 'minigame', minigame: 'vet-escape' });

  // Play it with the script of the perfect bot: restart with the seed the bot played.
  await page.evaluate(
    (options) => {
      window.__tabbylane?.startMinigame({ id: 'vet-escape', ...options });
    },
    { difficulty: 'normal' as const, seed: SEED },
  );
  await frames(page);
  await page.evaluate((script) => {
    for (const [input, steps] of script) window.__tabbylane?.input(input, steps);
  }, runs(run.inputs));
  expect((await hookState(page)).status).toBe('cleared');

  // The first clear is the ending, then the credits, then the street again.
  await waitUi(page, 'ending');
  await expect(page.getByRole('heading', { name: 'Home at last' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitUi(page, 'credits');
  await page.getByRole('button', { name: 'Back' }).click();
  await waitUi(page, null);
  const after = await hookState(page);
  expect(after).toMatchObject({ screen: 'street', endingSeen: true });
  expect(after.progress.cleared).toBe(11);

  // And the den: one purchase with the cans of the save, kept after a reload.
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('alley-box');
  });
  await frames(page);
  await page.keyboard.press('KeyE');
  await waitUi(page, 'den');
  await frames(page);
  await page.locator('[data-item="lamp"]').focus();
  await page.keyboard.press('Enter');
  await frames(page);
  expect((await hookState(page)).den).toMatchObject({ owned: ['lamp'], drawn: ['lamp'] });
  await page.keyboard.press('Escape');
  await waitUi(page, null);

  await page.reload();
  await page.waitForFunction(() => window.__tabbylane?.ready === true);
  const kept = await hookState(page);
  expect(kept.endingSeen).toBe(true);
  expect(kept.den.owned).toEqual(['lamp']);
});
