import { expect, openGame, test } from './support/page';
import { focusWithArrows, frames, hookState, runOutOfTime, waitUi } from './support/flow';

// Real-time WebGL in software GL: trace recording would make this much slower (DECISIONS #37).
// The smallest supported window (NFR-6): software GL draws a third of the pixels, so real-time
// play stays quick, and the HUD and cards are checked where they are tightest.
test.use({
  trace: 'off',
  screenshot: 'only-on-failure',
  viewport: { width: 640, height: 360 },
});

test('intro, HUD, pause, restart and results work with the keyboard', async ({ page }) => {
  // A long real-time flow in software GL: give it room (no step of it sleeps).
  test.setTimeout(90_000);
  await openGame(page);

  // Title → New game (focused) → the street.
  await expect(page.locator('h1')).toHaveText('Tabby Lane');
  await expect(page.getByRole('button', { name: 'New game' })).toBeFocused();
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('street');

  // Fast travel to the lobby door, then the action key opens the place card.
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('lobby-door');
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByRole('button', { name: 'Play' })).toBeFocused();
  await page.keyboard.press('Enter');

  // The intro card: the goal and the inputs, and the HUD already at the top of the screen.
  await waitUi(page, 'intro');
  await expect(page.getByRole('heading', { name: 'The Travelling Box' })).toBeVisible();
  await expect(page.locator('.input-item')).toHaveCount(5);
  await expect(page.locator('.hud')).toBeVisible();
  await expect(page.locator('.hud-time')).toHaveText('1:00');
  await expect(page.locator('.hud-cans')).toHaveText('0/3');
  await expect(page.locator('.hud-badge')).toHaveText('Normal');
  await expect(page.getByRole('button', { name: 'Go!' })).toBeFocused();
  // The attempt has not started: nothing runs behind the intro card.
  await frames(page, 20);
  expect((await hookState(page)).boxTrip?.steps).toBe(0);
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  expect(await hookState(page)).toMatchObject({
    screen: 'minigame',
    minigame: 'box-trip',
    status: 'running',
    attempts: 1,
    place: 'lobby-door',
  });

  // The clock runs in the HUD and the minigame is stepping in real time.
  await expect(page.locator('.hud-time')).not.toHaveText('1:00');

  // Pause: the simulation stops, Escape again resumes.
  await page.keyboard.press('Escape');
  await waitUi(page, 'pause');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();
  const held = await page.evaluate(() => window.__tabbylane?.state().boxTrip?.steps ?? -1);
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        let n = 0;
        const tick = (): void => {
          if (++n >= 12) done();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(await page.evaluate(() => window.__tabbylane?.state().boxTrip?.steps ?? -2)).toBe(held);
  await page.keyboard.press('Escape');
  await waitUi(page, null);
  await expect
    .poll(() => page.evaluate(() => window.__tabbylane?.state().boxTrip?.steps ?? 0))
    .toBeGreaterThan(held);

  // Pause → Restart (second button): a new attempt from the start, no screens.
  await page.keyboard.press('Escape');
  await waitUi(page, 'pause');
  await focusWithArrows(page, 'Restart');
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  await expect.poll(async () => (await hookState(page)).attempts).toBe(2);
  expect((await hookState(page)).status).toBe('running');

  // The R key restarts too, without a menu.
  await page.keyboard.press('KeyR');
  await expect.poll(async () => (await hookState(page)).attempts).toBe(3);

  // Time runs out: the results card opens with Retry focused, and the attempt is in the save.
  await runOutOfTime(page);
  await waitUi(page, 'results');
  await expect(page.getByRole('heading', { name: "Time's up" })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await expect(page.locator('.earned .stars-row')).toHaveAttribute('aria-label', '0 of 3 stars');
  const saved = await page.evaluate(() => localStorage.getItem('tabbylane.save'));
  const stored = JSON.parse(saved ?? 'null') as {
    data: { results: Record<string, Record<string, { attempts: number }>> };
  };
  expect(stored.data.results['box-trip']?.normal?.attempts).toBe(1);

  // Retry starts again; then Street (second button) goes back in front of the lobby door.
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  await expect.poll(async () => (await hookState(page)).attempts).toBe(4);
  await runOutOfTime(page);
  await waitUi(page, 'results');
  await focusWithArrows(page, 'Street');
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  const back = await hookState(page);
  expect(back.screen).toBe('street');
  expect(back.street).toMatchObject({ catX: 144, nearPlace: 'lobby-door' });
});

test('pause from the minigame goes back to the street without recording the attempt', async ({
  page,
}) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startMinigame({ id: 'box-trip', seed: 2, live: true });
  });
  await page.keyboard.press('Escape');
  await waitUi(page, 'pause');
  await page.getByRole('button', { name: 'Back to the street' }).click();
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('street');
  expect(await page.evaluate(() => localStorage.getItem('tabbylane.save'))).toBeNull();
});

test('a press right after a card closes reaches the game, and the press that closed it does not', async ({
  page,
}) => {
  await openGame(page);
  // The title card closes and Escape comes in the same task: no frame runs in between.
  await page.evaluate(() => {
    window.__tabbylane?.startMinigame({ id: 'box-trip', seed: 2, live: true });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape' }));
  });
  await waitUi(page, 'pause');

  // Escape closes the pause menu; that same press must not open it again on a later frame.
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape' }));
  });
  await frames(page, 6);
  expect((await hookState(page)).ui).toBeNull();
  expect((await hookState(page)).status).toBe('running');
});

test('losing focus pauses the game', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.startMinigame({ id: 'box-trip', seed: 2, live: true });
  });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await waitUi(page, 'pause');
});

test('the intro card waits to be read, and any key starts the minigame', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('lobby-door');
  });
  await frames(page);
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await page.keyboard.press('Enter');
  await waitUi(page, 'intro');
  await expect(page.locator('.intro-hint')).toBeVisible();

  // Far longer than the two seconds it used to last.
  await page.waitForTimeout(3500);
  await waitUi(page, 'intro');
  expect((await hookState(page)).boxTrip?.steps).toBe(0);

  // A key with no use in the game starts it too.
  await page.keyboard.press('KeyQ');
  await waitUi(page, null);
  await expect.poll(async () => (await hookState(page)).boxTrip?.steps ?? 0).toBeGreaterThan(0);
});

test('losing focus during the intro card keeps the game paused', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('lobby-door');
  });
  await frames(page);
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await page.keyboard.press('Enter');
  await waitUi(page, 'intro');

  // The pause menu goes over the intro card, and Resume comes back to it.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await waitUi(page, 'pause');
  await page.keyboard.press('Escape');
  await waitUi(page, 'intro');
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  await expect.poll(async () => (await hookState(page)).boxTrip?.steps ?? 0).toBeGreaterThan(0);
});
