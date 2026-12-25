// Keyboard use of the menus: arrows or W A S D move, E or Z press, Escape goes back. Enter and
// Space work natively on the focused button. Gamepads reach `ScreenManager.handle` from the
// session instead (it polls them every frame).
import { menuButtonForKey } from './focus';
import type { Screen, ScreenManager } from './screen-manager';

/** Starts listening; returns the function that stops. */
/** Keys that are not "any key": modifiers, focus moves and the browser's own function keys. */
const NOT_ANY_KEY =
  /^((Shift|Control|Alt|Meta|OS)(Left|Right)|Tab|CapsLock|ContextMenu|PrintScreen|F\d+)$/;

export function attachMenuKeys(manager: ScreenManager, win: Window = window): () => void {
  // Keys pressed down while an `anyKey` screen was on top. It is answered when one of them is let
  // go: the key that opened the screen does not count, and nothing is still held once it closes.
  let armed: { readonly screen: Screen; readonly codes: Set<string> } | null = null;

  const onKeyDown = (event: Event): void => {
    const e = event as KeyboardEvent;
    if (manager.depth === 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    const screen = manager.current;
    if (screen?.anyKey === true) {
      if (NOT_ANY_KEY.test(e.code)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (armed?.screen !== screen) armed = { screen, codes: new Set() };
      armed.codes.add(e.code);
      return;
    }
    const button = menuButtonForKey(e.code);
    if (button === null) return;
    e.preventDefault();
    // Holding a key moves on repeat, but never presses twice.
    if (e.repeat && (button === 'action' || button === 'pause')) return;
    manager.handle(button);
  };
  const onKeyUp = (event: Event): void => {
    const e = event as KeyboardEvent;
    if (armed === null) return;
    if (armed.screen !== manager.current || !armed.codes.has(e.code)) return;
    e.preventDefault();
    armed = null;
    manager.handle('action');
  };
  win.addEventListener('keydown', onKeyDown, true);
  win.addEventListener('keyup', onKeyUp, true);
  return () => {
    win.removeEventListener('keydown', onKeyDown, true);
    win.removeEventListener('keyup', onKeyUp, true);
  };
}
