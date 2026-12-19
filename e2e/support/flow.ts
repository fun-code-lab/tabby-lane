import type { Page } from '@playwright/test';
import type { HookState } from '../../src/app/e2e-hook';

export const hookState = async (page: Page): Promise<HookState> => {
  const state = await page.evaluate(() => window.__tabbylane?.state());
  if (!state) throw new Error('The e2e hook is not installed');
  return state;
};

/**
 * Waits until the screen over the game is `ui` (null: none). No sleeps: it polls the hook. When
 * the screens are gone it also lets a few frames pass: the game ignores the frame right after a
 * card closes (the press that closed it), so the next key must not land in it.
 */
export async function waitUi(page: Page, ui: string | null): Promise<void> {
  await page.waitForFunction((wanted) => window.__tabbylane?.state().ui === wanted, ui);
  if (ui === null) await frames(page);
}

/** Lets `count` animation frames pass (the session reads devices once per frame). */
export async function frames(page: Page, count = 3): Promise<void> {
  await page.evaluate(
    (n) =>
      new Promise<void>((done) => {
        let left = n;
        const tick = (): void => {
          left -= 1;
          if (left <= 0) done();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    count,
  );
}

/** Ends a minigame that is running by letting its time run out (the cat does nothing). */
export async function runOutOfTime(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (let i = 0; i < 20 && window.__tabbylane?.state().status === 'running'; i++) {
      window.__tabbylane.advance(300);
    }
  });
}

/** A gamepad that the test presses buttons on (the standard mapping). */
export async function installFakeGamepad(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pad = {
      index: 0,
      id: 'Test pad',
      connected: true,
      mapping: 'standard',
      timestamp: 0,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    (window as unknown as { __pad: typeof pad }).__pad = pad;
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
}

/** Presses and releases a pad button, letting the game see each state for a few frames. */
export async function pressPad(page: Page, button: number): Promise<void> {
  const set = (down: boolean): Promise<void> =>
    page.evaluate(
      ([index, value]) => {
        const pad = (window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad;
        const target = pad.buttons[index ?? 0];
        if (target) target.pressed = value === 1;
      },
      [button, down ? 1 : 0],
    );
  await set(true);
  await frames(page, 3);
  await set(false);
  await frames(page, 3);
}

/** Standard-mapping buttons. */
export const PAD = {
  jump: 0,
  action: 1,
  restart: 8,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;

/**
 * Moves the keyboard focus to the button called `name` with the arrow keys, whatever the layout
 * (one column on a tall window, two on a short one). Gives up after a few presses.
 */
export async function focusWithArrows(page: Page, name: string | RegExp): Promise<void> {
  const target = page.getByRole('button', { name });
  const isFocused = (): Promise<boolean> =>
    target.evaluate((node) => node === document.activeElement);
  for (const key of ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft']) {
    for (let i = 0; i < 6; i++) {
      if (await isFocused()) return;
      await page.keyboard.press(key);
    }
  }
  if (!(await isFocused()))
    throw new Error(`Could not focus "${String(name)}" with the arrow keys`);
}
