// Performance budgets of the simulation in Node (NFR-3).
import { describe, expect, it } from 'vitest';
import { registry } from '../src/core/framework/registry';
import type { AnyMinigameDef } from '../src/core/framework/minigame';
import { NO_INPUT, type GameInput } from '../src/core/game-input';
import { createBody } from '../src/core/physics/body';
import { dropThrough, moveBody } from '../src/core/physics/collide';
import type { Solids } from '../src/core/physics/solids';
import { world } from './support/world';

/** A lobby-sized room with furniture, shelves and planks. */
function lobby(): Solids {
  let w = world().room(960, 270, 'tile');
  for (let i = 0; i < 12; i++) w = w.solid(40 + i * 75, 230, 30 + (i % 3) * 10, 40, 'wood');
  for (let i = 0; i < 10; i++) w = w.oneWay(20 + i * 92, 180 - (i % 3) * 30, 48, 'wood');
  for (let i = 0; i < 6; i++) w = w.solid(100 + i * 140, 60, 40, 8, 'metal');
  return w.build();
}

/** Steps one body `steps` times: walking back and forth, jumping and dropping. */
function bodySteps(solids: Solids, steps: number): number {
  const body = createBody(10, 200, 20, 14);
  let dir = 1;
  for (let i = 0; i < steps; i++) {
    if (body.wallLeft || body.wallRight) dir = body.wallRight ? -1 : 1;
    body.vx = dir * 1.6;
    body.vy = Math.min(12, body.vy + 0.35);
    if (body.grounded && i % 47 === 0) body.vy = -7;
    if (body.grounded && i % 113 === 0) dropThrough(body, solids);
    moveBody(body, solids);
  }
  return body.x + body.y;
}

/**
 * 3,600 steps (a minute) of a minigame on normal: the cat walks forth and back, sneaking and
 * jumping on the way, while the world moves. Returns the mean ms of one step.
 */
function stepMs(def: AnyMinigameDef): number {
  const state = def.create(1, 'normal');
  const inputs = Array.from({ length: 3600 }, (_unused, i): GameInput => {
    const forward = i % 220 < 120;
    return {
      ...NO_INPUT,
      right: forward,
      left: !forward,
      down: i % 300 < 90,
      up: i % 97 === 0,
      jumpPressed: i % 97 === 0,
      actionPressed: i % 61 === 0,
    };
  });
  const start = performance.now();
  for (const input of inputs) def.step(state, input);
  return (performance.now() - start) / inputs.length;
}

describe('performance', () => {
  it('every minigame steps under budget', () => {
    expect(registry.list.length).toBeGreaterThanOrEqual(6);
    for (const def of registry.list) {
      stepMs(def); // warm-up (JIT)
      const best = Math.min(stepMs(def), stepMs(def), stepMs(def));
      expect(best, `${def.id}: ${best.toFixed(3)} ms per step`).toBeLessThan(0.5);
    }
  });

  it('100,000 body steps take < 200 ms', () => {
    const solids = lobby();
    bodySteps(solids, 10_000); // warm-up (JIT)
    let best = Number.POSITIVE_INFINITY;
    for (let run = 0; run < 3; run++) {
      const start = performance.now();
      bodySteps(solids, 100_000);
      best = Math.min(best, performance.now() - start);
    }
    expect(best).toBeLessThan(200);
  });
});
