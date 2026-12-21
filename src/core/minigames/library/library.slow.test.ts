// The difficulty ladder of Quiet, Please (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { libraryBot } from '../../../../tests/support/bots/library';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { library } from '.';

describe('library', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(library, libraryBot))).toEqual([]);
  });
});
