// Section 1 of Vet Escape (FR-22): the waiting room, stealth by sight (SPEC §6.5). The parrot and
// the receptionist look one way, then the other, on schedules rolled from the seed; every turn is
// telegraphed (the old cone still sees for `TURN_TELEGRAPH_STEPS`, then flips). The rabbit in its
// carrier looks left only, dozes off and wakes again; its ears go up `RABBIT_STIR_STEPS` before its
// cone comes back. Nobody reacts to the cat: a watcher whose meter fills catches it. Plain data
// only, so a state can be cloned and hashed.
import type { LookerTuning, Range, RabbitTuning, VetEscapeBalance } from '../../balance/vet-escape';
import { RABBIT_STIR_STEPS, TURN_TELEGRAPH_STEPS } from '../../balance/vet-escape';
import type { Cat, CatEvent } from '../../cat/controller';
import type { GameInput } from '../../game-input';
import { createCat, stepCat } from '../../cat/controller';
import { createRng } from '../../math/rng';
import { bodyRect } from '../../physics/body';
import type { Cone, Facing } from '../../stealth/cone';
import { createCone } from '../../stealth/cone';
import type { DetectionEvent, Meter } from '../../stealth/detection';
import { createMeter, observe, stepMeter } from '../../stealth/detection';
import type { Concealment, Hider, HidingSpot } from '../../stealth/hides';
import { concealment, createSpot } from '../../stealth/hides';
import type { WatcherDef, WatcherId } from './world';
import {
  FLOOR_Y,
  PARROT,
  RABBIT,
  RABBIT_FACING,
  RECEPTIONIST,
  WAITING_EXIT_X,
  WAITING_OCCLUDERS,
  WAITING_SOLIDS,
  WAITING_SPOTS,
  WAITING_START_X,
} from './world';

/**
 * `look`: its cone sees. `turn`: the turn is under way (the old cone still sees). `doze`: the
 * rabbit is asleep (no cone). `stir`: its ears are up, it is about to wake (no cone yet).
 */
export type WatcherAction = 'look' | 'turn' | 'doze' | 'stir';

export interface Watcher {
  readonly id: WatcherId;
  facing: Facing;
  action: WatcherAction;
  /** Looks (or naps) rolled so far: each roll is forked from the seed by this number. */
  phase: number;
  /** Steps spent in the current look or nap, and how long it lasts. */
  phaseStep: number;
  phaseLength: number;
  meter: Meter;
}

export interface WaitingRoom {
  readonly kind: 'waiting';
  /** Seed of this try at the room (`roomSeed`): every schedule in it is rolled from it. */
  readonly seed: number;
  /** Parrot, receptionist, rabbit. */
  watchers: Watcher[];
  spots: HidingSpot[];
  /** How well the cat is hidden after the last step, and by which spot. */
  cover: Concealment;
  coverSpot: string | null;
}

export type WaitingEvent =
  | CatEvent
  | DetectionEvent
  | { readonly type: 'turnStart'; readonly watcher: WatcherId; readonly facing: Facing }
  | { readonly type: 'turned'; readonly watcher: WatcherId; readonly facing: Facing }
  | { readonly type: 'dozed'; readonly watcher: 'rabbit' }
  | { readonly type: 'stirred'; readonly watcher: 'rabbit' }
  | { readonly type: 'woke'; readonly watcher: 'rabbit' }
  | { readonly type: 'hid'; readonly spot: string };

export const WATCHER_DEFS: readonly WatcherDef[] = [PARROT, RECEPTIONIST, RABBIT];

export function watcherDef(id: WatcherId): WatcherDef {
  const def = WATCHER_DEFS.find((d) => d.id === id);
  if (def === undefined) throw new Error(`vet-escape: no watcher "${id}"`);
  return def;
}

const roll = (seed: number, label: string, [min, max]: Range): number =>
  createRng(seed).fork(`vet-escape:${label}`).int(min, max);

function lookerTuning(id: 'parrot' | 'receptionist', t: VetEscapeBalance): LookerTuning {
  return id === 'parrot' ? t.parrot : t.receptionist;
}

/** Throws on a waiting-room table the rules cannot play: every look must outlast its telegraph. */
export function checkWaitingTuning(t: VetEscapeBalance): void {
  const range = ([min, max]: Range, least: number): boolean =>
    Number.isInteger(min) && Number.isInteger(max) && min >= least && max >= min;
  const ok =
    range(t.parrot.look, TURN_TELEGRAPH_STEPS + 1) &&
    range(t.receptionist.look, TURN_TELEGRAPH_STEPS + 1) &&
    range(t.rabbit.awake, 1) &&
    range(t.rabbit.dozing, RABBIT_STIR_STEPS + 1);
  if (!ok) throw new Error('vet-escape: bad waiting-room tuning');
}

function createLooker(id: 'parrot' | 'receptionist', seed: number, t: VetEscapeBalance): Watcher {
  const facing: Facing = createRng(seed).fork(`vet-escape:${id}:facing`).next() < 0.5 ? 1 : -1;
  return {
    id,
    facing,
    action: 'look',
    phase: 0,
    phaseStep: 0,
    phaseLength: roll(seed, `${id}:0`, lookerTuning(id, t).look),
    meter: createMeter(),
  };
}

/** The rabbit starts awake: the cat meets it on its first walk past only if it is quick. */
function createRabbit(seed: number, t: RabbitTuning): Watcher {
  return {
    id: 'rabbit',
    facing: RABBIT_FACING,
    action: 'look',
    phase: 0,
    phaseStep: 0,
    phaseLength: roll(seed, 'rabbit:0', t.awake),
    meter: createMeter(),
  };
}

export function createWaitingRoom(seed: number, t: VetEscapeBalance): WaitingRoom {
  return {
    kind: 'waiting',
    seed,
    watchers: [
      createLooker('parrot', seed, t),
      createLooker('receptionist', seed, t),
      createRabbit(seed, t.rabbit),
    ],
    spots: WAITING_SPOTS.map(createSpot),
    cover: 'exposed',
    coverSpot: null,
  };
}

export const createWaitingCat = (solids = WAITING_SOLIDS): Cat =>
  createCat(WAITING_START_X, FLOOR_Y, solids, { facing: 1 });

/** The watcher's cone this step, or `null` while it sees nothing (the rabbit dozing). */
export function coneOf(w: Watcher, t: VetEscapeBalance): Cone | null {
  if (w.action === 'doze' || w.action === 'stir') return null;
  const def = watcherDef(w.id);
  const shape = w.id === 'rabbit' ? t.rabbit.cone : lookerTuning(w.id, t).cone;
  return createCone({ x: def.x, y: def.eyeY }, w.facing, shape);
}

function stepLooker(
  w: Watcher,
  id: 'parrot' | 'receptionist',
  seed: number,
  t: VetEscapeBalance,
): WaitingEvent | null {
  w.phaseStep++;
  if (w.action === 'look' && w.phaseStep >= w.phaseLength - TURN_TELEGRAPH_STEPS) {
    w.action = 'turn';
    return { type: 'turnStart', watcher: id, facing: w.facing === 1 ? -1 : 1 };
  }
  if (w.phaseStep < w.phaseLength) return null;
  w.facing = w.facing === 1 ? -1 : 1;
  w.action = 'look';
  w.phase++;
  w.phaseStep = 0;
  w.phaseLength = roll(seed, `${id}:${w.phase}`, lookerTuning(id, t).look);
  return { type: 'turned', watcher: id, facing: w.facing };
}

/** Awake → dozing (the last `RABBIT_STIR_STEPS` of the nap are `stir`) → awake. */
function stepRabbit(w: Watcher, seed: number, t: RabbitTuning): WaitingEvent | null {
  w.phaseStep++;
  if (w.action === 'doze' && w.phaseStep >= w.phaseLength - RABBIT_STIR_STEPS) {
    w.action = 'stir';
    return { type: 'stirred', watcher: 'rabbit' };
  }
  if (w.phaseStep < w.phaseLength) return null;
  w.phase++;
  w.phaseStep = 0;
  if (w.action === 'look') {
    w.action = 'doze';
    w.phaseLength = roll(seed, `rabbit:${w.phase}`, t.dozing);
    return { type: 'dozed', watcher: 'rabbit' };
  }
  w.action = 'look';
  w.phaseLength = roll(seed, `rabbit:${w.phase}`, t.awake);
  return { type: 'woke', watcher: 'rabbit' };
}

/** Advances every watcher's schedule by one step (never depends on the cat). */
export function stepWatchers(room: WaitingRoom, t: VetEscapeBalance): WaitingEvent[] {
  const { seed } = room;
  const events: WaitingEvent[] = [];
  for (const w of room.watchers) {
    const e = w.id === 'rabbit' ? stepRabbit(w, seed, t.rabbit) : stepLooker(w, w.id, seed, t);
    if (e !== null) events.push(e);
  }
  return events;
}

export function hiderOf(cat: Cat): Hider {
  const { body } = cat;
  return {
    rect: bodyRect(body),
    facing: cat.facing,
    crouched: cat.crouched,
    moving: body.vx !== 0 || body.vy !== 0,
  };
}

/** What happened in a step of a section, besides its events. */
export type SectionOutcome =
  | { readonly kind: 'none' }
  | { readonly kind: 'caught'; readonly cause: string }
  | { readonly kind: 'exit' };

/**
 * One step of the waiting room: the cat moves, the watchers follow their schedules, then every
 * meter fills or drains. A full meter catches the cat; the storeroom door is the exit.
 */
export function stepWaitingRoom(
  room: WaitingRoom,
  cat: Cat,
  input: GameInput,
  t: VetEscapeBalance,
  events: WaitingEvent[],
): SectionOutcome {
  events.push(...stepCat(cat, input, WAITING_SOLIDS));
  events.push(...stepWatchers(room, t));
  const hider = hiderOf(cat);
  const cover = concealment(hider, room.spots);
  if (cover.level === 'hidden' && cover.spot !== null && room.cover !== 'hidden') {
    events.push({ type: 'hid', spot: cover.spot.id });
  }
  room.cover = cover.level;
  room.coverSpot = cover.spot?.id ?? null;
  let caughtBy: WatcherId | null = null;
  for (const w of room.watchers) {
    const cone = coneOf(w, t);
    const sight = cone === null ? null : observe(cone, hider, cover, WAITING_OCCLUDERS);
    const meterEvents = stepMeter(w.meter, sight, t.detection, w.id);
    events.push(...meterEvents);
    if (caughtBy === null && meterEvents.some((e) => e.type === 'caught')) caughtBy = w.id;
  }
  if (caughtBy !== null) return { kind: 'caught', cause: caughtBy };
  if (hider.rect.x + hider.rect.w / 2 >= WAITING_EXIT_X) return { kind: 'exit' };
  return { kind: 'none' };
}

/** The fullest meter of the room, 0..1 (the music's tension). */
export const waitingTension = (room: WaitingRoom): number =>
  room.watchers.reduce((top, w) => Math.max(top, w.meter.level), 0);
