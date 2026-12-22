// The difficulty ladder of Cushion Tower (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { cushionStackBot } from '../../../../tests/support/bots/cushion-stack';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { cushionStack } from '.';

describe('cushion-stack', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(cushionStack, cushionStackBot))).toEqual([]);
  });
});
