import { describe, expect, it } from 'vitest';
import { runCat, stepsWith } from '../../../tests/support/cat';
import { gameInputs } from '../../../tests/support/game-input';
import { script } from '../../../tests/support/script';
import { world } from '../../../tests/support/world';
import {
  CARRY_MOVE,
  CAT_CROUCH_HEIGHT,
  CAT_HEIGHT,
  COYOTE_STEPS,
  JUMP_BUFFER_STEPS,
  PLATFORM_MOVE,
} from '../balance/cat';
import { NO_INPUT } from '../game-input';
import type { GameInput } from '../game-input';
import type { Cat } from './controller';
import { catFeetY, createCat, stepCat } from './controller';

const FLOOR = 200;
const input = (held: Partial<GameInput>): GameInput => ({ ...NO_INPUT, ...held });
const RIGHT = input({ right: true });
const JUMP = input({ up: true, jumpPressed: true });

/** A ledge whose edge is at x = 160, high above a lower floor. */
const ledge = world()
  .floor(FLOOR, 0, 160)
  .floor(FLOOR + 60, -100, 600)
  .build();

/** A cat walked right until the move of its last step took it off the ledge. */
function offTheLedge(): Cat {
  const cat = createCat(120, FLOOR, ledge);
  for (let i = 0; i < 200 && cat.body.grounded; i++) stepCat(cat, RIGHT, ledge);
  expect(cat.body.grounded).toBe(false);
  return cat;
}

/** Highest point (smallest feet y) of a jump from the floor, holding jump for `hold` steps. */
function jumpRise(hold: number): number {
  const solids = world().floor(FLOOR, -100, 300).build();
  const cat = createCat(50, FLOOR, solids);
  const run = runCat(cat, solids, gameInputs(script().hold('jump', hold).wait(80)));
  expect(stepsWith(run, 'jumped')).toEqual([0]);
  expect(stepsWith(run, 'landed')).toHaveLength(1);
  return FLOOR - Math.min(...run.map((s) => s.y + s.h));
}

describe('cat controller', () => {
  it('jumps within coyote time and not after', () => {
    for (let d = 1; d <= COYOTE_STEPS + 2; d++) {
      const cat = offTheLedge();
      for (let i = 1; i < d; i++) stepCat(cat, RIGHT, ledge);
      const events = stepCat(cat, { ...JUMP, right: true }, ledge);
      const jumped = events.some((e) => e.type === 'jumped');
      expect(jumped, `jump pressed ${d} steps after leaving the ledge`).toBe(d <= COYOTE_STEPS);
      expect(cat.body.vy < 0).toBe(jumped);
    }

    // No coyote jump after a jump: the second press in the air does nothing.
    const solids = world().floor(FLOOR, 0, 300).build();
    const cat = createCat(50, FLOOR, solids);
    const run = runCat(cat, solids, gameInputs(script().tap('jump', 2).tap('jump', 60)));
    expect(stepsWith(run, 'jumped')).toEqual([0]);
  });

  it('buffers a jump pressed just before landing', () => {
    const solids = world().floor(FLOOR, -100, 300).build();
    const drop = (): Cat => createCat(50, FLOOR - 60, solids);

    // Dry run: the first step that starts on the ground follows the step of the landing.
    const dry = runCat(drop(), solids, gameInputs(script().wait(60)));
    const [landedAt] = stepsWith(dry, 'landed');
    expect(landedAt).toBeDefined();
    const ground = (landedAt ?? 0) + 1;

    for (let p = ground - JUMP_BUFFER_STEPS - 2; p <= ground; p++) {
      const run = runCat(drop(), solids, gameInputs(script().wait(p).hold('jump', 30).wait(40)));
      const jumps = stepsWith(run, 'jumped');
      if (p >= ground - JUMP_BUFFER_STEPS) {
        expect(jumps, `jump pressed ${ground - p} steps before landing`).toEqual([ground]);
      } else {
        expect(jumps, `jump pressed ${ground - p} steps before landing`).toEqual([]);
      }
    }
  });

  it('releasing jump early gives a lower jump', () => {
    const tap = jumpRise(1);
    const short = jumpRise(6);
    const full = jumpRise(40);
    expect(tap).toBeGreaterThan(0);
    expect(tap).toBeLessThan(short);
    expect(short).toBeLessThan(full);
    expect(tap).toBeLessThan(full / 2);
    // Holding longer than the rise changes nothing.
    expect(jumpRise(80)).toBe(full);
  });

  it('sneaking halves speed and keeps the low hitbox', () => {
    // A low shelf: 12 px of room above the floor between x = 200 and x = 260.
    const solids = world()
      .floor(FLOOR, -100, 600)
      .solid(200, FLOOR - CAT_CROUCH_HEIGHT - 2 - 16, 60, 16)
      .build();
    const cat = createCat(100, FLOOR, solids);

    const walk = runCat(cat, solids, gameInputs(script().hold('right', 30)));
    expect(walk.at(-1)).toMatchObject({ vx: PLATFORM_MOVE.walkSpeed, h: CAT_HEIGHT, anim: 'walk' });
    expect(cat.mode).toBe('platform');

    const sneak = runCat(cat, solids, gameInputs(script().hold(['down', 'right'], 30)));
    expect(stepsWith(sneak, 'crouched')).toEqual([0]);
    expect(sneak.at(-1)).toMatchObject({
      vx: PLATFORM_MOVE.walkSpeed / 2,
      h: CAT_CROUCH_HEIGHT,
      anim: 'sneak',
      grounded: true,
    });
    expect(cat.mode).toBe('sneak');
    expect(catFeetY(cat)).toBe(FLOOR);
    const x0 = cat.body.x;
    runCat(cat, solids, gameInputs(script().hold(['down', 'right'], 20)));
    expect(cat.body.x - x0).toBeCloseTo((20 * PLATFORM_MOVE.walkSpeed) / 2, 9);

    // Sneak under the shelf, then let go of down: no room to stand, the hitbox stays low and
    // the speed stays halved; jump is refused there.
    while (cat.body.x < 210) stepCat(cat, input({ down: true, right: true }), solids);
    const under = runCat(cat, solids, gameInputs(script().hold('right', 4).hold('jump', 4)));
    expect(stepsWith(under, 'jumped')).toEqual([]);
    expect(under.every((s) => s.h === CAT_CROUCH_HEIGHT && s.grounded)).toBe(true);
    expect(Math.abs(cat.body.vx)).toBeLessThanOrEqual(PLATFORM_MOVE.walkSpeed / 2);
    expect(cat.crouched).toBe(true);

    // Out from under the shelf, the cat stands up by itself and walks at full speed again.
    const out = runCat(cat, solids, gameInputs(script().hold('right', 100)));
    expect(out.at(-1)).toMatchObject({ h: CAT_HEIGHT, vx: PLATFORM_MOVE.walkSpeed, anim: 'walk' });
    expect(cat.crouched).toBe(false);

    // Still and crouched shows `crouch`.
    const still = runCat(cat, solids, gameInputs(script().hold('down', 20)));
    expect(still.at(-1)).toMatchObject({ vx: 0, anim: 'crouch', h: CAT_CROUCH_HEIGHT });
  });

  it('keeps facing when idle and follows the last horizontal input', () => {
    const solids = world().floor(FLOOR, -100, 600).build();
    const cat = createCat(100, FLOOR, solids, { facing: 1 });
    runCat(cat, solids, gameInputs(script().hold('left', 10).wait(30)));
    expect(cat.facing).toBe(-1);
    expect(cat.anim).toBe('idle');
    expect(cat.body.vx).toBe(0);
    runCat(cat, solids, gameInputs(script().hold(['left', 'right'], 10)));
    expect(cat.facing).toBe(-1);
    runCat(cat, solids, gameInputs(script().hold('right', 1).wait(30)));
    expect(cat.facing).toBe(1);
  });

  it('down + jump drops through a one-way plank but not a solid floor', () => {
    const solids = world()
      .floor(FLOOR, -100, 600)
      .oneWay(0, FLOOR - 40, 200)
      .build();
    const cat = createCat(100, FLOOR - 40, solids);
    expect(cat.body.grounded).toBe(true);
    const run = runCat(
      cat,
      solids,
      gameInputs(script().hold('down', 2).hold(['down', 'jump'], 1).wait(60)),
    );
    expect(stepsWith(run, 'jumped')).toEqual([]);
    expect(stepsWith(run, 'landed')).toHaveLength(1);
    expect(catFeetY(cat)).toBe(FLOOR);
    expect(cat.body.h).toBe(CAT_HEIGHT);

    const again = runCat(cat, solids, gameInputs(script().hold(['down', 'jump'], 1).wait(30)));
    expect(stepsWith(again, 'jumped')).toEqual([]);
    expect(catFeetY(cat)).toBe(FLOOR);
  });

  it('carry mode is slower with a lower jump', () => {
    const solids = world().floor(FLOOR, -100, 2000).build();
    /** Top speed after walking right, and the highest rise of a full jump, in a standing mode. */
    const measure = (baseMode: 'platform' | 'carry'): { speed: number; rise: number } => {
      const cat = createCat(50, FLOOR, solids, { baseMode });
      const walk = runCat(cat, solids, gameInputs(script().hold('right', 60)));
      expect(cat.mode).toBe(baseMode);
      const jump = runCat(cat, solids, gameInputs(script().hold('jump', 40).wait(60)));
      expect(stepsWith(jump, 'jumped')).toEqual([0]);
      expect(stepsWith(jump, 'landed')).toHaveLength(1);
      return {
        speed: walk.at(-1)?.vx ?? 0,
        rise: FLOOR - Math.min(...jump.map((s) => s.y + s.h)),
      };
    };
    const platform = measure('platform');
    const carry = measure('carry');
    expect(platform.speed).toBe(PLATFORM_MOVE.walkSpeed);
    expect(carry.speed).toBe(CARRY_MOVE.walkSpeed);
    expect(carry.speed).toBeLessThan(platform.speed);
    expect(carry.rise).toBeGreaterThan(0);
    expect(carry.rise).toBeLessThan(platform.rise);

    // Crouching while carrying still sneaks; standing up again goes back to carrying.
    const cat = createCat(50, FLOOR, solids, { baseMode: 'carry' });
    stepCat(cat, input({ down: true }), solids);
    expect(cat.mode).toBe('sneak');
    stepCat(cat, NO_INPUT, solids);
    expect(cat.mode).toBe('carry');
    // A minigame switches the standing mode between steps (picking up, putting down).
    cat.baseMode = 'platform';
    stepCat(cat, NO_INPUT, solids);
    expect(cat.mode).toBe('platform');
  });

  it('reports action presses and shows the air animations', () => {
    const solids = world().floor(FLOOR, -100, 600).build();
    const cat = createCat(100, FLOOR, solids, { facing: -1 });
    const run = runCat(cat, solids, gameInputs(script().hold('action', 3).wait(1).tap('action')));
    expect(run.flatMap((s) => s.events)).toEqual([
      { type: 'action', x: 100, y: FLOOR, facing: -1 },
      { type: 'action', x: 100, y: FLOOR, facing: -1 },
    ]);

    const jump = runCat(cat, solids, gameInputs(script().hold('jump', 40).wait(20)));
    const anims = jump.map((s) => s.anim).filter((a, i, all) => a !== all[i - 1]);
    expect(anims).toEqual(['jumpUp', 'fall', 'land', 'idle']);
  });
});
