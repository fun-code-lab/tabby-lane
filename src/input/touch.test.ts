// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { ButtonId } from './buttons';
import { BUTTONS } from './buttons';
import type { TouchControls } from './touch';
import { createTouch, padButtons } from './touch';

const LABELS: Record<ButtonId, string> = {
  left: 'Left',
  right: 'Right',
  up: 'Jump',
  down: 'Down',
  action: 'Action',
  pause: 'Pause',
  restart: 'Restart',
};

let touch: TouchControls | undefined;
afterEach(() => {
  touch?.dispose();
  touch = undefined;
});

/** The pad of the tests: 150px square, its zone 10px wider on each side. */
const PAD = { left: 10, top: 110, size: 150 };
const PAD_CENTRE = { x: PAD.left + PAD.size / 2, y: PAD.top + PAD.size / 2 };
const OTHERS: readonly ButtonId[] = ['up', 'action', 'pause', 'restart'];

function place(node: Element, left: number, top: number, width: number, height: number): void {
  const rect = { left, top, width, height, right: left + width, bottom: top + height };
  node.getBoundingClientRect = () => ({ ...rect, x: left, y: top, toJSON: () => rect });
}

/** jsdom has no layout: the other buttons in 50×50 boxes on a row, the pad below them. */
function setup(): TouchControls {
  const controls = createTouch(document.body, { labels: LABELS });
  OTHERS.forEach((id, i) => {
    place(controls.buttons[id], i * 50, 0, 50, 50);
  });
  const zone = controls.root.querySelector('.touch-move');
  const pad = controls.root.querySelector('.touch-pad');
  if (!zone || !pad) throw new Error('No pad');
  place(zone, PAD.left - 10, PAD.top - 10, PAD.size + 20, PAD.size + 20);
  place(pad, PAD.left, PAD.top, PAD.size, PAD.size);
  controls.setVisible(true);
  touch = controls;
  return controls;
}

/** The middle of a button, or of the pad's arrow for left, right and down. */
function centre(id: ButtonId | 'pad-up'): { x: number; y: number } {
  const { x, y } = PAD_CENTRE;
  if (id === 'left') return { x: x - 50, y };
  if (id === 'right') return { x: x + 50, y };
  if (id === 'down') return { x, y: y + 50 };
  if (id === 'pad-up') return { x, y: y - 50 };
  return { x: OTHERS.indexOf(id) * 50 + 25, y: 25 };
}

function send(
  controls: TouchControls,
  type: string,
  pointerId: number,
  at: { x: number; y: number },
): void {
  controls.root.dispatchEvent(
    new PointerEvent(type, {
      pointerId,
      clientX: at.x,
      clientY: at.y,
      bubbles: true,
      cancelable: true,
    }),
  );
}

const held = (controls: TouchControls): ButtonId[] => {
  const poll = controls.poll();
  return BUTTONS.filter((b) => poll.held[b]);
};

describe('touch controls', () => {
  it('sliding from left to right switches direction without lifting', () => {
    const controls = setup();
    send(controls, 'pointerdown', 1, centre('left'));
    const first = controls.poll();
    expect(BUTTONS.filter((b) => first.held[b])).toEqual(['left']);
    expect(BUTTONS.filter((b) => first.pressed[b])).toEqual(['left']);

    send(controls, 'pointermove', 1, centre('right'));
    const second = controls.poll();
    expect(BUTTONS.filter((b) => second.held[b])).toEqual(['right']);
    expect(BUTTONS.filter((b) => second.pressed[b])).toEqual(['right']);

    // A finger of the pad keeps steering far from it, and lets go only in the middle.
    send(controls, 'pointermove', 1, { x: 1000, y: PAD_CENTRE.y });
    expect(held(controls)).toEqual(['right']);
    send(controls, 'pointermove', 1, PAD_CENTRE);
    expect(held(controls)).toEqual([]);
    send(controls, 'pointermove', 1, centre('left'));
    expect(held(controls)).toEqual(['left']);

    send(controls, 'pointerup', 1, centre('left'));
    expect(held(controls)).toEqual([]);
  });

  it('jumps from the pad, forwards too, without letting go of the direction', () => {
    const controls = setup();
    send(controls, 'pointerdown', 1, centre('right'));
    controls.poll();
    send(controls, 'pointermove', 1, { x: PAD_CENTRE.x + 40, y: PAD_CENTRE.y - 40 });
    const poll = controls.poll();
    expect(BUTTONS.filter((b) => poll.held[b])).toEqual(['right', 'up']);
    expect(BUTTONS.filter((b) => poll.pressed[b])).toEqual(['up']);
    send(controls, 'pointermove', 1, centre('pad-up'));
    expect(held(controls)).toEqual(['up']);
    // The pad lights its own arrow, not the jump button of the other hand.
    const lit = [...controls.root.querySelectorAll<HTMLElement>('.is-down')];
    expect(lit.map((node) => node.dataset.pad)).toEqual(['up']);
  });

  it('takes a finger that lands in the corner beside the disc', () => {
    const controls = setup();
    send(controls, 'pointerdown', 1, { x: PAD.left - 5, y: PAD_CENTRE.y });
    expect(held(controls)).toEqual(['left']);
  });

  it('lets go of a button when the finger slides off it', () => {
    const controls = setup();
    send(controls, 'pointerdown', 1, centre('action'));
    send(controls, 'pointermove', 1, { x: 1000, y: 300 });
    expect(held(controls)).toEqual([]);
    send(controls, 'pointermove', 1, centre('action'));
    expect(held(controls)).toEqual(['action']);
  });

  it('holds several buttons at once with several fingers', () => {
    const controls = setup();
    send(controls, 'pointerdown', 1, centre('right'));
    send(controls, 'pointerdown', 2, centre('up'));
    expect(held(controls)).toEqual(['right', 'up']);
    send(controls, 'pointerup', 1, centre('right'));
    expect(held(controls)).toEqual(['up']);
    send(controls, 'pointercancel', 2, centre('up'));
    expect(held(controls)).toEqual([]);
  });

  it('keeps a button held while another finger is on it and does not press it again', () => {
    const controls = setup();
    send(controls, 'pointerdown', 1, centre('action'));
    expect(controls.poll().pressed.action).toBe(true);
    send(controls, 'pointerdown', 2, centre('action'));
    expect(controls.poll().pressed.action).toBe(false);
    send(controls, 'pointerup', 1, centre('action'));
    expect(held(controls)).toEqual(['action']);
  });

  it('does not lose a tap that ends before the next poll', () => {
    const controls = setup();
    send(controls, 'pointerdown', 1, centre('pause'));
    send(controls, 'pointerup', 1, centre('pause'));
    const poll = controls.poll();
    expect(poll.held.pause).toBe(false);
    expect(poll.pressed.pause).toBe(true);
  });

  it('ignores a finger that starts outside the buttons, and moves of unknown pointers', () => {
    const controls = setup();
    send(controls, 'pointerdown', 1, { x: 900, y: 400 });
    send(controls, 'pointermove', 1, centre('left'));
    send(controls, 'pointermove', 7, centre('left'));
    expect(held(controls)).toEqual([]);
  });

  it('builds real buttons with names, a visible state and a hidden root until shown', () => {
    const controls = createTouch(document.body, { labels: LABELS });
    touch = controls;
    expect(controls.root.hidden).toBe(true);
    for (const id of BUTTONS) {
      const button = controls.buttons[id];
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('aria-label')).toBe(LABELS[id]);
      expect(button.dataset.button).toBe(id);
    }
    // One per input, and the pad's up arrow, a second way to jump.
    expect(controls.root.querySelectorAll('button')).toHaveLength(BUTTONS.length + 1);
    const padUp = controls.root.querySelector('[data-pad="up"]');
    expect(padUp?.getAttribute('aria-label')).toBe(LABELS.up);
    controls.setLabels({ ...LABELS, up: 'Saltar' });
    expect(padUp?.getAttribute('aria-label')).toBe('Saltar');
    expect(controls.buttons.up.getAttribute('aria-label')).toBe('Saltar');
    expect(controls.root.innerHTML).not.toContain('<script');
  });

  it('marks pressed buttons and releases them when hidden or on blur', () => {
    const controls = setup();
    send(controls, 'pointerdown', 1, centre('left'));
    expect(controls.buttons.left.classList.contains('is-down')).toBe(true);
    controls.setVisible(false);
    expect(controls.root.hidden).toBe(true);
    expect(controls.buttons.left.classList.contains('is-down')).toBe(false);
    expect(held(controls)).toEqual([]);

    controls.setVisible(true);
    send(controls, 'pointerdown', 2, centre('down'));
    window.dispatchEvent(new Event('blur'));
    expect(held(controls)).toEqual([]);
  });
});

describe('the direction pad', () => {
  it('holds one direction near an axis and two between them', () => {
    expect(padButtons(-50, 0, 75)).toEqual(['left']);
    expect(padButtons(50, 10, 75)).toEqual(['right']);
    expect(padButtons(10, -50, 75)).toEqual(['up']);
    expect(padButtons(0, 50, 75)).toEqual(['down']);
    expect(padButtons(40, -40, 75)).toEqual(['right', 'up']);
    expect(padButtons(-40, -30, 75)).toEqual(['left', 'up']);
    expect(padButtons(-40, 40, 75)).toEqual(['left', 'down']);
  });

  it('holds nothing in the middle', () => {
    expect(padButtons(0, 0, 75)).toEqual([]);
    expect(padButtons(8, -8, 75)).toEqual([]);
    expect(padButtons(0, 0, 0)).toEqual([]);
  });
});

describe('touch activity', () => {
  it('reports a touch anywhere on the page as activity, a mouse click not', () => {
    const controls = setup();
    expect(controls.poll().active).toBe(false);
    const event = (pointerType: string): PointerEvent =>
      new PointerEvent('pointerdown', {
        pointerId: 9,
        pointerType,
        bubbles: true,
        clientX: 900,
        clientY: 300,
      });
    document.body.dispatchEvent(event('mouse'));
    expect(controls.poll().active).toBe(false);
    document.body.dispatchEvent(event('touch'));
    expect(controls.poll().active).toBe(true);
    expect(controls.poll().active).toBe(false);
  });
});
