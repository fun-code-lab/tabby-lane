// The water of Rising Water (FR-15): calm at first, then waves. Each wave rumbles for 60 steps
// (the announcement), rises for 2 s and stands still for the level's pause. Where the water is
// depends only on the step, so the player (and the bot) can tell it ahead.
import type { RisingWaterBalance } from '../../balance/rising-water';
import { RISE_STEPS, RUMBLE_STEPS, WATER_START_Y, WATER_TOP_Y } from '../../balance/rising-water';

export type WavePhase = 'calm' | 'rumble' | 'rise' | 'pause';

export interface Wave {
  readonly phase: WavePhase;
  /** The wave this phase belongs to (0-based); `calm` comes before wave 0. */
  readonly index: number;
  /** Steps since the phase started (0 on its first step). */
  readonly phaseStep: number;
  /** The water's surface: everything below this line is under water. */
  readonly waterY: number;
}

export const waveCycleSteps = (t: RisingWaterBalance): number =>
  RUMBLE_STEPS + RISE_STEPS + t.pauseSteps;

export function checkWaveTuning(t: RisingWaterBalance): void {
  const ints = [t.firstWaveSteps, t.pauseSteps, t.timeLimitSteps, t.masterySteps];
  if (!ints.every((n) => Number.isInteger(n) && n >= 0)) {
    throw new Error('rising-water: wave steps must be integers ≥ 0');
  }
  if (!(t.riseHeight > 0)) throw new Error('rising-water: riseHeight must be positive');
  if (!Number.isInteger(t.lifebuoys) || t.lifebuoys < 0) {
    throw new Error('rising-water: lifebuoys must be an integer ≥ 0');
  }
}

/** The water after `t` steps of the attempt. */
export function waveAt(tuning: RisingWaterBalance, t: number): Wave {
  const u = t - tuning.firstWaveSteps;
  if (u < 0) return { phase: 'calm', index: 0, phaseStep: t, waterY: WATER_START_Y };
  const cycle = waveCycleSteps(tuning);
  const index = Math.floor(u / cycle);
  const r = u - index * cycle;
  const h = tuning.riseHeight;
  let phase: WavePhase;
  let phaseStep: number;
  let risen: number;
  if (r < RUMBLE_STEPS) {
    phase = 'rumble';
    phaseStep = r;
    risen = index * h;
  } else if (r < RUMBLE_STEPS + RISE_STEPS) {
    phase = 'rise';
    phaseStep = r - RUMBLE_STEPS;
    risen = index * h + (h * (phaseStep + 1)) / RISE_STEPS;
  } else {
    phase = 'pause';
    phaseStep = r - RUMBLE_STEPS - RISE_STEPS;
    risen = (index + 1) * h;
  }
  return { phase, index, phaseStep, waterY: Math.max(WATER_TOP_Y, WATER_START_Y - risen) };
}
