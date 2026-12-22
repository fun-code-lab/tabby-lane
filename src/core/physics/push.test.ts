import { describe, expect, it } from 'vitest';
import { world } from '../../../tests/support/world';
import type { Body } from './body';
import { bodyBottom, createBody } from './body';
import { moveBody } from './collide';
import type { FallTuning, Pushable, PushableEvent, PushDir, PushStep } from './push';
import { atRest, canPush, PUSH_CELL, settlePushable, stepPush } from './push';
import type { Solids } from './solids';

const FALL: FallTuning = { gravity: 0.4, maxFall: 6 };
/** The test pusher walks at this speed (the cat's walking speed). */
const WALK = 1.6;
const FLOOR = 100;

/** A body `w`×`h` standing on `y` at `x`, pushed at `speed`. */
function pushable(x: number, y: number, w: number, h: number, speed: number): Pushable {
  return { body: createBody(x, y - h, w, h), speed, move: null };
}

/** A 20×16 pusher standing on `y` with its left edge at `x`. */
const pusherAt = (x: number, y: number): Body => createBody(x, y - 16, 20, 16);

function settle(all: readonly Pushable[], solids: Solids): void {
  for (const p of all) settlePushable(p, solids, all);
}

/** A pusher that walks towards `dir` (0: stands) with gravity, against what it is given. */
function walker(pusher: Body, dir: PushDir | 0): (solids: Solids) => void {
  return (solids) => {
    pusher.vx = dir * WALK;
    pusher.vy = Math.min(FALL.maxFall, pusher.vy + FALL.gravity);
    moveBody(pusher, solids);
  };
}

/** Steps the pusher walking towards `dir` for `steps` steps; returns every step's outcome. */
function walk(
  all: readonly Pushable[],
  solids: Solids,
  pusher: Body,
  dir: PushDir | 0,
  steps: number,
): PushStep[] {
  const out: PushStep[] = [];
  for (let i = 0; i < steps; i++) {
    out.push(stepPush(all, solids, pusher, dir, FALL, walker(pusher, dir)));
  }
  return out;
}

const started = (steps: readonly PushStep[]): number[] =>
  steps.flatMap((s) => (s.started >= 0 ? [s.started] : []));
const events = (steps: readonly PushStep[]): PushableEvent[] => steps.flatMap((s) => s.events);

describe('push', () => {
  it('pushing moves one body, heavy bodies slow the cat, bodies stack after a drop', () => {
    const solids = world().room(400, FLOOR).build();
    const light = pushable(100, FLOOR, 32, 12, 1.25);
    const other = pushable(200, FLOOR, 32, 12, 1.25);
    const all = [light, other];
    settle(all, solids);
    const pusher = pusherAt(80, FLOOR);
    walk([], solids, pusher, 0, 2);

    // Walking into the light body pushes it exactly one cell, and nothing else moves.
    const one = walk(all, solids, pusher, 1, 1);
    expect(started(one)).toEqual([0]);
    walk(all, solids, pusher, 0, 30);
    expect(light.body.x).toBe(100 + PUSH_CELL);
    expect(other.body.x).toBe(200);
    expect(all.every(atRest)).toBe(true);

    // Holding on: one push per cell, the pusher right behind the body at the body's speed.
    const pusher2 = pusherAt(light.body.x - 20, FLOOR);
    walk([], solids, pusher2, 0, 2);
    const before = pusher2.x;
    const held = walk(all, solids, pusher2, 1, 4);
    expect(started(held)).toEqual([0]);
    expect(pusher2.x - before).toBeCloseTo(4 * light.speed, 6);

    // A heavy body (a stool) is slower, and so is the cat that pushes it.
    const solids2 = world().room(400, FLOOR).build();
    const stool = pushable(100, FLOOR, 32, 24, 0.5);
    settle([stool], solids2);
    const cat = pusherAt(80, FLOOR);
    walk([], solids2, cat, 0, 2);
    const from = cat.x;
    const slow = walk([stool], solids2, cat, 1, 10);
    expect(started(slow)).toEqual([0]);
    expect(cat.x - from).toBeCloseTo(10 * 0.5, 6);
    expect(stool.body.x).toBeCloseTo(105, 6);
    // It still moves one whole cell: 32 steps at 0.5 px/step.
    walk([stool], solids2, cat, 1, 22);
    expect(stool.body.x).toBe(116);

    // A body pushed off a ledge falls straight down and lands on the body below: they stack.
    const ledge = world().room(400, FLOOR).solid(0, 60, 96, 40).build();
    const top = pushable(64, 60, 32, 12, 1.25);
    const below = pushable(96, FLOOR, 32, 24, 0.5);
    const pair = [top, below];
    settle(pair, ledge);
    const climber = pusherAt(44, 60);
    walk([], ledge, climber, 0, 2);
    const drop = walk(pair, ledge, climber, 1, 60);
    expect(started(drop)).toEqual([0, 0]);
    expect(top.body.x).toBe(96);
    expect(bodyBottom(top.body)).toBe(FLOOR - 24);
    expect(events(drop)).toEqual([
      expect.objectContaining({ type: 'bodyFell', index: 0, x: 112 }),
      expect.objectContaining({ type: 'bodyLanded', index: 0, x: 112, y: FLOOR - 24, on: 1 }),
    ]);
    expect(pair.every(atRest)).toBe(true);
  });

  it('a body cannot be pulled: walking away from it leaves it where it is', () => {
    const solids = world().room(400, FLOOR).build();
    const box = pushable(100, FLOOR, 32, 16, 1);
    settle([box], solids);
    // Standing against its left side and walking left (away from it).
    const left = pusherAt(80, FLOOR);
    walk([], solids, left, 0, 2);
    expect(started(walk([box], solids, left, -1, 20))).toEqual([]);
    expect(box.body.x).toBe(100);
    // Against its right side, walking left: that pushes it left.
    const right = pusherAt(132, FLOOR);
    walk([], solids, right, 0, 2);
    expect(started(walk([box], solids, right, -1, 1))).toEqual([0]);
    walk([box], solids, right, 0, 30);
    expect(box.body.x).toBe(100 - PUSH_CELL);
  });

  it('refuses a body with another on top, one against a wall and any while one moves', () => {
    const solids = world().room(400, FLOOR).build();
    const base = pushable(100, FLOOR, 32, 24, 0.5);
    const load = pushable(100, FLOOR - 24, 32, 12, 1.25);
    const walled = pushable(368, FLOOR, 32, 16, 1);
    const all = [base, load, walled];
    settle(all, solids);
    expect(canPush(0, 1, all, solids)).toEqual({ ok: false, index: 0, reason: 'loaded' });
    expect(canPush(2, 1, all, solids)).toEqual({ ok: false, index: 2, reason: 'blocked' });
    expect(canPush(2, -1, all, solids)).toEqual({ ok: true, index: 2 });
    // The pusher leaning on the loaded stool does not move it, and is told why.
    const pusher = pusherAt(80, FLOOR);
    walk([], solids, pusher, 0, 2);
    const leaning = walk(all, solids, pusher, 1, 5);
    expect(started(leaning)).toEqual([]);
    expect(leaning[0]?.refused).toEqual({ ok: false, index: 0, reason: 'loaded' });
    expect(base.body.x).toBe(100);
    // While a body moves, no other push starts.
    walled.move = { dir: -1, left: PUSH_CELL };
    expect(canPush(1, 1, all, solids)).toEqual({ ok: false, index: 1, reason: 'unsettled' });
  });

  it('a body pushed off a ledge with nothing below falls to the floor', () => {
    const solids = world().room(400, FLOOR).solid(0, 60, 96, 40).build();
    const box = pushable(80, 60, 32, 16, 1);
    settle([box], solids);
    expect(box.body.grounded).toBe(true);
    const pusher = pusherAt(60, 60);
    walk([], solids, pusher, 0, 2);
    const steps = walk([box], solids, pusher, 1, 60);
    expect(started(steps)).toEqual([0]);
    expect(box.body.x).toBe(96);
    expect(bodyBottom(box.body)).toBe(FLOOR);
    const landed = events(steps).filter((e) => e.type === 'bodyLanded');
    expect(landed).toEqual([
      expect.objectContaining({ index: 0, y: FLOOR, fallHeight: 40, on: null }),
    ]);
  });
});
