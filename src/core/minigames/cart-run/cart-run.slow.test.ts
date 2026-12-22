// The difficulty ladder of Trolley Dash (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { cartRunBot } from '../../../../tests/support/bots/cart-run';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { cartRun } from '.';

describe('cart-run', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(cartRun, cartRunBot))).toEqual([]);
  });
});
