// Noise (SPEC §6.5, FR-16): how loud a landing or a footstep is, and a meter that fills with noise
// and drains slowly. Shared by `library` and `vet-escape`.
//
// - A landing makes `table[surface] × fallFactor(fallHeight)`: louder from higher up and on
//   louder surfaces.
// - Walking upright on the ground makes a little noise every step it moves, by surface; sneaking
//   (crouched) makes none, and neither does standing still.
// - The meter adds the noise of the step and takes off its drain, between 0 and 1. It emits
//   `heard` when it goes above half (again only after draining to the re-arm level, like a
//   watcher's `noticed`) and `hushed` once when it is full; a full meter holds until it is reset.
// The surfaces are the minigame's own (a library has paper stacks and wobbly book piles that the
// physics does not know about), so the tables are generic over their keys.
import {
  FALL_NOISE_BASE,
  FALL_NOISE_UNIT,
  NOTICE_LEVEL,
  NOTICE_REARM_LEVEL,
  WALK_NOISE_FACTOR,
} from '../balance/stealth';

/** How loud a landing on each surface is, before the fall-height factor. */
export type NoiseTable<K extends string> = Readonly<Record<K, number>>;

/** Throws when a noise table is broken (call it when a minigame is created). */
export function checkNoiseTable<K extends string>(table: NoiseTable<K>): void {
  const entries = Object.entries<number>(table);
  if (entries.length === 0) throw new Error('noise table has no surface');
  for (const [surface, noise] of entries) {
    if (!(Number.isFinite(noise) && noise >= 0)) {
      throw new Error(`invalid noise ${noise} for surface "${surface}"`);
    }
  }
}

/** The fall-height factor: grows with the height, faster the higher the fall. */
export function fallFactor(fallHeight: number): number {
  const h = Math.max(0, fallHeight) / FALL_NOISE_UNIT;
  return FALL_NOISE_BASE + h * h;
}

/** Noise of a landing on `surface` after falling `fallHeight` px. */
export function landingNoise<K extends string>(
  table: NoiseTable<K>,
  surface: K,
  fallHeight: number,
): number {
  return table[surface] * fallFactor(fallHeight);
}

/** What the noise of a step needs to know about whoever makes it. */
export interface Mover {
  readonly grounded: boolean;
  /** Crouched: moving is sneaking, which is silent. */
  readonly crouched: boolean;
  /** Moved sideways this step. */
  readonly moving: boolean;
}

/** Noise of one step of walking on `surface` (0 when sneaking, standing or in the air). */
export function footstepNoise<K extends string>(
  table: NoiseTable<K>,
  surface: K | null,
  mover: Mover,
): number {
  if (surface === null || !mover.grounded || mover.crouched || !mover.moving) return 0;
  return table[surface] * WALK_NOISE_FACTOR;
}

export interface NoiseMeter {
  /** 0 (quiet) … 1 (full). */
  level: number;
  /** The highest level reached since the meter was created (a reset keeps it). */
  peak: number;
  /** `heard` was emitted and the meter has not drained to the re-arm level since. */
  heard: boolean;
  /** Full: the meter holds until `resetNoiseMeter`. */
  full: boolean;
}

export type NoiseEvent = { readonly type: 'heard' } | { readonly type: 'hushed' };

/** Sums of fractional noises land a hair under 1; within this the meter counts as full. */
const FULL_EPS = 1e-9;

export const createNoiseMeter = (): NoiseMeter => ({
  level: 0,
  peak: 0,
  heard: false,
  full: false,
});

/** Empties the meter after a full one has been dealt with. The peak is kept. */
export function resetNoiseMeter(meter: NoiseMeter): void {
  meter.level = 0;
  meter.heard = false;
  meter.full = false;
}

/**
 * Advances the meter by one step: adds `noise`, takes off `drain`, keeps it within 0 … 1. Emits
 * `heard` when it goes above `NOTICE_LEVEL` (again only after draining to `NOTICE_REARM_LEVEL`)
 * and `hushed` once when it is full. A full meter holds until reset.
 */
export function stepNoiseMeter(meter: NoiseMeter, noise: number, drain: number): NoiseEvent[] {
  if (meter.full) return [];
  const events: NoiseEvent[] = [];
  meter.level = Math.min(1, Math.max(0, meter.level + noise - drain));
  if (meter.heard && meter.level <= NOTICE_REARM_LEVEL) meter.heard = false;
  if (!meter.heard && meter.level > NOTICE_LEVEL) {
    meter.heard = true;
    events.push({ type: 'heard' });
  }
  if (meter.level >= 1 - FULL_EPS) {
    meter.level = 1;
    meter.full = true;
    events.push({ type: 'hushed' });
  }
  meter.peak = Math.max(meter.peak, meter.level);
  return events;
}
