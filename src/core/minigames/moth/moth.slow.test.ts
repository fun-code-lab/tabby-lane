// The difficulty ladder of Moth and Lamp (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { mothBot } from '../../../../tests/support/bots/moth';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { moth } from '.';

describe('moth', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(moth, mothBot))).toEqual([]);
  });
});
