// On-screen touch controls (FR-2, NFR-7): a direction pad and plain HTML buttons, multi-touch.
//
// Layout (CSS in src/ui/styles.css): a round pad bottom-left, so that one thumb walks, jumps and
// crouches; jump and action bottom-right, pause and restart top-right.
//
// A finger that lands on the pad steers until it is lifted, wherever it slides to: the direction
// is where it is from the middle of the pad, and between two arrows it holds both, so the cat can
// jump forwards. Any other finger is hit-tested against the buttons' rectangles, not against
// `event.target`, because a captured pointer keeps its first target while it moves.
import type { ButtonId, DevicePoll } from './buttons';
import type { DeviceSource } from './buttons';
import { BUTTONS, emptyButtons } from './buttons';

export interface TouchControls extends DeviceSource {
  readonly root: HTMLElement;
  readonly buttons: Readonly<Record<ButtonId, HTMLButtonElement>>;
  /** Shows or hides the buttons (hiding releases everything). */
  setVisible(visible: boolean): void;
  /** Renames the controls (the language changed). */
  setLabels(labels: TouchOptions['labels']): void;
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

/** A finger this close to the middle of the pad (a share of its half side) presses nothing. */
export const PAD_DEAD_ZONE = 0.15;
/** Two directions, a diagonal, when the lesser axis is at least this share of the greater. */
export const PAD_DIAGONAL = 0.5;

const PAD = ['up', 'left', 'right', 'down'] as const;

/** What a finger at (dx, dy) from the middle of a pad of half side `half` holds. */
export function padButtons(dx: number, dy: number, half: number): ButtonId[] {
  const across = Math.abs(dx);
  const along = Math.abs(dy);
  const far = Math.max(across, along);
  if (far < half * PAD_DEAD_ZONE || far === 0) return [];
  const held: ButtonId[] = [];
  if (across >= far * PAD_DIAGONAL) held.push(dx < 0 ? 'left' : 'right');
  if (along >= far * PAD_DIAGONAL) held.push(dy < 0 ? 'up' : 'down');
  return held;
}

const CLUSTERS: readonly { readonly name: string; readonly buttons: readonly ButtonId[] }[] = [
  { name: 'act', buttons: ['up', 'action'] },
  { name: 'system', buttons: ['pause', 'restart'] },
];

export function createTouch(parent: HTMLElement, options: TouchOptions): TouchControls {
  const doc = parent.ownerDocument;
  const root = doc.createElement('div');
  root.className = 'touch-controls';
  root.hidden = true;

  const make = (className: string, id: ButtonId): HTMLButtonElement => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', options.labels[id]);
    return button;
  };

  // The pad: a zone in the corner, the disc in it and its four arrows. `data-button` names the
  // one control of each input, so the pad's up arrow has none: that is the jump button's.
  const buttons = {} as Record<ButtonId, HTMLButtonElement>;
  const zone = doc.createElement('div');
  zone.className = 'touch-cluster touch-move';
  const pad = doc.createElement('div');
  pad.className = 'touch-pad';
  const arrows = {} as Record<(typeof PAD)[number], HTMLButtonElement>;
  for (const id of PAD) {
    const arrow = make(`touch-arrow touch-${id === 'up' ? 'pad-up' : id}`, id);
    arrow.dataset.pad = id;
    arrows[id] = arrow;
    if (id !== 'up') {
      arrow.dataset.button = id;
      buttons[id] = arrow;
    }
    pad.append(arrow);
  }
  zone.append(pad);
  root.append(zone);

  for (const cluster of CLUSTERS) {
    const group = doc.createElement('div');
    group.className = `touch-cluster touch-${cluster.name}`;
    for (const id of cluster.buttons) {
      const button = make(`touch-button touch-${id}`, id);
      button.dataset.button = id;
      button.textContent = BUTTON_GLYPHS[id];
      buttons[id] = button;
      group.append(button);
    }
    root.append(group);
  }
  parent.append(root);
  const outsidePad = CLUSTERS.flatMap((cluster) => cluster.buttons);

  // pointerId → what that finger holds, and whether it landed on the pad.
  const pointers = new Map<number, { readonly pad: boolean; ids: readonly ButtonId[] }>();
  let pressed = emptyButtons();
  let held = emptyButtons();
  let active = false;

  const inside = (node: HTMLElement, x: number, y: number): boolean => {
    const r = node.getBoundingClientRect();
    return r.width > 0 && x >= r.left && x < r.right && y >= r.top && y < r.bottom;
  };
  const hit = (x: number, y: number): ButtonId[] => {
    const id = outsidePad.find((one) => inside(buttons[one], x, y));
    return id === undefined ? [] : [id];
  };
  const steer = (x: number, y: number): ButtonId[] => {
    const r = pad.getBoundingClientRect();
    return padButtons(x - (r.left + r.width / 2), y - (r.top + r.height / 2), r.width / 2);
  };

  /** Recomputes which buttons are held and latches new presses. */
  const sync = (): void => {
    const next = emptyButtons();
    const fromPad = emptyButtons();
    const fromButtons = emptyButtons();
    for (const finger of pointers.values()) {
      for (const id of finger.ids) {
        next[id] = true;
        (finger.pad ? fromPad : fromButtons)[id] = true;
      }
    }
    for (const id of BUTTONS) if (next[id] && !held[id]) pressed[id] = true;
    for (const id of outsidePad) buttons[id].classList.toggle('is-down', fromButtons[id]);
    for (const id of PAD) arrows[id].classList.toggle('is-down', fromPad[id]);
    held = next;
  };

  const onDown = (event: Event): void => {
    const e = event as PointerEvent;
    const onPad = inside(zone, e.clientX, e.clientY);
    const ids = onPad ? steer(e.clientX, e.clientY) : hit(e.clientX, e.clientY);
    if (!onPad && ids.length === 0) return;
    e.preventDefault();
    try {
      root.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is not active (synthetic event): sliding still works through the events.
    }
    pointers.set(e.pointerId, { pad: onPad, ids });
    sync();
  };
  const onMove = (event: Event): void => {
    const e = event as PointerEvent;
    const finger = pointers.get(e.pointerId);
    if (finger === undefined) return;
    finger.ids = finger.pad ? steer(e.clientX, e.clientY) : hit(e.clientX, e.clientY);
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
    setLabels(labels) {
      for (const id of outsidePad) buttons[id].setAttribute('aria-label', labels[id]);
      for (const id of PAD) arrows[id].setAttribute('aria-label', labels[id]);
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
