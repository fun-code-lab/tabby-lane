// Turns an input script (`tests/support/script.ts`) into one `GameInput` per step, with edges.
import type { GameInput } from '../../src/core/game-input';
import type { Script, StepInput } from './script';

/** Button names a script may use. `jump` and `up` are the same game input (FR-2). */
const BUTTONS = new Set(['left', 'right', 'up', 'jump', 'down', 'action']);

/**
 * One `GameInput` per step. `jumpPressed`/`actionPressed` are true on the first step of each
 * hold, so two taps need a released step between them (`tap` leaves one by default).
 */
export function gameInputs(steps: Script | readonly StepInput[]): GameInput[] {
  const list = 'build' in steps ? steps.build() : steps;
  let prevUp = false;
  let prevAction = false;
  return list.map((held) => {
    for (const b of held) if (!BUTTONS.has(b)) throw new Error(`unknown button "${b}"`);
    const up = held.has('up') || held.has('jump');
    const action = held.has('action');
    const input: GameInput = {
      left: held.has('left'),
      right: held.has('right'),
      up,
      down: held.has('down'),
      action,
      jumpPressed: up && !prevUp,
      actionPressed: action && !prevAction,
    };
    prevUp = up;
    prevAction = action;
    return input;
  });
}
