// On-screen touch buttons (FR-2, NFR-7): plain HTML buttons, multi-touch, and a finger that
// slides from one button to another changes the button without lifting.
//
// Layout (CSS in src/ui/styles.css): left/right bottom-left with down under them, jump and
// action bottom-right, pause and restart top-right. Pointers are hit-tested against the
// buttons' rectangles, not against `event.target`, because a captured pointer keeps its
// first target while it moves.
import type { ButtonId, DevicePoll } from './buttons';
import type { DeviceSource } from './buttons';
import { BUTTONS, emptyButtons } from './buttons';

export interface TouchControls extends DeviceSource {
  readonly root: HTMLElement;
  readonly buttons: Readonly<Record<ButtonId, HTMLButtonElement>>;
  /** Shows or hides the buttons (hiding releases everything). */
  setVisible(visible: boolean): void;
}

export interface TouchOptions {
  /** Accessible names, from the interface language (never hard-coded here). */
  readonly labels: Readonly<Record<ButtonId, string>>;
}

/** Shapes, not words: nothing is told by colour alone (NFR-7). */
export const BUTTON_GLYPHS: Readonly<Record<ButtonId, string>> = {
  left: '◀',
  right: '▶',
  up: '▲',
  down: '▼',
  action: '●',
  pause: '❚❚',
  restart: '↻',
};

const CLUSTERS: readonly { readonly name: string; readonly buttons: readonly ButtonId[] }[] = [
  { name: 'move', buttons: ['left', 'right', 'down'] },
  { name: 'act', buttons: ['up', 'action'] },
  { name: 'system', buttons: ['pause', 'restart'] },
];

export function createTouch(parent: HTMLElement, options: TouchOptions): TouchControls {
  const doc = parent.ownerDocument;
  const root = doc.createElement('div');
  root.className = 'touch-controls';
  root.hidden = true;

  const buttons = {} as Record<ButtonId, HTMLButtonElement>;
  for (const cluster of CLUSTERS) {
    const group = doc.createElement('div');
    group.className = `touch-cluster touch-${cluster.name}`;
    for (const id of cluster.buttons) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = `touch-button touch-${id}`;
      button.dataset.button = id;
      button.setAttribute('aria-label', options.labels[id]);
      button.textContent = BUTTON_GLYPHS[id];
      buttons[id] = button;
      group.append(button);
    }
    root.append(group);
  }
  parent.append(root);

  // pointerId → the button under that finger (null: on no button).
  const pointers = new Map<number, ButtonId | null>();
  let pressed = emptyButtons();
  let held = emptyButtons();
  let active = false;

  const hit = (x: number, y: number): ButtonId | null => {
    for (const id of BUTTONS) {
      const r = buttons[id].getBoundingClientRect();
      if (r.width > 0 && x >= r.left && x < r.right && y >= r.top && y < r.bottom) return id;
    }
    return null;
  };

  /** Recomputes which buttons are held and latches new presses. */
  const sync = (): void => {
    const next = emptyButtons();
    for (const id of pointers.values()) if (id !== null) next[id] = true;
    for (const id of BUTTONS) {
      if (next[id] && !held[id]) pressed[id] = true;
      buttons[id].classList.toggle('is-down', next[id]);
    }
    held = next;
  };

  const onDown = (event: Event): void => {
    const e = event as PointerEvent;
    const id = hit(e.clientX, e.clientY);
    if (id === null) return;
    e.preventDefault();
    try {
      root.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is not active (synthetic event): sliding still works through the events.
    }
    pointers.set(e.pointerId, id);
    sync();
  };
  const onMove = (event: Event): void => {
    const e = event as PointerEvent;
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, hit(e.clientX, e.clientY));
    sync();
  };
  const onEnd = (event: Event): void => {
    if (pointers.delete((event as PointerEvent).pointerId)) sync();
  };
  const onContextMenu = (event: Event): void => {
    event.preventDefault();
  };
  const releaseAll = (): void => {
    pointers.clear();
    sync();
  };

  // A finger anywhere on the page counts as using touch, so the buttons can appear in `auto`.
  const onAnyTouch = (event: Event): void => {
    if ((event as PointerEvent).pointerType === 'touch') active = true;
  };
  doc.addEventListener('pointerdown', onAnyTouch, true);
  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onEnd);
  root.addEventListener('pointercancel', onEnd);
  root.addEventListener('contextmenu', onContextMenu);
  const win = doc.defaultView;
  win?.addEventListener('blur', releaseAll);

  return {
    root,
    buttons,
    setVisible(visible) {
      if (!visible) releaseAll();
      root.hidden = !visible;
    },
    poll(): DevicePoll {
      const result = { held, pressed, active };
      pressed = emptyButtons();
      active = false;
      return result;
    },
    releaseAll,
    dispose() {
      win?.removeEventListener('blur', releaseAll);
      doc.removeEventListener('pointerdown', onAnyTouch, true);
      pointers.clear();
      root.remove();
    },
  };
}
