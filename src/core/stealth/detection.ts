// Detection (SPEC §6.5, FR-10): what a watcher sees of the cat, and a meter per watcher that fills
// while the cat is visible in its cone (faster when closer, by distance band) and drains
// otherwise. It emits `noticed` when it goes above half and `caught` when it is full.
import { BOX_SEEN_RANGE, NOTICE_LEVEL, NOTICE_REARM_LEVEL } from '../balance/stealth';
import type { Rect } from '../math/rect';
import type { Cone, Sight } from './cone';
import { seeHitbox } from './cone';
import type { CoverState, Hider } from './hides';

/** The meter fills by `fill` per step while the cat is seen at a depth of at most `upTo` px. */
export interface DistanceBand {
  readonly upTo: number;
  readonly fill: number;
}

/** Fill and drain rates of a meter, as fractions of a full meter per step. */
export interface DetectionTuning {
  /** Nearest band first; a cat seen beyond the last band fills at the last band's rate. */
  readonly bands: readonly DistanceBand[];
  readonly drain: number;
}

export interface Meter {
  /** 0 (unaware) … 1 (caught). */
  level: number;
  /** `noticed` was emitted and the meter has not drained to the re-arm level since. */
  noticed: boolean;
  /** Full: the meter holds until `resetMeter`. */
  caught: boolean;
}

export type DetectionEvent =
  | { readonly type: 'noticed'; readonly watcher: string }
  | { readonly type: 'caught'; readonly watcher: string };

/** Sums of fractional rates land a hair under 1; within this the meter counts as full. */
const FULL_EPS = 1e-9;

/** Throws when a tuning table is broken (call it when a minigame is created). */
export function checkDetectionTuning(tuning: DetectionTuning): void {
  const { bands, drain } = tuning;
  if (bands.length === 0) throw new Error('detection tuning has no distance band');
  let last = 0;
  for (const band of bands) {
    if (!(Number.isFinite(band.upTo) && band.upTo > last)) {
      throw new Error(`distance bands must grow: ${band.upTo} after ${last}`);
    }
    if (!(Number.isFinite(band.fill) && band.fill > 0)) {
      throw new Error(`invalid fill rate ${band.fill}`);
    }
    last = band.upTo;
  }
  if (!(Number.isFinite(drain) && drain >= 0)) throw new Error(`invalid drain rate ${drain}`);
}

/** The fill rate for a cat seen at `distance`. */
export function fillRate(tuning: DetectionTuning, distance: number): number {
  for (const band of tuning.bands) {
    if (distance <= band.upTo) return band.fill;
  }
  const last = tuning.bands.at(-1);
  if (last === undefined) throw new Error('detection tuning has no distance band');
  return last.fill;
}

/**
 * What the watcher with `cone` sees of the cat this step: `null` when the cat is hidden, out of
 * the cone or behind occluders, or wears a moving box farther than `boxSeenRange`.
 */
export function observe(
  cone: Cone,
  hider: Hider,
  cover: CoverState,
  occluders: readonly Rect[],
  boxSeenRange: number = BOX_SEEN_RANGE,
): Sight | null {
  if (cover.level === 'hidden') return null;
  const sight = seeHitbox(cone, hider.rect, hider.facing, occluders);
  if (sight !== null && cover.level === 'closeOnly' && sight.distance > boxSeenRange) return null;
  return sight;
}

export const createMeter = (): Meter => ({ level: 0, noticed: false, caught: false });

/** Empties the meter (after a catch the minigame resets it, FR-10). */
export function resetMeter(meter: Meter): void {
  meter.level = 0;
  meter.noticed = false;
  meter.caught = false;
}

/**
 * Advances a watcher's meter by one step: fills while `sight` is not `null`, drains otherwise.
 * Emits `noticed` when the level goes above `NOTICE_LEVEL` (again only after draining to
 * `NOTICE_REARM_LEVEL`) and `caught` once when it is full. A caught meter holds until reset.
 */
export function stepMeter(
  meter: Meter,
  sight: Sight | null,
  tuning: DetectionTuning,
  watcher: string,
): DetectionEvent[] {
  if (meter.caught) return [];
  const events: DetectionEvent[] = [];
  if (sight === null) {
    meter.level = Math.max(0, meter.level - tuning.drain);
    if (meter.noticed && meter.level <= NOTICE_REARM_LEVEL) meter.noticed = false;
    return events;
  }
  meter.level = Math.min(1, meter.level + fillRate(tuning, sight.distance));
  if (!meter.noticed && meter.level > NOTICE_LEVEL) {
    meter.noticed = true;
    events.push({ type: 'noticed', watcher });
  }
  if (meter.level >= 1 - FULL_EPS) {
    meter.level = 1;
    meter.caught = true;
    events.push({ type: 'caught', watcher });
  }
  return events;
}
