// Keyboard use of the menus: arrows or W A S D move, E or Z press, Escape goes back. Enter and
// Space work natively on the focused button. Gamepads reach `ScreenManager.handle` from the
// session instead (it polls them every frame).
import { menuButtonForKey } from './focus';
import type { ScreenManager } from './screen-manager';

/** Starts listening; returns the function that stops. */
export function attachMenuKeys(manager: ScreenManager, win: Window = window): () => void {
  const onKeyDown = (event: Event): void => {
    const e = event as KeyboardEvent;
    if (manager.depth === 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    const button = menuButtonForKey(e.code);
    if (button === null) return;
    e.preventDefault();
    // Holding a key moves on repeat, but never presses twice.
    if (e.repeat && (button === 'action' || button === 'pause')) return;
    manager.handle(button);
  };
  win.addEventListener('keydown', onKeyDown, true);
  return () => {
    win.removeEventListener('keydown', onKeyDown, true);
  };
}
