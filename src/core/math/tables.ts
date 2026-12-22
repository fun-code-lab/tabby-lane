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

/** Samples per turn of `CIRCLE_COS`. */
export const CIRCLE_STEPS = 64;

/**
 * cos(2πk/64) for k = 0…63, generated offline (6 decimals). One turn of a unit circle: loops and
 * swaying are drawn from it instead of trigonometric functions (NFR-1). `circleSin` reads the same
 * table a quarter turn back.
 */
export const CIRCLE_COS: Table = [
  1, 0.995185, 0.980785, 0.95694, 0.92388, 0.881921, 0.83147, 0.77301, 0.707107, 0.634393, 0.55557,
  0.471397, 0.382683, 0.290285, 0.19509, 0.098017, 0, -0.098017, -0.19509, -0.290285, -0.382683,
  -0.471397, -0.55557, -0.634393, -0.707107, -0.77301, -0.83147, -0.881921, -0.92388, -0.95694,
  -0.980785, -0.995185, -1, -0.995185, -0.980785, -0.95694, -0.92388, -0.881921, -0.83147, -0.77301,
  -0.707107, -0.634393, -0.55557, -0.471397, -0.382683, -0.290285, -0.19509, -0.098017, 0, 0.098017,
  0.19509, 0.290285, 0.382683, 0.471397, 0.55557, 0.634393, 0.707107, 0.77301, 0.83147, 0.881921,
  0.92388, 0.95694, 0.980785, 0.995185,
];

const turn = (k: number): number => {
  const i = Math.floor(k) % CIRCLE_STEPS;
  return i < 0 ? i + CIRCLE_STEPS : i;
};

/** cos(2πk/64) for any whole `k` (wraps round the turn). */
export const circleCos = (k: number): number => CIRCLE_COS[turn(k)] ?? 0;

/** sin(2πk/64) for any whole `k`: sin θ = cos(θ − quarter turn). */
export const circleSin = (k: number): number => CIRCLE_COS[turn(k - CIRCLE_STEPS / 4)] ?? 0;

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
