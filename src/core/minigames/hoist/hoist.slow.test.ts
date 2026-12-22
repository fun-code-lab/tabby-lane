// The difficulty ladder of The Hoist (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { hoistBot } from '../../../../tests/support/bots/hoist';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { hoist } from '.';

describe('hoist', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(hoist, hoistBot))).toEqual([]);
  });
});
