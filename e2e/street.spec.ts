import type { MinigameId } from '../src/core/framework/minigame';
import type { PlaceId } from '../src/core/street/places';
import { frames, waitUi } from './support/flow';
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
    window.__tabbylane?.input({ right: true }, 1500);
    window.__tabbylane?.input({ right: true }, 100);
  });
  const state = await page.evaluate(() => window.__tabbylane?.state());
  // The cat stops against the end of the street (1920 px) and never goes past it.
  expect(state?.street?.catX).toBeGreaterThan(1860);
  expect(state?.street?.catX).toBeLessThanOrEqual(1920);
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

test('a locked place shows its gate on the card', async ({ page }) => {
  await openGame(page);
  // The kitchen window opens after one cleared minigame. Nothing is cleared in a new game: 0 of 1.
  await page.evaluate(() => {
    window.__tabbylane?.startStreet({ seed: 1, at: 'kitchen-window' });
    window.__tabbylane?.input({ action: true, actionPressed: true }, 1);
  });
  await page.locator('[data-screen="place-card"]').waitFor();
  await expect(page.getByRole('heading', { name: 'Kitchen window' })).toBeVisible();
  await expect(page.locator('.gate')).toHaveText('Clear 1 minigame — 0/1');
  // The kitchen exists, so the place is locked, not "Coming soon".
  await expect(page.locator('.soon')).toHaveCount(0);
  // No Play button for a place that cannot be played; Back has the focus.
  await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Back' })).toBeFocused();
  // The street itself still ran: the card is a screen over it, not a judgement by the street.
  expect((await page.evaluate(() => window.__tabbylane?.state()))?.street?.entered).toEqual([
    'kitchen-window',
  ]);
});

test('clearing minigames opens places by count', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await openGame(page);
  const gates: readonly (readonly [PlaceId, number, string])[] = [
    ['kitchen-window', 1, 'Kitchen window'],
    ['courtyard-gate', 1, 'Courtyard gate'],
    ['manhole', 2, 'Manhole'],
    ['bedroom-window', 2, 'Bedroom window'],
    ['hallway-cat-flap', 3, 'Hallway cat flap'],
  ];
  const minigames: readonly MinigameId[] = ['box-trip', 'kitchen', 'kittens'];

  for (let count = 0; count <= minigames.length; count++) {
    await page.evaluate(
      (ids) => {
        window.__tabbylane?.writeSave(ids);
      },
      minigames.slice(0, count),
    );
    expect(await page.evaluate(() => window.__tabbylane?.state().progress.cleared)).toBe(count);

    for (const [place, need, name] of gates) {
      await page.evaluate((at) => {
        window.__tabbylane?.startStreet({ seed: 1, at });
      }, place);
      await frames(page);
      // The place as it looks at x1, once.
      if (count === 0) await page.screenshot({ path: testInfo.outputPath(`${place}.png`) });
      await page.evaluate(() => {
        window.__tabbylane?.input({ action: true, actionPressed: true }, 1);
      });
      await waitUi(page, 'place-card');
      await expect(page.getByRole('heading', { name })).toBeVisible();
      // Of these the kitchen, the courtyard and the bedroom have their minigame; the gate line
      // goes away once the count is reached, and then those can be played.
      const built = ['kitchen-window', 'courtyard-gate', 'bedroom-window'].includes(place);
      if (built) await expect(page.locator('.soon')).toHaveCount(0);
      else await expect(page.locator('.soon')).toHaveText('Coming soon');
      await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(
        built && count >= need ? 1 : 0,
      );
      if (count >= need) await expect(page.locator('.gate')).toHaveCount(0);
      else {
        const noun = need === 1 ? 'minigame' : 'minigames';
        await expect(page.locator('.gate')).toHaveText(
          `Clear ${String(need)} ${noun} — ${String(count)}/${String(need)}`,
        );
      }
    }
  }
});
