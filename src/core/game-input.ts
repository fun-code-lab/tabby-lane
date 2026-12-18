// The per-step game input of SPEC §6.3: one per step, already merged from every device.

export interface GameInput {
  readonly left: boolean;
  readonly right: boolean;
  /** Up, which is also jump (FR-2). Held. */
  readonly up: boolean;
  readonly down: boolean;
  readonly action: boolean;
  /** Edges: jump or action went down in this step. */
  readonly jumpPressed: boolean;
  readonly actionPressed: boolean;
}

/** No button held or pressed. */
export const NO_INPUT: GameInput = Object.freeze({
  left: false,
  right: false,
  up: false,
  down: false,
  action: false,
  jumpPressed: false,
  actionPressed: false,
});
