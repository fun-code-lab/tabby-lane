// The difficulty ladder of Bottle-Cap Golf (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { capGolfBot } from '../../../../tests/support/bots/cap-golf';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { capGolf } from '.';

describe('cap-golf', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(capGolf, capGolfBot))).toEqual([]);
  });
});
