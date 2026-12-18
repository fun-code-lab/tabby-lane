import { describe, expect, it } from 'vitest';
import { NOTICE_LEVEL, NOTICE_REARM_LEVEL } from '../balance/stealth';
import { rect } from '../math/rect';
import { vec } from '../math/vec';
import type { Facing, Sight } from './cone';
import { createCone } from './cone';
import type { DetectionEvent, DetectionTuning, Meter } from './detection';
import {
  checkDetectionTuning,
  createMeter,
  fillRate,
  observe,
  resetMeter,
  stepMeter,
} from './detection';
import type { Hider } from './hides';
import { concealment } from './hides';

// A test tuning (stealth minigames keep theirs in src/core/balance/<id>.ts): three bands.
const TUNING: DetectionTuning = {
  bands: [
    { upTo: 40, fill: 1 / 20 },
    { upTo: 80, fill: 1 / 40 },
    { upTo: 120, fill: 1 / 80 },
  ],
  drain: 1 / 60,
};
const WATCHER = 'concierge';

// Eye at (0, 40) looking right; a standing cat (20×16) whose centre is level with the eye.
const cone = createCone(vec(0, 40), 1, { range: 120, nearHalf: 6, farHalf: 24 });
const catAt = (x: number, facing: Facing = 1): Hider => ({
  rect: rect(x, 32, 20, 16),
  facing,
  crouched: false,
  moving: true,
});
const sightOf = (hider: Hider, watcherCone = cone): Sight | null =>
  observe(watcherCone, hider, concealment(hider, []), []);

/** Steps `meter` with the same sight `n` times; returns every event. */
function run(meter: Meter, sight: Sight | null, n: number): DetectionEvent[] {
  const events: DetectionEvent[] = [];
  for (let i = 0; i < n; i++) events.push(...stepMeter(meter, sight, TUNING, WATCHER));
  return events;
}

function stepsToCatch(sight: Sight | null): number {
  const meter = createMeter();
  let steps = 0;
  while (!meter.caught && steps < 10_000) {
    stepMeter(meter, sight, TUNING, WATCHER);
    steps++;
  }
  return steps;
}

describe('detection', () => {
  it('fills faster when closer, drains when out of sight, emits noticed and caught once', () => {
    const close = sightOf(catAt(30)); // the tail is nearest: 30 px
    const middle = sightOf(catAt(60)); // 60 px
    const far = sightOf(catAt(100)); // 100 px
    expect([close?.distance, middle?.distance, far?.distance]).toEqual([30, 60, 100]);

    // Faster when closer: after the same time the closer meter is fuller, and it catches sooner.
    const a = createMeter();
    const b = createMeter();
    const c = createMeter();
    run(a, close, 10);
    run(b, middle, 10);
    run(c, far, 10);
    expect(a.level).toBeGreaterThan(b.level);
    expect(b.level).toBeGreaterThan(c.level);
    expect(a.level).toBeCloseTo(10 * fillRate(TUNING, 30), 9);
    const catchSteps = [close, middle, far].map(stepsToCatch);
    expect(catchSteps).toEqual(TUNING.bands.map((band) => Math.round(1 / band.fill)));

    // Drains out of sight (turned away, behind an occluder, or out of range), never below 0.
    const level = a.level;
    run(a, null, 15);
    expect(a.level).toBeCloseTo(level - 15 * TUNING.drain, 9);
    const turned = createCone(vec(0, 40), -1, { range: 120, nearHalf: 6, farHalf: 24 });
    expect(sightOf(catAt(30), turned)).toBeNull();
    expect(observe(cone, catAt(30), concealment(catAt(30), []), [rect(10, 0, 4, 80)])).toBeNull();
    expect(sightOf(catAt(130))).toBeNull();
    run(a, null, 200);
    expect(a.level).toBe(0);
    expect(a.noticed).toBe(false);

    // Noticed above half, then caught when full: one of each, in that order.
    const meter = createMeter();
    const events: DetectionEvent[] = [];
    let previous = 0;
    for (let i = 0; i < 60; i++) {
      const step = stepMeter(meter, close, TUNING, WATCHER);
      if (step.some((e) => e.type === 'noticed')) {
        expect(previous).toBeLessThanOrEqual(NOTICE_LEVEL);
        expect(meter.level).toBeGreaterThan(NOTICE_LEVEL);
      }
      previous = meter.level;
      events.push(...step);
    }
    expect(events).toEqual([
      { type: 'noticed', watcher: WATCHER },
      { type: 'caught', watcher: WATCHER },
    ]);
    // A caught meter holds, full and silent, until it is reset.
    expect(run(meter, null, 50)).toEqual([]);
    expect(meter).toEqual({ level: 1, noticed: true, caught: true });
    resetMeter(meter);
    expect(meter).toEqual(createMeter());
    expect(run(meter, close, 60).map((e) => e.type)).toEqual(['noticed', 'caught']);

    // Wobbling around half does not repeat `noticed`; draining to the re-arm level does.
    const wobble = createMeter();
    expect(run(wobble, close, 11).map((e) => e.type)).toEqual(['noticed']);
    run(wobble, null, 4);
    const repeated: DetectionEvent[] = [];
    for (let i = 0; i < 30; i++) {
      repeated.push(...run(wobble, close, 1), ...run(wobble, null, 3));
      expect(wobble.level).toBeGreaterThan(NOTICE_REARM_LEVEL);
    }
    expect(repeated).toEqual([]);
    run(wobble, null, 30);
    expect(wobble.level).toBeLessThanOrEqual(NOTICE_REARM_LEVEL);
    expect(run(wobble, close, 12).map((e) => e.type)).toEqual(['noticed']);
  });

  it('a fill that crosses half and full in one step emits noticed then caught', () => {
    const meter = createMeter();
    const sight = sightOf(catAt(30));
    const events = stepMeter(meter, sight, { bands: [{ upTo: 50, fill: 2 }], drain: 0 }, 'w');
    expect(events.map((e) => e.type)).toEqual(['noticed', 'caught']);
    expect(meter.level).toBe(1);
  });

  it('checks tuning tables and uses the last band beyond it', () => {
    expect(() => {
      checkDetectionTuning(TUNING);
    }).not.toThrow();
    expect(fillRate(TUNING, 0)).toBe(1 / 20);
    expect(fillRate(TUNING, 40)).toBe(1 / 20);
    expect(fillRate(TUNING, 40.5)).toBe(1 / 40);
    expect(fillRate(TUNING, 500)).toBe(1 / 80);
    const broken: DetectionTuning[] = [
      { bands: [], drain: 0.1 },
      { bands: [{ upTo: 0, fill: 0.1 }], drain: 0.1 },
      {
        bands: [
          { upTo: 40, fill: 0.1 },
          { upTo: 40, fill: 0.05 },
        ],
        drain: 0.1,
      },
      { bands: [{ upTo: 40, fill: 0 }], drain: 0.1 },
      { bands: [{ upTo: 40, fill: Number.NaN }], drain: 0.1 },
      { bands: [{ upTo: 40, fill: 0.1 }], drain: -0.1 },
    ];
    for (const tuning of broken) {
      expect(() => {
        checkDetectionTuning(tuning);
      }).toThrow();
    }
    expect(() => fillRate({ bands: [], drain: 0 }, 10)).toThrow();
  });
});
