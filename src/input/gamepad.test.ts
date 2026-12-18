import { describe, expect, it } from 'vitest';
import { BUTTONS } from './buttons';
import type { PadLike } from './gamepad';
import { createGamepad, STICK_ENGAGE, STICK_RELEASE, stickActive } from './gamepad';

function pad(init: Partial<PadLike> & { pressed?: number[] } = {}): PadLike {
  const buttons = Array.from({ length: 17 }, (_, i) => ({
    pressed: init.pressed?.includes(i) ?? false,
  }));
  return {
    index: init.index ?? 0,
    mapping: init.mapping ?? 'standard',
    buttons,
    axes: init.axes ?? [0, 0, 0, 0],
  };
}

function scripted(polls: readonly (PadLike | null)[]) {
  let i = 0;
  const source = createGamepad(() => [polls[Math.min(i, polls.length - 1)] ?? null]);
  return {
    next() {
      const result = source.poll();
      i++;
      return {
        held: BUTTONS.filter((b) => result.held[b]),
        pressed: BUTTONS.filter((b) => result.pressed[b]),
      };
    },
  };
}

describe('gamepad', () => {
  it('applies the dead zone with hysteresis', () => {
    expect(STICK_ENGAGE).toBe(0.4);
    expect(STICK_RELEASE).toBeLessThan(STICK_ENGAGE);
    // The stick moves right, past the dead zone, back into the band, out of it and again.
    const xs = [0.2, 0.39, 0.41, 0.35, 0.31, 0.29, 0.35, 0.4];
    const run = scripted(xs.map((x) => pad({ axes: [x, 0] })));
    const held = xs.map(() => run.next().held.includes('right'));
    expect(held).toEqual([false, false, true, true, true, false, false, true]);
    // Pure function: the same band gives different answers depending on the state.
    expect(stickActive(0.35, true)).toBe(true);
    expect(stickActive(0.35, false)).toBe(false);
  });

  it('reads the four stick directions and ignores drift', () => {
    const cases: [number[], string[]][] = [
      [[-0.9, 0], ['left']],
      [[0, 0.9], ['down']],
      [[0, -0.9], ['up']],
      [
        [0.8, -0.8],
        ['right', 'up'],
      ],
      [[0.1, -0.05], []],
    ];
    for (const [axes, expected] of cases) {
      const held = scripted([pad({ axes })]).next().held;
      expect(held.slice().sort(), JSON.stringify(axes)).toEqual(expected.slice().sort());
    }
  });

  it('maps the standard buttons and reports each press once', () => {
    const cases: [number, string][] = [
      [0, 'up'],
      [1, 'action'],
      [2, 'action'],
      [8, 'restart'],
      [9, 'pause'],
      [12, 'up'],
      [13, 'down'],
      [14, 'left'],
      [15, 'right'],
    ];
    for (const [index, button] of cases) {
      const run = scripted([
        pad({ pressed: [] }),
        pad({ pressed: [index] }),
        pad({ pressed: [index] }),
        pad(),
      ]);
      expect(run.next()).toEqual({ held: [], pressed: [] });
      expect(run.next(), `button ${String(index)}`).toEqual({ held: [button], pressed: [button] });
      expect(run.next()).toEqual({ held: [button], pressed: [] });
      expect(run.next()).toEqual({ held: [], pressed: [] });
    }
    // The top face button and the shoulders do nothing.
    expect(scripted([pad({ pressed: [3, 4, 5] })]).next().held).toEqual([]);
  });

  it('falls back to Start and Select on 7 and 6 when the mapping is not standard', () => {
    const run = scripted([pad({ mapping: '', pressed: [7, 6, 0] })]);
    expect(run.next().held.slice().sort()).toEqual(['pause', 'restart', 'up']);
  });

  it('merges pads, forgets a disconnected one and survives a null slot', () => {
    let pads: (PadLike | null)[] = [pad({ pressed: [0] }), null, pad({ index: 2, pressed: [2] })];
    const source = createGamepad(() => pads);
    const first = source.poll();
    expect(BUTTONS.filter((b) => first.held[b])).toEqual(['up', 'action']);
    pads = [null, null, null];
    expect(BUTTONS.filter((b) => source.poll().held[b])).toEqual([]);
    // Reconnected with the button still down: a new press.
    pads = [pad({ pressed: [0] })];
    expect(source.poll().pressed.up).toBe(true);
  });
});
