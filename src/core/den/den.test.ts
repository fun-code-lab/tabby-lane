import { describe, expect, it } from 'vitest';
import type { AttemptResult } from '../framework/minigame';
import { newSave, recordResult, type SaveV1 } from '../progress/progress';
import { walletBalance } from '../progress/wallet';
import { DEN_CATALOGUE, denItem } from './catalogue';
import { buy, canBuy, isShown, setShown, toggleShown } from './den';

const attempt = (cans: number): AttemptResult => ({
  cleared: true,
  cans,
  cansTotal: 5,
  mastery: false,
  steps: 500,
  score: 0,
});
const withCans = (n: number): SaveV1 => recordResult(newSave(), 'box-trip', 'normal', attempt(n));

describe('den', () => {
  it('has 8 items, each with a price and its own slot', () => {
    expect(DEN_CATALOGUE).toHaveLength(8);
    expect(new Set(DEN_CATALOGUE.map((i) => i.slot)).size).toBe(8);
    for (const i of DEN_CATALOGUE) expect(i.price).toBeGreaterThan(0);
  });

  it('buys only with enough cans; never twice; show and hide', () => {
    const bowl = denItem('bowl').price;
    const poor = withCans(bowl - 1);
    expect(canBuy(poor, 'bowl')).toBe(false);
    expect(buy(poor, 'bowl')).toEqual({ ok: false, reason: 'poor' });
    expect(buy(poor, 'sofa')).toEqual({ ok: false, reason: 'unknown' });

    const rich = withCans(bowl + 1);
    const r = buy(rich, 'bowl');
    if (!r.ok) throw new Error('should buy');
    expect(rich.den.owned).toEqual([]); // the old save is untouched
    expect(r.save.den.owned).toEqual(['bowl']);
    expect(r.save.cansSpent).toBe(bowl);
    expect(walletBalance(r.save)).toBe(1);
    expect(isShown(r.save, 'bowl')).toBe(true);
    expect(buy(r.save, 'bowl')).toEqual({ ok: false, reason: 'owned' });
    expect(r.save.cansSpent).toBe(bowl);

    const hidden = setShown(r.save, 'bowl', false);
    expect(isShown(hidden, 'bowl')).toBe(false);
    expect(hidden.den.owned).toEqual(['bowl']);
    expect(isShown(toggleShown(hidden, 'bowl'), 'bowl')).toBe(true);
    // Not owned: nothing changes.
    expect(setShown(r.save, 'lamp', false)).toBe(r.save);
    expect(toggleShown(r.save, 'nope')).toBe(r.save);
  });
});
