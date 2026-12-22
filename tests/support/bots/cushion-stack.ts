// Bot for Cushion Tower (SPEC §8): a breadth-first search over push states, then a platformer that
// carries the plan out with the real controls.
//
// The search sees a room as the places a cat can stand — `Spot`s: a height and a run of feet
// positions, joined by walks, jumps (up to `JUMP_UP` px) and drops off an edge — and the bodies
// where they rest. A move of the search is one push (one cell); a state is where every body rests
// plus the spots the cat can reach. Every state reachable from the start is explored once per room
// and the pushes left to the treat are counted backwards from the states where the cat can reach
// it, so any state the bot finds itself in has a known best push (and par is the start's count).
//
// - `perfect` makes the best push each time (several cells of one push in a row when the plan has
//   them), takes every can it can reach on the way, then the treat.
// - `reasonable` thinks for 12 + 0–24 seeded steps (SPEC §8) before each decision and sometimes
//   gets it wrong (its "aim noise"): a push off the plan, or one cell too many. A wrong push can
//   leave the room unsolvable (a body pushed into a corner cannot be pulled back); it then waits
//   for the owner. It skips the cans.
// Every jump and drop is first played on a copy of the state, and another take-off is tried when
// it does not land where the search said, so the plan is carried out by the real physics.
import type { CushionLayoutId } from '../../../src/core/balance/cushion-stack';
import { CUSHION_STACK_BALANCE } from '../../../src/core/balance/cushion-stack';
import type { Difficulty } from '../../../src/core/balance/difficulty';
import { CAT_GRAVITY, CAT_MAX_FALL, PLATFORM_MOVE } from '../../../src/core/balance/cat';
import { catFeetX, catFeetY } from '../../../src/core/cat/controller';
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import { createRng } from '../../../src/core/math/rng';
import type { Rect } from '../../../src/core/math/rect';
import { atRest, PUSH_CELL } from '../../../src/core/physics/push';
import type { CushionStackState, Layout } from '../../../src/core/minigames/cushion-stack';
import {
  BODY_SIZE,
  CAN_SIZE,
  createBodies,
  FLOOR_Y,
  LAYOUTS,
  layoutOf,
  layoutSolids,
  ROOM_W,
  stepCushionStack,
  TREAT_W,
} from '../../../src/core/minigames/cushion-stack';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };

/** Half the cat's hitbox width (`CAT_WIDTH` / 2) and its standing height. */
const HALF = 10;
const CAT_H = 16;
/** Highest step up the search lets the cat jump (a full jump rises 39.2 px). */
export const JUMP_UP = 36;
/** Room a jump needs above the cat's head (a full jump rises 39.2 px). */
const JUMP_HEADROOM = 40;
/** Px of a jump's reach the search keeps in hand (take-off and steering are not exact). */
const JUMP_MARGIN = 6;

/**
 * How far (feet travel, px) a running jump carries the cat before its feet come down to `dy` px
 * above where it took off (`dy` < 0: below), from the cat's own numbers: full speed sideways, jump
 * held all the way, gravity from the step after take-off.
 */
export function jumpReach(dy: number): number {
  const jump = PLATFORM_MOVE.jump;
  if (jump === null) return 0;
  let h = 0;
  let vy = -jump.speed;
  let last = -1;
  for (let t = 1; t < 200; t++) {
    if (t > 1) vy = Math.min(CAT_MAX_FALL, vy + CAT_GRAVITY);
    h -= vy;
    if (h >= dy) last = t;
    else if (vy > 0) break;
  }
  return last < 0 ? -1 : PLATFORM_MOVE.walkSpeed * (last + 1) - JUMP_MARGIN;
}
/** How far past an edge the search looks for where a drop lands. */
const DROP_REACH = 24;

// ---------------------------------------------------------------------------------------------
// The search's view of a room.

/** A body where it rests: its box. */
export type Box = Rect;
/** Every body of the room, in the room's order. */
export type Config = readonly Box[];

/**
 * A place the cat can stand: feet line `y` and feet positions `lo`…`hi`, where position `k` means
 * feet at `k + 0.5` (so a run of whole numbers is the open stretch between two edges).
 */
export interface Spot {
  readonly y: number;
  readonly lo: number;
  readonly hi: number;
}

type Interval = readonly [number, number];

function union(intervals: Interval[]): Interval[] {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [lo, hi] of sorted) {
    const last = out[out.length - 1];
    if (last !== undefined && lo <= last[1] + 1) last[1] = Math.max(last[1], hi);
    else out.push([lo, hi]);
  }
  return out;
}

function subtract(from: Interval[], cut: Interval[]): Interval[] {
  let out: Interval[] = from;
  for (const [clo, chi] of cut) {
    const next: Interval[] = [];
    for (const [lo, hi] of out) {
      if (chi < lo || clo > hi) next.push([lo, hi]);
      else {
        if (lo < clo) next.push([lo, clo - 1]);
        if (hi > chi) next.push([chi + 1, hi]);
      }
    }
    out = next;
  }
  return out;
}

/** Feet positions whose hitbox overlaps `[x, x + w)` sideways. */
const under = (x: number, w: number): Interval => [x - HALF, x + w + HALF - 1];

/** The rooms' solid rectangles: walls, floor, furniture (all full solids). */
const staticRects = (layout: Layout): readonly Rect[] => layoutSolids(layout);

/** Everything the cat stands on or bumps into in a configuration. */
export interface Room {
  readonly layout: Layout;
  readonly config: Config;
  readonly spots: readonly Spot[];
  /** Blocked feet positions at each height. */
  readonly blocked: ReadonlyMap<number, readonly Interval[]>;
}

/** Every solid rectangle of a room: the static ones, then the bodies. */
const rects = (room: Room): readonly Rect[] => [...staticRects(room.layout), ...room.config];

export function roomOf(layout: Layout, config: Config): Room {
  const all = [...staticRects(layout), ...config];
  const heights = [...new Set(all.map((r) => r.y))].filter((y) => y >= 0).sort((a, b) => a - b);
  const spots: Spot[] = [];
  const blocked = new Map<number, readonly Interval[]>();
  for (const y of heights) {
    const supported = union(all.filter((r) => r.y === y).map((r) => under(r.x, r.w)));
    const cut = union(
      all.filter((r) => r.y < y && r.y + r.h > y - CAT_H).map((r) => under(r.x, r.w)),
    );
    blocked.set(y, cut);
    const free = subtract(subtract(supported, cut), [
      [Number.NEGATIVE_INFINITY, HALF - 1],
      [ROOM_W - HALF, Number.POSITIVE_INFINITY],
    ]);
    for (const [lo, hi] of free) spots.push({ y, lo, hi });
  }
  return { layout, config, spots, blocked };
}

const isBlocked = (room: Room, y: number, k: number): boolean =>
  (room.blocked.get(y) ?? []).some(([lo, hi]) => k >= lo && k <= hi);

export const spotAt = (room: Room, y: number, k: number): number =>
  room.spots.findIndex((p) => p.y === y && k >= p.lo && k <= p.hi);

const gap = (a: Spot, b: Spot): number => Math.max(0, b.lo - a.hi, a.lo - b.hi);

/** How the cat goes from one spot to another. */
export interface Hop {
  readonly to: number;
  readonly kind: 'jump' | 'drop';
  /** For a drop: off which end (+1 right, -1 left). */
  readonly side: 1 | -1;
}

const hopsCache = new WeakMap<Room, readonly (readonly Hop[])[]>();

/** Every hop out of every spot of a room. */
export function hopsOf(room: Room): readonly (readonly Hop[])[] {
  const cached = hopsCache.get(room);
  if (cached !== undefined) return cached;
  const hops = room.spots.map((from) => {
    const out: Hop[] = [];
    for (const side of [1, -1] as const) {
      const edge = side > 0 ? from.hi + 1 : from.lo - 1;
      if (isBlocked(room, from.y, edge)) continue;
      const far = edge + side * DROP_REACH;
      const [lo, hi] = side > 0 ? [edge, far] : [far, edge];
      let best = -1;
      room.spots.forEach((p, i) => {
        if (p.y <= from.y || p.hi < lo || p.lo > hi) return;
        const b = room.spots[best];
        if (b === undefined || p.y < b.y) best = i;
      });
      if (best >= 0) out.push({ to: best, kind: 'drop', side });
    }
    // Take-offs with room above the head for a jump (nothing solid within a jump's height).
    const head = from.y - CAT_H;
    const ceilings = union(
      rects(room)
        .filter((r) => r.y + r.h <= head && r.y + r.h > head - JUMP_HEADROOM)
        .map((r) => under(r.x, r.w)),
    );
    const takeoffs = subtract([[from.lo, from.hi]], ceilings).map(([lo, hi]) => ({
      y: from.y,
      lo,
      hi,
    }));
    room.spots.forEach((p, i) => {
      if (p === from || takeoffs.length === 0) return;
      const up = from.y - p.y;
      const d = Math.min(...takeoffs.map((t) => gap(t, p)));
      if (up <= JUMP_UP && d <= jumpReach(up)) {
        out.push({ to: i, kind: 'jump', side: p.lo > from.hi ? 1 : p.hi < from.lo ? -1 : 1 });
      }
    });
    return out;
  });
  hopsCache.set(room, hops);
  return hops;
}

/** Spots the cat can reach from spot `start`, as a set of indices. */
export function reachable(room: Room, start: number): Set<number> {
  const seen = new Set<number>([start]);
  const queue = [start];
  const hops = hopsOf(room);
  // (for-of visits what is pushed during the loop too: a breadth-first queue.)
  for (const at of queue) {
    for (const h of hops[at] ?? []) {
      if (!seen.has(h.to)) {
        seen.add(h.to);
        queue.push(h.to);
      }
    }
  }
  return seen;
}

/** The hops from `start` to `goal` (fewest), or `null`. */
export function pathTo(
  room: Room,
  start: number,
  goal: number,
  skip: (from: number, hop: Hop) => boolean = () => false,
): Hop[] | null {
  const prev = new Map<number, { from: number; hop: Hop }>();
  const queue = [start];
  const seen = new Set([start]);
  const hops = hopsOf(room);
  for (const at of queue) {
    if (at === goal) break;
    for (const h of hops[at] ?? []) {
      if (seen.has(h.to) || skip(at, h)) continue;
      seen.add(h.to);
      prev.set(h.to, { from: at, hop: h });
      queue.push(h.to);
    }
  }
  if (!seen.has(goal)) return null;
  const path: Hop[] = [];
  for (let at = goal; at !== start;) {
    const p = prev.get(at);
    if (p === undefined) return null;
    path.unshift(p.hop);
    at = p.from;
  }
  return path;
}

/** Feet positions from which the cat touches a thing of width `w` centred on `x`. */
const touching = (x: number, w: number): Interval => [
  Math.ceil(x - w / 2 - HALF - 0.5),
  Math.floor(x + w / 2 + HALF - 0.5 - 1e-9),
];

/** The spots (indices) from which the cat touches the thing standing at `x`, `y`, `w` wide. */
export function spotsTouching(room: Room, x: number, y: number, w: number): number[] {
  const [lo, hi] = touching(x, w);
  return room.spots.flatMap((p, i) => (p.y === y && p.hi >= lo && p.lo <= hi ? [i] : []));
}

/** Where the cat's feet go to touch a thing at `x` (`w` wide) from spot `p`. */
export function touchX(p: Spot, x: number, w: number): number {
  const [lo, hi] = touching(x, w);
  return Math.min(Math.max(x, Math.max(lo, p.lo) + 0.5), Math.min(hi, p.hi) + 0.5);
}

// ---------------------------------------------------------------------------------------------
// Pushes.

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const overlapX = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w;

/** Where the cat stands (feet position `k`) to push box `b` towards `dir`. */
export const pushFrom = (b: Box, dir: 1 | -1): number =>
  dir > 0 ? b.x - HALF - 1 : b.x + b.w + HALF;

/** A push the search can make: which body, which way, and where the bodies end up. */
export interface Push {
  readonly body: number;
  readonly dir: 1 | -1;
  readonly config: Config;
  /** Where the cat stands to push (feet position) and on what height. */
  readonly k: number;
  readonly y: number;
}

/** Every push possible in `room` for a cat that can reach the spots of `reach`. */
export function pushesOf(room: Room, reach: ReadonlySet<number>): Push[] {
  const { config } = room;
  const rects = staticRects(room.layout);
  const out: Push[] = [];
  config.forEach((b, i) => {
    const loaded = config.some((o, j) => j !== i && o.y + o.h === b.y && overlapX(o, b));
    if (loaded) return;
    for (const dir of [1, -1] as const) {
      const strip: Rect = {
        x: dir > 0 ? b.x + b.w : b.x - PUSH_CELL,
        y: b.y,
        w: PUSH_CELL,
        h: b.h,
      };
      if (rects.some((r) => overlaps(r, strip))) continue;
      if (config.some((o, j) => j !== i && overlaps(o, strip))) continue;
      const k = pushFrom(b, dir);
      const y = b.y + b.h;
      const at = spotAt(room, y, k);
      if (at < 0 || !reach.has(at)) continue;
      const x = b.x + dir * PUSH_CELL;
      let bottom = Number.POSITIVE_INFINITY;
      for (const r of [...rects, ...config.filter((_o, j) => j !== i)]) {
        if (r.y >= y && r.x < x + b.w && x < r.x + r.w) bottom = Math.min(bottom, r.y);
      }
      const moved: Box = { x, y: bottom - b.h, w: b.w, h: b.h };
      out.push({ body: i, dir, config: config.map((o, j) => (j === i ? moved : o)), k, y });
    }
  });
  return out;
}

// ---------------------------------------------------------------------------------------------
// The search: every push state of a room, and the pushes left to the treat from each.

export interface SearchState {
  readonly key: string;
  readonly config: Config;
  /** Spot where the cat is (after the push that led here, or at the start). */
  readonly spot: number;
  readonly room: Room;
  readonly reach: ReadonlySet<number>;
  /** The cat can reach the treat from here. */
  readonly goal: boolean;
  readonly pushes: readonly Push[];
  /** Search state each push leads to (same order as `pushes`). */
  readonly next: readonly string[];
  /** Fewest pushes left to a goal state (Infinity when none). */
  dist: number;
}

export interface Search {
  readonly layout: Layout;
  readonly start: string;
  readonly states: ReadonlyMap<string, SearchState>;
}

const configKey = (config: Config): string => config.map((b) => `${b.x},${b.y}`).join(';');

function stateOf(layout: Layout, config: Config, y: number, k: number): SearchState | null {
  const room = roomOf(layout, config);
  const spot = spotAt(room, y, k);
  if (spot < 0) return null;
  const reach = reachable(room, spot);
  const ids = [...reach]
    .map((i) => room.spots[i])
    .map((p) => `${p?.y}:${p?.lo}`)
    .sort()
    .join(',');
  const { treat } = layout;
  const goal = spotsTouching(room, treat.x, treat.y, TREAT_W).some((i) => reach.has(i));
  const pushes = goal ? [] : pushesOf(room, reach);
  return {
    key: `${configKey(config)}|${ids}`,
    config,
    spot,
    room,
    reach,
    goal,
    pushes,
    next: [],
    dist: goal ? 0 : Number.POSITIVE_INFINITY,
  };
}

/** The bodies of a room where they start. */
export const startConfig = (layout: Layout): Config =>
  createBodies(layout).map((b) => ({ x: b.body.x, y: b.body.y, w: b.body.w, h: b.body.h }));

const searches = new Map<CushionLayoutId, Search>();

/** Explores every push state of a room (once per room) and counts the pushes left from each. */
export function searchRoom(id: CushionLayoutId): Search {
  const cached = searches.get(id);
  if (cached !== undefined) return cached;
  const layout = LAYOUTS[id];
  const first = stateOf(layout, startConfig(layout), FLOOR_Y, Math.floor(layout.startX));
  if (first === null) throw new Error(`${id}: the cat starts nowhere`);
  const states = new Map<string, SearchState>([[first.key, first]]);
  const queue = [first];
  for (const s of queue) {
    const next: string[] = [];
    for (const push of s.pushes) {
      const after = stateOf(layout, push.config, push.y, push.k);
      if (after === null) {
        next.push('');
        continue;
      }
      next.push(after.key);
      if (!states.has(after.key)) {
        states.set(after.key, after);
        queue.push(after);
      }
    }
    (s as { next: readonly string[] }).next = next;
  }
  // Pushes left, counted backwards from the goal states.
  const back = new Map<string, string[]>();
  for (const s of states.values()) {
    for (const n of s.next) {
      if (n === '') continue;
      const list = back.get(n) ?? [];
      list.push(s.key);
      back.set(n, list);
    }
  }
  const frontier = [...states.values()].filter((s) => s.goal);
  for (const s of frontier) {
    for (const k of back.get(s.key) ?? []) {
      const p = states.get(k);
      if (p?.dist === Number.POSITIVE_INFINITY) {
        p.dist = s.dist + 1;
        frontier.push(p);
      }
    }
  }
  const search = { layout, start: first.key, states };
  searches.set(id, search);
  return search;
}

/** The fewest pushes that clear a room (its par, by search), and how many states it has. */
export function solveRoom(id: CushionLayoutId): { pushes: number; states: number } {
  const search = searchRoom(id);
  return { pushes: search.states.get(search.start)?.dist ?? Infinity, states: search.states.size };
}

/** The search state the real state is in (bodies at rest, the cat standing), or `undefined`. */
export function searchStateOf(s: CushionStackState): SearchState | undefined {
  const layout = layoutOf(s);
  const search = searchRoom(layout.id);
  const config = s.bodies.map((b) => ({ x: b.body.x, y: b.body.y, w: b.body.w, h: b.body.h }));
  const k = Math.floor(catFeetX(s.cat));
  const y = catFeetY(s.cat);
  const room = roomOf(layout, config);
  const near = [k, k - 1, k + 1, k - 2, k + 2].find((c) => spotAt(room, y, c) >= 0);
  if (near === undefined) return undefined;
  const probe = stateOf(layout, config, y, near);
  return probe === null ? undefined : search.states.get(probe.key);
}

/** Index of the best push of a search state (fewest pushes left), or -1. */
export function bestPush(search: Search, state: SearchState): number {
  let best = -1;
  let dist = Number.POSITIVE_INFINITY;
  state.next.forEach((key, i) => {
    const d = search.states.get(key)?.dist ?? Number.POSITIVE_INFINITY;
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

/** The pushes of a best plan from the start (for tests and par). */
export function planOf(id: CushionLayoutId): Push[] {
  const search = searchRoom(id);
  const plan: Push[] = [];
  let state = search.states.get(search.start);
  while (state !== undefined && !state.goal) {
    const i = bestPush(search, state);
    const push = state.pushes[i];
    if (push === undefined) break;
    plan.push(push);
    state = search.states.get(state.next[i] ?? '');
  }
  return plan;
}

// ---------------------------------------------------------------------------------------------
// Carrying a plan out: legs played with the real controls.

/** Gives the input of each step of a leg, or `null` once it is over. */
type LegRunner = (s: CushionStackState) => GameInput | null;

const press = (dir: number, extra: Partial<GameInput> = {}): GameInput => ({
  ...NO_INPUT,
  right: dir > 0,
  left: dir < 0,
  ...extra,
});

const towards = (from: number, to: number, slack: number): number =>
  Math.abs(to - from) <= slack ? 0 : to > from ? 1 : -1;

/** Walks to `x`; over when it stands within 1.5 px of it, stopped. */
function walkTo(x: number): LegRunner {
  return (s) => {
    const fx = catFeetX(s.cat);
    const { body } = s.cat;
    if (!body.grounded) return NO_INPUT;
    if (Math.abs(x - fx) <= 1.5 && Math.abs(body.vx) < 0.05) return null;
    return press(towards(fx, x, 1));
  };
}

/** Steers in the air towards `x`, holding jump while rising. */
const steer = (s: CushionStackState, x: number): GameInput =>
  press(towards(catFeetX(s.cat), x, 1), { up: s.cat.body.vy < 0 });

/**
 * Jumps towards `side` from `takeoff` and steers to `target`; over when it lands. With a run-up,
 * it first walks to `start` and runs, jumping as it passes `takeoff`; else it jumps standing.
 */
function jumpVia(start: number, takeoff: number, side: 1 | -1, target: number): LegRunner {
  const walk = walkTo(start);
  let phase: 'walk' | 'run' | 'air' = 'walk';
  return (s) => {
    if (phase === 'walk') {
      const input = walk(s);
      if (input !== null) return input;
      phase = 'run';
    }
    if (phase === 'run') {
      if ((catFeetX(s.cat) - takeoff) * side < 0 && s.cat.body.grounded) return press(side);
      phase = 'air';
      return press(side, { up: true, jumpPressed: true });
    }
    if (s.cat.body.grounded && s.cat.body.vy >= 0) return null;
    return steer(s, target);
  };
}

/** Walks off the edge towards `side` and steers to `target`; over when it lands. */
function dropVia(side: 1 | -1, target: number): LegRunner {
  let airborne = false;
  return (s) => {
    if (!s.cat.body.grounded) airborne = true;
    if (!airborne) return press(side);
    if (s.cat.body.grounded) return null;
    return steer(s, target);
  };
}

/** Walks into the body towards `dir` until the push count reaches `until`. */
function pushUntil(dir: 1 | -1, until: number): LegRunner {
  let steps = 0;
  return (s) => (s.pushes >= until || steps++ > 240 ? null : press(dir));
}

/** Plays `runner` on a copy of `s`; returns the copy when the leg ended (or `null`). */
function trial(s: CushionStackState, runner: LegRunner, limit = 300): CushionStackState | null {
  const copy = structuredClone(s);
  for (let i = 0; i < limit; i++) {
    if (copy.phase === 'cleared') return copy;
    const input = runner(copy);
    if (input === null) return copy;
    stepCushionStack(copy, input);
  }
  return null;
}

/** Whether the cat stands on spot `to` of `room` in state `s`. */
function standsOn(s: CushionStackState, room: Room, to: number): boolean {
  const p = room.spots[to];
  if (p === undefined || !s.cat.body.grounded) return false;
  const k = Math.floor(catFeetX(s.cat));
  return catFeetY(s.cat) === p.y && k >= p.lo - 1 && k <= p.hi + 1;
}

/** Ways of making a hop (each a fresh runner): take-off and target choices, best first. */
function hopRunners(room: Room, from: number, hop: Hop, fx: number): (() => LegRunner)[] {
  const a = room.spots[from];
  const b = room.spots[hop.to];
  if (a === undefined || b === undefined) return [];
  const clamp = (v: number, p: Spot): number => Math.min(Math.max(v, p.lo + 0.5), p.hi + 0.5);
  const insets = [8, 4, 14, 2, 20];
  if (hop.kind === 'drop') {
    const edge = hop.side > 0 ? a.hi : a.lo;
    return insets.map((d) => () => dropVia(hop.side, clamp(edge + hop.side * d, b)));
  }
  const runners: (() => LegRunner)[] = [];
  const sides: (1 | -1)[] = b.lo > a.hi ? [1] : b.hi < a.lo ? [-1] : [1, -1];
  const runUps = gap(a, b) > 16 ? [24, 12, 0] : [0, 12, 24];
  for (const side of sides) {
    const near = side > 0 ? b.lo : b.hi;
    for (const back of [2, 6, 10, 0, 14, 18, 24]) {
      const takeoff = clamp(near - side * back, a);
      for (const run of runUps) {
        const start = clamp(takeoff - side * run, a);
        for (const d of insets) {
          runners.push(() => jumpVia(start, takeoff, side, clamp(near + side * d, b)));
        }
      }
    }
  }
  const here = clamp(fx, a);
  return runners.length > 0 ? runners : [() => jumpVia(here, here, 1, clamp(fx, b))];
}

/** Picks a way of making `hop` that lands where it should, playing each on a copy. */
function chooseHop(s: CushionStackState, room: Room, from: number, hop: Hop): LegRunner | null {
  for (const make of hopRunners(room, from, hop, catFeetX(s.cat))) {
    const end = trial(s, make());
    if (end !== null && (end.phase === 'cleared' || standsOn(end, room, hop.to))) return make();
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Players.

/** A decision: where to go (a spot and a feet x there), then optionally a push run. */
interface Plan {
  readonly spot: number;
  readonly x: number;
  readonly push: { readonly dir: 1 | -1; readonly count: number } | null;
}

/** How a player decides what to do next in a search state (or `null` to wait). */
type Decide = (
  s: CushionStackState,
  state: SearchState,
  search: Search,
  here: number,
) => Plan | null;

/**
 * The spot the cat stands on. Feet exactly on a whole number lie between two positions (the cat
 * touches a body without overlapping it), so the position on the other side counts too.
 */
function spotOfCat(room: Room, s: CushionStackState): number {
  const fx = catFeetX(s.cat);
  const y = catFeetY(s.cat);
  const k = Math.floor(fx);
  const at = spotAt(room, y, k);
  if (at >= 0 || fx - k > 1e-6) return at;
  return spotAt(room, y, k - 1);
}

const settled = (s: CushionStackState): boolean =>
  s.cat.body.grounded && s.bodies.every(atRest) && s.cat.body.vy >= 0;

/** How many cells of the same push in a row the plan makes from push `i` of `state`. */
function runLength(search: Search, state: SearchState, i: number, extra = 0): number {
  const first = state.pushes[i];
  if (first === undefined) return 0;
  let count = 1;
  let at = search.states.get(state.next[i] ?? '');
  let last = first;
  while (at !== undefined && !at.goal) {
    const j = bestPush(search, at);
    const p = at.pushes[j];
    if (p?.body !== first.body || p.dir !== first.dir) break;
    // The cat walks on with the body only along the same spot, and only while it did not fall.
    if (last.config[first.body]?.y !== state.config[first.body]?.y) break;
    if (spotAt(at.room, p.y, p.k) !== spotAt(at.room, last.y, last.k)) break;
    count++;
    last = p;
    at = search.states.get(at.next[j] ?? '');
  }
  if (extra > 0 && at !== undefined) {
    // One cell too many: the same push once more, if the room allows it.
    // (A goal state keeps no pushes of its own: look them up.)
    const pushes = at.goal ? pushesOf(at.room, at.reach) : at.pushes;
    const again = pushes.findIndex((p) => p.body === first.body && p.dir === first.dir);
    if (again >= 0) count++;
  }
  return count;
}

/** A plan to make push `i` of `state` (`count` cells). */
function pushPlan(state: SearchState, i: number, count: number): Plan | null {
  const push = state.pushes[i];
  if (push === undefined) return null;
  const spot = spotAt(state.room, push.y, push.k);
  return { spot, x: push.k + 0.5 - push.dir * 3, push: { dir: push.dir, count } };
}

/** A plan to touch the thing at `x`, `y` (`w` wide), when the cat can reach it. */
function touchPlan(state: SearchState, x: number, y: number, w: number): Plan | null {
  const spot = spotsTouching(state.room, x, y, w).find((i) => state.reach.has(i));
  const p = state.room.spots[spot ?? -1];
  if (spot === undefined || p === undefined) return null;
  return { spot, x: touchX(p, x, w), push: null };
}

/** Takes cans it can reach (when `cans`), then the treat once the cat can reach it. */
function goalPlan(
  s: CushionStackState,
  state: SearchState,
  here: number,
  cans: boolean,
): Plan | null {
  const layout = layoutOf(s);
  if (cans) {
    for (let i = 0; i < layout.cans.length; i++) {
      const can = layout.cans[i];
      if (can === undefined || s.cans[i] === true) continue;
      const plan = touchPlan(state, can.x, can.y, CAN_SIZE);
      // Only if the cat can still go on from there.
      if (plan !== null && reachable(state.room, plan.spot).has(here)) return plan;
    }
  }
  if (!state.goal) return null;
  return touchPlan(state, layout.treat.x, layout.treat.y, TREAT_W);
}

/** One player: `decide` picks the next plan, `delay()` steps pass before it acts on it. */
function player(decide: Decide, delay: () => number): (s: CushionStackState) => GameInput {
  let leg: LegRunner | null = null;
  let plan: Plan | null = null;
  let waiting = 0;
  let pushesAtPlan = 0;
  /** Hops that did not land where the search said (by room and spots): never tried again. */
  const failed = new Set<string>();
  return (s) => {
    if (leg !== null) {
      const input = leg(s);
      if (input !== null) return input;
      leg = null;
    }
    if (!settled(s)) return NO_INPUT;
    const layout = layoutOf(s);
    const config = s.bodies.map((b) => ({ x: b.body.x, y: b.body.y, w: b.body.w, h: b.body.h }));
    const room = roomOf(layout, config);
    const here = spotOfCat(room, s);
    if (here < 0) {
      plan = null;
      return NO_INPUT;
    }
    if (plan === null) {
      const state = searchStateOf(s);
      if (state === undefined) return NO_INPUT;
      plan = decide(s, state, searchRoom(layout.id), here);
      if (plan === null) return NO_INPUT;
      pushesAtPlan = s.pushes;
      waiting = delay();
    }
    if (waiting > 0) {
      waiting--;
      return NO_INPUT;
    }
    if (here !== plan.spot) {
      const where = configKey(config);
      const key = (from: number, hop: Hop): string => `${where}|${from}>${hop.to}${hop.kind}`;
      const hop = pathTo(room, here, plan.spot, (from, h) => failed.has(key(from, h)))?.[0];
      const runner = hop === undefined ? null : chooseHop(s, room, here, hop);
      if (runner === null) {
        if (hop !== undefined) failed.add(key(here, hop));
        plan = null;
        return NO_INPUT;
      }
      leg = runner;
      return leg(s) ?? NO_INPUT;
    }
    const fx = catFeetX(s.cat);
    const p = room.spots[here];
    const x = p === undefined ? plan.x : Math.min(Math.max(plan.x, p.lo + 0.5), p.hi + 0.5);
    if (Math.abs(x - fx) > 1.5 || Math.abs(s.cat.body.vx) >= 0.05) {
      leg = walkTo(x);
      const input = leg(s);
      if (input !== null) return input;
      leg = null;
    }
    const push = plan.push;
    plan = null;
    if (push === null) return NO_INPUT;
    leg = pushUntil(push.dir, pushesAtPlan + push.count);
    return leg(s) ?? NO_INPUT;
  };
}

const perfectDecide: Decide = (s, state, search, here) => {
  const goal = goalPlan(s, state, here, true);
  if (goal !== null || state.goal) return goal;
  const i = bestPush(search, state);
  if (i < 0 || state.dist === Number.POSITIVE_INFINITY) return null;
  return pushPlan(state, i, canStop(s, search, state, i, runLength(search, state, i)));
};

/**
 * The run of `count` cells from push `i`, cut short where a can the cat has not taken comes
 * within reach (some cans can only be reached while a body is half way along its run).
 */
function canStop(
  s: CushionStackState,
  search: Search,
  state: SearchState,
  i: number,
  count: number,
): number {
  let at = search.states.get(state.next[i] ?? '');
  for (let done = 1; done < count && at !== undefined; done++) {
    if (goalPlan(s, at, at.spot, true) !== null && !at.goal) return done;
    at = search.states.get(at.next[bestPush(search, at)] ?? '');
  }
  return count;
}

/** The reasonable player gets a decision wrong this often: a push off the plan… */
export const WRONG_PUSH = 0.25;
/** …or one cell too many. */
export const OVER_PUSH = 0.25;
/** It hesitates 0 … this many steps more than its reaction before each decision. */
const HESITATE_MAX = 24;

function reasonablePlayer(seed: number): (s: CushionStackState) => GameInput {
  const rng = createRng(seed).fork('cushion-stack-bot');
  const decide: Decide = (s, state, search, here) => {
    if (state.goal) return goalPlan(s, state, here, false);
    const best = bestPush(search, state);
    if (best < 0 || state.dist === Number.POSITIVE_INFINITY) return null;
    const roll = rng.next();
    if (roll < WRONG_PUSH) {
      const off = state.next
        .map((key, i) => ({ i, d: search.states.get(key)?.dist ?? Number.POSITIVE_INFINITY }))
        .filter(({ d }) => d !== state.dist - 1);
      const pick = off.length > 0 ? rng.pick(off) : undefined;
      if (pick !== undefined) return pushPlan(state, pick.i, 1);
    }
    const over = roll >= WRONG_PUSH && roll < WRONG_PUSH + OVER_PUSH ? 1 : 0;
    return pushPlan(state, best, runLength(search, state, best, over));
  };
  return player(decide, () => REACTION_STEPS.reasonable + rng.int(0, HESITATE_MAX));
}

export const cushionStackBot: MinigameBot<CushionStackState> = {
  id: 'cushion-stack',
  player: (skill, seed) =>
    skill === 'perfect' ? player(perfectDecide, () => 0) : reasonablePlayer(seed),
};

/** The room each level plays (for tests). */
export const layoutFor = (d: Difficulty): CushionLayoutId => CUSHION_STACK_BALANCE[d].layout;

export { BODY_SIZE };
