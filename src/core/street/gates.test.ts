import { describe, expect, it } from 'vitest';
import type { AttemptResult } from '../framework/minigame';
import { newSave, recordResult } from '../progress/progress';
import { clearedCount, gateProgress, isPlaceOpen, placeStatus } from './gates';
import { PLACES, PLACE_IDS } from './places';

const win: AttemptResult = {
  cleared: true,
  cans: 1,
  cansTotal: 3,
  mastery: false,
  steps: 500,
  score: 0,
};

describe('gates', () => {
  it('opens places by distinct cleared minigames at any difficulty', () => {
    let s = newSave();
    expect(isPlaceOpen(s, 'lobby-door')).toBe(true);
    expect(isPlaceOpen(s, 'kitchen-window')).toBe(false);
    expect(gateProgress(s, 'manhole')).toEqual({ have: 0, need: 2 });

    s = recordResult(s, 'box-trip', 'relaxed', win);
    s = recordResult(s, 'box-trip', 'challenge', win);
    s = recordResult(s, 'box-trip', 'normal', win);
    expect(clearedCount(s)).toBe(1);
    expect(isPlaceOpen(s, 'kitchen-window')).toBe(true);
    expect(isPlaceOpen(s, 'manhole')).toBe(false);
    expect(gateProgress(s, 'manhole')).toEqual({ have: 1, need: 2 });

    s = recordResult(s, 'kitchen', 'challenge', win);
    expect(clearedCount(s)).toBe(2);
    expect(isPlaceOpen(s, 'manhole')).toBe(true);

    // A failed attempt does not count.
    s = recordResult(s, 'kittens', 'normal', { ...win, cleared: false });
    expect(clearedCount(s)).toBe(2);
  });

  it('has the table of SPEC §7.4', () => {
    expect(PLACES.map((p) => p.id)).toEqual([...PLACE_IDS]);
    expect(PLACES.find((p) => p.id === 'vet-clinic-door')?.gate).toBe(10);
    expect(new Set(PLACES.map((p) => p.id)).size).toBe(PLACES.length);
  });

  it('says open, locked or coming soon', () => {
    const exists = (id: string): boolean => id === 'box-trip';
    const s = newSave();
    expect(placeStatus(s, 'lobby-door', exists)).toBe('open');
    // Not built yet beats the gate: "Coming soon".
    expect(placeStatus(s, 'kitchen-window', exists)).toBe('soon');
    expect(placeStatus(s, 'kitchen-window', () => true)).toBe('locked');
    const cleared = recordResult(s, 'box-trip', 'normal', win);
    expect(placeStatus(cleared, 'kitchen-window', () => true)).toBe('open');
    // The den has no minigame to wait for.
    expect(placeStatus(s, 'alley-box', exists)).toBe('open');
  });
});
