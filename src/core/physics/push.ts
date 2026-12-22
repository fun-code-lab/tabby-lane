// Pushable bodies (SPEC §6.4, FR-18): boxes the cat moves by walking into them. A push moves one
// body by exactly one cell along the ground, at the body's own speed (a heavy body is slow, and
// the cat that pushes it is as slow). A body never moves towards the one pushing it (it cannot be
// pulled). Bodies fall when nothing holds them up and land on solids, one-way platforms and other
// bodies, so they stack after a drop.
//
// Cells keep a room on a grid: when every body rests at a multiple of `cell` and every ledge edge is
// one too, a body pushed off a ledge leaves it exactly at the end of its push and falls straight
// down. A push starts only when every body rests, so nothing falls into the way of a moving one.
import type { Rect } from '../math/rect';
import type { Body } from './body';
import { CONTACT_EPS, moveBody } from './collide';
import type { Solid, Solids } from './solids';

/** The default cell of a push, in px. */
export const PUSH_CELL = 16;

export type PushDir = 1 | -1;

/** A push in progress: its direction and the px still to go. */
export interface PushMove {
  readonly dir: PushDir;
  left: number;
}

export interface Pushable {
  readonly body: Body;
  /** Speed of a push in px/step: the heavier the body, the slower (and the cat with it). */
  readonly speed: number;
  move: PushMove | null;
}

/** How bodies fall. */
export interface FallTuning {
  /** Added to the vertical speed every step (px/step²). */
  readonly gravity: number;
  /** Fastest fall (px/step). */
  readonly maxFall: number;
}

/** What bodies did in a step. Positions are the centre of the body's bottom edge. */
export type PushableEvent =
  | { readonly type: 'bodyFell'; readonly index: number; readonly x: number; readonly y: number }
  | {
      readonly type: 'bodyLanded';
      readonly index: number;
      readonly x: number;
      readonly y: number;
      readonly fallHeight: number;
      /** The body it landed on (stacked), or `null` on anything else. */
      readonly on: number | null;
    };

/** Why a body the pusher leans on does not move. */
export type PushRefusal = 'blocked' | 'loaded' | 'unsettled';

/** A push that cannot happen: which body, and why. */
export interface PushRefused {
  readonly ok: false;
  readonly index: number;
  readonly reason: PushRefusal;
}

export type PushCheck = { readonly ok: true; readonly index: number } | PushRefused;

const feetX = (b: Body): number => b.x + b.w / 2;
const bottomOf = (b: Body): number => b.y + b.h;

/** A body as a full solid, for the moves of everything else. */
export const pushableSolid = (p: Pushable): Solid =>
  Object.freeze({
    x: p.body.x,
    y: p.body.y,
    w: p.body.w,
    h: p.body.h,
    oneWay: false,
    surface: 'fabric',
  });

/** The static solids plus every body as it is now (full solids), in a fixed order. */
export const withPushables = (solids: Solids, pushables: readonly Pushable[]): Solids => [
  ...solids,
  ...pushables.map(pushableSolid),
];

/** Refreshes a body's contacts where it stands (call once when a body is created). */
export function settlePushable(p: Pushable, solids: Solids, pushables: readonly Pushable[]): void {
  const others = withPushables(
    solids,
    pushables.filter((q) => q !== p),
  );
  p.body.vx = 0;
  p.body.vy = 0;
  moveBody(p.body, others);
}

const overlapX = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w;
const overlaps = (a: Rect, b: Rect): boolean =>
  overlapX(a, b) && a.y < b.y + b.h && b.y < a.y + a.h;

/** The body stands on top of `under` (its feet on that top, overlapping it sideways). */
export const restsOn = (top: Body, under: Body): boolean =>
  Math.abs(bottomOf(top) - under.y) <= CONTACT_EPS && overlapX(top, under);

/** The body rests: not being pushed, standing on something, not moving. */
export const atRest = (p: Pushable): boolean =>
  p.move === null && p.body.grounded && p.body.vy === 0;

/** Index of the first body resting on body `i`, or -1. */
export function loadOn(i: number, pushables: readonly Pushable[]): number {
  const under = pushables[i];
  if (under === undefined) return -1;
  return pushables.findIndex((p, j) => j !== i && restsOn(p.body, under.body));
}

/**
 * Whether body `i` can be pushed one cell towards `dir`: every body rests, nothing stands on it,
 * and the strip it would move into is free of full solids and other bodies (one body at a time).
 */
export function canPush(
  i: number,
  dir: PushDir,
  pushables: readonly Pushable[],
  solids: Solids,
  cell: number = PUSH_CELL,
): PushCheck {
  const p = pushables[i];
  if (p === undefined) throw new Error(`no pushable ${i}`);
  if (!pushables.every(atRest)) return { ok: false, index: i, reason: 'unsettled' };
  if (loadOn(i, pushables) >= 0) return { ok: false, index: i, reason: 'loaded' };
  const { body } = p;
  const strip: Rect = {
    x: dir > 0 ? body.x + body.w : body.x - cell,
    y: body.y,
    w: cell,
    h: body.h,
  };
  const solidInWay = solids.some((s) => !s.oneWay && overlaps(strip, s));
  const bodyInWay = pushables.some((q, j) => j !== i && overlaps(strip, q.body));
  return solidInWay || bodyInWay
    ? { ok: false, index: i, reason: 'blocked' }
    : { ok: true, index: i };
}

/**
 * The body the pusher leans on when it walks towards `dir`: one whose side touches the pusher's
 * front and whose bottom is level with the pusher's feet (bodies are pushed along the ground, never
 * from below or above). `-1` when there is none.
 */
export function leanedOn(pusher: Body, dir: PushDir, pushables: readonly Pushable[]): number {
  const front = dir > 0 ? pusher.x + pusher.w : pusher.x;
  const feet = bottomOf(pusher);
  return pushables.findIndex((p) => {
    const side = dir > 0 ? p.body.x : p.body.x + p.body.w;
    return (
      Math.abs(side - front) <= CONTACT_EPS && Math.abs(bottomOf(p.body) - feet) <= CONTACT_EPS
    );
  });
}

/** Starts pushing body `p` one cell towards `dir` (check `canPush` first). */
export function startPush(p: Pushable, dir: PushDir, cell: number = PUSH_CELL): void {
  p.move = { dir, left: cell };
}

/** The body under the bottom edge of `p`, among `pushables` (for a landing's `on`). */
function bodyUnder(p: Pushable, pushables: readonly Pushable[]): number {
  return pushables.findIndex((q) => q !== p && restsOn(p.body, q.body));
}

/**
 * Moves every body by one step: a push in progress goes on at the body's speed until its cell is
 * done; every body falls when nothing holds it up. Bodies move against `solids`, the other bodies
 * and `others` (full rectangles such as the pusher: a body may land on a cat's head). The lowest
 * bodies move first, so a body landing on a falling one sees where it is now.
 */
export function stepPushables(
  pushables: readonly Pushable[],
  solids: Solids,
  fall: FallTuning,
  others: readonly Rect[] = [],
): PushableEvent[] {
  const events: PushableEvent[] = [];
  const order = pushables
    .map((p, i) => ({ p, i }))
    .sort((a, b) => bottomOf(b.p.body) - bottomOf(a.p.body) || a.i - b.i);
  const extra: Solid[] = others.map((r) =>
    Object.freeze({ x: r.x, y: r.y, w: r.w, h: r.h, oneWay: false, surface: 'fabric' as const }),
  );
  for (const { p, i } of order) {
    const { body } = p;
    const wasGrounded = body.grounded;
    const against: Solids = [
      ...solids,
      ...pushables.filter((q) => q !== p).map(pushableSolid),
      ...extra,
    ];
    body.vx = p.move === null ? 0 : p.move.dir * Math.min(p.speed, p.move.left);
    body.vy = Math.min(fall.maxFall, body.vy + fall.gravity);
    const before = body.x;
    const landing = moveBody(body, against);
    if (p.move !== null) {
      p.move.left -= Math.abs(body.x - before);
      // Done, or stopped by something that came into the way: the push is over.
      if (p.move.left <= CONTACT_EPS || body.vx === 0) p.move = null;
    }
    body.vx = 0;
    if (wasGrounded && !body.grounded) {
      events.push({ type: 'bodyFell', index: i, x: feetX(body), y: bottomOf(body) });
    }
    if (landing !== null) {
      events.push({
        type: 'bodyLanded',
        index: i,
        x: landing.x,
        y: landing.y,
        fallHeight: landing.fallHeight,
        on: bodyUnder(p, pushables) >= 0 ? bodyUnder(p, pushables) : null,
      });
    }
  }
  return events;
}

/** What one step of `stepPush` started or was refused, and what the bodies did. */
export interface PushStep {
  /** The body a push started on this step, or -1. */
  readonly started: number;
  /** The body the pusher leant on that did not move, and why; `null` when none. */
  readonly refused: PushRefused | null;
  readonly events: readonly PushableEvent[];
}

/**
 * One step of a pusher among bodies, in this order: a grounded pusher walking towards `dir` into a
 * body that can move starts a push; the bodies move and fall; `movePusher` moves the pusher against
 * the solids plus the bodies where they are now; a pusher still walking into the body it pushes
 * goes at the body's speed (so a heavy body slows it down, and it stays against the body).
 */
export function stepPush(
  pushables: readonly Pushable[],
  solids: Solids,
  pusher: Body,
  dir: PushDir | 0,
  fall: FallTuning,
  movePusher: (solids: Solids) => void,
  cell: number = PUSH_CELL,
): PushStep {
  let started = -1;
  let refused: PushRefused | null = null;
  if (dir !== 0 && pusher.grounded) {
    const i = leanedOn(pusher, dir, pushables);
    const p = pushables[i];
    if (p?.move === null) {
      const check = canPush(i, dir, pushables, solids, cell);
      if (check.ok) {
        startPush(p, dir, cell);
        started = i;
      } else {
        refused = check;
      }
    }
  }
  const events = stepPushables(pushables, solids, fall, [pusher]);
  movePusher(withPushables(solids, pushables));
  if (dir !== 0 && pusher.grounded) {
    const pushed = pushables.find((p) => p.move !== null && p.move.dir === dir);
    if (pushed !== undefined) pusher.vx = dir * pushed.speed;
  }
  return { started, refused, events };
}
