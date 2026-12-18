import { describe, expect, it } from 'vitest';
import { hashData, hashString } from './hash';

describe('hash', () => {
  it('equal data gives equal hashes regardless of key order', () => {
    const a = { x: 1, y: [1, 2, { b: 1, a: 2 }], z: 'hi' };
    const b = { z: 'hi', y: [1, 2, { a: 2, b: 1 }], x: 1 };
    expect(hashData(a)).toBe(hashData(b));
    expect(hashData(a)).toMatch(/^[0-9a-f]{16}$/);
    expect(hashData({ x: 1 })).not.toBe(hashData({ x: 2 }));
    expect(hashData([1, 2])).not.toBe(hashData([2, 1]));
  });

  it('rounds numbers to 1e-6 and normalises odd values', () => {
    expect(hashData({ v: 0.1 + 0.2 })).toBe(hashData({ v: 0.3 }));
    expect(hashData({ v: 0.3 })).not.toBe(hashData({ v: 0.3001 }));
    expect(hashData(-0)).toBe(hashData(0));
    expect(hashData({ a: undefined, b: 1 })).toBe(hashData({ b: 1 }));
    expect(hashData(NaN)).not.toBe(hashData(null));
    expect(hashData(true)).not.toBe(hashData(false));
    expect(hashData(() => 1)).toBe(hashData(null));
    expect(hashString('a')).not.toBe(hashString('b'));
  });
});
