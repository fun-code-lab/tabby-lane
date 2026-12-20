// The difficulty ladder of Biscuit Making (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { kneadingBot } from '../../../../tests/support/bots/kneading';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { kneading } from '.';

describe('kneading', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(kneading, kneadingBot))).toEqual([]);
  });
});
