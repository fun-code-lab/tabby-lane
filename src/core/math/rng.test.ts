import { describe, expect, it } from 'vitest';
import { createRng } from './rng';

const take = (n: number, f: () => number): number[] => Array.from({ length: n }, f);

describe('rng', () => {
  it('same seed same sequence; forks are independent', () => {
    expect(take(20, createRng(7).next)).toEqual(take(20, createRng(7).next));
    expect(take(5, createRng(7).next)).not.toEqual(take(5, createRng(8).next));

    const a = createRng(42);
    const b = createRng(42);
    a.next();
    a.next();
    // Forking does not depend on how much the parent was used, nor consume it.
    expect(take(10, a.fork('x').next)).toEqual(take(10, b.fork('x').next));
    expect(take(5, a.fork('x').next)).not.toEqual(take(5, a.fork('y').next));
    const c = createRng(42);
    const d = createRng(42);
    c.fork('z').next();
    expect(c.next()).toBe(d.next());
  });

  it('stays in range and covers the interval', () => {
    const r = createRng(1);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      const n = r.int(3, 6);
      expect(Number.isInteger(n)).toBe(true);
      seen.add(n);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
    expect(['a', 'b']).toContain(r.pick(['a', 'b']));
    expect(() => r.pick([])).toThrow();
  });
});
