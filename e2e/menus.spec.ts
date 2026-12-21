import type { Page } from '@playwright/test';
import { expect, openGame, test } from './support/page';
import {
  focusWithArrows,
  frames,
  hookState,
  installFakeGamepad,
  PAD,
  pressPad,
  runOutOfTime,
  waitUi,
} from './support/flow';

// Real-time WebGL in software GL: no traces (DECISIONS #37), and the smallest supported window
// (NFR-6), where software drawing is cheapest and the cards are tightest.
test.use({
  trace: 'off',
  screenshot: 'only-on-failure',
  viewport: { width: 640, height: 360 },
});

const focusedName = (page: Page): Promise<string> =>
  page.evaluate(() => document.activeElement?.textContent ?? '');

/** Moves the gamepad focus to the button called `name` with the d-pad. */
async function padFocus(page: Page, name: string): Promise<void> {
  for (const direction of [PAD.down, PAD.right, PAD.up, PAD.left]) {
    for (let i = 0; i < 6; i++) {
      if ((await focusedName(page)) === name) return;
      await pressPad(page, direction);
    }
  }
  expect(await focusedName(page)).toBe(name);
}

test('every screen is reachable with keyboard only and with a gamepad only', async ({ page }) => {
  test.setTimeout(120_000);
  await installFakeGamepad(page);
  await openGame(page);

  // ---- Keyboard only -------------------------------------------------------------------------
  expect((await hookState(page)).ui).toBe('title');
  await page.evaluate(() => {
    window.__tabbylane?.holdIntro(true);
  });

  // Settings: arrows change a value, Escape goes back to the title.
  await focusWithArrows(page, 'Settings');
  await page.keyboard.press('Enter');
  await waitUi(page, 'settings');
  await expect(page.locator('[data-setting="difficulty"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-setting="difficulty"]')).toHaveText('Difficulty: Challenge');
  expect((await hookState(page)).settings.difficulty).toBe('challenge');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[data-setting="difficulty"]')).toHaveText('Difficulty: Normal');
  await page.keyboard.press('Escape');
  await waitUi(page, 'title');
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();

  // Credits.
  await focusWithArrows(page, 'Credits');
  await page.keyboard.press('Enter');
  await waitUi(page, 'credits');
  await expect(page.getByRole('heading', { name: 'Credits' })).toBeVisible();
  await page.keyboard.press('Escape');
  await waitUi(page, 'title');

  // New game → the street.
  await focusWithArrows(page, 'New game');
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('street');

  // Street pause with fast travel to the lobby door.
  await page.keyboard.press('Escape');
  await waitUi(page, 'pause');
  await focusWithArrows(page, 'Go to Building lobby');
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  await expect.poll(async () => (await hookState(page)).street?.nearPlace).toBe('lobby-door');

  // Place card: Escape closes it; the action key opens it again; Enter plays.
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await page.keyboard.press('Escape');
  await waitUi(page, null);
  // The game ignores the frame right after a card closes (the press that closed it).
  await frames(page);
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await page.keyboard.press('Enter');
  await waitUi(page, 'intro');
  await page.keyboard.press('Enter');
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('minigame');

  // Pause menu of a minigame → settings → back → resume.
  await page.keyboard.press('Escape');
  await waitUi(page, 'pause');
  await focusWithArrows(page, 'Settings');
  await page.keyboard.press('Enter');
  await waitUi(page, 'settings');
  await page.keyboard.press('Escape');
  await waitUi(page, 'pause');
  await page.keyboard.press('Escape');
  await waitUi(page, null);

  // Results: Escape leaves for the street.
  await runOutOfTime(page);
  await waitUi(page, 'results');
  await page.keyboard.press('Escape');
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('street');

  // A place that is still locked (every minigame is built): the card names its gate.
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('manhole');
  });
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  await expect(page.getByText('Clear 2 minigames')).toBeVisible();
  await expect(page.getByText('Coming soon')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await waitUi(page, null);

  // ---- Gamepad only --------------------------------------------------------------------------
  await page.evaluate(() => {
    window.__tabbylane?.resetSave();
  });
  await waitUi(page, 'title');
  await expect(page.getByRole('button', { name: 'New game' })).toBeFocused();

  // Settings with the d-pad: right changes the value, Start goes back.
  await padFocus(page, 'Settings');
  await pressPad(page, PAD.action);
  await waitUi(page, 'settings');
  await pressPad(page, PAD.right);
  expect((await hookState(page)).settings.difficulty).toBe('challenge');
  await pressPad(page, PAD.left);
  expect((await hookState(page)).settings.difficulty).toBe('normal');
  await pressPad(page, PAD.start);
  await waitUi(page, 'title');

  // Credits.
  await padFocus(page, 'Credits');
  await pressPad(page, PAD.action);
  await waitUi(page, 'credits');
  await pressPad(page, PAD.start);
  await waitUi(page, 'title');

  // New game → street → the door → place card → intro → minigame.
  await padFocus(page, 'New game');
  await pressPad(page, PAD.action);
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('street');
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('lobby-door');
  });
  await pressPad(page, PAD.action);
  await waitUi(page, 'place-card');
  await expect(page.getByRole('button', { name: 'Play' })).toBeFocused();
  await pressPad(page, PAD.start); // back
  await waitUi(page, null);
  await pressPad(page, PAD.action);
  await waitUi(page, 'place-card');
  await pressPad(page, PAD.action); // Play
  await waitUi(page, 'intro');
  await pressPad(page, PAD.action); // Go!
  await waitUi(page, null);
  expect(await hookState(page)).toMatchObject({ screen: 'minigame', status: 'running' });

  // Start pauses; the d-pad moves; action restarts; the select button restarts without a menu.
  await pressPad(page, PAD.start);
  await waitUi(page, 'pause');
  await padFocus(page, 'Restart');
  await pressPad(page, PAD.action);
  await waitUi(page, null);
  await expect.poll(async () => (await hookState(page)).attempts).toBe(2);
  await pressPad(page, PAD.restart);
  await expect.poll(async () => (await hookState(page)).attempts).toBe(3);
  await pressPad(page, PAD.start);
  await waitUi(page, 'pause');
  await pressPad(page, PAD.start);
  await waitUi(page, null);

  // Results: Retry has the focus and works; then Street.
  await runOutOfTime(page);
  await waitUi(page, 'results');
  await expect(page.getByRole('button', { name: 'Retry' })).toBeFocused();
  await pressPad(page, PAD.action);
  await waitUi(page, null);
  await expect.poll(async () => (await hookState(page)).attempts).toBe(4);
  await runOutOfTime(page);
  await waitUi(page, 'results');
  await padFocus(page, 'Street');
  await pressPad(page, PAD.action);
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('street');
});

test.describe('first visit', () => {
  test.use({ locale: 'es-ES' });

  test('follows the browser language and sets <html lang>', async ({ page }) => {
    await openGame(page);
    await expect(page.getByRole('button', { name: 'Partida nueva' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('es');
    // The language setting switches the open screens at once, and the page language with it.
    await page.keyboard.press('Tab');
    await focusWithArrows(page, 'Ajustes');
    await page.keyboard.press('Enter');
    await waitUi(page, 'settings');
    await page.locator('[data-setting="language"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
    // …and it is kept on the device.
    const stored = await page.evaluate(() => localStorage.getItem('tabbylane.settings'));
    expect(JSON.parse(stored ?? 'null')).toMatchObject({ data: { language: 'en' } });
  });
});

test.describe('a broken save', () => {
  test('is reported once and replaced by a new game', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded') === null) {
        sessionStorage.setItem('seeded', '1');
        localStorage.setItem('tabbylane.save', '{"version":1,"data":{"results":"nonsense"}}');
      }
    });
    await openGame(page);
    await waitUi(page, 'notice');
    await expect(page.getByText('could not be read')).toBeVisible();
    await page.keyboard.press('Enter');
    await waitUi(page, 'title');
    // Nothing to continue from: a new game.
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);

    await page.reload();
    await page.waitForFunction(() => window.__tabbylane?.ready === true);
    await waitUi(page, 'title');
    await expect(page.getByText('could not be read')).toHaveCount(0);
  });
});

test('a saved full-screen setting is applied at the first key press', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tabbylane.settings', '{"version":1,"data":{"fullscreen":true}}');
  });
  await openGame(page);
  // A browser only allows full screen from a user's gesture, so it cannot happen on load.
  expect(await page.evaluate(() => document.fullscreenElement !== null)).toBe(false);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => document.fullscreenElement !== null);
  expect((await hookState(page)).settings.fullscreen).toBe(true);
});

test('full screen refused by the browser leaves the setting off', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    document.documentElement.requestFullscreen = () => Promise.reject(new Error('refused'));
  });
  await page.getByRole('button', { name: 'Settings' }).click();
  await waitUi(page, 'settings');
  const row = page.locator('[data-setting="fullscreen"]');
  await row.click();
  await expect(row).toHaveText('Full screen: Off');
  expect((await hookState(page)).settings.fullscreen).toBe(false);
});

test('a button alone in the last row of two columns is centred', async ({ page }) => {
  await openGame(page);
  // A first visit: New game, Settings and Credits, in two columns in a short window.
  const last = await page.getByRole('button', { name: 'Credits' }).boundingBox();
  const menuBox = await page.locator('[data-screen="title"] .menu').boundingBox();
  if (!last || !menuBox) throw new Error('No menu on the title screen');
  const offset = last.x + last.width / 2 - (menuBox.x + menuBox.width / 2);
  expect(Math.abs(offset)).toBeLessThan(2);
});
