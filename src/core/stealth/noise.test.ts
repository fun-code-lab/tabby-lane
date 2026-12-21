import { describe, expect, it } from 'vitest';
import {
  FALL_NOISE_BASE,
  NOTICE_LEVEL,
  NOTICE_REARM_LEVEL,
  WALK_NOISE_FACTOR,
} from '../balance/stealth';
import type { Mover, NoiseTable } from './noise';
import {
  checkNoiseTable,
  createNoiseMeter,
  fallFactor,
  footstepNoise,
  landingNoise,
  resetNoiseMeter,
  stepNoiseMeter,
} from './noise';

// A test table (noise minigames keep theirs in src/core/balance/<id>.ts).
type Floor = 'carpet' | 'wood' | 'paper';
const TABLE: NoiseTable<Floor> = { carpet: 0.05, wood: 0.15, paper: 0.3 };
const FLOORS: readonly Floor[] = ['carpet', 'wood', 'paper'];

const WALKING: Mover = { grounded: true, crouched: false, moving: true };

describe('noise', () => {
  it('noise grows with fall height and surface; sneaking is silent', () => {
    // Higher falls are louder, on every surface, and the factor grows faster than the height: one
    // long drop is louder than the same height taken in two short ones.
    const heights = [0, 8, 16, 24, 39, 56, 96];
    for (const surface of FLOORS) {
      for (let i = 1; i < heights.length; i++) {
        const lower = heights[i - 1] ?? 0;
        const higher = heights[i] ?? 0;
        expect(landingNoise(TABLE, surface, higher)).toBeGreaterThan(
          landingNoise(TABLE, surface, lower),
        );
      }
    }
    expect(fallFactor(0)).toBe(FALL_NOISE_BASE);
    expect(fallFactor(-5)).toBe(FALL_NOISE_BASE);
    expect(fallFactor(56)).toBeGreaterThan(2 * fallFactor(28));
    // Louder surfaces are louder from every height: carpet < wood < paper.
    for (const h of heights) {
      const [carpet, wood, paper] = FLOORS.map((f) => landingNoise(TABLE, f, h));
      expect(carpet).toBeLessThan(wood ?? 0);
      expect(wood).toBeLessThan(paper ?? 0);
      expect(landingNoise(TABLE, 'wood', h)).toBeCloseTo(TABLE.wood * fallFactor(h), 12);
    }

    // Walking upright makes noise by surface; sneaking, standing still or flying makes none.
    for (const surface of FLOORS) {
      expect(footstepNoise(TABLE, surface, WALKING)).toBeCloseTo(
        TABLE[surface] * WALK_NOISE_FACTOR,
        12,
      );
      expect(footstepNoise(TABLE, surface, { ...WALKING, crouched: true })).toBe(0);
      expect(footstepNoise(TABLE, surface, { ...WALKING, moving: false })).toBe(0);
      expect(footstepNoise(TABLE, surface, { ...WALKING, grounded: false })).toBe(0);
    }
    expect(footstepNoise(TABLE, null, WALKING)).toBe(0);
    expect(footstepNoise(TABLE, 'paper', WALKING)).toBeGreaterThan(
      footstepNoise(TABLE, 'carpet', WALKING),
    );
  });

  it('the meter fills with noise, drains slowly, warns once above half and holds when full', () => {
    const meter = createNoiseMeter();
    expect(stepNoiseMeter(meter, 0.3, 0.01)).toEqual([]);
    expect(meter.level).toBeCloseTo(0.29, 12);
    // Above half: `heard`, once.
    expect(stepNoiseMeter(meter, 0.3, 0.01)).toEqual([{ type: 'heard' }]);
    expect(meter.level).toBeGreaterThan(NOTICE_LEVEL);
    expect(stepNoiseMeter(meter, 0.01, 0.01)).toEqual([]);
    // Draining below half does not re-arm it; draining to the re-arm level does.
    while (meter.level > NOTICE_LEVEL - 0.05) stepNoiseMeter(meter, 0, 0.01);
    expect(stepNoiseMeter(meter, 0.1, 0)).toEqual([]);
    while (meter.level > NOTICE_REARM_LEVEL) stepNoiseMeter(meter, 0, 0.01);
    expect(meter.level).toBeGreaterThanOrEqual(0);
    expect(stepNoiseMeter(meter, 0.5, 0)).toEqual([{ type: 'heard' }]);
    // Full: `hushed` once; a full meter holds and stays silent until it is reset.
    expect(stepNoiseMeter(meter, 0.6, 0)).toEqual([{ type: 'hushed' }]);
    expect(meter.level).toBe(1);
    expect(meter.full).toBe(true);
    expect(stepNoiseMeter(meter, 0, 0.5)).toEqual([]);
    expect(meter.level).toBe(1);
    expect(meter.peak).toBe(1);
    resetNoiseMeter(meter);
    expect(meter).toEqual({ level: 0, peak: 1, heard: false, full: false });
    // It never drains below empty, and sums of fractions that land a hair under 1 count as full.
    stepNoiseMeter(meter, 0, 0.5);
    expect(meter.level).toBe(0);
    const tenths = createNoiseMeter();
    const events = Array.from({ length: 10 }, () => stepNoiseMeter(tenths, 0.1, 0)).flat();
    expect(events.map((e) => e.type)).toEqual(['heard', 'hushed']);
  });

  it('refuses a broken noise table', () => {
    expect(() => {
      checkNoiseTable(TABLE);
    }).not.toThrow();
    expect(() => {
      checkNoiseTable({});
    }).toThrow(/no surface/);
    expect(() => {
      checkNoiseTable({ wood: -0.1 });
    }).toThrow(/wood/);
    expect(() => {
      checkNoiseTable({ wood: Number.NaN });
    }).toThrow(/wood/);
  });
});
