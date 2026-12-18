import { describe, expect, it } from 'vitest';
import type { ArtRegistry } from '../art/format';
import {
  countAnimations,
  frameAt,
  frozenFrame,
  listTiles,
  matchesOnly,
  parseQuery,
} from './art-model';
import { testRegistry } from './test-registry';

const registry: ArtRegistry = { ...testRegistry, tilemaps: [], rigs: [] };

describe('art preview model', () => {
  it('parses only and frame from the query', () => {
    expect(parseQuery('?only=cat&frame=2')).toEqual({ only: 'cat', frame: 2 });
    expect(parseQuery('?frame=x')).toEqual({});
    expect(parseQuery('')).toEqual({});
    expect(parseQuery('?scene=lobby&only=cat')).toEqual({ scene: 'lobby', only: 'cat' });
  });

  it('lists one tile per animation with a stable key', () => {
    const tiles = listTiles(registry);
    expect(tiles.map((t) => t.key)).toEqual(['testpat/swatch', 'tileset/testtiles']);
    expect(countAnimations(registry)).toBe(1);
  });

  it('filters by asset id or key prefix', () => {
    const [swatch, tiles] = listTiles(registry);
    if (!swatch || !tiles) throw new Error('missing tiles');
    expect(matchesOnly(undefined, swatch)).toBe(true);
    expect(matchesOnly('testpat', swatch)).toBe(true);
    expect(matchesOnly('testpat', tiles)).toBe(false);
    expect(matchesOnly('testpat/swatch', swatch)).toBe(true);
    expect(matchesOnly('test', swatch)).toBe(false);
  });

  it('picks frames by time and freezes them', () => {
    expect(frameAt(2, 2, true, 0)).toBe(0);
    expect(frameAt(2, 2, true, 500)).toBe(1);
    expect(frameAt(2, 2, true, 1000)).toBe(0);
    expect(frameAt(2, 2, false, 5000)).toBe(1);
    expect(frozenFrame(2, 3)).toBe(1);
    expect(frozenFrame(0, 3)).toBe(0);
  });
});
