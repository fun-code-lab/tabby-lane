// Beat charts of Biscuit Making (FR-13) as data in simulation steps: bars of breathing, sighs
// (a pause), snores (a quick double beat) and tempo drifts, rolled from the attempt's seed. The
// music and the drawing follow these steps; they never move them (FR-13).
import type { BarKind, KneadingBalance } from '../../balance/kneading';
import { BAR_KINDS, BUBBLE_MARKS, HARD_BARS } from '../../balance/kneading';
import type { Rng } from '../../math/rng';
import { createRng } from '../../math/rng';

/** Beats of every bar, counted in slots of the bar's tempo. */
export const SLOTS_PER_BAR = 4;
/** A sigh's beats: the first two slots; the owner breathes out through the other two. */
const SIGH_BEATS = 2;
/** A snore's double beat follows the beat of this slot. */
const SNORE_SLOT = 2;

export interface Bar {
  readonly index: number;
  readonly kind: BarKind;
  /** Step of the bar's first slot. */
  readonly start: number;
  /** Step after its last slot (the next bar's start). */
  readonly end: number;
  /** Steps per beat at the start of the bar. */
  readonly interval: number;
  /** Steps per beat at its end (differs only in a drift). */
  readonly endInterval: number;
  /** The dream bubble (can index) this bar carries, or `null`. */
  readonly bubble: number | null;
  /** Indices into `Chart.beats` of this bar's beats. */
  readonly beats: readonly number[];
}

export interface Beat {
  readonly index: number;
  /** The step it lands on: a press then is right on time. */
  readonly step: number;
  readonly bar: number;
  /** The second beat of a snore's double. */
  readonly double: boolean;
}

export interface Chart {
  readonly bars: readonly Bar[];
  readonly beats: readonly Beat[];
  /** Step after the last bar. */
  readonly end: number;
}

/** Problems of a tuning that cannot make a fair chart (empty when it can). */
export function kneadingTuningProblems(t: KneadingBalance): string[] {
  const problems: string[] = [];
  const ints: [string, number][] = [
    ['timeLimitSteps', t.timeLimitSteps],
    ['leadInSteps', t.leadInSteps],
    ['chartSteps', t.chartSteps],
    ['interval min', t.interval[0]],
    ['interval max', t.interval[1]],
    ['driftMin', t.driftMin],
    ['perfectWindow', t.perfectWindow],
    ['goodWindow', t.goodWindow],
    ['minGap', t.minGap],
  ];
  for (const [name, v] of ints) {
    if (!Number.isInteger(v) || v < 0) problems.push(`${name} must be a whole number ≥ 0`);
  }
  const [lo, hi] = t.interval;
  if (lo > hi) problems.push('interval min is above its max');
  if (t.perfectWindow > t.goodWindow) problems.push('perfectWindow is wider than goodWindow');
  // Windows never overlap, so a press is judged against one beat at most.
  if (t.minGap <= 2 * t.goodWindow) problems.push('minGap must be wider than two good windows');
  // A snore's double sits between two slots, at least `minGap` from each.
  if (lo < 2 * t.minGap) problems.push('interval min must be at least two minimum gaps');
  if (t.driftMin < 1 || t.driftMin > hi - lo) problems.push('driftMin must fit the tempo range');
  if (t.chartSteps + t.goodWindow >= t.timeLimitSteps) {
    problems.push('the chart must end before the time limit');
  }
  // The last dream bubble's bar must always fit: it starts within a bar of its mark.
  const last = BUBBLE_MARKS[BUBBLE_MARKS.length - 1] ?? 0;
  const longest = SLOTS_PER_BAR * hi;
  if (bubbleMark(t, last) + 2 * longest > t.chartSteps) problems.push('the chart is too short');
  const weights = BAR_KINDS.map((k) => t.barWeights[k]);
  if (weights.some((w) => !(w >= 0)) || t.barWeights.breath <= 0) {
    problems.push('bar weights must be ≥ 0, breath > 0');
  }
  if (!(t.stirPerMiss > 0) || !(t.stirPerStray >= 0)) problems.push('stir must be positive');
  return problems;
}

export function checkKneadingTuning(t: KneadingBalance): void {
  const problems = kneadingTuningProblems(t);
  if (problems.length > 0) throw new Error(`kneading tuning: ${problems.join('; ')}`);
}

/** The step from which bubble bar `share` may start. */
function bubbleMark(t: KneadingBalance, share: number): number {
  return t.leadInSteps + Math.floor(share * (t.chartSteps - t.leadInSteps));
}

function pickKind(rng: Rng, weights: Readonly<Record<BarKind, number>>): BarKind {
  const total = BAR_KINDS.reduce((sum, k) => sum + weights[k], 0);
  let roll = rng.next() * total;
  for (const k of BAR_KINDS) {
    if (roll < weights[k]) return k;
    roll -= weights[k];
  }
  return 'breath';
}

/** A new tempo for a drift: in the range, at least `driftMin` away from `from`. */
function driftTarget(rng: Rng, t: KneadingBalance, from: number): number {
  const [lo, hi] = t.interval;
  const options: number[] = [];
  for (let v = lo; v <= hi; v++) if (Math.abs(v - from) >= t.driftMin) options.push(v);
  return options.length === 0 ? from : rng.pick(options);
}

/** Offsets of a bar's beats from its start, its length, and which beat is a double. */
function layout(
  kind: BarKind,
  interval: number,
  endInterval: number,
  minGap: number,
): { offsets: number[]; doubles: boolean[]; length: number } {
  const offsets: number[] = [];
  const doubles: boolean[] = [];
  if (kind === 'drift') {
    // Each beat's interval moves a quarter of the way to the new tempo.
    let at = 0;
    for (let k = 0; k < SLOTS_PER_BAR; k++) {
      offsets.push(at);
      doubles.push(false);
      at += Math.round(interval + ((endInterval - interval) * (k + 1)) / SLOTS_PER_BAR);
    }
    return { offsets, doubles, length: at };
  }
  for (let k = 0; k < SLOTS_PER_BAR; k++) {
    if (kind === 'sigh' && k >= SIGH_BEATS) break;
    offsets.push(k * interval);
    doubles.push(false);
    if (kind === 'snore' && k === SNORE_SLOT) {
      offsets.push(k * interval + Math.max(minGap, Math.round(interval / 2)));
      doubles.push(true);
    }
  }
  return { offsets, doubles, length: SLOTS_PER_BAR * interval };
}

/** The chart of an attempt: the same seed and tuning always give the same chart (FR-9). */
export function buildChart(seed: number, t: KneadingBalance): Chart {
  const rng = createRng(seed).fork('kneading:chart');
  const [lo, hi] = t.interval;
  let interval = rng.int(lo, hi);
  let at = t.leadInSteps;
  let bubble = 0;
  const bars: Bar[] = [];
  const beats: Beat[] = [];
  for (;;) {
    const index = bars.length;
    const markShare = BUBBLE_MARKS[bubble];
    const isBubble = markShare !== undefined && index > 0 && at >= bubbleMark(t, markShare);
    const kind: BarKind =
      index === 0 ? 'breath' : isBubble ? rng.pick(HARD_BARS) : pickKind(rng, t.barWeights);
    const endInterval = kind === 'drift' ? driftTarget(rng, t, interval) : interval;
    const { offsets, doubles, length } = layout(kind, interval, endInterval, t.minGap);
    if (at + length > t.chartSteps) break;
    const ids: number[] = [];
    offsets.forEach((offset, k) => {
      ids.push(beats.length);
      beats.push({
        index: beats.length,
        step: at + offset,
        bar: index,
        double: doubles[k] === true,
      });
    });
    bars.push({
      index,
      kind,
      start: at,
      end: at + length,
      interval,
      endInterval,
      bubble: isBubble ? bubble : null,
      beats: ids,
    });
    if (isBubble) bubble++;
    at += length;
    interval = endInterval;
  }
  return { bars, beats, end: at };
}
