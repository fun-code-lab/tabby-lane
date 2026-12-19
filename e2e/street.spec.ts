import { expect, openGame, test } from './support/page';

// Trace recording makes WebGL tests 10-30 times slower in software GL (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

test('walks to the lobby door and enters', async ({ page }, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startStreet({ seed: 1 });
  });
  await page.locator('#app canvas').waitFor();

  const start = await page.evaluate(() => window.__tabbylane?.state());
  expect(start).toMatchObject({ screen: 'street', street: { catX: 48, entered: [] } });
  expect(start?.street?.nearPlace).toBeNull();
  await page.screenshot({ path: testInfo.outputPath('street-start.png') });

  // Pressing action in the open does nothing.
  await page.evaluate(() => {
    window.__tabbylane?.input({ action: true, actionPressed: true }, 1);
  });
  expect((await page.evaluate(() => window.__tabbylane?.state()))?.street?.entered).toEqual([]);

  // Walk right, ten steps at a time, until the street says the cat is at the door (each call
  // draws a frame, which is slow in software GL).
  await page.evaluate(() => {
    for (let i = 0; i < 20; i++) {
      if (window.__tabbylane?.state().street?.nearPlace === 'lobby-door') break;
      window.__tabbylane?.input({ right: true }, 10);
    }
  });
  const atDoor = await page.evaluate(() => window.__tabbylane?.state());
  expect(atDoor?.street?.nearPlace).toBe('lobby-door');
  await page.screenshot({ path: testInfo.outputPath('street-door.png') });

  await page.evaluate(() => {
    window.__tabbylane?.input({ action: true, actionPressed: true }, 1);
  });
  const entered = await page.evaluate(() => window.__tabbylane?.state());
  expect(entered?.street?.entered).toEqual(['lobby-door']);
  // The hash is the street's own: the same inputs give the same one (FR-9).
  expect(await page.evaluate(() => window.__tabbylane?.hash())).toMatch(/^[0-9a-f]{16}$/);
});

test('the street scrolls to its far end and the cat stays inside it', async ({
  page,
}, testInfo) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startStreet({ seed: 2 });
    window.__tabbylane?.input({ right: true }, 700);
    window.__tabbylane?.input({ right: true }, 100);
  });
  const state = await page.evaluate(() => window.__tabbylane?.state());
  // The cat stops against the end of the street (960 px) and never goes past it.
  expect(state?.street?.catX).toBeGreaterThan(900);
  expect(state?.street?.catX).toBeLessThanOrEqual(960);
  await page.screenshot({ path: testInfo.outputPath('street-end.png') });
});

test('after a minigame the cat stands in front of its place', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startStreet({ seed: 1, at: 'lobby-door' });
  });
  const state = await page.evaluate(() => window.__tabbylane?.state());
  expect(state?.street).toMatchObject({ catX: 144, nearPlace: 'lobby-door' });
});
