import { describe, expect, it } from 'vitest';
import { runCat, stepsWith } from '../../../tests/support/cat';
import { gameInputs } from '../../../tests/support/game-input';
import { script } from '../../../tests/support/script';
import { world } from '../../../tests/support/world';
import {
  CARRY_MOVE,
  CAT_CROUCH_HEIGHT,
  CLIMB,
  CAT_HEIGHT,
  COYOTE_STEPS,
  JUMP_BUFFER_STEPS,
  PLATFORM_MOVE,
  RIDE,
} from '../balance/cat';
import { NO_INPUT } from '../game-input';
import type { GameInput } from '../game-input';
import type { Cat, Climbable, ClimberEvent, Vehicle } from './controller';
import {
  catFeetX,
  catFeetY,
  createCat,
  createRider,
  createVehicle,
  grabbable,
  stepCat,
  stepClimber,
  stepRider,
} from './controller';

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

  it('climb mode grabs pipes and jumps off', () => {
    // A pipe standing on the floor, 96 px tall, and a ladder in the air further right.
    const pipe: Climbable = { kind: 'pipe', x: 196, y: FLOOR - 96, w: 8, h: 96 };
    const ladder: Climbable = { kind: 'ladder', x: 392, y: FLOOR - 140, w: 16, h: 80 };
    const climbables = [pipe, ladder];
    const solids = world().floor(FLOOR, -100, 600).build();
    const UP = input({ up: true });
    const types = (events: readonly ClimberEvent[]): string[] => events.map((e) => e.type);

    // Only a cat in `climb` mode grabs: in `platform` mode up at the pipe is a jump.
    const walker = createCat(204, FLOOR, solids);
    expect(types(stepClimber(walker, JUMP, solids, climbables))).toEqual(['jumped']);

    // Up at the foot of the pipe grabs it (the press does not jump) and climbs.
    const cat = createCat(204, FLOOR, solids, { baseMode: 'climb' });
    expect(grabbable(cat, climbables)).toBe(0);
    expect(types(stepClimber(cat, JUMP, solids, climbables))).toEqual(['grabbed']);
    expect(cat.grip).toBe(0);
    expect(cat.anim).toBe('climb');
    expect(cat.mode).toBe('climb');
    // It slides onto the pipe's middle line and climbs at `upSpeed`, without falling.
    for (let i = 0; i < 10; i++) stepClimber(cat, UP, solids, climbables);
    expect(catFeetX(cat)).toBe(pipe.x + pipe.w / 2);
    const y0 = catFeetY(cat);
    stepClimber(cat, UP, solids, climbables);
    expect(y0 - catFeetY(cat)).toBeCloseTo(CLIMB.upSpeed, 9);
    stepClimber(cat, NO_INPUT, solids, climbables);
    expect(y0 - catFeetY(cat)).toBeCloseTo(CLIMB.upSpeed, 9);
    // It stops level with the top.
    for (let i = 0; i < 200; i++) stepClimber(cat, UP, solids, climbables);
    expect(catFeetY(cat)).toBe(pipe.y);
    expect(cat.grip).toBe(0);

    // Jump jumps off towards the way held, as high as a jump from the ground.
    const run = [stepClimber(cat, input({ ...JUMP, left: true }), solids, climbables)];
    expect(types(run[0] ?? [])).toEqual(['jumped']);
    expect(cat.grip).toBeUndefined();
    expect(cat.facing).toBe(-1);
    expect(cat.body.vx).toBe(-CLIMB.jumpOffSpeed);
    let top = catFeetY(cat);
    for (let i = 0; i < 120; i++) {
      run.push(stepClimber(cat, input({ up: true }), solids, climbables));
      top = Math.min(top, catFeetY(cat));
    }
    expect(pipe.y - top).toBeGreaterThan(30);
    // Holding up while it rises past the pipe it left does not grab it again: it lands.
    expect(run.flat().some((e) => e.type === 'grabbed')).toBe(false);
    expect(run.flat().filter((e) => e.type === 'landed')).toHaveLength(1);
    expect(catFeetY(cat)).toBe(FLOOR);
    expect(catFeetX(cat)).toBeLessThan(pipe.x);

    // Climbing down onto the floor lets go: the cat stands there.
    const down = createCat(200, FLOOR, solids, { baseMode: 'climb' });
    stepClimber(down, UP, solids, climbables);
    for (let i = 0; i < 20; i++) stepClimber(down, UP, solids, climbables);
    const back = runClimb(down, input({ down: true }), 40, solids, climbables);
    expect(types(back.flat())).toContain('letGo');
    expect(down.grip).toBeUndefined();
    expect(down.body.grounded).toBe(true);
    expect(catFeetY(down)).toBe(FLOOR);

    // Down while falling past the ladder grabs it; down past its bottom lets go and falls.
    const faller = createCat(400, FLOOR - 160, solids, { baseMode: 'climb' });
    expect(faller.body.grounded).toBe(false);
    const fall = runClimb(faller, input({ down: true }), 120, solids, climbables);
    const kinds = types(fall.flat());
    expect(kinds.indexOf('grabbed')).toBeGreaterThanOrEqual(0);
    expect(kinds.indexOf('letGo')).toBeGreaterThan(kinds.indexOf('grabbed'));
    expect(kinds.indexOf('landed')).toBeGreaterThan(kinds.indexOf('letGo'));
    expect(catFeetY(faller)).toBe(FLOOR);
    // After letting go it cannot grab again at once.
    expect(faller.grip).toBeUndefined();
  });
});

/** Steps a climbing cat `steps` times with the same input; the events of each step. */
function runClimb(
  cat: Cat,
  held: GameInput,
  steps: number,
  solids: ReturnType<ReturnType<typeof world>['build']>,
  climbables: readonly Climbable[],
): ClimberEvent[][] {
  return Array.from({ length: steps }, () => stepClimber(cat, held, solids, climbables));
}

describe('ride mode', () => {
  const BAND = { min: 1.5, cruise: 2, max: 3 };
  const SIZE = { w: 24, h: 18 };
  const road = world().floor(FLOOR, -100, 4000).build();
  const ride = (speed = BAND.cruise): { cat: Cat; vehicle: Vehicle } => {
    const vehicle = createVehicle(100, FLOOR, SIZE, road, speed);
    return { cat: createRider(vehicle), vehicle };
  };
  /** The cat sits centred in the vehicle, feet `RIDE.seat` below its top. */
  const seated = (cat: Cat, vehicle: Vehicle): void => {
    expect(catFeetX(cat)).toBeCloseTo(vehicle.body.x + vehicle.body.w / 2, 9);
    expect(catFeetY(cat)).toBeCloseTo(vehicle.body.y + RIDE.seat, 9);
  };

  it('input changes the vehicle, not the cat: speed within the band, hops and ducks', () => {
    // Without input it rolls to the cruising speed; right pushes up to the top of the band and
    // left brakes down to its bottom, at the `RIDE` rates; the cat never walks.
    const slow = ride(BAND.min);
    stepRider(slow.cat, slow.vehicle, BAND, NO_INPUT, road);
    expect(slow.vehicle.speed).toBeCloseTo(BAND.min + RIDE.roll, 9);
    for (let i = 0; i < 200; i++) stepRider(slow.cat, slow.vehicle, BAND, NO_INPUT, road);
    expect(slow.vehicle.speed).toBe(BAND.cruise);
    const { cat, vehicle } = ride();
    stepRider(cat, vehicle, BAND, RIGHT, road);
    expect(vehicle.speed).toBeCloseTo(BAND.cruise + RIDE.push, 9);
    for (let i = 0; i < 200; i++) stepRider(cat, vehicle, BAND, RIGHT, road);
    expect(vehicle.speed).toBe(BAND.max);
    const x = vehicle.body.x;
    stepRider(cat, vehicle, BAND, input({ left: true }), road);
    expect(vehicle.speed).toBeCloseTo(BAND.max - RIDE.brake, 9);
    expect(vehicle.body.x - x).toBeCloseTo(vehicle.speed, 9);
    for (let i = 0; i < 200; i++) stepRider(cat, vehicle, BAND, input({ left: true }), road);
    expect(vehicle.speed).toBe(BAND.min);
    expect(cat.mode).toBe('ride');
    expect(cat.facing).toBe(1);
    expect(cat.anim).toBe('ride');
    seated(cat, vehicle);

    // Jump hops the vehicle with the cat in it; the speed holds in the air.
    const hop = ride();
    const events = stepRider(hop.cat, hop.vehicle, BAND, JUMP, road);
    expect(events.map((e) => e.type)).toEqual(['jumped']);
    let top = FLOOR;
    let landed = 0;
    for (let i = 0; i < 60; i++) {
      const e = stepRider(hop.cat, hop.vehicle, BAND, input({ up: true, right: true }), road);
      seated(hop.cat, hop.vehicle);
      if (!hop.vehicle.body.grounded) expect(hop.vehicle.speed).toBe(BAND.cruise);
      top = Math.min(top, hop.vehicle.body.y + hop.vehicle.body.h);
      landed += e.filter((ev) => ev.type === 'landed').length;
    }
    expect(landed).toBe(1);
    const fullRise = FLOOR - top;
    expect(fullRise).toBeGreaterThan(30);
    // Letting go of jump early cuts the hop.
    const tap = ride();
    stepRider(tap.cat, tap.vehicle, BAND, JUMP, road);
    let tapTop = FLOOR;
    for (let i = 0; i < 40; i++) {
      stepRider(tap.cat, tap.vehicle, BAND, NO_INPUT, road);
      tapTop = Math.min(tapTop, tap.vehicle.body.y + tap.vehicle.body.h);
    }
    expect(FLOOR - tapTop).toBeLessThan(fullRise / 2);

    // Down ducks the cat into the vehicle (a lower box, the same seat), in the air too; a ducked
    // cat lets go of the handle and cannot hop: the press waits (buffered) until it sits up.
    const duck = ride();
    const ducked = stepRider(duck.cat, duck.vehicle, BAND, input({ down: true }), road);
    expect(ducked.map((e) => e.type)).toEqual(['crouched']);
    expect(duck.cat.body.h).toBe(CAT_CROUCH_HEIGHT);
    expect(duck.cat.anim).toBe('crouch');
    expect(duck.cat.mode).toBe('ride');
    seated(duck.cat, duck.vehicle);
    stepRider(duck.cat, duck.vehicle, BAND, input({ down: true, right: true }), road);
    expect(duck.vehicle.speed).toBe(BAND.cruise);
    stepRider(
      duck.cat,
      duck.vehicle,
      BAND,
      input({ down: true, up: true, jumpPressed: true }),
      road,
    );
    expect(duck.vehicle.body.grounded).toBe(true);
    const up = stepRider(duck.cat, duck.vehicle, BAND, input({ up: true }), road);
    expect(up.map((e) => e.type)).toEqual(['jumped']);
    expect(duck.cat.body.h).toBe(CAT_HEIGHT);
    stepRider(duck.cat, duck.vehicle, BAND, input({ up: true, down: true }), road);
    expect(duck.cat.crouched).toBe(true);
    expect(duck.vehicle.body.grounded).toBe(false);
  });
});
