import type { CDPSession, Page } from '@playwright/test';
import { expect, openGame, test } from './support/page';
import { frames, hookState, runOutOfTime, waitUi } from './support/flow';

// Mobile Chromium only (DECISIONS #20; playwright.config.ts keeps this file out of the other
// projects). The page is touch.html: the real cat controller driven by the real touch buttons.
// P2.S11 moves this test to the street.

// Real-time WebGL in software GL: no traces (DECISIONS #37).
test.use({ trace: 'off', screenshot: 'only-on-failure' });

const BUTTON_IDS = ['left', 'right', 'up', 'down', 'action', 'pause', 'restart'] as const;
type ButtonId = (typeof BUTTON_IDS)[number];

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function openTouchPage(page: Page): Promise<void> {
  await page.goto('./touch.html');
  await page.waitForFunction(() => window.__touchTest?.ready === true);
  await page.locator('.touch-controls:not([hidden])').waitFor();
}

async function box(page: Page, selector: string): Promise<Box> {
  const found = await page.locator(selector).boundingBox();
  if (!found) throw new Error(`no box for ${selector}`);
  return found;
}

const centreOf = (b: Box): { x: number; y: number } => ({
  x: b.x + b.width / 2,
  y: b.y + b.height / 2,
});

const buttonBox = (page: Page, id: ButtonId): Promise<Box> => box(page, `[data-button="${id}"]`);

/** Real touch events (pointerType "touch") through the DevTools protocol. */
class Finger {
  constructor(
    private readonly cdp: CDPSession,
    private readonly id: number,
  ) {}
  async down(at: { x: number; y: number }): Promise<void> {
    await this.send('touchStart', at);
  }
  async move(at: { x: number; y: number }): Promise<void> {
    await this.send('touchMove', at);
  }
  async up(): Promise<void> {
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  private async send(
    type: 'touchStart' | 'touchMove',
    at: { x: number; y: number },
  ): Promise<void> {
    await this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [{ x: at.x, y: at.y, id: this.id }],
    });
  }
}

const catX = (page: Page): Promise<number> =>
  page.evaluate(() => window.__touchTest?.cat().x ?? NaN);
const steps = (page: Page): Promise<number> =>
  page.evaluate(() => window.__touchTest?.steps() ?? 0);

/** Waits for the simulation to run `n` more steps (no sleeps: it counts steps). */
async function waitSteps(page: Page, n: number): Promise<void> {
  const start = await steps(page);
  await page.waitForFunction(
    ([from, count]) => (window.__touchTest?.steps() ?? 0) >= (from ?? 0) + (count ?? 0),
    [start, n],
  );
}

test('on-screen buttons move the cat and are 44 px or larger', async ({ page, context }) => {
  await openTouchPage(page);

  // Every button is a real target of at least 44×44 CSS px.
  for (const id of BUTTON_IDS) {
    const b = await buttonBox(page, id);
    expect(b.width, `${id} width`).toBeGreaterThanOrEqual(44);
    expect(b.height, `${id} height`).toBeGreaterThanOrEqual(44);
  }

  // None of them covers the middle 60 % of the field width.
  const field = await box(page, '#field');
  const from = field.x + field.width * 0.2;
  const to = field.x + field.width * 0.8;
  for (const id of BUTTON_IDS) {
    const b = await buttonBox(page, id);
    const overlaps = b.x < to && b.x + b.width > from;
    expect(overlaps, `${id} covers the middle of the field`).toBe(false);
  }

  // The layout of FR-2: move bottom-left (down under left and right), jump and action
  // bottom-right, pause and restart top-right.
  const [left, right, down, jump, action, pause, restart] = await Promise.all(
    (['left', 'right', 'down', 'up', 'action', 'pause', 'restart'] as const).map((id) =>
      buttonBox(page, id),
    ),
  );
  if (!left || !right || !down || !jump || !action || !pause || !restart) throw new Error('boxes');
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('No viewport');
  expect(left.x).toBeLessThan(right.x);
  expect(down.y).toBeGreaterThan(left.y);
  expect(jump.x).toBeGreaterThan(viewport.width / 2);
  expect(action.x).toBeGreaterThan(viewport.width / 2);
  expect(jump.y).toBeGreaterThan(viewport.height / 2);
  expect(pause.y).toBeLessThan(viewport.height / 2);
  expect(restart.y).toBeLessThan(viewport.height / 2);

  const cdp = await context.newCDPSession(page);
  const finger = new Finger(cdp, 1);

  // Right moves the cat right; lifting stops it.
  const x0 = await catX(page);
  await finger.down(centreOf(right));
  await waitSteps(page, 20);
  const x1 = await catX(page);
  expect(x1).toBeGreaterThan(x0 + 10);
  await finger.up();
  await waitSteps(page, 30);
  const stopped = await catX(page);
  await waitSteps(page, 10);
  expect(await catX(page)).toBe(stopped);

  // Left moves it back.
  await finger.down(centreOf(left));
  await waitSteps(page, 20);
  expect(await catX(page)).toBeLessThan(stopped - 10);
  await finger.up();
  await waitSteps(page, 30);

  // Sliding from left to right without lifting turns the cat around.
  await finger.down(centreOf(left));
  await waitSteps(page, 15);
  const beforeSlide = await catX(page);
  await finger.move(centreOf(right));
  await waitSteps(page, 40);
  expect(await catX(page)).toBeGreaterThan(beforeSlide + 10);
  await finger.up();
  await waitSteps(page, 30);

  // Jump leaves the floor; down crouches.
  const floorY = await page.evaluate(() => window.__touchTest?.cat().y ?? NaN);
  await finger.down(centreOf(jump));
  await waitSteps(page, 8);
  expect(await page.evaluate(() => window.__touchTest?.cat().y ?? NaN)).toBeLessThan(floorY - 10);
  await finger.up();
  await page.waitForFunction(() => window.__touchTest?.cat().grounded === true);
  await finger.down(centreOf(down));
  await waitSteps(page, 6);
  expect(await page.evaluate(() => window.__touchTest?.cat().h ?? NaN)).toBeLessThan(16);
  await finger.up();

  // Two fingers: run right and jump at the same time (multi-touch). The cat first stands up:
  // a crouched cat cannot jump (DECISIONS #32).
  await page.waitForFunction(() => (window.__touchTest?.cat().h ?? 0) >= 16);
  const runStart = await catX(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { ...centreOf(right), id: 1 },
      { ...centreOf(jump), id: 2 },
    ],
  });
  await waitSteps(page, 8);
  const both = await page.evaluate(() => {
    const c = window.__touchTest?.cat();
    return { y: c?.y ?? NaN, x: c?.x ?? NaN };
  });
  expect(both.x).toBeGreaterThan(runStart + 5);
  expect(both.y).toBeLessThan(floorY - 10);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});

test('the pad walks and jumps with one thumb', async ({ page, context }) => {
  await openTouchPage(page);
  const pad = await box(page, '.touch-pad');
  const up = await box(page, '[data-pad="up"]');
  expect(up.width).toBeGreaterThanOrEqual(44);
  expect(up.height).toBeGreaterThanOrEqual(44);
  const middle = centreOf(pad);
  const catY = (): Promise<number> => page.evaluate(() => window.__touchTest?.cat().y ?? NaN);
  const floorY = await catY();

  const cdp = await context.newCDPSession(page);
  const finger = new Finger(cdp, 1);

  // The up arrow jumps.
  await finger.down(centreOf(up));
  await waitSteps(page, 8);
  expect(await catY()).toBeLessThan(floorY - 10);
  await finger.up();
  await page.waitForFunction(() => window.__touchTest?.cat().grounded === true);

  // Walking right, the thumb slides between right and up without lifting: a jump forwards.
  await finger.down(centreOf(await buttonBox(page, 'right')));
  await waitSteps(page, 10);
  const from = await catX(page);
  await finger.move({ x: middle.x + pad.width / 3, y: middle.y - pad.height / 3 });
  await waitSteps(page, 8);
  expect(await catY()).toBeLessThan(floorY - 10);
  expect(await catX(page)).toBeGreaterThan(from + 5);

  // Off the disc the thumb still steers.
  await finger.move({ x: middle.x + pad.width, y: middle.y });
  await page.waitForFunction(() => window.__touchTest?.cat().grounded === true);
  const outside = await catX(page);
  await waitSteps(page, 15);
  expect(await catX(page)).toBeGreaterThan(outside);
  await finger.up();
});

test('in auto mode the buttons appear at the first touch and give way to the keyboard', async ({
  page,
}) => {
  await page.goto('./touch.html?touch=auto');
  await page.waitForFunction(() => window.__touchTest?.ready === true);
  // The first device is the keyboard: no buttons yet.
  await expect(page.locator('.touch-controls')).toBeHidden();

  // A touch anywhere on the page shows them…
  await page.touchscreen.tap(20, 200);
  await expect(page.locator('.touch-controls')).toBeVisible();
  await expect(page.locator('[data-button="up"]')).toBeVisible();

  // …and a key press hides them again.
  await page.keyboard.press('KeyD');
  await expect(page.locator('.touch-controls')).toBeHidden();
});

test('plays the slice with touch only, and asks to rotate in portrait', async ({ page }) => {
  test.setTimeout(120_000);
  await openGame(page);

  // Title → New game, by tapping. The first touch shows the on-screen buttons in the street.
  await expect(page.locator('.touch-controls')).toBeHidden();
  await page.getByRole('button', { name: 'New game' }).tap();
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('street');
  await expect(page.locator('.touch-controls')).toBeVisible();

  // Walking by touch is what the test above checks; here the cat is put at the door (fast
  // travel) because stopping inside the 40 px of reach by a finger is a matter of luck at the
  // frame rate of software GL.
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('lobby-door');
  });
  await expect(page.locator('.touch-controls')).toBeVisible();
  await expect.poll(async () => (await hookState(page)).street?.nearPlace).toBe('lobby-door');

  // The action button opens the place card; Play, then Go!, are taps too.
  await page.locator('[data-button="action"]').tap();
  await waitUi(page, 'place-card');
  await expect(page.locator('.touch-controls')).toBeHidden();
  await page.getByRole('button', { name: 'Play' }).tap();
  await waitUi(page, 'intro');
  await page.getByRole('button', { name: 'Go!' }).tap();
  await waitUi(page, null);
  expect(await hookState(page)).toMatchObject({ screen: 'minigame', status: 'running' });
  await expect(page.locator('.hud')).toBeVisible();
  await expect(page.locator('[data-button="pause"]')).toBeVisible();

  // The pause button opens the menu; Resume is a tap.
  await page.locator('[data-button="pause"]').tap();
  await waitUi(page, 'pause');
  await page.getByRole('button', { name: 'Resume' }).tap();
  await waitUi(page, null);

  // The restart button restarts without a menu.
  await page.locator('[data-button="restart"]').tap();
  await expect.poll(async () => (await hookState(page)).attempts).toBe(2);

  // Time runs out → results → Street.
  await runOutOfTime(page);
  await waitUi(page, 'results');
  await page.getByRole('button', { name: 'Street' }).tap();
  await waitUi(page, null);
  expect((await hookState(page)).screen).toBe('street');

  // Held upright, the game pauses and asks for landscape; turning it back resumes.
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('No viewport');
  await page.setViewportSize({ width: viewport.height, height: viewport.width });
  const notice = page.getByRole('alert');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('Please rotate your device');
  await frames(page, 4);
  const held = (await hookState(page)).street?.steps ?? -1;
  await frames(page, 20);
  expect((await hookState(page)).street?.steps).toBe(held);

  await page.setViewportSize(viewport);
  await expect(notice).toBeHidden();
  await expect.poll(async () => (await hookState(page)).street?.steps ?? 0).toBeGreaterThan(held);
});

test('the intro card waits for a press, and takes none while the phone is upright', async ({
  page,
}) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__tabbylane?.gotoPlace('lobby-door');
  });
  await frames(page);
  await page.keyboard.press('KeyE');
  await waitUi(page, 'place-card');
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('No viewport');
  await page.getByRole('button', { name: 'Play' }).tap();
  await waitUi(page, 'intro');
  await page.setViewportSize({ width: viewport.height, height: viewport.width });
  await expect(page.getByRole('alert')).toBeVisible();

  // The card is behind the notice: a key must not take it away unseen.
  await page.keyboard.press('KeyQ');
  await frames(page, 4);
  expect((await hookState(page)).ui).toBe('intro');

  await page.setViewportSize(viewport);
  await expect(page.getByRole('alert')).toBeHidden();
  // Longer than the two seconds it used to last: it is still there to be read.
  const since = await page.evaluate(() => performance.now());
  await page.waitForFunction((from) => performance.now() - from > 2500, since);
  expect((await hookState(page)).ui).toBe('intro');

  await page.keyboard.press('KeyQ');
  await waitUi(page, null);
});

test('the rotate notice covers the title screen', async ({ page }) => {
  await openGame(page);
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('No viewport');
  await page.setViewportSize({ width: viewport.height, height: viewport.width });
  const notice = page.getByRole('alert');
  await expect(notice).toBeVisible();
  // Opaque, and on top: nothing of the screen underneath shows through or can be tapped.
  await expect(notice).toHaveCSS('background-color', 'rgb(27, 20, 32)');
  const covered = await page.evaluate(() => {
    const button = document.querySelector('[data-screen="title"] button');
    if (!button) return false;
    const box = button.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return hit?.closest('.rotate-notice') !== null;
  });
  expect(covered).toBe(true);
});
