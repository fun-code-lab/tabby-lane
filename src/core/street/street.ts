// The street (FR-3): the hub of the game. A flat pavement the cat walks along, with no hazards,
// markers at the places it can enter and a little ambient life (pigeons that hop off as the cat
// comes close, windows that light up and go dark). It is a simulation like a minigame: one step
// per `GameInput`, deterministic from its seed, events as plain data and a stable hash. The
// renderer reads it and never changes it.
//
// Pressing action while the cat stands at a place emits `enterPlace`; what happens then (the place
// card, the minigame) is up to the screens (P2.S11). Whether the place is open is not decided
// here either: the street never blocks the cat from asking.
import {
  GROUND_Y,
  LIT_WINDOWS,
  PIGEON_COUNT,
  PIGEON_FLY_MIN,
  PIGEON_FLY_PEAK,
  PIGEON_FLY_RANGE,
  PIGEON_FLY_STEPS,
  PIGEON_LINES,
  PIGEON_LINE_MIN,
  PIGEON_LINE_STEP,
  PIGEON_MARGIN,
  PIGEON_SCARE_RADIUS,
  PLACE_REACH,
  START_X,
  STREET_W,
  WINDOW_TOGGLE_MIN,
  WINDOW_TOGGLE_RANGE,
} from '../balance/street';
import type { Cat, CatEvent } from '../cat/controller';
import { catFeetX, catFeetY, createCat, stepCat } from '../cat/controller';
import type { SimEvent } from '../framework/events';
import type { GameInput } from '../game-input';
import { hashData, hashString } from '../math/hash';
import { createRng } from '../math/rng';
import { createSolids, type Solids } from '../physics/solids';
import type { PlaceDef, PlaceId } from './places';
import { placeById, placesOnStreet } from './places';

/** The cat asks to enter `place` (action pressed within reach of it). */
export interface EnterPlaceEvent extends SimEvent {
  readonly type: 'enterPlace';
  readonly place: PlaceId;
  readonly x: number;
  readonly y: number;
}

/** A pigeon takes off because the cat came close. */
export interface PigeonFlewEvent extends SimEvent {
  readonly type: 'pigeonFlew';
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export type StreetEvent = CatEvent | EnterPlaceEvent | PigeonFlewEvent;

/** Every event type a street step can emit (the renderer and audio give each a cue). */
export const STREET_EVENT_TYPES = [
  'jumped',
  'landed',
  'crouched',
  'action',
  'enterPlace',
  'pigeonFlew',
] as const satisfies readonly StreetEvent['type'][];

export interface Pigeon {
  readonly id: number;
  /** Position on the pavement (the feet line); `lift` is how far it is above it. */
  x: number;
  readonly y: number;
  lift: number;
  facing: 1 | -1;
  phase: 'peck' | 'fly';
  /** Steps in the current phase. */
  t: number;
  fromX: number;
  toX: number;
  /** Flights so far: the seed of the next landing spot. */
  flights: number;
}

export interface StreetWindow {
  lit: boolean;
  /** The step at which the light changes. */
  nextToggle: number;
}

export interface StreetState {
  readonly seed: number;
  readonly width: number;
  steps: number;
  readonly cat: Cat;
  readonly pigeons: Pigeon[];
  readonly windows: StreetWindow[];
  /** The places of this street, left to right. */
  readonly places: readonly PlaceDef[];
  /** The place the cat is within reach of, or `null`. */
  nearPlace: PlaceId | null;
  /** Ground and the two ends of the street; not part of the hash (it never changes). */
  readonly solids: Solids;
}

export interface StreetOptions {
  readonly seed: number;
  /** Put the cat in front of this place (after leaving a minigame); default the start. */
  readonly at?: PlaceId | null;
  /** Length of the street in px; default `STREET_W`. */
  readonly width?: number;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** The ground and a wall at each end: the cat cannot leave the street. */
export function streetSolids(width: number): Solids {
  const tall = 800;
  return createSolids([
    { x: 0, y: GROUND_Y, w: width, h: 64, surface: 'stone' },
    { x: -32, y: GROUND_Y - tall, w: 32, h: tall + 64, surface: 'stone' },
    { x: width, y: GROUND_Y - tall, w: 32, h: tall + 64, surface: 'stone' },
  ]);
}

function createPigeons(seed: number, width: number, catX: number): Pigeon[] {
  const rng = createRng(seed).fork('pigeons');
  const band = (width - 2 * PIGEON_MARGIN) / PIGEON_COUNT;
  const keepAway = PIGEON_SCARE_RADIUS + 16;
  return Array.from({ length: PIGEON_COUNT }, (_unused, id): Pigeon => {
    let x = Math.round(PIGEON_MARGIN + band * id + rng.int(0, Math.floor(band) - 1));
    // Not right under the cat's paws at the start: they would fly off before it is seen.
    if (Math.abs(x - catX) < keepAway) x = catX + keepAway * (x >= catX ? 1 : -1);
    x = clamp(x, PIGEON_MARGIN, width - PIGEON_MARGIN);
    return {
      id,
      x,
      y: PIGEON_LINE_MIN + PIGEON_LINE_STEP * rng.int(0, PIGEON_LINES - 1),
      lift: 0,
      facing: rng.int(0, 1) === 0 ? 1 : -1,
      phase: 'peck',
      t: 0,
      fromX: x,
      toX: x,
      flights: 0,
    };
  });
}

const toggleAfter = (seed: number, index: number, step: number): number =>
  step + WINDOW_TOGGLE_MIN + (hashString(`${seed}:w${index}:${step}`) % (WINDOW_TOGGLE_RANGE + 1));

function createWindows(seed: number): StreetWindow[] {
  return Array.from({ length: LIT_WINDOWS }, (_unused, index) => ({
    lit: (hashString(`${seed}:lit${index}`) & 1) === 1,
    nextToggle: toggleAfter(seed, index, 0),
  }));
}

/** A new street with the cat at the start, or in front of `options.at`. */
export function createStreet(options: StreetOptions): StreetState {
  const width = options.width ?? STREET_W;
  const places = placesOnStreet(width);
  const target =
    options.at == null ? undefined : places.find((place) => place.id === options.at)?.x;
  const startX = target ?? START_X;
  const solids = streetSolids(width);
  return {
    seed: options.seed,
    width,
    steps: 0,
    cat: createCat(startX, GROUND_Y, solids),
    pigeons: createPigeons(options.seed, width, startX),
    windows: createWindows(options.seed),
    places,
    nearPlace: placeAt(places, startX),
    solids,
  };
}

/** The place whose x is nearest to `x` and within reach, or `null`. */
export function placeAt(places: readonly PlaceDef[], x: number): PlaceId | null {
  let best: PlaceDef | null = null;
  let bestDistance = PLACE_REACH + 1;
  for (const place of places) {
    const distance = Math.abs(place.x - x);
    if (distance < bestDistance) {
      best = place;
      bestDistance = distance;
    }
  }
  return best === null ? null : best.id;
}

function flightTarget(state: StreetState, pigeon: Pigeon, catX: number): number {
  const h = hashString(`${state.seed}:p${pigeon.id}:${pigeon.flights}`);
  const distance = PIGEON_FLY_MIN + (h % (PIGEON_FLY_RANGE + 1));
  let direction = pigeon.x > catX ? 1 : pigeon.x < catX ? -1 : (h >>> 8) & 1 ? 1 : -1;
  const lo = PIGEON_MARGIN;
  const hi = state.width - PIGEON_MARGIN;
  // Away from the cat, unless the end of the street is in the way.
  if (pigeon.x + direction * distance < lo || pigeon.x + direction * distance > hi) {
    direction = -direction;
  }
  return clamp(pigeon.x + direction * distance, lo, hi);
}

function stepPigeons(state: StreetState, events: StreetEvent[]): void {
  const catX = catFeetX(state.cat);
  for (const pigeon of state.pigeons) {
    if (pigeon.phase === 'peck') {
      pigeon.t++;
      if (Math.abs(pigeon.x - catX) < PIGEON_SCARE_RADIUS) {
        pigeon.phase = 'fly';
        pigeon.t = 0;
        pigeon.fromX = pigeon.x;
        pigeon.toX = flightTarget(state, pigeon, catX);
        pigeon.facing = pigeon.toX >= pigeon.fromX ? 1 : -1;
        events.push({ type: 'pigeonFlew', id: pigeon.id, x: pigeon.x, y: pigeon.y });
      }
      continue;
    }
    pigeon.t++;
    const u = pigeon.t / PIGEON_FLY_STEPS;
    if (u >= 1) {
      pigeon.phase = 'peck';
      pigeon.t = 0;
      pigeon.x = pigeon.toX;
      pigeon.lift = 0;
      pigeon.flights++;
    } else {
      pigeon.x = pigeon.fromX + (pigeon.toX - pigeon.fromX) * u;
      pigeon.lift = 4 * PIGEON_FLY_PEAK * u * (1 - u);
    }
  }
}

function stepWindows(state: StreetState): void {
  state.windows.forEach((window, index) => {
    if (state.steps < window.nextToggle) return;
    window.lit = !window.lit;
    window.nextToggle = toggleAfter(state.seed, index, state.steps);
  });
}

/** One step with `input`: the cat moves, the ambient life goes on. Returns what happened. */
export function stepStreet(state: StreetState, input: GameInput): StreetEvent[] {
  const events: StreetEvent[] = stepCat(state.cat, input, state.solids);
  state.steps++;
  const x = catFeetX(state.cat);
  state.nearPlace = placeAt(state.places, x);
  if (input.actionPressed && state.nearPlace !== null) {
    events.push({
      type: 'enterPlace',
      place: state.nearPlace,
      x: placeById(state.nearPlace).x,
      y: catFeetY(state.cat),
    });
  }
  stepPigeons(state, events);
  stepWindows(state);
  return events;
}

/** Stable hash of everything that moves (FR-9). */
export function hashStreet(state: StreetState): string {
  return hashData({
    seed: state.seed,
    steps: state.steps,
    cat: state.cat,
    pigeons: state.pigeons,
    windows: state.windows,
    nearPlace: state.nearPlace,
  });
}
