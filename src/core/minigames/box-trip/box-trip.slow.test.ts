// The difficulty ladder of The Travelling Box (SPEC §8, FR-7): 40 seeds per level.
import { describe, expect, it } from 'vitest';
import { boxTripBot } from '../../../../tests/support/bots/box-trip';
import { ladderProblems, ladderRates } from '../../../../tests/support/ladder';
import { boxTrip } from '.';

describe('box-trip', () => {
  it('difficulty ladder', () => {
    expect(ladderProblems(ladderRates(boxTrip, boxTripBot))).toEqual([]);
  });
});
