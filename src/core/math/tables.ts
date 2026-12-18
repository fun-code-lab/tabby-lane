// Constant curve tables instead of trigonometric or exponential functions (NFR-1).
// The values below were generated offline (17 samples at i/16) and are checked in as numbers.

export type Table = readonly number[];

/** Smoothstep 3t² − 2t³. */
export const EASE_IN_OUT: Table = [
  0, 0.01123, 0.042969, 0.092285, 0.15625, 0.231934, 0.316406, 0.406738, 0.5, 0.593262, 0.683594,
  0.768066, 0.84375, 0.907715, 0.957031, 0.98877, 1,
];

/** 1 − (1 − t)². */
export const EASE_OUT: Table = [
  0, 0.121094, 0.234375, 0.339844, 0.4375, 0.527344, 0.609375, 0.683594, 0.75, 0.808594, 0.859375,
  0.902344, 0.9375, 0.964844, 0.984375, 0.996094, 1,
];

/** Linear interpolation over an evenly spaced table; `t` is clamped to [0, 1]. */
export function sampleTable(table: Table, t: number): number {
  const last = table.length - 1;
  if (last < 0) throw new Error('empty table');
  if (last === 0) return table[0] ?? 0;
  const pos = (t < 0 ? 0 : t > 1 ? 1 : t) * last;
  const i = Math.min(Math.floor(pos), last - 1);
  const lo = table[i] ?? 0;
  const hi = table[i + 1] ?? 0;
  return lo + (hi - lo) * (pos - i);
}
