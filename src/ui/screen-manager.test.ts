// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { button, el } from './dom';
import { menuButtonForKey, nextFocus } from './focus';
import { attachMenuKeys } from './menu-keys';
import { ScreenManager, type Screen } from './screen-manager';

let root: HTMLElement;
let manager: ScreenManager;

/** A screen with buttons labelled `labels`; every click is logged. */
function screenOf(
  id: string,
  labels: string[],
  log: string[],
  extra: Partial<Screen> = {},
): Screen {
  return {
    id,
    build() {
      return el(
        'div',
        {},
        labels.map((label) =>
          button(label, () => {
            log.push(`${id}:${label}`);
          }),
        ),
      );
    },
    ...extra,
  };
}

const focusedText = (): string | null => document.activeElement?.textContent ?? null;

beforeEach(() => {
  document.body.innerHTML = '';
  root = el('div');
  document.body.append(root);
  manager = new ScreenManager(root);
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('ScreenManager', () => {
  it('moves focus and restores it on back', () => {
    const log: string[] = [];
    manager.push(screenOf('title', ['New game', 'Settings', 'Credits'], log));
    expect(focusedText()).toBe('New game');

    // Move to the second control, then open a screen over it.
    manager.handle('down');
    expect(focusedText()).toBe('Settings');
    manager.push(screenOf('settings', ['Language', 'Back'], log));
    expect(focusedText()).toBe('Language');
    // Only the top screen is shown.
    expect(manager.ids).toEqual(['title', 'settings']);
    expect(root.querySelector<HTMLElement>('[data-screen="title"]')?.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>('[data-screen="settings"]')?.hidden).toBe(false);

    // Back: the screen goes and the focus returns to "Settings", where it was.
    manager.pop();
    expect(manager.ids).toEqual(['title']);
    expect(root.querySelector<HTMLElement>('[data-screen="title"]')?.hidden).toBe(false);
    expect(focusedText()).toBe('Settings');

    // Closing the last screen leaves nothing focused inside it.
    manager.pop();
    expect(manager.depth).toBe(0);
    expect(root.childElementCount).toBe(0);
    expect(root.contains(document.activeElement)).toBe(false);
  });

  it('moves with up and down (wrapping), presses with action and goes back with pause', () => {
    const log: string[] = [];
    let backs = 0;
    manager.push(
      screenOf('menu', ['A', 'B', 'C'], log, {
        back() {
          backs += 1;
        },
      }),
    );
    manager.handle('up'); // wraps to the last one
    expect(focusedText()).toBe('C');
    manager.handle('down'); // and back to the first
    expect(focusedText()).toBe('A');
    manager.handle('action');
    expect(log).toEqual(['menu:A']);
    manager.handle('pause');
    expect(backs).toBe(1);
    // Nothing open: a press is not taken.
    manager.clear();
    expect(manager.handle('action')).toBe(false);
  });

  it('lets a screen use left and right, else moves along the list', () => {
    const log: string[] = [];
    const used: string[] = [];
    manager.push(
      screenOf('row', ['One', 'Two'], log, {
        horizontal(direction, focused) {
          used.push(`${String(direction)}:${focused.textContent}`);
          return focused.textContent === 'One';
        },
      }),
    );
    manager.handle('right'); // the screen uses it
    expect(used).toEqual(['1:One']);
    expect(focusedText()).toBe('One');
    manager.handle('down');
    manager.handle('left'); // not used: the focus moves back
    expect(focusedText()).toBe('One');
  });

  it('refresh builds the screens again and keeps the focus on the same control', () => {
    let word = 'one';
    manager.push({
      id: 'words',
      build: () =>
        el('div', {}, [button(`A ${word}`, () => undefined), button(`B ${word}`, () => undefined)]),
    });
    manager.handle('down');
    expect(focusedText()).toBe('B one');
    word = 'two';
    manager.refresh();
    expect(focusedText()).toBe('B two');
    expect(root.textContent).toBe('A twoB two');
  });

  it('replace swaps the top screen and clear closes everything', () => {
    const log: string[] = [];
    manager.push(screenOf('a', ['A1'], log));
    manager.push(screenOf('b', ['B1'], log));
    manager.replace(screenOf('c', ['C1', 'C2'], log));
    expect(manager.ids).toEqual(['a', 'c']);
    expect(focusedText()).toBe('C1');
    manager.clear();
    expect(manager.depth).toBe(0);
    expect(manager.current).toBeNull();
  });

  it('starts on the control the screen asks for', () => {
    const log: string[] = [];
    manager.push(
      screenOf('pick', ['First', 'Second'], log, {
        initialFocus: (element) => element.querySelectorAll('button')[1] ?? null,
      }),
    );
    expect(focusedText()).toBe('Second');
  });

  it('tells the owner when the top screen changes', () => {
    const seen: (string | null)[] = [];
    manager.onChange = (top) => seen.push(top?.id ?? null);
    manager.push(screenOf('a', ['A'], []));
    manager.push(screenOf('b', ['B'], []));
    manager.pop();
    manager.clear();
    expect(seen).toEqual(['a', 'b', 'a', null]);
  });
});

describe('menu keys', () => {
  it('maps arrows, WASD, E/Z and Escape, and leaves Enter and Space to the browser', () => {
    expect(menuButtonForKey('ArrowUp')).toBe('up');
    expect(menuButtonForKey('KeyS')).toBe('down');
    expect(menuButtonForKey('ArrowLeft')).toBe('left');
    expect(menuButtonForKey('KeyD')).toBe('right');
    expect(menuButtonForKey('KeyE')).toBe('action');
    expect(menuButtonForKey('KeyZ')).toBe('action');
    expect(menuButtonForKey('Escape')).toBe('pause');
    expect(menuButtonForKey('Enter')).toBeNull();
    expect(menuButtonForKey('Space')).toBeNull();
  });

  it('only acts while a screen is open, and never presses twice on a repeat', () => {
    const log: string[] = [];
    const stop = attachMenuKeys(manager, window);
    const press = (code: string, init: KeyboardEventInit = {}): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', {
        code,
        bubbles: true,
        cancelable: true,
        ...init,
      });
      document.body.dispatchEvent(event);
      return event;
    };

    // Nothing open: the key is left alone (the game reads it).
    expect(press('ArrowDown').defaultPrevented).toBe(false);

    manager.push(screenOf('menu', ['A', 'B'], log));
    expect(press('ArrowDown').defaultPrevented).toBe(true);
    expect(focusedText()).toBe('B');
    press('KeyE');
    press('KeyE', { repeat: true });
    expect(log).toEqual(['menu:B']);
    // A shortcut with Ctrl is the browser's.
    expect(press('ArrowUp', { ctrlKey: true }).defaultPrevented).toBe(false);
    stop();
    expect(press('ArrowUp').defaultPrevented).toBe(false);
  });
});

describe('an "any key" screen', () => {
  const key = (type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}): boolean => {
    const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init });
    document.body.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('is answered by letting go of any key pressed while it is open', () => {
    const log: string[] = [];
    const stop = attachMenuKeys(manager, window);
    manager.push(screenOf('intro', ['Go'], log, { anyKey: true }));
    for (const code of ['KeyQ', 'Space', 'Enter', 'ArrowRight', 'Escape', 'KeyR']) {
      expect(key('keydown', code), code).toBe(true);
      expect(log, code).toEqual([]);
      key('keyup', code);
      expect(log.splice(0), code).toEqual(['intro:Go']);
    }
    stop();
  });

  it('ignores the key that opened it, modifiers, Tab, function keys and shortcuts', () => {
    const log: string[] = [];
    const stop = attachMenuKeys(manager, window);
    // The key that opened the card: its press came before, only its repeat and release follow.
    manager.push(screenOf('intro', ['Go'], log, { anyKey: true }));
    key('keydown', 'Enter', { repeat: true });
    key('keyup', 'Enter');
    for (const code of ['ShiftLeft', 'ControlRight', 'AltLeft', 'MetaLeft', 'Tab', 'F5']) {
      expect(key('keydown', code), code).toBe(false);
      key('keyup', code);
    }
    key('keydown', 'KeyR', { ctrlKey: true });
    key('keyup', 'KeyR');
    expect(log).toEqual([]);
    stop();
  });

  it('forgets a key pressed on an earlier card', () => {
    const log: string[] = [];
    const stop = attachMenuKeys(manager, window);
    manager.push(screenOf('intro', ['Go'], log, { anyKey: true }));
    key('keydown', 'KeyQ');
    manager.replace(screenOf('again', ['Go'], log, { anyKey: true }));
    key('keyup', 'KeyQ');
    expect(log).toEqual([]);
    stop();
  });

  it('is answered by any gamepad button', () => {
    const log: string[] = [];
    manager.push(screenOf('intro', ['Go'], log, { anyKey: true }));
    for (const button of ['up', 'down', 'left', 'right', 'action', 'pause', 'restart'] as const) {
      expect(manager.handle(button), button).toBe(true);
      expect(log.splice(0), button).toEqual(['intro:Go']);
    }
  });
});

describe('nextFocus', () => {
  it('follows the layout where there is one: below, above, beside', () => {
    const grid = el('div', {}, [
      button('TL', () => undefined),
      button('TR', () => undefined),
      button('BL', () => undefined),
      button('BR', () => undefined),
    ]);
    root.append(grid);
    const [tl, tr, bl, br] = Array.from(grid.querySelectorAll('button'));
    if (!tl || !tr || !bl || !br) throw new Error('buttons');
    const place = (node: HTMLElement, x: number, y: number): void => {
      node.getBoundingClientRect = () =>
        ({ left: x, top: y, right: x + 100, bottom: y + 40, width: 100, height: 40 }) as DOMRect;
    };
    place(tl, 0, 0);
    place(tr, 120, 0);
    place(bl, 0, 60);
    place(br, 120, 60);
    expect(nextFocus(grid, tl, 'down')).toBe(bl);
    expect(nextFocus(grid, tl, 'right')).toBe(tr);
    expect(nextFocus(grid, br, 'up')).toBe(tr);
    expect(nextFocus(grid, br, 'left')).toBe(bl);
    expect(nextFocus(grid, tr, 'right')).toBeNull();
    // Past the last row, down wraps to the top of the same column (and up to the bottom).
    expect(nextFocus(grid, bl, 'down')).toBe(tl);
    expect(nextFocus(grid, tr, 'up')).toBe(br);
  });
});
