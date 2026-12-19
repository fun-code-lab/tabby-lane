import { describe, expect, it } from 'vitest';
import type { AttemptResult } from '../framework/minigame';
import { newSave, recordResult } from './progress';
import { cansEarned, walletBalance } from './wallet';

const attempt = (over: Partial<AttemptResult>): AttemptResult => ({
  cleared: true,
  cans: 3,
  cansTotal: 4,
  mastery: false,
  steps: 800,
  score: 0,
  ...over,
});

describe('wallet', () => {
  it('counts the best cans of cleared attempts per difficulty, never twice', () => {
    let s = newSave();
    s = recordResult(s, 'box-trip', 'normal', attempt({ cans: 2 }));
    s = recordResult(s, 'box-trip', 'normal', attempt({ cans: 2 }));
    expect(cansEarned(s)).toBe(2);
    s = recordResult(s, 'box-trip', 'normal', attempt({ cans: 4 }));
    s = recordResult(s, 'box-trip', 'normal', attempt({ cans: 1 }));
    expect(cansEarned(s)).toBe(4);
    // A failed attempt with many cans earns nothing.
    s = recordResult(s, 'box-trip', 'relaxed', attempt({ cleared: false, cans: 4 }));
    expect(cansEarned(s)).toBe(4);
    // Another difficulty counts on its own.
    s = recordResult(s, 'box-trip', 'relaxed', attempt({ cans: 3 }));
    expect(cansEarned(s)).toBe(7);
    expect(walletBalance({ ...s, cansSpent: 5 })).toBe(2);
    expect(walletBalance({ ...s, cansSpent: 50 })).toBe(0);
  });
});
