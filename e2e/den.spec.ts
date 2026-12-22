// The den (FR-23, P5.S2): the alley box on the street opens a screen where the cans are spent.
// What is bought is kept in the save and is there again after a reload.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page, TestInfo } from '@playwright/test';
import { frames, hookState, waitUi } from './support/flow';
import { expect, openGame, test } from './support/page';

// Real-time WebGL in software GL: no traces (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

// Review screenshots go to docs/art-review/ (desktop Chromium only; the others keep theirs in the
// test output).
const REVIEW_DIR = fileURLToPath(new URL('../docs/art-review/', import.meta.url));

function shotPath(testInfo: TestInfo, file: string): string {
  if (testInfo.project.name !== 'chromium') return testInfo.outputPath(file);
  mkdirSync(REVIEW_DIR, { recursive: true });
  return REVIEW_DIR + file;
}

/** Opens the game with a save that has `cans` cans, and walks into the den. */
async function enterDen(page: Page, cans: number): Promise<void> {
  await openGame(page);
  await page.evaluate((n) => {
    window.__tabbylane?.writeSave(['box-trip'], n);
    window.__tabbylane?.gotoPlace('alley-box');
  }, cans);
  await frames(page);
  await page.keyboard.press('KeyE');
  await waitUi(page, 'den');
  await frames(page);
}

/** Presses the item's button with the keyboard: focus it, then Enter. */
async function pressItem(page: Page, id: string): Promise<void> {
  await page.locator(`[data-item="${id}"]`).focus();
  await page.keyboard.press('Enter');
  await frames(page);
}

test('buys an item and sees it in the den after a reload', async ({ page }) => {
  test.setTimeout(120_000);
  await enterDen(page, 8);
  const opened = await hookState(page);
  expect(opened).toMatchObject({
    screen: 'den',
    place: 'alley-box',
    den: { owned: [], hidden: [], balance: 8, drawn: [] },
  });

  // The blanket costs 6 and the lamp 4: the lamp is bought, then the blanket is out of reach.
  await pressItem(page, 'lamp');
  const bought = (await hookState(page)).den;
  expect(bought).toMatchObject({ owned: ['lamp'], balance: 4, drawn: ['lamp'] });
  await expect(page.locator('[data-item="blanket"]')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('[data-item="blanket"]')).toContainText('2 more');
  await pressItem(page, 'blanket');
  expect((await hookState(page)).den.owned).toEqual(['lamp']);

  // Back on the street, the cat stands at the box; the save is on the device.
  await page.keyboard.press('Escape');
  await waitUi(page, null);
  expect(await hookState(page)).toMatchObject({ screen: 'street', place: 'alley-box' });

  await page.reload();
  await page.waitForFunction(() => window.__tabbylane?.ready === true);
  await waitUi(page, 'title');
  await page.getByRole('button', { name: 'Continue' }).click();
  await waitUi(page, null);
  expect((await hookState(page)).street?.nearPlace).toBe('alley-box');
  await page.keyboard.press('KeyE');
  await waitUi(page, 'den');
  await frames(page);
  const again = (await hookState(page)).den;
  expect(again).toMatchObject({ owned: ['lamp'], balance: 4, drawn: ['lamp'] });

  // Hiding keeps it owned; showing brings it back.
  await pressItem(page, 'lamp');
  expect((await hookState(page)).den).toMatchObject({
    owned: ['lamp'],
    hidden: ['lamp'],
    drawn: [],
  });
  await pressItem(page, 'lamp');
  expect((await hookState(page)).den).toMatchObject({ hidden: [], drawn: ['lamp'] });
});

test('the empty den and the fully furnished den', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await enterDen(page, 40);
  // Let the cat curl up and fall asleep (the scene runs in real time).
  await page.waitForTimeout(2200);
  await page.screenshot({ path: shotPath(testInfo, 'den-empty.png') });
  for (const id of [
    'blanket',
    'bowl',
    'scratching-post',
    'lamp',
    'plant',
    'cushion',
    'poster',
    'toy-mouse',
  ]) {
    await pressItem(page, id);
  }
  const full = (await hookState(page)).den;
  expect(full.owned).toHaveLength(8);
  expect(full.drawn).toHaveLength(8);
  expect(full.balance).toBe(8);
  await page.locator('[data-role="back"]').focus();
  await page.waitForTimeout(600);
  await page.screenshot({ path: shotPath(testInfo, 'den-furnished.png') });
});

test.describe('in the smallest window', () => {
  test.use({ viewport: { width: 640, height: 360 } });

  test('the card fits and leaves the box visible, with a reason for what cannot be bought', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    await enterDen(page, 3);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shotPath(testInfo, 'den-small.png') });
    const box = await page.locator('[data-screen="den"] .card').boundingBox();
    expect(box).not.toBeNull();
    if (box === null) return;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(360);
    expect(box.x + box.width).toBeLessThanOrEqual(640);
    // The canvas is 480x270 at x1 in the middle of the window; the box ends at x = 240 of it.
    expect(box.x).toBeGreaterThanOrEqual((640 - 480) / 2 + 240);
    // Every item says why it cannot be bought (3 cans: only the bowl and the plant and the toy mouse).
    await expect(page.locator('[data-item="blanket"] .den-detail')).toContainText('3 more');
    await expect(page.locator('[data-item="bowl"]')).not.toHaveAttribute('aria-disabled', 'true');
  });
});
