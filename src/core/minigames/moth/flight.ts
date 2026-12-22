// How moths and leaves move in Moth and Lamp (FR-19). Nothing here depends on the cat: a moth's
// path comes from the loop table and the seed only, so it can be read (and foreseen) by a player.
//
// A moth flies legs. On a loop leg its guide point travels round one of `LOOPS` at the moth's
// speed for a rolled number of laps, either way round; then a glide leg takes it in a straight
// line to the nearest point of another loop. Its jitter offset wanders slowly towards a new
// rolled point every `JITTER_STEPS`, so the flight is erratic but stays close to the path. The
// moth moves to guide + jitter, kept inside `LAMP_AREA`, never faster than `mothMaxStep`.
//
// Leaves fall from the top of the screen at a rolled x, swaying from side to side, until they
// reach the pavement. They look like moths in the dark (decoys) but are worth nothing.
import type { MothBalance } from '../../balance/moth';
import { JITTER_SPEED, JITTER_STEPS, LEAF_SWAY, LEAF_SWAY_RATE } from '../../balance/moth';
import type { Rect } from '../../math/rect';
import type { Rng } from '../../math/rng';
import { createRng } from '../../math/rng';
import { CIRCLE_STEPS, circleSin } from '../../math/tables';
import type { Point } from './world';
import {
  GROUND_Y,
  LAMP_AREA,
  LEAF_SIZE,
  LEAF_TOP,
  LOOP_LENGTHS,
  LOOP_POINTS,
  LOOP_SEGMENTS,
  LOOPS,
  MOTH_SIZE,
} from './world';

export type MothLeg =
  | {
      readonly kind: 'loop';
      /** Index in `LOOPS`. */
      readonly loop: number;
      /** The guide is `f` of the way from point `k` to the next point in direction `dir`. */
      k: number;
      f: number;
      readonly dir: 1 | -1;
      /** Distance still to fly on this loop. */
      left: number;
    }
  | {
      readonly kind: 'glide';
      /** Where the glide ends: point `k` of loop `loop`, which the moth then flies. */
      readonly loop: number;
      readonly k: number;
    };

export interface Moth {
  /** Which of the level's moths this is; a caught moth is replaced in the same slot. */
  readonly slot: number;
  /** Moths flown in this slot before this one. */
  gen: number;
  /** False between being caught and the next moth flying in. */
  flying: boolean;
  /** While not flying: steps before the next moth flies in. */
  respawn: number;
  /** Steps this moth has flown. */
  age: number;
  /** Centre of the moth. */
  x: number;
  y: number;
  /** The point on its path (without jitter). */
  gx: number;
  gy: number;
  /** Jitter offset, and the offset it wanders towards. */
  jx: number;
  jy: number;
  jtx: number;
  jty: number;
  /** Legs this moth has started (each leg's rolls come from its number). */
  legs: number;
  leg: MothLeg;
}

export interface Leaf {
  /** Leaves fallen so far in this attempt, before this one. */
  readonly id: number;
  /** The line it falls along, and where its sway starts (a circle-table sample). */
  readonly x0: number;
  readonly sway0: number;
  age: number;
  x: number;
  y: number;
}

export interface Flight {
  moths: Moth[];
  leaves: Leaf[];
  /** Leaves fallen so far. */
  leafCount: number;
  /** Steps before the next leaf falls (unused on a level without leaves). */
  nextLeaf: number;
}

export type FlightEvent =
  | { readonly type: 'mothArrived'; readonly slot: number; readonly x: number; readonly y: number }
  | { readonly type: 'leafFell'; readonly leaf: number; readonly x: number; readonly y: number }
  | { readonly type: 'leafLanded'; readonly leaf: number; readonly x: number; readonly y: number };

/** How far a moth may move in one step: its speed along the path plus the jitter's drift. */
export const mothMaxStep = (t: MothBalance): number => t.mothSpeed + 2 * JITTER_SPEED;

const roll = (seed: number, label: string): Rng => createRng(seed).fork(label);
const within = (rng: Rng, [min, max]: readonly [number, number]): number =>
  min + rng.next() * (max - min);

/** The point of `rect` nearest to `x`, `y`. */
export function clampTo(rect: Rect, x: number, y: number): Point {
  return {
    x: Math.min(rect.x + rect.w, Math.max(rect.x, x)),
    y: Math.min(rect.y + rect.h, Math.max(rect.y, y)),
  };
}

export const mothRect = (m: Pick<Moth, 'x' | 'y'>): Rect => ({
  x: m.x - MOTH_SIZE / 2,
  y: m.y - MOTH_SIZE / 2,
  w: MOTH_SIZE,
  h: MOTH_SIZE,
});

export const leafRect = (l: Pick<Leaf, 'x' | 'y'>): Rect => ({
  x: l.x - LEAF_SIZE / 2,
  y: l.y - LEAF_SIZE / 2,
  w: LEAF_SIZE,
  h: LEAF_SIZE,
});

/** The sample of loop `loop` nearest to `x`, `y`. */
export function nearestSample(loop: number, x: number, y: number): number {
  const points = LOOP_POINTS[loop] ?? [];
  let best = 0;
  let bestD = Infinity;
  points.forEach((p, k) => {
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) {
      best = k;
      bestD = d;
    }
  });
  return best;
}

const point = (loop: number, k: number): Point =>
  LOOP_POINTS[loop]?.[((k % CIRCLE_STEPS) + CIRCLE_STEPS) % CIRCLE_STEPS] ?? { x: 0, y: 0 };

/** Starts a loop leg on point `k` of `loop`: rolls the direction and the laps. */
function startLoop(m: Moth, seed: number, t: MothBalance, loop: number, k: number): void {
  const rng = roll(seed, `moth:${String(m.slot)}:${String(m.gen)}:leg:${String(m.legs)}`);
  m.legs++;
  const dir = rng.next() < 0.5 ? 1 : -1;
  const left = within(rng, t.laps) * (LOOP_LENGTHS[loop] ?? 0);
  m.leg = { kind: 'loop', loop, k, f: 0, dir, left };
}

/**
 * Starts a glide to the nearest point of another loop (rolled), from where the guide is. After a
 * high loop by the bulb the next one is always low, so every moth comes down within reach again;
 * after a low one, high and low are equally likely.
 */
function startGlide(m: Moth, seed: number): void {
  const rng = roll(seed, `moth:${String(m.slot)}:${String(m.gen)}:leg:${String(m.legs)}`);
  m.legs++;
  const current = m.leg.kind === 'loop' ? m.leg.loop : -1;
  const wasHigh = LOOPS[current]?.high ?? true;
  const high = !wasHigh && rng.next() < 0.5;
  const choices = LOOPS.map((_, i) => i).filter((i) => i !== current && LOOPS[i]?.high === high);
  const loop = rng.pick(choices);
  m.leg = { kind: 'glide', loop, k: nearestSample(loop, m.gx, m.gy) };
}

/** A new moth in `slot`, already flying round a rolled loop from a rolled point. */
export function createMoth(slot: number, seed: number, t: MothBalance): Moth {
  const rng = roll(seed, `moth:${String(slot)}:start`);
  const loop = rng.int(0, LOOPS.length - 1);
  const k = rng.int(0, CIRCLE_STEPS - 1);
  const p = point(loop, k);
  const m: Moth = {
    slot,
    gen: 0,
    flying: true,
    respawn: 0,
    age: 0,
    x: p.x,
    y: p.y,
    gx: p.x,
    gy: p.y,
    jx: 0,
    jy: 0,
    jtx: 0,
    jty: 0,
    legs: 0,
    leg: { kind: 'glide', loop, k },
  };
  startLoop(m, seed, t, loop, k);
  return m;
}

/** Takes a caught moth out of the air; the next one flies in after a rolled delay. */
export function removeMoth(m: Moth, seed: number, t: MothBalance): void {
  m.flying = false;
  m.respawn = Math.round(
    within(roll(seed, `moth:${String(m.slot)}:${String(m.gen)}:out`), t.respawnSteps),
  );
}

/** The next moth of a slot flies in from the dark at the left or right edge of the lamp area. */
function flyIn(m: Moth, seed: number): void {
  m.gen++;
  const rng = roll(seed, `moth:${String(m.slot)}:${String(m.gen)}:in`);
  const a = LAMP_AREA;
  const x = rng.next() < 0.5 ? a.x : a.x + a.w;
  const y = a.y + 40 + rng.next() * (a.h - 80);
  Object.assign(m, { flying: true, age: 0, x, y, gx: x, gy: y, jx: 0, jy: 0, jtx: 0, jty: 0 });
  m.legs = 0;
  m.leg = { kind: 'glide', loop: -1, k: 0 };
  startGlide(m, seed);
}

/** Moves the guide `d` along a loop leg; returns true when the leg's distance is flown. */
function flyLoop(m: Moth, leg: Extract<MothLeg, { kind: 'loop' }>, d: number): boolean {
  const segs = LOOP_SEGMENTS[leg.loop] ?? [];
  let rest = Math.min(d, leg.left);
  leg.left -= rest;
  while (rest > 0) {
    const seg = leg.dir === 1 ? leg.k : (leg.k - 1 + CIRCLE_STEPS) % CIRCLE_STEPS;
    const len = segs[seg] ?? 0;
    const toNext = len * (1 - leg.f);
    if (len > 0 && rest < toNext) {
      leg.f += rest / len;
      rest = 0;
    } else {
      rest -= toNext;
      leg.k = (leg.k + leg.dir + CIRCLE_STEPS) % CIRCLE_STEPS;
      leg.f = 0;
    }
  }
  const from = point(leg.loop, leg.k);
  const to = point(leg.loop, leg.k + leg.dir);
  m.gx = from.x + (to.x - from.x) * leg.f;
  m.gy = from.y + (to.y - from.y) * leg.f;
  return leg.left <= 0;
}

const approach = (v: number, target: number, rate: number): number =>
  v < target ? Math.min(target, v + rate) : Math.max(target, v - rate);

/**
 * One step of a moth. `steady` (for a player's guess) keeps the moth on its loop for ever and its
 * jitter where it is.
 */
export function advanceMoth(
  m: Moth,
  seed: number,
  t: MothBalance,
  events: FlightEvent[] = [],
  steady = false,
): FlightEvent[] {
  if (!m.flying) {
    if (--m.respawn <= 0) {
      flyIn(m, seed);
      events.push({ type: 'mothArrived', slot: m.slot, x: m.x, y: m.y });
    }
    return events;
  }
  m.age++;
  const leg = m.leg;
  if (leg.kind === 'glide') {
    const target = point(leg.loop, leg.k);
    const dx = target.x - m.gx;
    const dy = target.y - m.gy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist <= t.mothSpeed) {
      m.gx = target.x;
      m.gy = target.y;
      startLoop(m, seed, t, leg.loop, leg.k);
    } else {
      m.gx += (dx / dist) * t.mothSpeed;
      m.gy += (dy / dist) * t.mothSpeed;
    }
  } else if (steady) {
    leg.left = Infinity;
    flyLoop(m, leg, t.mothSpeed);
  } else if (flyLoop(m, leg, t.mothSpeed)) {
    startGlide(m, seed);
  }

  if (!steady && m.age % JITTER_STEPS === 1) {
    const rng = roll(seed, `moth:${String(m.slot)}:${String(m.gen)}:jitter:${String(m.age)}`);
    m.jtx = (rng.next() * 2 - 1) * t.jitter;
    m.jty = (rng.next() * 2 - 1) * t.jitter;
  }
  m.jx = approach(m.jx, m.jtx, JITTER_SPEED);
  m.jy = approach(m.jy, m.jty, JITTER_SPEED);

  const want = clampTo(LAMP_AREA, m.gx + m.jx, m.gy + m.jy);
  const dx = want.x - m.x;
  const dy = want.y - m.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const max = mothMaxStep(t);
  const k = dist > max ? max / dist : 1;
  const at = clampTo(LAMP_AREA, m.x + dx * k, m.y + dy * k);
  m.x = at.x;
  m.y = at.y;
  return events;
}

/** Rolls when the leaf after `count` falls, as steps from now. */
function leafDelay(seed: number, count: number, every: readonly [number, number]): number {
  return Math.round(within(roll(seed, `leaf:${String(count)}:wait`), every));
}

export function createFlight(seed: number, t: MothBalance): Flight {
  return {
    moths: Array.from({ length: t.moths }, (_, slot) => createMoth(slot, seed, t)),
    leaves: [],
    leafCount: 0,
    nextLeaf: t.leafEvery === null ? 0 : leafDelay(seed, 0, t.leafEvery),
  };
}

function swayX(leaf: Leaf): number {
  return leaf.x0 + LEAF_SWAY * circleSin(leaf.sway0 + leaf.age * LEAF_SWAY_RATE);
}

/** One step of the leaves: they fall and sway; one lands; a new one may start falling. */
export function advanceLeaves(
  flight: Flight,
  seed: number,
  t: MothBalance,
  events: FlightEvent[] = [],
): FlightEvent[] {
  const kept: Leaf[] = [];
  for (const leaf of flight.leaves) {
    leaf.age++;
    leaf.y += t.leafFall;
    leaf.x = swayX(leaf);
    if (leaf.y + LEAF_SIZE / 2 >= GROUND_Y) {
      events.push({ type: 'leafLanded', leaf: leaf.id, x: leaf.x, y: leaf.y });
    } else {
      kept.push(leaf);
    }
  }
  flight.leaves = kept;
  if (t.leafEvery !== null && --flight.nextLeaf <= 0) {
    const rng = roll(seed, `leaf:${String(flight.leafCount)}`);
    const a = LAMP_AREA;
    const leaf: Leaf = {
      id: flight.leafCount,
      x0: a.x + LEAF_SWAY + rng.next() * (a.w - 2 * LEAF_SWAY),
      sway0: rng.int(0, CIRCLE_STEPS - 1),
      age: 0,
      x: 0,
      y: LEAF_TOP,
    };
    leaf.x = swayX(leaf);
    flight.leaves.push(leaf);
    flight.leafCount++;
    flight.nextLeaf = leafDelay(seed, flight.leafCount, t.leafEvery);
    events.push({ type: 'leafFell', leaf: leaf.id, x: leaf.x, y: leaf.y });
  }
  return events;
}

/** One step of everything in the air. */
export function advanceFlight(
  flight: Flight,
  seed: number,
  t: MothBalance,
  events: FlightEvent[] = [],
): FlightEvent[] {
  for (const m of flight.moths) advanceMoth(m, seed, t, events);
  advanceLeaves(flight, seed, t, events);
  return events;
}
