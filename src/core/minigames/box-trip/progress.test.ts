import { describe, expect, it } from 'vitest';
import { boxTrip } from './index';
import { boxTripProgress } from './step';
import { LIFT_ENTRY_X, START_X } from './world';

describe('box-trip progress (the HUD goal bar)', () => {
  it('goes from the door to the lift and is 1 once cleared', () => {
    const state = boxTrip.create(1, 'normal');
    expect(boxTripProgress(state)).toBeCloseTo(0, 1);
    expect(boxTrip.progress?.(state)).toBe(boxTripProgress(state));

    const half = (START_X + LIFT_ENTRY_X) / 2;
    state.cat.body.x = half - state.cat.body.w / 2;
    expect(boxTripProgress(state)).toBeCloseTo(0.5, 1);

    state.cat.body.x = 5000;
    expect(boxTripProgress(state)).toBe(1);
    state.cat.body.x = -50;
    expect(boxTripProgress(state)).toBe(0);

    state.phase = 'cleared';
    expect(boxTripProgress(state)).toBe(1);
  });
});
