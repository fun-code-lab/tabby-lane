// Keyboard (FR-2): positional keys (`KeyboardEvent.code`), edges latched until the next poll.
import type { ButtonId, DevicePoll, DeviceSource } from './buttons';
import { emptyButtons } from './buttons';

export const KEY_BINDINGS: Readonly<Record<string, ButtonId>> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'up',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  KeyE: 'action',
  KeyZ: 'action',
  Enter: 'action',
  NumpadEnter: 'action',
  KeyR: 'restart',
  Escape: 'pause',
};

/** Fields where typing must never move the cat. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'INPUT';
}

/** Controls that keep their own Space/Enter behaviour (menus): the browser default stays. */
function isActivatable(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('button, a[href], summary, [role="button"]') !== null
  );
}

/** Listens on `win` (keys) and its document (visibility). */
export function createKeyboard(win: Window = window): DeviceSource {
  const heldCodes = new Set<string>();
  let pressed = emptyButtons();

  const isHeld = (button: ButtonId): boolean => {
    for (const code of heldCodes) if (KEY_BINDINGS[code] === button) return true;
    return false;
  };

  const onKeyDown = (event: Event): void => {
    const e = event as KeyboardEvent;
    const button = KEY_BINDINGS[e.code];
    if (button === undefined || isTypingTarget(e.target)) return;
    // Browser shortcuts (Ctrl+R, Alt+Left…) are not game keys.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!isActivatable(e.target)) e.preventDefault();
    if (e.repeat || heldCodes.has(e.code)) return;
    if (!isHeld(button)) pressed[button] = true;
    heldCodes.add(e.code);
  };
  const onKeyUp = (event: Event): void => {
    heldCodes.delete((event as KeyboardEvent).code);
  };
  const releaseAll = (): void => {
    heldCodes.clear();
  };
  const onVisibility = (): void => {
    if (win.document.visibilityState === 'hidden') releaseAll();
  };

  // Capture phase: a press is latched before any menu that listens later acts on it (a menu that
  // closes on that key lets the session use the press up as the card closes).
  win.addEventListener('keydown', onKeyDown, true);
  win.addEventListener('keyup', onKeyUp, true);
  win.addEventListener('blur', releaseAll);
  win.document.addEventListener('visibilitychange', onVisibility);

  return {
    poll(): DevicePoll {
      const held = emptyButtons();
      for (const code of heldCodes) {
        const button = KEY_BINDINGS[code];
        if (button !== undefined) held[button] = true;
      }
      const result = { held, pressed };
      pressed = emptyButtons();
      return result;
    },
    releaseAll,
    dispose() {
      win.removeEventListener('keydown', onKeyDown, true);
      win.removeEventListener('keyup', onKeyUp, true);
      win.removeEventListener('blur', releaseAll);
      win.document.removeEventListener('visibilitychange', onVisibility);
      heldCodes.clear();
    },
  };
}
