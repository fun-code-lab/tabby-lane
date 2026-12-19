import { describe, expect, it } from 'vitest';
import type { AttemptResult } from '../framework/minigame';
import { bestOf, clearedMinigames, newSave, recordResult } from './progress';

const attempt = (over: Partial<AttemptResult>): AttemptResult => ({
  cleared: true,
  cans: 4,
  cansTotal: 4,
  mastery: false,
  steps: 800,
  score: 0,
  ...over,
});

describe('progress', () => {
  it('keeps the best stars, steps and cans and counts every attempt', () => {
    const s0 = newSave();
    const s1 = recordResult(s0, 'box-trip', 'normal', attempt({ steps: 900 }));
    expect(s0).toEqual(newSave());
    expect(bestOf(s1, 'box-trip', 'normal')).toEqual({
      cleared: true,
      stars: 2,
      bestSteps: 900,
      bestCans: 4,
      attempts: 1,
    });
    const s2 = recordResult(
      s1,
      'box-trip',
      'normal',
      attempt({ cleared: false, steps: 100, cans: 0 }),
    );
    expect(bestOf(s2, 'box-trip', 'normal')).toMatchObject({
      cleared: true,
      stars: 2,
      bestSteps: 900,
      attempts: 2,
    });
    const s3 = recordResult(s2, 'box-trip', 'normal', attempt({ steps: 700, mastery: true }));
    expect(bestOf(s3, 'box-trip', 'normal')).toMatchObject({ stars: 3, bestSteps: 700 });
    expect(bestOf(s3, 'box-trip', 'relaxed')).toBeUndefined();
  });

  it('a failed first attempt is stored but not cleared', () => {
    const s = recordResult(newSave(), 'box-trip', 'relaxed', attempt({ cleared: false }));
    expect(bestOf(s, 'box-trip', 'relaxed')).toMatchObject({
      cleared: false,
      stars: 0,
      bestSteps: null,
      bestCans: 0,
    });
    expect(clearedMinigames(s)).toEqual([]);
  });
});
