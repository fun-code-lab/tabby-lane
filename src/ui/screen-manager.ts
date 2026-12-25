// One screen at a time over the canvas (SPEC §6.8, FR-24). Screens form a stack: opening one
// hides the one below and moves the real DOM focus into it; going back removes it and puts the
// focus back where it was. Menu navigation (`handle`) is the same for every device.
import type { ButtonId } from '../input/buttons';
import { focusables, isDirection, nextFocus } from './focus';

export interface Screen {
  readonly id: string;
  /** Builds the screen's root element from the current language (called again by `refresh`). */
  build(): HTMLElement;
  /** The control that takes focus when the screen opens; the first one by default. */
  initialFocus?(root: HTMLElement): HTMLElement | null;
  /** Escape, Start, or the like. Without it the screen cannot be dismissed that way. */
  back?(): void;
  /** Any key or gamepad button presses the focused control (a card that only waits to be read). */
  readonly anyKey?: boolean;
  /** Left or right while `focused` has the focus; return true when the screen used it. */
  horizontal?(direction: -1 | 1, focused: HTMLElement): boolean;
}

interface Entry {
  readonly screen: Screen;
  element: HTMLElement;
  /** Index (among the focusable controls) of what had the focus when something covered it. */
  focusIndex: number;
}

export class ScreenManager {
  private readonly stack: Entry[] = [];
  /** Called after the top screen changes (a screen opened or closed). */
  onChange: ((top: Screen | null) => void) | null = null;

  /** Called when a menu press moves the focus or changes a value. */
  onMove: (() => void) | null = null;

  constructor(private readonly root: HTMLElement) {}

  get depth(): number {
    return this.stack.length;
  }

  get current(): Screen | null {
    return this.stack[this.stack.length - 1]?.screen ?? null;
  }

  /** The ids from the bottom of the stack to the top. */
  get ids(): string[] {
    return this.stack.map((entry) => entry.screen.id);
  }

  /** Opens `screen` over the others. */
  push(screen: Screen): void {
    const below = this.stack[this.stack.length - 1];
    if (below !== undefined) {
      below.focusIndex = this.focusIndexOf(below);
      below.element.hidden = true;
    }
    const element = screen.build();
    element.dataset.screen = screen.id;
    this.root.append(element);
    this.stack.push({ screen, element, focusIndex: 0 });
    this.focusTop(screen.initialFocus?.(element) ?? null);
    this.onChange?.(screen);
  }

  /** Closes the top screen and returns focus to what had it before. */
  pop(): void {
    const closed = this.stack.pop();
    if (closed === undefined) return;
    const hadFocus = closed.element.contains(document.activeElement);
    closed.element.remove();
    const top = this.stack[this.stack.length - 1];
    if (top !== undefined) {
      top.element.hidden = false;
      const nodes = focusables(top.element);
      (nodes[top.focusIndex] ?? nodes[0])?.focus();
    } else if (hadFocus && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.onChange?.(top?.screen ?? null);
  }

  /** Closes the top screen and opens `screen` in its place (the one below stays hidden). */
  replace(screen: Screen): void {
    const closed = this.stack.pop();
    closed?.element.remove();
    const below = this.stack[this.stack.length - 1];
    if (below !== undefined) below.element.hidden = true;
    const element = screen.build();
    element.dataset.screen = screen.id;
    this.root.append(element);
    this.stack.push({ screen, element, focusIndex: 0 });
    this.focusTop(screen.initialFocus?.(element) ?? null);
    this.onChange?.(screen);
  }

  /** Closes every screen. */
  clear(): void {
    if (this.stack.length === 0) return;
    for (const entry of this.stack) entry.element.remove();
    this.stack.length = 0;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.onChange?.(null);
  }

  /** Builds every open screen again (the language changed), keeping the focus where it was. */
  refresh(): void {
    this.stack.forEach((entry, position) => {
      const top = position === this.stack.length - 1;
      const index = top ? this.focusIndexOf(entry) : entry.focusIndex;
      const element = entry.screen.build();
      element.dataset.screen = entry.screen.id;
      element.hidden = !top;
      entry.element.replaceWith(element);
      entry.element = element;
      entry.focusIndex = index;
      if (top) {
        const nodes = focusables(element);
        (nodes[index] ?? nodes[0])?.focus();
      }
    });
  }

  /**
   * One menu press from a gamepad or the menu keys: up/down/left/right move the focus (or change
   * a value, for a screen that says so), action presses the focused control, pause goes back.
   * On an `anyKey` screen every button presses the focused control.
   * Returns true when a screen was open and took it.
   */
  handle(button: ButtonId): boolean {
    const entry = this.stack[this.stack.length - 1];
    if (entry === undefined) return false;
    const focused =
      document.activeElement instanceof HTMLElement &&
      entry.element.contains(document.activeElement)
        ? document.activeElement
        : null;
    if (entry.screen.anyKey === true) {
      (focused ?? focusables(entry.element)[0])?.click();
    } else if (button === 'pause') {
      entry.screen.back?.();
    } else if (button === 'action') {
      focused?.click();
    } else if (isDirection(button)) {
      if (
        (button === 'left' || button === 'right') &&
        focused !== null &&
        entry.screen.horizontal?.(button === 'left' ? -1 : 1, focused) === true
      ) {
        this.onMove?.();
        return true;
      }
      const next = nextFocus(entry.element, focused, button);
      if (next !== null && next !== focused) {
        next.focus();
        this.onMove?.();
      }
    }
    return true;
  }

  private focusIndexOf(entry: Entry): number {
    const nodes = focusables(entry.element);
    const at = nodes.findIndex((node) => node === document.activeElement);
    return Math.max(0, at);
  }

  private focusTop(preferred: HTMLElement | null): void {
    const entry = this.stack[this.stack.length - 1];
    if (entry === undefined) return;
    (preferred ?? focusables(entry.element)[0])?.focus();
  }
}
