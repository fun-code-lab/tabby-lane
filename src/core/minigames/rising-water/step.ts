// The rules of Rising Water (FR-15), one step at a time. The cat climbs the shaft to the hatch
// while the water rises in waves. Water touching the cat is a setback on Relaxed (tossed onto the
// nearest ledge above the water, 2 s lost) and a fail on Normal and Challenge, except that each
// lifebuoy left (Normal has one) turns a touch into the Relaxed setback.
import type { Difficulty } from '../../balance/difficulty';
import { byDifficulty } from '../../balance/difficulty';
import type { RisingWaterBalance } from '../../balance/rising-water';
import {
  RISING_WATER_BALANCE,
  TENSION_RANGE,
  TOSS_CLEARANCE,
  TOSS_STUN_STEPS,
  TOSS_TIME_LOST_STEPS,
} from '../../balance/rising-water';
import { CAT_HEIGHT, CAT_WIDTH } from '../../balance/cat';
import type { Cat, ClimberEvent } from '../../cat/controller';
import { catFeetX, catFeetY, createCat, stepClimber } from '../../cat/controller';
import type { CanCollectedEvent, SetbackEvent, TimeLostEvent } from '../../framework/events';
import type { AttemptResult } from '../../framework/minigame';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { overlaps } from '../../math/rect';
import { createRng } from '../../math/rng';
import { bodyRect } from '../../physics/body';
import { isFree } from '../../physics/collide';
import type { Platform, PlatformPath } from '../../physics/platforms';
import { createPlatform, cycleSteps, movePlatforms, withPlatforms } from '../../physics/platforms';
import type { Solids } from '../../physics/solids';
import type { Wave, WavePhase } from './waves';
import { checkWaveTuning, waveAt } from './waves';
import type { Ledge, MoverDef } from './world';
import {
  CANS,
  canRect,
  CLIMBABLES,
  FLOOR_Y,
  HATCH,
  LEDGE_H,
  LEDGE_IDS,
  LEDGES,
  moversFor,
  SOLIDS,
  START_X,
  START_Y,
  travelStepsOf,
} from './world';

export type Phase = 'play' | 'cleared' | 'failed';

export interface RisingWaterState {
  readonly seed: number;
  readonly difficulty: Difficulty;
  steps: number;
  phase: Phase;
  cat: Cat;
  /** The moving pieces of this level (`moversFor`), with their phases rolled from the seed. */
  readonly movers: readonly MoverDef[];
  readonly paths: readonly PlatformPath[];
  /** One per mover, in the same order. */
  platforms: Platform[];
  /** The water now. */
  wave: Wave;
  /** Lifebuoys left. */
  lifebuoys: number;
  /** Times the water touched the cat (tossed or soaked). */
  touches: number;
  /** Steps left during which the tossed cat cannot be steered. */
  stun: number;
  /** One flag per can of `CANS`. */
  cans: boolean[];
}

export type RisingWaterEvent =
  | ClimberEvent
  | SetbackEvent
  | TimeLostEvent
  | CanCollectedEvent
  /** A wave starts to rumble (the 60-step announcement), rise or pause. */
  | { readonly type: 'waveRumble'; readonly wave: number; readonly waterY: number }
  | { readonly type: 'waveRise'; readonly wave: number; readonly waterY: number }
  | { readonly type: 'wavePause'; readonly wave: number; readonly waterY: number }
  /** The water touched the cat. */
  | { readonly type: 'splash'; readonly x: number; readonly y: number }
  | { readonly type: 'lifebuoyUsed'; readonly x: number; readonly y: number; readonly left: number }
  /** The cat is thrown from the water onto a ledge above it. */
  | {
      readonly type: 'catTossed';
      readonly fromX: number;
      readonly fromY: number;
      readonly x: number;
      readonly y: number;
    }
  /** The water got the cat for good: the attempt fails. */
  | { readonly type: 'soaked'; readonly x: number; readonly y: number }
  | { readonly type: 'hatchReached'; readonly x: number; readonly y: number };

/** Every event type the minigame emits (the view maps each to an effect or a sound). */
export const RISING_WATER_EVENT_TYPES: readonly RisingWaterEvent['type'][] = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'grabbed',
  'letGo',
  'waveRumble',
  'waveRise',
  'wavePause',
  'splash',
  'lifebuoyUsed',
  'catTossed',
  'setback',
  'timeLost',
  'soaked',
  'canCollected',
  'hatchReached',
];

export const tuningOf = (s: RisingWaterState): RisingWaterBalance =>
  byDifficulty(RISING_WATER_BALANCE, s.difficulty);

/** How each mover of the level moves; where it starts in its cycle is rolled from the seed. */
export function moverPaths(
  movers: readonly MoverDef[],
  tuning: RisingWaterBalance,
  seed: number,
): PlatformPath[] {
  const rng = createRng(seed);
  return movers.map((m) => {
    const speed = m.kind === 'crate' ? tuning.crateSpeed : tuning.platformSpeed;
    const path = {
      from: m.from,
      to: m.to,
      w: m.w,
      h: LEDGE_H,
      surface: m.surface,
      travelSteps: travelStepsOf(m, speed),
      restSteps: tuning.moverRestSteps,
      phase: 0,
    };
    return { ...path, phase: rng.fork(`mover:${m.id}`).int(0, cycleSteps(path) - 1) };
  });
}

export function createRisingWater(seed: number, difficulty: Difficulty): RisingWaterState {
  const tuning = byDifficulty(RISING_WATER_BALANCE, difficulty);
  checkWaveTuning(tuning);
  const movers = moversFor(difficulty);
  const paths = moverPaths(movers, tuning, seed);
  const platforms = paths.map((p) => createPlatform(p, 0));
  return {
    seed,
    difficulty,
    steps: 0,
    phase: 'play',
    cat: createCat(START_X, START_Y, withPlatforms(SOLIDS, platforms), {
      facing: 1,
      baseMode: 'climb',
    }),
    movers,
    paths,
    platforms,
    wave: waveAt(tuning, 0),
    lifebuoys: tuning.lifebuoys,
    touches: 0,
    stun: 0,
    cans: CANS.map(() => false),
  };
}

/** The static solids plus every moving piece where it is now. */
export const solidsOf = (s: RisingWaterState): Solids => withPlatforms(SOLIDS, s.platforms);

/** The water touches the cat: its feet are below the surface. */
export const inWater = (s: RisingWaterState): boolean => catFeetY(s.cat) > s.wave.waterY;

const WAVE_EVENT: Readonly<Record<Exclude<WavePhase, 'calm'>, RisingWaterEvent['type']>> = {
  rumble: 'waveRumble',
  rise: 'waveRise',
  pause: 'wavePause',
};

function stepWater(s: RisingWaterState, events: RisingWaterEvent[]): void {
  const before = s.wave;
  s.wave = waveAt(tuningOf(s), s.steps);
  const { phase, index, waterY } = s.wave;
  if (phase !== 'calm' && (phase !== before.phase || index !== before.index)) {
    const type = WAVE_EVENT[phase] as 'waveRumble' | 'waveRise' | 'wavePause';
    events.push({ type, wave: index, waterY });
  }
}

/**
 * The ledge a cat in the water is tossed onto: the lowest one whose top is at least
 * `TOSS_CLEARANCE` above the water (the nearest to the cat sideways on a tie), else the highest.
 */
export function tossLedge(waterY: number, x: number): Ledge {
  const dry = LEDGE_IDS.map((id) => LEDGES[id]).filter((l) => l.y <= waterY - TOSS_CLEARANCE);
  const pool = dry.length > 0 ? dry : [LEDGES.landing];
  const centre = (l: Ledge): number => l.x + l.w / 2;
  let best: Ledge | undefined;
  for (const l of pool) {
    if (
      best === undefined ||
      l.y > best.y ||
      (l.y === best.y && Math.abs(centre(l) - x) < Math.abs(centre(best) - x))
    ) {
      best = l;
    }
  }
  if (best === undefined) throw new Error('rising-water: no ledge');
  return best;
}

/** Where on `l` a cat coming from `x` lands: the nearest free spot, its hitbox on the ledge. */
function tossSpot(l: Ledge, x: number, solids: Solids): number {
  const half = CAT_WIDTH / 2;
  const lo = l.x + half;
  const hi = l.x + l.w - half;
  const wanted = Math.min(hi, Math.max(lo, x));
  for (let d = 0; d <= hi - lo; d += 4) {
    for (const at of [wanted - d, wanted + d]) {
      if (at < lo || at > hi) continue;
      const box = { x: at - half, y: l.y - CAT_HEIGHT, w: CAT_WIDTH, h: CAT_HEIGHT };
      if (isFree(solids, box)) return at;
    }
  }
  return wanted;
}

/** The water touched the cat: a toss (Relaxed, or a lifebuoy left) or a fail. */
function touch(s: RisingWaterState, events: RisingWaterEvent[]): void {
  const tuning = tuningOf(s);
  const from = { x: catFeetX(s.cat), y: catFeetY(s.cat) };
  s.touches++;
  events.push({ type: 'splash', ...from });
  if (tuning.touch === 'fail') {
    if (s.lifebuoys === 0) {
      s.phase = 'failed';
      events.push({ type: 'soaked', ...from });
      return;
    }
    s.lifebuoys--;
    events.push({ type: 'lifebuoyUsed', ...from, left: s.lifebuoys });
  }
  const solids = solidsOf(s);
  const l = tossLedge(s.wave.waterY, from.x);
  const x = tossSpot(l, from.x, solids);
  s.cat = createCat(x, l.y, solids, { facing: s.cat.facing, baseMode: 'climb' });
  s.stun = TOSS_STUN_STEPS;
  events.push(
    { type: 'catTossed', fromX: from.x, fromY: from.y, x, y: l.y },
    { type: 'setback', x, y: l.y },
    { type: 'timeLost', steps: TOSS_TIME_LOST_STEPS },
  );
}

/** Cans and the hatch, after the cat has moved. True when the cat reached the hatch. */
function collect(s: RisingWaterState, events: RisingWaterEvent[]): boolean {
  const rect = bodyRect(s.cat.body);
  CANS.forEach((can, index) => {
    if (!s.cans[index] && overlaps(rect, canRect(can))) {
      s.cans[index] = true;
      events.push({ type: 'canCollected', index, x: can.x, y: can.y });
    }
  });
  if (overlaps(rect, HATCH)) {
    s.phase = 'cleared';
    events.push({ type: 'hatchReached', x: catFeetX(s.cat), y: catFeetY(s.cat) });
    return true;
  }
  return false;
}

export function stepRisingWater(s: RisingWaterState, input: GameInput): RisingWaterEvent[] {
  const events: RisingWaterEvent[] = [];
  if (s.phase !== 'play') return events;
  s.steps++;
  stepWater(s, events);
  movePlatforms(s.platforms, s.paths, s.steps, [s.cat.body], SOLIDS);

  const steered = s.stun === 0;
  if (s.stun > 0) s.stun--;
  events.push(...stepClimber(s.cat, steered ? input : NO_INPUT, solidsOf(s), CLIMBABLES));

  // Out through the hatch first: a cat that reaches it is safe from the water in the same step.
  if (!collect(s, events) && inWater(s)) touch(s, events);
  return events;
}

export const catCentreX = (s: RisingWaterState): number => catFeetX(s.cat);

export function risingWaterResult(s: RisingWaterState): AttemptResult {
  const cleared = s.phase === 'cleared';
  return {
    cleared,
    cans: s.cans.filter(Boolean).length,
    cansTotal: CANS.length,
    mastery: cleared && s.touches === 0 && s.steps <= tuningOf(s).masterySteps,
    steps: s.steps,
    score: s.touches,
  };
}

/** How far up the shaft the cat is, from the floor (0) to the hatch (1): the HUD's goal bar. */
export function risingWaterProgress(s: RisingWaterState): number {
  if (s.phase === 'cleared') return 1;
  const climbed = (FLOOR_Y - catFeetY(s.cat)) / (FLOOR_Y - LEDGES.landing.y);
  return Math.min(1, Math.max(0, climbed));
}

/** How close the water is below the cat's feet, from 0 (far) to 1 (touching): for the music. */
export function risingWaterTension(s: RisingWaterState): number {
  const gap = s.wave.waterY - catFeetY(s.cat);
  return Math.min(1, Math.max(0, 1 - gap / TENSION_RANGE));
}
