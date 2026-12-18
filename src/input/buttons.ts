// What every input device reports: the seven buttons of FR-2 (five game inputs, pause, restart).

/** `up` is also jump (FR-2). */
export const BUTTONS = ['left', 'right', 'up', 'down', 'action', 'pause', 'restart'] as const;
export type ButtonId = (typeof BUTTONS)[number];

export type ButtonSet = Readonly<Record<ButtonId, boolean>>;

export type DeviceKind = 'keyboard' | 'gamepad' | 'touch';

/** A new set with every button false. */
export function emptyButtons(): Record<ButtonId, boolean> {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    action: false,
    pause: false,
    restart: false,
  };
}

/** What a device saw since its last `poll()`. */
export interface DevicePoll {
  /** Buttons held now. */
  readonly held: ButtonSet;
  /**
   * Buttons that went down since the last poll, even if released again before this one (a tap
   * shorter than a step is not lost). Each press is reported once.
   */
  readonly pressed: ButtonSet;
  /**
   * The device was used since the last poll even if no button was pressed (a finger on the
   * screen outside the buttons). Defaults to "some button was pressed".
   */
  readonly active?: boolean;
}

export interface DeviceSource {
  /** Reads the state and clears the latched presses. */
  poll(): DevicePoll;
  /** Forgets every held button (the window lost focus). */
  releaseAll(): void;
  dispose(): void;
}
