// Seeded random generator (sfc32). The only source of randomness in core (NFR-1).
import { hashString } from './hash';

export interface Rng {
  /** Float in [0, 1). */
  readonly next: () => number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** One element of a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Independent stream derived from the original seed and `label`; does not consume this one. */
  fork(label: string): Rng;
}

function mix(seed: number, salt: number): number {
  return hashString(`${seed >>> 0}:${salt}`);
}

export function createRng(seed: number): Rng {
  const origin = seed >>> 0;
  let a = mix(origin, 1);
  let b = mix(origin, 2);
  let c = mix(origin, 3);
  let d = 1;
  const raw = (): number => {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    const t = (((a + b) >>> 0) + d) >>> 0;
    d = (d + 1) >>> 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) >>> 0;
    c = ((c << 21) | (c >>> 11)) >>> 0;
    c = (c + t) >>> 0;
    return t;
  };
  for (let i = 0; i < 12; i++) raw();

  const rng: Rng = {
    next: () => raw() / 4294967296,
    int(min, max) {
      return min + Math.floor(rng.next() * (max - min + 1));
    },
    pick(items) {
      if (items.length === 0) throw new Error('pick() on an empty array');
      return items[rng.int(0, items.length - 1)] as (typeof items)[number];
    },
    fork: (label) => createRng(hashString(label, origin ^ 0x5bd1e995)),
  };
  return rng;
}
