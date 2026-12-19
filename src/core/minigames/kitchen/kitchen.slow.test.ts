// The difficulty ladder of Kitchen Chaos (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { kitchenBot } from '../../../../tests/support/bots/kitchen';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { kitchen } from '.';

describe('kitchen', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(kitchen, kitchenBot))).toEqual([]);
  });
});
