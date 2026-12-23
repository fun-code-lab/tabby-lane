// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { ButtonId, DeviceSource } from './buttons';
import { BUTTONS } from './buttons';
import { createKeyboard, KEY_BINDINGS } from './keyboard';

let keyboard: DeviceSource | undefined;
afterEach(() => {
  keyboard?.dispose();
  keyboard = undefined;
  document.body.replaceChildren();
});

function key(type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init });
  document.body.dispatchEvent(event);
  return event;
}

const heldNames = (k: DeviceSource): ButtonId[] => {
  const { held } = k.poll();
  return BUTTONS.filter((b) => held[b]);
};

describe('keyboard', () => {
  it('maps both layouts and produces edges once', () => {
    keyboard = createKeyboard(window);
    const layouts: [string, ButtonId][] = [
      ['ArrowLeft', 'left'],
      ['KeyA', 'left'],
      ['ArrowRight', 'right'],
      ['KeyD', 'right'],
      ['Space', 'up'],
      ['ArrowUp', 'up'],
      ['KeyW', 'up'],
      ['ArrowDown', 'down'],
      ['KeyS', 'down'],
      ['KeyE', 'action'],
      ['KeyZ', 'action'],
      ['Enter', 'action'],
      ['KeyR', 'restart'],
      ['Escape', 'pause'],
    ];
    for (const [code, button] of layouts) {
      expect(KEY_BINDINGS[code], code).toBe(button);
      key('keydown', code);
      const first = keyboard.poll();
      expect(heldNames(keyboard), code).toEqual([button]);
      expect(
        BUTTONS.filter((b) => first.pressed[b]),
        `${code} edge`,
      ).toEqual([button]);
      // Held: no new edge on later polls, and the browser's key repeat adds none either.
      key('keydown', code, { repeat: true });
      key('keydown', code);
      expect(
        BUTTONS.filter((b) => keyboard?.poll().pressed[b]),
        `${code} held`,
      ).toEqual([]);
      key('keyup', code);
      expect(heldNames(keyboard), `${code} released`).toEqual([]);
    }
  });

  it('keeps a button held while one of its two keys is down and gives one edge for both', () => {
    keyboard = createKeyboard(window);
    key('keydown', 'Space');
    expect(keyboard.poll().pressed.up).toBe(true);
    key('keydown', 'ArrowUp'); // same button: no new press
    expect(keyboard.poll().pressed.up).toBe(false);
    key('keyup', 'Space');
    expect(keyboard.poll().held.up).toBe(true);
    key('keyup', 'ArrowUp');
    expect(keyboard.poll().held.up).toBe(false);
  });

  it('does not lose a tap that ends before the next poll', () => {
    keyboard = createKeyboard(window);
    key('keydown', 'Space');
    key('keyup', 'Space');
    const poll = keyboard.poll();
    expect(poll.held.up).toBe(false);
    expect(poll.pressed.up).toBe(true);
    expect(keyboard.poll().pressed.up).toBe(false);
  });

  it('ignores keys typed in a field and shortcuts with a modifier key', () => {
    keyboard = createKeyboard(window);
    const input = document.createElement('input');
    document.body.append(input);
    const typed = new KeyboardEvent('keydown', { code: 'KeyA', bubbles: true, cancelable: true });
    input.dispatchEvent(typed);
    expect(typed.defaultPrevented).toBe(false);
    expect(heldNames(keyboard)).toEqual([]);

    key('keydown', 'KeyR', { ctrlKey: true });
    expect(heldNames(keyboard)).toEqual([]);
  });

  it('keeps the default of Space and Enter on a focused button, and stops the page scrolling otherwise', () => {
    keyboard = createKeyboard(window);
    const button = document.createElement('button');
    document.body.append(button);
    const onButton = new KeyboardEvent('keydown', {
      code: 'Space',
      bubbles: true,
      cancelable: true,
    });
    button.dispatchEvent(onButton);
    expect(onButton.defaultPrevented).toBe(false);
    key('keyup', 'Space');
    expect(key('keydown', 'Space').defaultPrevented).toBe(true);
    expect(key('keydown', 'KeyQ').defaultPrevented).toBe(false);
  });

  it('latches a press before the menu keys see it (both listen in the capture phase)', () => {
    keyboard = createKeyboard(window);
    const source = keyboard;
    let latchedFirst: boolean | null = null;
    // Like `attachMenuKeys`, attached after the keyboard: a menu that closes on Escape.
    const menu = (): void => {
      latchedFirst = source.poll().pressed.pause;
    };
    window.addEventListener('keydown', menu, true);
    try {
      key('keydown', 'Escape');
    } finally {
      window.removeEventListener('keydown', menu, true);
    }
    expect(latchedFirst).toBe(true);
  });

  it('releases everything on blur and when the page is hidden', () => {
    keyboard = createKeyboard(window);
    key('keydown', 'ArrowRight');
    key('keydown', 'KeyE');
    expect(heldNames(keyboard)).toEqual(['right', 'action']);
    window.dispatchEvent(new Event('blur'));
    expect(heldNames(keyboard)).toEqual([]);

    key('keydown', 'ArrowLeft');
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    expect(heldNames(keyboard)).toEqual([]);
  });
});
