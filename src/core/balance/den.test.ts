import { describe, expect, it } from 'vitest';
import { registry } from '../framework/registry';
import { DEN_ITEM_IDS, DEN_PRICE_SHARE, DEN_PRICES, VET_ESCAPE_CANS } from './den';

describe('den prices', () => {
  it('prices add up to 60–80 % of the cans available on Normal', () => {
    let cans = registry.list.some((d) => d.id === 'vet-escape') ? 0 : VET_ESCAPE_CANS;
    for (const def of registry.list) cans += def.result(def.create(1, 'normal')).cansTotal;
    const total = DEN_ITEM_IDS.reduce((sum, id) => sum + DEN_PRICES[id], 0);
    expect(total / cans).toBeGreaterThanOrEqual(DEN_PRICE_SHARE.min);
    expect(total / cans).toBeLessThanOrEqual(DEN_PRICE_SHARE.max);
  });
});
