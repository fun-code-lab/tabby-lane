// The difficulty ladder of Vet Escape (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { vetEscapeBot } from '../../../../tests/support/bots/vet-escape';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { vetEscape } from '.';

describe('vet-escape', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(vetEscape, vetEscapeBot))).toEqual([]);
  });
});
