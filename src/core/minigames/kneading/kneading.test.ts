// One test per rule of FR-13 (Biscuit Making), plus the three named in PLAN P3.S6. Numbers come
// from `balance/kneading.ts` and the chart of each state, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { kneadingBot } from '../../../../tests/support/bots/kneading';
import { DIFFICULTIES } from '../../balance/difficulty';
import type { KneadingBalance } from '../../balance/kneading';
import {
  BAR_KINDS,
  BUBBLE_MARKS,
  CLEAR_HIT_PERCENT,
  HARD_BARS,
  KNEADING_BALANCE,
  MASTERY_HIT_PERCENT,
  PURR_GOOD,
  PURR_PERFECT,
  STIR_WARN,
} from '../../balance/kneading';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import type { KneadingEvent, KneadingState, Press } from '.';
import {
  beatInWindow,
  buildChart,
  checkKneadingTuning,
  createKneading,
  expectedPaw,
  hashKneading,
  kneading,
  KNEADING_EVENT_TYPES,
  kneadingProgress,
  kneadingResult,
  kneadingTuningProblems,
  SLOTS_PER_BAR,
  stepKneading,
  tuningOf,
} from '.';

const SEEDS = Array.from({ length: 100 }, (_, i) => i + 1);

const paw = (p: Press): GameInput => ({ ...NO_INPUT, left: p !== 'right', right: p !== 'left' });

/** Steps with no input until the next step is `step`. */
function until(s: KneadingState, step: number): KneadingEvent[] {
  const events: KneadingEvent[] = [];
  while (s.steps + 1 < step && s.phase === 'play') events.push(...stepKneading(s, NO_INPUT));
  return events;
}

/** Presses `p` on step `step` (stepping with no input until then). */
function pressAt(s: KneadingState, step: number, p: Press): KneadingEvent[] {
  const events = until(s, step);
  events.push(...stepKneading(s, paw(p)));
  return events;
}

const types = (events: readonly KneadingEvent[]): string[] => events.map((e) => e.type);

function beatStep(s: KneadingState, i: number): number {
  const beat = s.chart.beats[i];
  if (beat === undefined) throw new Error(`no beat ${i}`);
  return beat.step;
}

/**
 * Plays the whole chart hitting exactly the beats `hit(i)` says, on time and with the right paw,
 * and holding the stir meter at 0 (so only the hit share decides the end).
 */
function playHitting(s: KneadingState, hit: (i: number) => boolean): KneadingEvent[] {
  const events: KneadingEvent[] = [];
  const steps = new Map(s.chart.beats.filter((b) => hit(b.index)).map((b) => [b.step, b.index]));
  while (s.phase === 'play') {
    const press = steps.has(s.steps + 1);
    events.push(...stepKneading(s, press ? paw(expectedPaw(s)) : NO_INPUT));
    s.stir = 0;
  }
  return events;
}

describe('kneading charts', () => {
  it('charts never place two beats closer than the minimum gap', () => {
    for (const d of DIFFICULTIES) {
      const t = KNEADING_BALANCE[d];
      for (const seed of SEEDS) {
        const { beats } = buildChart(seed, t);
        for (let i = 1; i < beats.length; i++) {
          const gap = (beats[i]?.step ?? 0) - (beats[i - 1]?.step ?? 0);
          expect(gap, `${d} seed ${seed} beat ${i}`).toBeGreaterThanOrEqual(t.minGap);
        }
      }
    }
  });

  it('a chart starts after the lead-in and ends before the time does', () => {
    for (const d of DIFFICULTIES) {
      const t = KNEADING_BALANCE[d];
      for (const seed of SEEDS) {
        const chart = buildChart(seed, t);
        expect(chart.bars[0]?.kind).toBe('breath');
        expect(chart.beats[0]?.step).toBe(t.leadInSteps);
        expect(chart.end).toBeLessThanOrEqual(t.chartSteps);
        const last = chart.beats[chart.beats.length - 1]?.step ?? Infinity;
        expect(last + t.goodWindow).toBeLessThan(t.timeLimitSteps);
        // Bars follow each other without gaps; every beat is inside its bar.
        chart.bars.forEach((bar, i) => {
          if (i > 0) expect(bar.start).toBe(chart.bars[i - 1]?.end);
          for (const b of bar.beats) {
            const step = chart.beats[b]?.step ?? -1;
            expect(step).toBeGreaterThanOrEqual(bar.start);
            expect(step).toBeLessThan(bar.end);
          }
        });
      }
    }
  });

  it('the pattern changes: sighs pause, snores double a beat, drifts move the tempo', () => {
    for (const d of DIFFICULTIES) {
      const t = KNEADING_BALANCE[d];
      const seen = new Set<string>();
      for (const seed of SEEDS.slice(0, 30)) {
        const chart = buildChart(seed, t);
        for (const bar of chart.bars) {
          seen.add(bar.kind);
          const steps = bar.beats.map((b) => chart.beats[b]?.step ?? 0);
          const doubles = bar.beats.filter((b) => chart.beats[b]?.double === true);
          const [lo, hi] = t.interval;
          expect(bar.interval).toBeGreaterThanOrEqual(lo);
          expect(bar.interval).toBeLessThanOrEqual(hi);
          if (bar.kind === 'breath') {
            expect(steps).toEqual([0, 1, 2, 3].map((k) => bar.start + k * bar.interval));
          } else if (bar.kind === 'sigh') {
            // Two beats, then the owner breathes out for the rest of the bar.
            expect(steps).toEqual([bar.start, bar.start + bar.interval]);
            expect(bar.end - bar.start).toBe(SLOTS_PER_BAR * bar.interval);
          } else if (bar.kind === 'snore') {
            // Four beats and one quick double between the third and the fourth.
            expect(steps).toHaveLength(SLOTS_PER_BAR + 1);
            expect(doubles).toHaveLength(1);
            const third = bar.start + 2 * bar.interval;
            const double = chart.beats[doubles[0] ?? -1]?.step ?? 0;
            expect(double).toBeGreaterThan(third);
            expect(double).toBeLessThan(third + bar.interval);
          } else {
            // The tempo moves to a new one by at least `driftMin`, a step at a time.
            expect(Math.abs(bar.endInterval - bar.interval)).toBeGreaterThanOrEqual(t.driftMin);
            expect(bar.endInterval).toBeGreaterThanOrEqual(lo);
            expect(bar.endInterval).toBeLessThanOrEqual(hi);
            const gaps = [...steps.slice(1), bar.end].map((v, k) => v - (steps[k] ?? 0));
            const up = bar.endInterval > bar.interval;
            for (let k = 1; k < gaps.length; k++) {
              const [a, b] = [gaps[k - 1] ?? 0, gaps[k] ?? 0];
              expect(up ? b >= a : b <= a).toBe(true);
            }
            expect(gaps[gaps.length - 1]).toBe(bar.endInterval);
          }
          if (bar.kind !== 'snore') expect(doubles).toHaveLength(0);
        }
        // The next bar starts at the tempo the last one ended with.
        chart.bars.forEach((bar, i) => {
          if (i > 0) expect(bar.interval).toBe(chart.bars[i - 1]?.endInterval);
        });
      }
      expect([...seen].sort(), d).toEqual([...BAR_KINDS].sort());
    }
  });

  it('three dream bubbles sit on harder bars, spread over the chart', () => {
    for (const d of DIFFICULTIES) {
      for (const seed of SEEDS) {
        const chart = buildChart(seed, KNEADING_BALANCE[d]);
        const bubbles = chart.bars.filter((b) => b.bubble !== null);
        expect(bubbles.map((b) => b.bubble)).toEqual(BUBBLE_MARKS.map((_, i) => i));
        for (const bar of bubbles) expect(HARD_BARS).toContain(bar.kind);
      }
    }
    expect(createKneading(1, 'normal').cans).toHaveLength(3);
  });

  it('the same seed gives the same chart; another seed another one', () => {
    const t = KNEADING_BALANCE.normal;
    expect(buildChart(7, t)).toEqual(buildChart(7, t));
    expect(buildChart(8, t)).not.toEqual(buildChart(7, t));
    expect(createKneading(7, 'normal').chart).toEqual(buildChart(7, t));
  });

  it('refuses a tuning that cannot make a fair chart', () => {
    for (const d of DIFFICULTIES) expect(kneadingTuningProblems(KNEADING_BALANCE[d])).toEqual([]);
    const t = KNEADING_BALANCE.normal;
    const broken: Partial<KneadingBalance>[] = [
      { minGap: 2 * t.goodWindow },
      { perfectWindow: t.goodWindow + 1 },
      { interval: [2 * t.minGap - 1, t.interval[1]] },
      { chartSteps: t.timeLimitSteps },
      { driftMin: 0 },
      { stirPerMiss: 0 },
      { goodWindow: 1.5 },
    ];
    for (const change of broken) {
      expect(kneadingTuningProblems({ ...t, ...change }), JSON.stringify(change)).not.toEqual([]);
      expect(() => {
        checkKneadingTuning({ ...t, ...change });
      }).toThrow(/kneading tuning/);
    }
  });
});

describe('kneading rules', () => {
  it('judges hits by window and rejects the same paw twice', () => {
    const s = createKneading(1, 'normal');
    const t = tuningOf(s);
    // Beat 0 just inside the perfect window, with either paw (nothing to alternate with yet).
    let events = pressAt(s, beatStep(s, 0) - t.perfectWindow, 'left');
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'pawHit', beat: 0, paw: 'left', judgement: 'perfect' }),
    );
    expect(s.judged[0]).toBe('perfect');
    // Beat 1 at the edge of the good window, with the other paw.
    events = pressAt(s, beatStep(s, 1) + t.goodWindow, 'right');
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'pawHit', beat: 1, judgement: 'good', offset: t.goodWindow }),
    );
    expect(s.purr).toBe(PURR_PERFECT + PURR_GOOD);
    expect(s.stir).toBe(0);
    // Beat 2 with the right paw again: rejected, the beat is spoiled and the owner stirs.
    events = pressAt(s, beatStep(s, 2), 'right');
    expect(types(events)).toContain('pawWrong');
    expect(types(events)).not.toContain('pawHit');
    expect(s.judged[2]).toBe('wrong');
    expect(s.stir).toBeCloseTo(t.stirPerMiss);
    expect(s.hits).toBe(2);
    // The left paw is still the one expected.
    expect(expectedPaw(s)).toBe('left');
    // Beat 3 pressed one step before its window opens: no beat there, a stray press.
    events = pressAt(s, beatStep(s, 3) - t.goodWindow - 1, 'left');
    expect(types(events)).toEqual(['pawStray']);
    expect(s.judged[3]).toBeNull();
    expect(s.stir).toBeCloseTo(t.stirPerMiss + t.stirPerStray);
    // Left again inside the window: a hit, since the last hit was with the right paw.
    events = pressAt(s, beatStep(s, 3) + 1, 'left');
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'pawHit', beat: 3, paw: 'left' }),
    );
    // Both paws together are never a hit.
    events = pressAt(s, beatStep(s, 4), 'both');
    expect(events).toContainEqual(expect.objectContaining({ type: 'pawWrong', paw: 'both' }));
    expect(s.judged[4]).toBe('wrong');
  });

  it('a beat not hit in its window is missed and fills the stir meter', () => {
    const s = createKneading(2, 'relaxed');
    const t = tuningOf(s);
    const last = beatStep(s, 0) + t.goodWindow;
    expect(types(until(s, last + 1))).not.toContain('beatMissed');
    expect(beatInWindow(s, last)).toBe(0);
    const events = stepKneading(s, NO_INPUT);
    expect(events).toContainEqual({ type: 'beatMissed', beat: 0, stir: t.stirPerMiss });
    expect(s.judged[0]).toBe('miss');
    // A press after the window closed finds no beat: a stray press on top of the miss.
    expect(types(stepKneading(s, paw('left')))).toEqual(['pawStray']);
    expect(s.stir).toBeCloseTo(t.stirPerMiss + t.stirPerStray);
  });

  it('holding a paw down is one press', () => {
    const s = createKneading(3, 'normal');
    until(s, beatStep(s, 0));
    const events: KneadingEvent[] = [];
    while (s.steps < beatStep(s, 1) + 20) events.push(...stepKneading(s, paw('left')));
    expect(types(events).filter((e) => e.startsWith('paw'))).toEqual(['pawHit']);
    expect(s.judged[1]).toBe('miss');
  });

  it('a hit adds purr: more for a perfect one', () => {
    const s = createKneading(4, 'challenge');
    const t = tuningOf(s);
    pressAt(s, beatStep(s, 0), 'left');
    pressAt(s, beatStep(s, 1) - t.perfectWindow - 1, 'right');
    expect(s.judged.slice(0, 2)).toEqual(['perfect', 'good']);
    expect(s.purr).toBe(PURR_PERFECT + PURR_GOOD);
    expect(kneadingResult(s).score).toBe(s.purr);
  });

  it('a full stir meter wakes the owner', () => {
    // Missing beats: the meter fills by `stirPerMiss` each.
    const s = createKneading(5, 'normal');
    const t = tuningOf(s);
    const misses = Math.ceil(1 / t.stirPerMiss);
    const events = until(s, Infinity);
    expect(s.phase).toBe('failed');
    expect(kneading.status(s)).toBe('failed');
    expect(types(events).filter((e) => e === 'beatMissed')).toHaveLength(misses);
    expect(types(events).slice(-2)).toEqual(['beatMissed', 'ownerWoke']);
    expect(types(events).filter((e) => e === 'ownerStirs')).toHaveLength(1);
    expect(events.find((e) => e.type === 'ownerStirs')).toEqual({
      type: 'ownerStirs',
      stir: Math.ceil(STIR_WARN / t.stirPerMiss) * t.stirPerMiss,
    });
    expect(kneadingResult(s).cleared).toBe(false);
    // Nothing happens after the owner woke.
    const steps = s.steps;
    expect(stepKneading(s, paw('left'))).toEqual([]);
    expect(s.steps).toBe(steps);

    // Pawing at the owner with no beat near wakes them too.
    const mash = createKneading(5, 'normal');
    const presses = Math.ceil(1 / t.stirPerStray);
    expect(presses + 1).toBeLessThan(t.leadInSteps - t.goodWindow);
    const all: KneadingEvent[] = [];
    for (let i = 0; i < presses; i++)
      all.push(...stepKneading(mash, paw(i % 2 ? 'right' : 'left')));
    expect(types(all).filter((e) => e === 'pawStray')).toHaveLength(presses);
    expect(types(all)).toContain('ownerWoke');
    expect(mash.phase).toBe('failed');
  });

  it('the end of the chart clears it with at least 70 % of beats hit', () => {
    const fresh = createKneading(6, 'normal');
    const n = fresh.chart.beats.length;
    const need = Math.ceil((CLEAR_HIT_PERCENT * n) / 100);
    const enough = createKneading(6, 'normal');
    const events = playHitting(enough, (i) => i < need);
    expect(enough.phase).toBe('cleared');
    expect(kneading.status(enough)).toBe('cleared');
    expect(events[events.length - 1]).toEqual({
      type: 'chartEnded',
      hits: need,
      beats: n,
      cleared: true,
    });
    expect(enough.steps).toBe(beatStep(enough, n - 1) + tuningOf(enough).goodWindow + 1);
    const short = createKneading(6, 'normal');
    playHitting(short, (i) => i < need - 1);
    expect(short.phase).toBe('failed');
    expect(kneadingResult(short).cleared).toBe(false);
    // Hitting the last beat ends the chart on that step.
    const all = createKneading(6, 'normal');
    playHitting(all, () => true);
    expect(all.steps).toBe(beatStep(all, n - 1));
  });

  it('mastery needs 95 % of beats hit', () => {
    const n = createKneading(7, 'relaxed').chart.beats.length;
    const need = Math.ceil((MASTERY_HIT_PERCENT * n) / 100);
    const master = createKneading(7, 'relaxed');
    playHitting(master, (i) => i >= n - need);
    expect(kneadingResult(master)).toEqual(
      expect.objectContaining({ cleared: true, mastery: true }),
    );
    const almost = createKneading(7, 'relaxed');
    playHitting(almost, (i) => i > n - need);
    expect(kneadingResult(almost)).toEqual(
      expect.objectContaining({ cleared: true, mastery: false }),
    );
  });

  it('a dream bubble is caught by hitting every beat of its bar, lost by one beat not hit', () => {
    const s = createKneading(8, 'normal');
    const bar = s.chart.bars.find((b) => b.bubble === 1);
    if (bar === undefined) throw new Error('no bubble 1');
    const skip = bar.beats[1] ?? -1;
    const events = playHitting(s, (i) => i !== skip);
    expect(events).toContainEqual({ type: 'bubbleLost', index: 1 });
    const caught = events.flatMap((e) => (e.type === 'canCollected' ? [e.index] : []));
    expect(caught).toEqual([0, 2]);
    expect(s.cans).toEqual([true, false, true]);
    expect(kneadingResult(s)).toEqual(expect.objectContaining({ cans: 2, cansTotal: 3 }));
    // The bubble is caught on the step of the bar's last beat.
    const all = createKneading(8, 'normal');
    const steps: number[] = [];
    while (all.phase === 'play') {
      const press = all.chart.beats.some((b) => b.step === all.steps + 1);
      const e = stepKneading(all, press ? paw(expectedPaw(all)) : NO_INPUT);
      if (e.some((x) => x.type === 'canCollected')) steps.push(all.steps);
    }
    const lastOf = (k: number): number => {
      const b = all.chart.bars.find((x) => x.bubble === k);
      return beatStep(all, b?.beats[b.beats.length - 1] ?? -1);
    };
    expect(steps).toEqual([lastOf(0), lastOf(1), lastOf(2)]);
    expect(kneadingResult(all).cans).toBe(3);
  });

  it('the owner breathes along the chart: an event on every bar and every beat', () => {
    const s = createKneading(9, 'challenge');
    const events: KneadingEvent[] = [];
    const steps: number[] = [];
    while (s.phase === 'play') {
      for (const e of stepKneading(s, NO_INPUT)) {
        events.push(e);
        if (e.type === 'beat') steps.push(s.steps);
      }
      s.stir = 0;
    }
    expect(steps).toEqual(s.chart.beats.map((b) => b.step));
    expect(events.filter((e) => e.type === 'barStart')).toEqual(
      s.chart.bars.map((b) => ({ type: 'barStart', bar: b.index, kind: b.kind })),
    );
  });

  it('progress counts judged beats and tension is the stir meter', () => {
    const s = createKneading(10, 'normal');
    expect(kneadingProgress(s)).toBe(0);
    pressAt(s, beatStep(s, 0), 'left');
    expect(kneading.progress?.(s)).toBeCloseTo(1 / s.chart.beats.length);
    s.stir = 0.4;
    expect(kneading.tension?.(s)).toBe(0.4);
    playHitting(s, () => true);
    expect(kneadingProgress(s)).toBe(1);
  });

  it('the hash follows the state but leaves the chart out', () => {
    const a = createKneading(11, 'normal');
    const b = createKneading(11, 'normal');
    expect(hashKneading(a)).toBe(hashKneading(b));
    stepKneading(a, paw('left'));
    expect(hashKneading(a)).not.toBe(hashKneading(b));
    stepKneading(b, paw('left'));
    expect(hashKneading(a)).toBe(hashKneading(b));
    expect(kneading.hash(a)).toBe(hashKneading(a));
  });

  it('every event type it emits is listed', () => {
    const seen = new Set<string>();
    for (const d of DIFFICULTIES) {
      for (const skill of ['perfect', 'reasonable'] as const) {
        const s = createKneading(12, d);
        const player = kneadingBot.player(skill, 12);
        while (s.phase === 'play') for (const e of stepKneading(s, player(s))) seen.add(e.type);
      }
    }
    const mash = createKneading(12, 'normal');
    until(mash, beatStep(mash, 0));
    for (let i = 0; mash.phase === 'play'; i++) {
      for (const e of stepKneading(mash, paw(i % 3 === 0 ? 'both' : i % 2 ? 'left' : 'right'))) {
        seen.add(e.type);
      }
    }
    expect([...seen].sort()).toEqual([...KNEADING_EVENT_TYPES].sort());
  });
});

describe('kneading balance', () => {
  it('harder levels have narrower windows, faster tempos, busier bars and more stir per miss', () => {
    const [r, n, c] = DIFFICULTIES.map((d) => KNEADING_BALANCE[d]) as [
      KneadingBalance,
      KneadingBalance,
      KneadingBalance,
    ];
    expect(n.timeLimitSteps).toBe(40 * 60); // FR-13: 40 s on Normal
    for (const t of [r, n, c]) expect(t.timeLimitSteps).toBe(n.timeLimitSteps);
    expect(r.goodWindow).toBeGreaterThan(n.goodWindow);
    expect(n.goodWindow).toBeGreaterThan(c.goodWindow);
    expect(r.perfectWindow).toBeGreaterThan(n.perfectWindow);
    expect(n.perfectWindow).toBeGreaterThan(c.perfectWindow);
    expect(r.interval[0]).toBeGreaterThan(n.interval[0]);
    expect(n.interval[0]).toBeGreaterThan(c.interval[0]);
    const range = (t: KneadingBalance): number => t.interval[1] - t.interval[0];
    expect(range(r)).toBeLessThan(range(n));
    expect(range(n)).toBeLessThan(range(c));
    const busy = (t: KneadingBalance): number =>
      1 - t.barWeights.breath / BAR_KINDS.reduce((sum, k) => sum + t.barWeights[k], 0);
    expect(busy(r)).toBeLessThan(busy(n));
    expect(busy(n)).toBeLessThan(busy(c));
    expect(r.stirPerMiss).toBeLessThan(n.stirPerMiss);
    expect(n.stirPerMiss).toBeLessThanOrEqual(c.stirPerMiss);
  });
});
