import { describe, expect, it } from 'vitest';
import type { ButtonId, DevicePoll, DeviceSource } from './buttons';
import { emptyButtons } from './buttons';
import { createDevices, touchVisible } from './devices';

const noop = (): void => undefined;

/** A device that reports what the test tells it, like a real one latching presses. */
function fake() {
  let held = emptyButtons();
  let pressed = emptyButtons();
  const source: DeviceSource & { down(b: ButtonId): void; up(b: ButtonId): void } = {
    down(b) {
      if (!held[b]) pressed[b] = true;
      held[b] = true;
    },
    up(b) {
      held[b] = false;
    },
    poll(): DevicePoll {
      const result = { held: { ...held }, pressed };
      pressed = emptyButtons();
      return result;
    },
    releaseAll() {
      held = emptyButtons();
    },
    dispose: noop,
  };
  return source;
}

describe('devices', () => {
  it('merges devices and remembers the last kind', () => {
    const keyboard = fake();
    const gamepad = fake();
    const touch = fake();
    const devices = createDevices({ keyboard, gamepad, touch });
    expect(devices.lastKind).toBe('keyboard');

    keyboard.down('right');
    gamepad.down('up');
    let frame = devices.sample();
    expect(frame.input).toMatchObject({ right: true, up: true, left: false, jumpPressed: true });
    expect(frame.presses).toEqual(['right', 'up']);
    expect(devices.lastKind).toBe('gamepad');

    // Nothing new: held stays, the edge is gone, the last kind stays.
    frame = devices.sample();
    expect(frame.input).toMatchObject({ right: true, up: true, jumpPressed: false });
    expect(frame.presses).toEqual([]);
    expect(devices.lastKind).toBe('gamepad');

    touch.down('action');
    frame = devices.sample();
    expect(frame.input).toMatchObject({ action: true, actionPressed: true });
    expect(devices.lastKind).toBe('touch');

    // Releasing on one device while another still holds the button keeps it held, and a
    // second device pressing the same button does not make a second edge.
    keyboard.down('up');
    expect(devices.sample().input).toMatchObject({ up: true, jumpPressed: false });
    gamepad.up('up');
    expect(devices.sample().input.up).toBe(true);
    keyboard.up('up');
    expect(devices.sample().input.up).toBe(false);
    expect(devices.lastKind).toBe('keyboard');
  });

  it('gives one edge for a tap shorter than a step', () => {
    const keyboard = fake();
    const devices = createDevices({ keyboard });
    keyboard.down('up');
    keyboard.up('up');
    const frame = devices.sample();
    expect(frame.input).toMatchObject({ up: true, jumpPressed: true });
    expect(devices.sample().input).toMatchObject({ up: false, jumpPressed: false });
  });

  it('counts a touch outside the buttons as using touch', () => {
    let active = true;
    const touch: DeviceSource = {
      poll: () => ({ held: emptyButtons(), pressed: emptyButtons(), active }),
      releaseAll: noop,
      dispose: noop,
    };
    const devices = createDevices({ touch });
    expect(devices.lastKind).toBe('keyboard');
    expect(devices.sample().presses).toEqual([]);
    expect(devices.lastKind).toBe('touch');
    active = false;
    const keyboard = fake();
    const both = createDevices({ touch, keyboard });
    keyboard.down('left');
    both.sample();
    expect(both.lastKind).toBe('keyboard');
  });

  it('reports pause and restart as presses, not as game input', () => {
    const keyboard = fake();
    const devices = createDevices({ keyboard });
    keyboard.down('pause');
    keyboard.down('restart');
    expect(devices.sample().presses).toEqual(['pause', 'restart']);
  });

  it('works with missing devices and releases them all', () => {
    const touch = fake();
    const devices = createDevices({ touch }, 'touch');
    expect(devices.lastKind).toBe('touch');
    touch.down('left');
    expect(devices.sample().input.left).toBe(true);
    devices.releaseAll();
    expect(devices.sample().input.left).toBe(false);
  });

  it('shows the touch buttons by setting or by the last device used', () => {
    expect(touchVisible('always', 'keyboard')).toBe(true);
    expect(touchVisible('never', 'touch')).toBe(false);
    expect(touchVisible('auto', 'touch')).toBe(true);
    expect(touchVisible('auto', 'keyboard')).toBe(false);
    expect(touchVisible('auto', 'gamepad')).toBe(false);
  });
});
