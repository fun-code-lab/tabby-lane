import { describe, expect, it } from 'vitest';
import { byDifficulty } from '../../balance/difficulty';
import { PLUSH_SHOP_BALANCE } from '../../balance/plush-shop';
import { createAttempt, stepAttempt } from '../../framework/attempt';
import { NO_INPUT } from '../../game-input';
import { clerkSchedule } from './clerk';
import { plushShop } from './index';

describe('clerkSchedule', () => {
  it('gives the steps her events happen on, without playing the attempt', () => {
    for (const difficulty of ['relaxed', 'normal', 'challenge'] as const) {
      for (const seed of [1, 4, 9]) {
        const tuning = byDifficulty(PLUSH_SHOP_BALANCE, difficulty);
        const slots = clerkSchedule(seed, tuning, tuning.timeLimitSteps);
        const attempt = createAttempt(plushShop, difficulty, seed);
        const seen: Record<string, number[]> = { humStop: [], look: [], lookEnd: [] };
        while (attempt.status === 'running') {
          for (const event of stepAttempt(attempt, NO_INPUT)) {
            seen[event.type]?.push(attempt.state.steps);
          }
        }
        const finished = slots.filter((slot) => slot.lookEnd <= attempt.state.steps);
        expect(finished.length).toBeGreaterThan(0);
        expect(seen.humStop?.slice(0, finished.length)).toEqual(finished.map((s) => s.humStop));
        expect(seen.look?.slice(0, finished.length)).toEqual(finished.map((s) => s.lookStart));
        expect(seen.lookEnd).toEqual(finished.map((s) => s.lookEnd));
        // Each hum starts when the look before it ends, and every slot is in order.
        slots.forEach((slot, i) => {
          expect(slot.humStart).toBe(slots[i - 1]?.lookEnd ?? 0);
          expect(slot.humStop).toBeGreaterThan(slot.humStart);
          expect(slot.lookStart - slot.humStop).toBe(tuning.warningSteps);
          expect(slot.lookEnd - slot.lookStart).toBe(tuning.lookSteps);
        });
        expect(slots[slots.length - 1]?.humStart ?? 0).toBeLessThan(tuning.timeLimitSteps);
      }
    }
  });
});
