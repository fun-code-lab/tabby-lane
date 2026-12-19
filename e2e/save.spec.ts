// The save on the device (FR-27), through the real screens: what was done is still there after a
// reload, and "New game" erases it only after asking.
import type { Page } from '@playwright/test';
import { decodeInput, loadGoldenRuns } from '../tests/golden/format';
import { frames, hookState, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

// Real-time WebGL in software GL: no traces (DECISIONS #37), and the smallest supported window.
test.use({
  trace: 'off',
  screenshot: 'only-on-failure',
  viewport: { width: 640, height: 360 },
});

const storedSave = (page: Page): Promise<string | null> =>
  page.evaluate(() => localStorage.getItem('tabbylane.save'));

async function reload(page: Page): Promise<void> {
  await page.reload();
  await page.waitForFunction(() => window.__tabbylane?.ready === true);
  await waitUi(page, 'title');
}

/** Clears The Travelling Box on normal with the recorded golden run, and waits for the results. */
async function clearBoxTrip(page: Page): Promise<void> {
  const golden = loadGoldenRuns().find(({ name }) => name === 'box-trip-normal')?.run;
  if (golden?.kind !== 'minigame') throw new Error('The box-trip-normal golden run is missing');
  await page.evaluate((seed) => {
    window.__tabbylane?.startMinigame({ id: 'box-trip', difficulty: 'normal', seed });
  }, golden.seed);
  await frames(page);
  await page.evaluate(
    (script) => {
      for (const [input, steps] of script) window.__tabbylane?.input(input, steps);
    },
    golden.inputs.map(([keys, steps]) => [decodeInput(keys), steps] as const),
  );
  await waitUi(page, 'results');
}

test('progress survives a reload; New game asks before erasing', async ({ page }) => {
  test.setTimeout(120_000);
  await openGame(page);
  await waitUi(page, 'title');
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);

  // A new game, to the lobby door, and a clear of the minigame behind it.
  await page.getByRole('button', { name: 'New game' }).click();
  await waitUi(page, null);
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('lobby-door');
  });
  await frames(page);
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await clearBoxTrip(page);
  const before = (await hookState(page)).progress;
  expect(before).toMatchObject({ cleared: 1, lastPlace: 'lobby-door' });
  const saved = await storedSave(page);
  expect(saved).not.toBeNull();

  // After a reload the progress is there, and Continue goes back to where the cat was.
  await reload(page);
  expect((await hookState(page)).progress).toEqual(before);
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitUi(page, null);
  await expect.poll(async () => (await hookState(page)).street?.nearPlace).toBe('lobby-door');

  // New game asks first; keeping the game (by the button or by Escape) changes nothing.
  await reload(page);
  await page.getByRole('button', { name: 'New game' }).click();
  await waitUi(page, 'confirm');
  await expect(page.getByRole('button', { name: 'Keep my game' })).toBeFocused();
  await page.keyboard.press('Enter');
  await waitUi(page, 'title');
  await page.getByRole('button', { name: 'New game' }).click();
  await waitUi(page, 'confirm');
  await page.keyboard.press('Escape');
  await waitUi(page, 'title');
  expect(await storedSave(page)).toBe(saved);

  // Erasing starts over, also after another reload.
  await page.getByRole('button', { name: 'New game' }).click();
  await waitUi(page, 'confirm');
  await page.getByRole('button', { name: 'Erase and start' }).click();
  await waitUi(page, null);
  const erased = { cleared: 0, cans: 0, lastPlace: null };
  expect(await hookState(page)).toMatchObject({ screen: 'street', progress: erased });
  expect(await storedSave(page)).toBeNull();
  await reload(page);
  expect((await hookState(page)).progress).toEqual(erased);
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
});
