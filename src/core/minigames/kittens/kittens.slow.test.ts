// The difficulty ladder of Kitten Daycare (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { kittensBot } from '../../../../tests/support/bots/kittens';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { kittens } from '.';

describe('kittens', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(kittens, kittensBot))).toEqual([]);
  });
});
