// The difficulty ladder of Rising Water (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { risingWaterBot } from '../../../../tests/support/bots/rising-water';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { risingWater } from '.';

describe('rising-water', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(risingWater, risingWaterBot))).toEqual([]);
  });
});
