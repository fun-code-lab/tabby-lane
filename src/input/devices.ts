// Merges every device into one `GameInput` per step, plus the presses menus use, and remembers
// which kind of device was used last (it decides whether the touch buttons show).
import type { GameInput } from '../core/game-input';
import type { ButtonId, ButtonSet, DeviceKind, DeviceSource } from './buttons';
import { BUTTONS, emptyButtons } from './buttons';

export type TouchSetting = 'auto' | 'always' | 'never';

/** Order of tie-breaking when two devices are pressed in the same sample: the last one wins. */
const KINDS: readonly DeviceKind[] = ['keyboard', 'gamepad', 'touch'];

/** Whether the touch buttons show: by setting, or (auto) when the last input came from touch. */
export function touchVisible(setting: TouchSetting, lastKind: DeviceKind): boolean {
  if (setting === 'always') return true;
  if (setting === 'never') return false;
  return lastKind === 'touch';
}

export interface InputFrame {
  /** For the simulation. A press shorter than a step still gives one `…Pressed` edge. */
  readonly input: GameInput;
  /** Buttons that went down since the last sample, in `BUTTONS` order (menu navigation, pause, restart). */
  readonly presses: readonly ButtonId[];
}

export interface Devices {
  /** Call once per simulation step, or once per frame in menus. */
  sample(): InputFrame;
  /** Device of the most recent press. */
  readonly lastKind: DeviceKind;
  releaseAll(): void;
  dispose(): void;
}

export function createDevices(
  sources: Partial<Record<DeviceKind, DeviceSource>>,
  initialKind: DeviceKind = 'keyboard',
): Devices {
  let lastKind = initialKind;
  let previous: ButtonSet = emptyButtons();

  return {
    sample(): InputFrame {
      const held = emptyButtons();
      const pressed = emptyButtons();
      for (const kind of KINDS) {
        const poll = sources[kind]?.poll();
        if (!poll) continue;
        let any = false;
        for (const id of BUTTONS) {
          if (poll.held[id] || poll.pressed[id]) held[id] = true;
          if (poll.pressed[id]) {
            pressed[id] = true;
            any = true;
          }
        }
        if (poll.active ?? any) lastKind = kind;
      }
      // An edge only if no other device was already holding the button.
      const presses = BUTTONS.filter((id) => pressed[id] && !previous[id]);
      previous = held;
      return {
        input: {
          left: held.left,
          right: held.right,
          up: held.up,
          down: held.down,
          action: held.action,
          jumpPressed: presses.includes('up'),
          actionPressed: presses.includes('action'),
        },
        presses,
      };
    },
    get lastKind() {
      return lastKind;
    },
    releaseAll() {
      for (const kind of KINDS) sources[kind]?.releaseAll();
      previous = emptyButtons();
    },
    dispose() {
      for (const kind of KINDS) sources[kind]?.dispose();
    },
  };
}
