import { hookState, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

test.use({ trace: 'off', viewport: { width: 640, height: 360 } });

test('no audio before the first gesture, then effects and music', async ({ page }) => {
  // Count every context the page creates.
  await page.addInitScript(() => {
    const counter = window as unknown as { __contexts: number };
    counter.__contexts = 0;
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        counter.__contexts += 1;
      }
    };
  });
  const contexts = (): Promise<number> =>
    page.evaluate(() => (window as unknown as { __contexts: number }).__contexts);

  await openGame(page);
  expect((await hookState(page)).audio).toEqual({ context: 'none', song: 'street-day' });
  expect(await contexts()).toBe(0);

  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => window.__tabbylane?.state().audio.context === 'running');
  expect(await contexts()).toBe(1);

  await page.evaluate(() => {
    window.__tabbylane?.startMinigame({ id: 'box-trip', live: true });
  });
  await waitUi(page, null);
  await page.waitForFunction(() => window.__tabbylane?.state().audio.song === 'stealth');
  expect(await contexts()).toBe(1);
});
