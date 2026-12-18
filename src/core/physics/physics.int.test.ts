import { describe, expect, it } from 'vitest';
import { world } from '../../../tests/support/world';
import { hashData } from '../math/hash';
import type { Rng } from '../math/rng';
import { createRng } from '../math/rng';
import type { Body } from './body';
import { bodyRect, createBody } from './body';
import { dropThrough, isFree, moveBody } from './collide';
import type { Solids } from './solids';
import { SURFACES } from './solids';

const ROOM_W = 480;
const ROOM_H = 270;
const MOVES = 10_000;
const MOVES_PER_WORLD = 500;
const SEEDS = [1, 2, 3, 42, 20261218];

function randomWorld(rng: Rng): Solids {
  let w = world().room(ROOM_W, ROOM_H);
  for (let i = rng.int(8, 20); i > 0; i--) {
    w = w.solid(
      rng.int(0, ROOM_W - 8),
      rng.int(0, ROOM_H - 8),
      rng.int(1, 64),
      rng.int(1, 48),
      rng.pick(SURFACES),
    );
  }
  for (let i = rng.int(3, 8); i > 0; i--) {
    w = w.oneWay(
      rng.int(0, ROOM_W - 16),
      rng.int(16, ROOM_H - 8),
      rng.int(8, 120),
      rng.pick(SURFACES),
    );
  }
  return w.build();
}

function placeBody(rng: Rng, solids: Solids): Body {
  const w = rng.int(4, 24);
  const h = rng.int(4, 24);
  for (;;) {
    const body = createBody(rng.int(0, ROOM_W - w), rng.int(0, ROOM_H - h), w, h);
    if (isFree(solids, bodyRect(body))) return body;
  }
}

/** Speed in [-12, 12] px/step: sometimes whole, sometimes the maximum, mostly fractional. */
function speed(rng: Rng): number {
  const r = rng.next();
  if (r < 0.1) return rng.pick([-12, 12]);
  if (r < 0.3) return rng.int(-12, 12);
  return rng.next() * 24 - 12;
}

/** Runs the random moves of one seed; calls `check` after each one. Returns a hash of the run. */
function run(seed: number, check: (body: Body, solids: Solids) => void): string {
  const rng = createRng(seed);
  let solids: Solids = [];
  let body = createBody(0, 0, 1, 1);
  const trace: number[] = [];
  for (let i = 0; i < MOVES; i++) {
    if (i % MOVES_PER_WORLD === 0) {
      solids = randomWorld(rng);
      body = placeBody(rng, solids);
    }
    const mode = rng.next();
    if (mode < 0.5) {
      // Platforming: walk, gravity, jumps and drops.
      body.vx = speed(rng) / 3;
      body.vy = Math.min(12, body.vy + 0.4);
      if (body.grounded && rng.next() < 0.08) body.vy = -rng.int(4, 12);
      if (rng.next() < 0.05) dropThrough(body, solids);
    } else {
      body.vx = speed(rng);
      body.vy = speed(rng);
    }
    moveBody(body, solids);
    check(body, solids);
    trace.push(body.x, body.y);
  }
  return hashData(trace);
}

describe('physics', () => {
  it('a body never ends inside a solid', () => {
    let failures = 0;
    let firstFailure = '';
    let groundedSteps = 0;
    for (const seed of SEEDS) {
      run(seed, (body, solids) => {
        const r = bodyRect(body);
        const ok =
          [r.x, r.y].every(Number.isFinite) &&
          isFree(solids, r) &&
          r.x >= 0 &&
          r.y >= 0 &&
          r.x + r.w <= ROOM_W &&
          r.y + r.h <= ROOM_H;
        if (!ok && failures++ === 0) firstFailure = `seed ${seed}: ${JSON.stringify(r)}`;
        if (body.grounded) groundedSteps++;
      });
    }
    expect(firstFailure).toBe('');
    expect(failures).toBe(0);
    // The moves really exercise contacts, not only free flight.
    expect(groundedSteps).toBeGreaterThan(SEEDS.length * MOVES * 0.05);
  });

  it('the same seed gives the same run', () => {
    const noop = (): void => undefined;
    expect(run(SEEDS[0] ?? 1, noop)).toBe(run(SEEDS[0] ?? 1, noop));
    expect(run(SEEDS[0] ?? 1, noop)).not.toBe(run(SEEDS[1] ?? 2, noop));
  });
});
