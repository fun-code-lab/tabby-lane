// Gamepad (FR-2): D-pad or left stick, bottom face button = jump, left/right face = action,
// Select/Back = restart, Start = pause. Polled; edges come from comparing consecutive polls.
import type { ButtonId, DevicePoll, DeviceSource } from './buttons';
import { BUTTONS, emptyButtons } from './buttons';

/** A stick direction turns on at this deflection… */
export const STICK_ENGAGE = 0.4;
/** …and off again only below this one, so a stick resting near the edge does not flicker. */
export const STICK_RELEASE = 0.3;

/** The parts of a `Gamepad` this module reads (also what the tests build). */
export interface PadLike {
  readonly index: number;
  readonly mapping: string;
  readonly buttons: readonly { readonly pressed: boolean }[];
  readonly axes: readonly number[];
}

/** Dead zone with hysteresis for one stick direction (`value` already signed towards it). */
export function stickActive(value: number, wasActive: boolean): boolean {
  return wasActive ? value > STICK_RELEASE : value >= STICK_ENGAGE;
}

// Standard mapping (https://w3c.github.io/gamepad/#remapping).
const STANDARD_BUTTONS: Readonly<Record<number, ButtonId>> = {
  0: 'up', // bottom face button: jump
  1: 'action', // right face
  2: 'action', // left face
  8: 'restart', // Select / Back
  9: 'pause', // Start
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
};
// Pads without the standard mapping: the face buttons keep their positions, and Select/Start
// are the usual 6/7 or 8/9 (D-pad buttons 12–15 are used when the browser exposes them).
const FALLBACK_BUTTONS: Readonly<Record<number, ButtonId>> = {
  ...STANDARD_BUTTONS,
  6: 'restart',
  7: 'pause',
};

type Direction = 'left' | 'right' | 'up' | 'down';
const DIRECTIONS: readonly Direction[] = ['left', 'right', 'up', 'down'];

interface PadState {
  stick: Record<Direction, boolean>;
  held: Record<ButtonId, boolean>;
}

export function createGamepad(
  getPads: () => ArrayLike<PadLike | null> = () => navigator.getGamepads(),
): DeviceSource {
  const states = new Map<number, PadState>();

  const read = (pad: PadLike, state: PadState): Record<ButtonId, boolean> => {
    const held = emptyButtons();
    const map = pad.mapping === 'standard' ? STANDARD_BUTTONS : FALLBACK_BUTTONS;
    pad.buttons.forEach((button, i) => {
      const id = map[i];
      if (id !== undefined && button.pressed) held[id] = true;
    });
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    const signed: Record<Direction, number> = { left: -x, right: x, up: -y, down: y };
    for (const direction of DIRECTIONS) {
      state.stick[direction] = stickActive(signed[direction], state.stick[direction]);
      if (state.stick[direction]) held[direction] = true;
    }
    return held;
  };

  return {
    poll(): DevicePoll {
      const held = emptyButtons();
      const pressed = emptyButtons();
      const seen = new Set<number>();
      for (const pad of Array.from(getPads())) {
        if (!pad) continue;
        seen.add(pad.index);
        const state = states.get(pad.index) ?? {
          stick: { left: false, right: false, up: false, down: false },
          held: emptyButtons(),
        };
        states.set(pad.index, state);
        const now = read(pad, state);
        for (const id of BUTTONS) {
          if (now[id]) held[id] = true;
          if (now[id] && !state.held[id]) pressed[id] = true;
        }
        state.held = now;
      }
      for (const index of states.keys()) if (!seen.has(index)) states.delete(index);
      return { held, pressed };
    },
    releaseAll() {
      // A button still down is reported as held again at the next poll but not as a new press:
      // the pad state is the truth, there is nothing to forget.
    },
    dispose() {
      states.clear();
    },
  };
}
