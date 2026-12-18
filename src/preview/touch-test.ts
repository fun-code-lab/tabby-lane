// Test page of the input devices (touch.html, dev and e2e builds only): the cat controller on a
// flat floor, driven by the real keyboard, gamepad and touch sources. P2.S11 moves the touch
// E2E test to the street, after which this page can go.
import './touch-test.css';
import '../ui/styles.css';
import { createCat, stepCat } from '../core/cat/controller';
import { createFixedStep } from '../core/math/fixed-step';
import { createSolids } from '../core/physics/solids';
import { createDevices, touchVisible } from '../input/devices';
import type { InputFrame } from '../input/devices';
import { createGamepad } from '../input/gamepad';
import { createKeyboard } from '../input/keyboard';
import { createTouch } from '../input/touch';
import { BASE_HEIGHT, BASE_WIDTH, computeFieldLayout } from '../render/scaling';

export interface TouchTestHook {
  ready: boolean;
  /** The cat's hitbox and state, in world pixels. */
  cat(): {
    x: number;
    y: number;
    w: number;
    h: number;
    vx: number;
    grounded: boolean;
    facing: number;
  };
  /** Steps run so far. */
  steps(): number;
  lastFrame(): InputFrame;
}

declare global {
  interface Window {
    __touchTest?: TouchTestHook;
  }
}

const FLOOR_Y = 240;
const solids = createSolids([
  { x: -16, y: FLOOR_Y, w: BASE_WIDTH + 32, h: 16, surface: 'tile' },
  { x: -16, y: 0, w: 16, h: FLOOR_Y, surface: 'tile' },
  { x: BASE_WIDTH, y: 0, w: 16, h: FLOOR_Y, surface: 'tile' },
]);
const cat = createCat(BASE_WIDTH / 2, FLOOR_Y, solids);

const app = document.getElementById('app');
const ui = document.getElementById('ui');
if (!app || !ui) throw new Error('Missing #app or #ui');

const field = document.createElement('div');
field.id = 'field';
const floor = document.createElement('div');
floor.className = 'floor';
const catBox = document.createElement('div');
catBox.className = 'cat';
field.append(floor, catBox);
app.append(field);

const rect = (el: HTMLElement, x: number, y: number, w: number, h: number, scale: number): void => {
  el.style.left = `${String(x * scale)}px`;
  el.style.top = `${String(y * scale)}px`;
  el.style.width = `${String(w * scale)}px`;
  el.style.height = `${String(h * scale)}px`;
};

function layout(): number {
  const root = document.documentElement;
  const fit = computeFieldLayout(root.clientWidth, root.clientHeight);
  field.style.left = `${String(fit.offsetX)}px`;
  field.style.top = `${String(fit.offsetY)}px`;
  field.style.width = `${String(fit.width)}px`;
  field.style.height = `${String(fit.height)}px`;
  rect(floor, 0, FLOOR_Y, BASE_WIDTH, BASE_HEIGHT - FLOOR_Y, fit.scale);
  return fit.scale;
}
let scale = layout();
window.addEventListener('resize', () => {
  scale = layout();
});

const touch = createTouch(ui, {
  labels: {
    left: 'Left',
    right: 'Right',
    up: 'Jump',
    down: 'Down',
    action: 'Action',
    pause: 'Pause',
    restart: 'Restart',
  },
});
const devices = createDevices({
  keyboard: createKeyboard(window),
  gamepad: createGamepad(),
  touch,
});
// `?touch=auto|always|never` (default always, so the buttons are there before the first touch).
const setting = new URLSearchParams(location.search).get('touch');
const touchSetting = setting === 'auto' || setting === 'never' ? setting : 'always';

let steps = 0;
let lastFrame: InputFrame = devices.sample();
const clock = createFixedStep();
let last = performance.now();

function frame(now: number): void {
  clock.advance((now - last) / 1000, () => {
    lastFrame = devices.sample();
    stepCat(cat, lastFrame.input, solids);
    steps++;
  });
  last = now;
  touch.setVisible(touchVisible(touchSetting, devices.lastKind));
  const { x, y, w, h } = cat.body;
  rect(catBox, x, y, w, h, scale);
  catBox.classList.toggle('crouched', cat.crouched);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__touchTest = {
  ready: true,
  cat: () => ({
    x: cat.body.x,
    y: cat.body.y,
    w: cat.body.w,
    h: cat.body.h,
    vx: cat.body.vx,
    grounded: cat.body.grounded,
    facing: cat.facing,
  }),
  steps: () => steps,
  lastFrame: () => lastFrame,
};
