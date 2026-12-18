// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { ButtonId } from './buttons';
import { BUTTONS } from './buttons';
import type { TouchControls } from './touch';
import { createTouch } from './touch';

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

/** jsdom has no layout: give each button a 50×50 box on a row. */
function setup(): TouchControls {
  const controls = createTouch(document.body, { labels: LABELS });
  BUTTONS.forEach((id, i) => {
    const rect = { left: i * 50, right: i * 50 + 50, top: 0, bottom: 50, width: 50, height: 50 };
    controls.buttons[id].getBoundingClientRect = () => ({
      ...rect,
      x: rect.left,
      y: 0,
      toJSON: () => rect,
    });
  });
  controls.setVisible(true);
  touch = controls;
  return controls;
}

const centre = (id: ButtonId): { x: number; y: number } => ({
  x: BUTTONS.indexOf(id) * 50 + 25,
  y: 25,
});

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

    // Off every button: nothing held. Back on one: held again.
    send(controls, 'pointermove', 1, { x: 1000, y: 300 });
    expect(held(controls)).toEqual([]);
    send(controls, 'pointermove', 1, centre('left'));
    expect(held(controls)).toEqual(['left']);

    send(controls, 'pointerup', 1, centre('left'));
    expect(held(controls)).toEqual([]);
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
    send(controls, 'pointerdown', 1, { x: 900, y: 200 });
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
    expect(controls.root.querySelectorAll('button')).toHaveLength(BUTTONS.length);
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
