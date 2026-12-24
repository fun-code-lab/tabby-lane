// The menus at the title have a picture of the street with the cat behind them.
import type { Page, TestInfo } from '@playwright/test';
import { cat } from '../src/art/sprites/cat';
import { BACKDROPS, type BackdropKind } from '../src/render/menu-backdrop';
import { waitUi } from './support/flow';
import { decodePng } from './support/png';
import { shownShare } from './support/sprite';
import { expect, openGame, test } from './support/page';

// A whole zoom on every project: pixels are compared one by one.
test.use({
  trace: 'off',
  screenshot: 'only-on-failure',
  deviceScaleFactor: 1,
  viewport: { width: 960, height: 540 },
});

/** Waits for the cat of that picture to be whole on the screen, the menu card over it. */
async function expectPicture(page: Page, testInfo: TestInfo, kind: BackdropKind): Promise<void> {
  const frame = cat.animations.idle?.frames[0] ?? [];
  const { at, scale } = BACKDROPS[kind].cat;
  await expect
    .poll(async () => {
      const path = testInfo.outputPath(`${kind}.png`);
      const shot = decodePng(await page.locator('#app canvas').screenshot({ path }));
      return shownShare(shot, shot.width / 480, frame, cat.anchor, at, scale);
    })
    .toBe(1);
}

test('each menu at the title has its picture, with the cat in sight', async ({ page }, info) => {
  await openGame(page);
  await waitUi(page, 'title');
  await expectPicture(page, info, 'title');

  for (const [button, screen] of [
    ['Settings', 'settings'],
    ['Credits', 'credits'],
  ] as const) {
    await page.getByRole('button', { name: button }).click();
    await waitUi(page, screen);
    await expectPicture(page, info, screen);
    await page.keyboard.press('Escape');
    await waitUi(page, 'title');
    await expectPicture(page, info, 'title');
  }
});
