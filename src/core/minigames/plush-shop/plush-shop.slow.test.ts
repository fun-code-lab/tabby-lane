// The difficulty ladder of Strike a Pose (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { plushShopBot } from '../../../../tests/support/bots/plush-shop';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { plushShop } from '.';

describe('plush-shop', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(plushShop, plushShopBot))).toEqual([]);
  });
});
