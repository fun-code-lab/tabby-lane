// The rules of Biscuit Making (FR-13), one step at a time. The owner breathes along the chart;
// left and right are the cat's paws and must alternate on each beat. A press within the window of
// a beat is a hit (perfect or good) and adds purr; a miss, a wrong paw or a press with no beat
// near fills the stir meter. A full meter wakes the owner (fail). At the end of the chart the
// attempt is cleared with at least 70 % of beats hit, else failed.
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { BarKind, KneadingBalance } from '../../balance/kneading';
import {
  BUBBLE_MARKS,
  CLEAR_HIT_PERCENT,
  KNEADING_BALANCE,
  MASTERY_HIT_PERCENT,
  PURR_GOOD,
  PURR_PERFECT,
  STIR_WARN,
} from '../../balance/kneading';
import type { CanCollectedEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { hashData } from '../../math/hash';
import type { Chart } from './chart';
import { buildChart, checkKneadingTuning } from './chart';

export type Paw = 'left' | 'right';
/** Both paws in the same step: never a hit (the paws must alternate). */
export type Press = Paw | 'both';
export type Judgement = 'perfect' | 'good' | 'miss' | 'wrong';
export type Phase = 'play' | 'cleared' | 'failed';

export interface KneadingState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  /** Built from the seed and difficulty at creation; never changes (left out of the hash). */
  readonly chart: Chart;
  steps: number;
  phase: Phase;
  /** One per beat of the chart: `null` until judged. */
  judged: (Judgement | null)[];
  /** The paw of the last hit; the next hit must use the other one (`null`: either). */
  lastPaw: Paw | null;
  /** Paws held in the previous step (presses are the steps a paw goes down). */
  heldLeft: boolean;
  heldRight: boolean;
  /** The stir meter, 0 to 1. Full wakes the owner. */
  stir: number;
  purr: number;
  hits: number;
  perfects: number;
  /** One flag per dream bubble (can). */
  cans: boolean[];
  /** The bubble bars lost to a beat that was not hit. */
  bubblesLost: boolean[];
}

export type KneadingEvent =
  | CanCollectedEvent
  | { readonly type: 'barStart'; readonly bar: number; readonly kind: BarKind }
  /** The chart reaches a beat: the owner's chest is at its top. */
  | { readonly type: 'beat'; readonly beat: number; readonly double: boolean }
  | {
      readonly type: 'pawHit';
      readonly beat: number;
      readonly paw: Paw;
      readonly judgement: 'perfect' | 'good';
      /** Steps from the beat: negative is early. */
      readonly offset: number;
      readonly purr: number;
    }
  | {
      readonly type: 'pawWrong';
      readonly beat: number;
      readonly paw: Press;
      readonly stir: number;
    }
  | { readonly type: 'pawStray'; readonly paw: Press; readonly stir: number }
  | { readonly type: 'beatMissed'; readonly beat: number; readonly stir: number }
  /** The stir meter passed `STIR_WARN`: the owner shifts in their sleep. */
  | { readonly type: 'ownerStirs'; readonly stir: number }
  /** The stir meter is full: the owner wakes up (fail). */
  | { readonly type: 'ownerWoke' }
  | { readonly type: 'bubbleLost'; readonly index: number }
  | {
      readonly type: 'chartEnded';
      readonly hits: number;
      readonly beats: number;
      readonly cleared: boolean;
    };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const KNEADING_EVENT_TYPES: readonly KneadingEvent['type'][] = [
  'barStart',
  'beat',
  'pawHit',
  'pawWrong',
  'pawStray',
  'beatMissed',
  'ownerStirs',
  'ownerWoke',
  'bubbleLost',
  'canCollected',
  'chartEnded',
];

/** Stir is compared with a little slack, so that sums of fractions fill the meter. */
const EPSILON = 1e-9;

export const tuningOf = (s: KneadingState): KneadingBalance =>
  byDifficulty(KNEADING_BALANCE, s.difficulty);

export function createKneading(seed: number, difficulty: Difficulty): KneadingState {
  const tuning = byDifficulty(KNEADING_BALANCE, difficulty);
  checkKneadingTuning(tuning);
  const chart = buildChart(seed, tuning);
  return {
    seed,
    difficulty,
    chart,
    steps: 0,
    phase: 'play',
    judged: chart.beats.map(() => null),
    lastPaw: null,
    heldLeft: false,
    heldRight: false,
    stir: 0,
    purr: 0,
    hits: 0,
    perfects: 0,
    cans: BUBBLE_MARKS.map(() => false),
    bubblesLost: BUBBLE_MARKS.map(() => false),
  };
}

/** The unjudged beat whose good window holds step `t`, or `undefined` (windows never overlap). */
export function beatInWindow(s: KneadingState, t: number): number | undefined {
  const window = tuningOf(s).goodWindow;
  for (const beat of s.chart.beats) {
    if (beat.step - window > t) return undefined;
    if (s.judged[beat.index] === null && Math.abs(t - beat.step) <= window) return beat.index;
  }
  return undefined;
}

/** The paw expected on the next hit: the other one from the last hit (left to start). */
export const expectedPaw = (s: KneadingState): Paw => (s.lastPaw === 'left' ? 'right' : 'left');

/** Beats judged so far. */
export const judgedCount = (s: KneadingState): number => s.judged.filter((j) => j !== null).length;

function addStir(s: KneadingState, amount: number, events: KneadingEvent[]): void {
  const before = s.stir;
  s.stir = Math.min(1, s.stir + amount);
  if (before < STIR_WARN && s.stir >= STIR_WARN) events.push({ type: 'ownerStirs', stir: s.stir });
}

/** Judges beat `index` as not hit: its bubble, if any, is lost. */
function spoil(
  s: KneadingState,
  index: number,
  judgement: 'miss' | 'wrong',
  events: KneadingEvent[],
) {
  s.judged[index] = judgement;
  const beat = s.chart.beats[index];
  const bubble = beat === undefined ? null : (s.chart.bars[beat.bar]?.bubble ?? null);
  if (bubble !== null && !s.bubblesLost[bubble]) {
    s.bubblesLost[bubble] = true;
    events.push({ type: 'bubbleLost', index: bubble });
  }
}

/** A hit on beat `index`: if it completes a bubble bar with every beat hit, the bubble is caught. */
function hit(s: KneadingState, index: number, paw: Paw, offset: number, events: KneadingEvent[]) {
  const tuning = tuningOf(s);
  const judgement = Math.abs(offset) <= tuning.perfectWindow ? 'perfect' : 'good';
  s.judged[index] = judgement;
  s.lastPaw = paw;
  s.hits++;
  if (judgement === 'perfect') s.perfects++;
  const purr = judgement === 'perfect' ? PURR_PERFECT : PURR_GOOD;
  s.purr += purr;
  events.push({ type: 'pawHit', beat: index, paw, judgement, offset, purr });
  const bar = s.chart.bars[s.chart.beats[index]?.bar ?? -1];
  if (bar === undefined || bar.bubble === null || s.bubblesLost[bar.bubble]) return;
  const allHit = bar.beats.every((b) => s.judged[b] === 'perfect' || s.judged[b] === 'good');
  if (allHit && !s.cans[bar.bubble]) {
    s.cans[bar.bubble] = true;
    // A dream bubble has no place in the bedroom's world: the view draws it over the owner.
    events.push({ type: 'canCollected', index: bar.bubble, x: 0, y: 0 });
  }
}

/** Judges a press at step `t`. */
function press(s: KneadingState, paw: Press, t: number, events: KneadingEvent[]): void {
  const tuning = tuningOf(s);
  const index = beatInWindow(s, t);
  if (index === undefined) {
    addStir(s, tuning.stirPerStray, events);
    events.push({ type: 'pawStray', paw, stir: s.stir });
    return;
  }
  if (paw === 'both' || paw === s.lastPaw) {
    spoil(s, index, 'wrong', events);
    addStir(s, tuning.stirPerMiss, events);
    events.push({ type: 'pawWrong', beat: index, paw, stir: s.stir });
    return;
  }
  hit(s, index, paw, t - (s.chart.beats[index]?.step ?? t), events);
}

const pressOf = (left: boolean, right: boolean): Press | null =>
  left && right ? 'both' : left ? 'left' : right ? 'right' : null;

export function stepKneading(s: KneadingState, input: GameInput): KneadingEvent[] {
  const events: KneadingEvent[] = [];
  if (s.phase !== 'play') return events;
  const tuning = tuningOf(s);
  const t = ++s.steps;
  // What the owner does now: a bar begins, the chest reaches a beat.
  for (const bar of s.chart.bars) {
    if (bar.start === t) events.push({ type: 'barStart', bar: bar.index, kind: bar.kind });
  }
  for (const beat of s.chart.beats) {
    if (beat.step === t) events.push({ type: 'beat', beat: beat.index, double: beat.double });
  }
  // Beats whose window has closed are missed before the press is judged.
  for (const beat of s.chart.beats) {
    if (beat.step + tuning.goodWindow >= t) break;
    if (s.judged[beat.index] !== null) continue;
    spoil(s, beat.index, 'miss', events);
    addStir(s, tuning.stirPerMiss, events);
    events.push({ type: 'beatMissed', beat: beat.index, stir: s.stir });
  }
  const paw = pressOf(input.left && !s.heldLeft, input.right && !s.heldRight);
  s.heldLeft = input.left;
  s.heldRight = input.right;
  if (paw !== null) press(s, paw, t, events);

  if (s.stir >= 1 - EPSILON) {
    s.phase = 'failed';
    events.push({ type: 'ownerWoke' });
    return events;
  }
  if (judgedCount(s) === s.chart.beats.length) {
    const cleared = s.hits * 100 >= CLEAR_HIT_PERCENT * s.chart.beats.length;
    s.phase = cleared ? 'cleared' : 'failed';
    events.push({ type: 'chartEnded', hits: s.hits, beats: s.chart.beats.length, cleared });
  }
  return events;
}

/** Share of the chart's beats judged so far, for the HUD (FR-5). */
export const kneadingProgress = (s: KneadingState): number =>
  s.chart.beats.length === 0 ? 1 : judgedCount(s) / s.chart.beats.length;

export function kneadingResult(s: KneadingState): AttemptResult {
  const total = s.chart.beats.length;
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: s.cans.length,
    mastery: cleared && s.hits * 100 >= MASTERY_HIT_PERCENT * total,
    steps: s.steps,
    score: s.purr,
  };
}

/** Hash of everything that changes; the chart follows from the seed and difficulty. */
export function hashKneading(s: KneadingState): string {
  const { chart, ...rest } = s;
  return hashData({ ...rest, chartEnd: chart.end, beats: chart.beats.length });
}
