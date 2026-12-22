// One test per rule of FR-20 (Trolley Dash), plus the three named in PLAN P4.S10. Positions and
// numbers come from `world.ts`, `course.ts` and `balance/cart-run.ts`, so tuning does not break
// the tests.
import { describe, expect, it } from 'vitest';
import { cartRunBot } from '../../../../tests/support/bots/cart-run';
import { playBot } from '../../../../tests/support/ladder';
import type { CartRunBalance } from '../../balance/cart-run';
import {
  CAR_REVERSE_STEPS,
  CART_RUN_BALANCE,
  PUDDLE_DRAG,
  SEGMENT_KINDS,
  WOBBLE_LIMIT,
  WOBBLE_STEPS,
} from '../../balance/cart-run';
import { CAT_GRAVITY, RIDE, RIDE_MOVE } from '../../balance/cat';
import type { Difficulty } from '../../balance/difficulty';
import { DIFFICULTIES } from '../../balance/difficulty';
import { createRider, createVehicle } from '../../cat/controller';
import { attemptResult, createAttempt, stepAttempt } from '../../framework/attempt';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import type { CartRunEvent, CartRunState, Course, CourseCan, ObstacleKind } from '.';
import {
  BARRIER_CLEARANCE,
  buildCourse,
  CAN_COUNT,
  CAN_LIFT,
  CAR,
  carBlockEnd,
  carBlocks,
  carRect,
  cartRun,
  CART_RUN_EVENT_TYPES,
  cartRunProgress,
  cartRunResult,
  checkCartRunTuning,
  createCartRun,
  GROUND_Y,
  obstacleRect,
  rampSolids,
  RUN_IN,
  START_X,
  stepCartRun,
  TROLLEY,
  trolleyFront,
  tuningOf,
} from '.';

const JUMP: GameInput = { ...NO_INPUT, up: true, jumpPressed: true };
const HOLD: GameInput = { ...NO_INPUT, up: true };
const RIGHT: GameInput = { ...NO_INPUT, right: true };
const LEFT: GameInput = { ...NO_INPUT, left: true };
const DOWN: GameInput = { ...NO_INPUT, down: true };

type Stamped = CartRunEvent & { readonly step: number };

function run(s: CartRunState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps && s.phase === 'ride'; i++) {
    for (const e of stepCartRun(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

/** Steps with `input` until `until` holds (at most `limit` steps). */
function runUntil(
  s: CartRunState,
  input: GameInput,
  until: (s: CartRunState) => boolean,
  limit = 3000,
): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < limit && s.phase === 'ride' && !until(s); i++) {
    for (const e of stepCartRun(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

const ofType = <T extends CartRunEvent['type']>(
  events: readonly Stamped[],
  type: T,
): (Extract<CartRunEvent, { type: T }> & { step: number })[] =>
  events.filter((e) => e.type === type) as (Extract<CartRunEvent, { type: T }> & {
    step: number;
  })[];

interface Layout {
  readonly obstacles?: readonly (readonly [ObstacleKind, number])[];
  readonly puddles?: readonly (readonly [x: number, w: number])[];
  readonly cars?: readonly (readonly [x: number, triggerX: number])[];
  readonly cans?: readonly CourseCan[];
  readonly gateX?: number;
}

/** An attempt on a hand-made stretch of ramp instead of the seeded course. */
function onRamp(layout: Layout, difficulty: Difficulty = 'normal'): CartRunState {
  const base = createCartRun(1, difficulty);
  const gateX = layout.gateX ?? 6000;
  const course: Course = {
    segments: [],
    obstacles: (layout.obstacles ?? []).map(([kind, x], id) => ({
      id,
      kind,
      x,
      rect: obstacleRect(kind, x),
    })),
    puddles: (layout.puddles ?? []).map(([x, w], id) => ({ id, x, w })),
    cars: (layout.cars ?? []).map(([x, triggerX], id) => ({ id, x, triggerX })),
    cans: layout.cans ?? [],
    gateX,
  };
  return {
    ...base,
    course,
    solids: rampSolids(gateX),
    hit: course.obstacles.map(() => false),
    cars: course.cars.map(() => ({ phase: 'parked', phaseStep: 0, depth: 0, hit: false })),
    cans: course.cans.map(() => false),
  };
}

/** Puts the trolley (and the cat in it) with its front at `front`, rolling at `speed`. */
function place(s: CartRunState, front: number, speed: number): void {
  s.trolley = createVehicle(front - TROLLEY.w / 2, GROUND_Y, TROLLEY, s.solids, speed);
  s.cat = createRider(s.trolley);
}

/** A full hop now: jump pressed, then held, then let go until the trolley stands again. */
function fullHop(s: CartRunState): Stamped[] {
  const events = run(s, JUMP, 1);
  events.push(...run(s, HOLD, 13));
  events.push(...runUntil(s, NO_INPUT, (x) => x.trolley.body.grounded));
  return events;
}

/** Whether a full hop from a trolley whose front is `before` px short of `x` clears it. */
function hopClears(layout: Layout, before: number, speed: number, d: Difficulty): boolean {
  const s = onRamp(layout, d);
  const x = layout.obstacles?.[0]?.[1] ?? layout.puddles?.[0]?.[0] ?? 0;
  place(s, x - before, speed);
  const events = fullHop(s);
  events.push(...run(s, NO_INPUT, 20));
  return s.wobbles === 0 && ofType(events, 'splashed').length === 0;
}

/** The take-off distances (front to obstacle, every 0.5 px) at which a full hop clears it. */
const clearingTakeOffs = (layout: Layout, speed: number, d: Difficulty): number[] =>
  Array.from({ length: 240 }, (_, i) => i / 2).filter((k) => hopClears(layout, k, speed, d));

/** The steps a trolley rolls (and how far its front goes) on a hop from flat ground. */
function hopReach(speed: number): number {
  let vy = -(RIDE_MOVE.jump?.speed ?? 0);
  let h = 0;
  let steps = 0;
  do {
    h -= vy;
    vy += CAT_GRAVITY;
    steps++;
  } while (h > 0);
  return steps * speed;
}

describe('cart-run', () => {
  it('the trolley rolls down the ramp by itself; left brakes and right pushes within the band', () => {
    for (const d of DIFFICULTIES) {
      const { band } = CART_RUN_BALANCE[d];
      const s = onRamp({}, d);
      expect(s.trolley.speed).toBe(band.cruise);
      const x = s.trolley.body.x;
      run(s, NO_INPUT, 100);
      expect(s.trolley.body.x - x).toBeCloseTo(100 * band.cruise, 6);
      expect(s.cat.anim).toBe('ride');
      run(s, RIGHT, 1);
      expect(s.trolley.speed).toBeCloseTo(Math.min(band.max, band.cruise + RIDE.push), 9);
      run(s, RIGHT, 200);
      expect(s.trolley.speed).toBe(band.max);
      run(s, LEFT, 200);
      expect(s.trolley.speed).toBe(band.min);
      run(s, NO_INPUT, 300);
      expect(s.trolley.speed).toBe(band.cruise);
      // The cat rides in it (`ride` mode): it never walks off.
      expect(s.cat.mode).toBe('ride');
      expect(s.cat.body.x + s.cat.body.w / 2).toBeCloseTo(s.trolley.body.x + TROLLEY.w / 2, 9);
    }
  });

  it('jump hops the trolley over cones and kerbs; rolling into one is a wobble', () => {
    for (const kind of ['cone', 'kerb'] as const) {
      const layout: Layout = { obstacles: [[kind, 400]] };
      const rolled = onRamp(layout);
      const events = runUntil(rolled, NO_INPUT, (s) => s.trolley.body.x > 420);
      expect(ofType(events, 'wobbled')).toEqual([
        expect.objectContaining({ what: kind, wobbles: 1 }),
      ]);
      const { band } = CART_RUN_BALANCE.normal;
      expect(clearingTakeOffs(layout, band.cruise, 'normal').length).toBeGreaterThan(0);
    }
  });

  it('down ducks under a barrier; sitting up or hopping into it is a wobble', () => {
    const layout: Layout = { obstacles: [['barrier', 400]] };
    const rect = obstacleRect('barrier', 400);
    expect(rect.y + rect.h).toBe(GROUND_Y - BARRIER_CLEARANCE);
    const past = (s: CartRunState): boolean => s.trolley.body.x > 420;
    const sitting = onRamp(layout);
    expect(ofType(runUntil(sitting, NO_INPUT, past), 'wobbled')).toEqual([
      expect.objectContaining({ what: 'barrier' }),
    ]);
    const ducked = onRamp(layout);
    runUntil(ducked, NO_INPUT, (s) => trolleyFront(s) > 360);
    runUntil(ducked, DOWN, past);
    expect(ducked.wobbles).toBe(0);
    // A hop under it hits the arm, ducked or not.
    const hopping = onRamp(layout);
    runUntil(hopping, NO_INPUT, (s) => trolleyFront(s) > 380);
    run(hopping, JUMP, 1);
    runUntil(hopping, { ...HOLD, down: true }, past);
    expect(hopping.wobbles).toBe(1);
  });

  it('a puddle slows the trolley down; a hop over it does not', () => {
    const layout: Layout = { puddles: [[400, 48]] };
    const { band } = CART_RUN_BALANCE.normal;
    const s = onRamp(layout);
    const events = runUntil(s, RIGHT, (x) => x.trolley.body.x > 460);
    expect(ofType(events, 'splashed')).toHaveLength(1);
    expect(s.wobbles).toBe(0);
    expect(s.trolley.speed).toBeLessThan(band.max - PUDDLE_DRAG);
    expect(s.trolley.speed).toBeGreaterThanOrEqual(band.min);
    // Over it, the speed holds.
    const takeOffs = clearingTakeOffs(layout, band.max, 'normal');
    expect(takeOffs.length).toBeGreaterThan(0);
    const over = onRamp(layout);
    place(over, 400 - (takeOffs[Math.floor(takeOffs.length / 2)] ?? 0), band.max);
    fullHop(over);
    expect(over.trolley.body.x).toBeGreaterThan(400 + 48 - TROLLEY.w / 2);
    // Only the take-off step rolled it: no drag.
    expect(over.trolley.speed).toBeCloseTo(band.max - RIDE.roll, 9);
  });

  it('reversing cars show lights for the warning time before moving', () => {
    for (const d of DIFFICULTIES) {
      const t = CART_RUN_BALANCE[d];
      const s = onRamp({ cars: [[900, 500]] }, d);
      const car = s.cars[0];
      if (car === undefined) throw new Error('no car');
      // Nothing happens until the trolley's front reaches the trigger.
      runUntil(s, LEFT, () => car.phase !== 'parked');
      expect(trolleyFront(s)).toBeGreaterThanOrEqual(500);
      const lit = s.steps;
      const log: { step: number; phase: string; depth: number; blocks: boolean }[] = [];
      const events: Stamped[] = [];
      for (let i = 0; i < 400 && car.phase !== 'done'; i++) {
        events.push(...run(s, LEFT, 1));
        log.push({ step: s.steps, phase: car.phase, depth: car.depth, blocks: carBlocks(car) });
      }
      // Lights for exactly the warning time, parked (not moved, not blocking) all along.
      const lights = log.filter((e) => e.phase === 'lights');
      expect(lights.length + 1).toBe(t.warningSteps);
      expect(lights.every((e) => e.depth === 0 && !e.blocks)).toBe(true);
      expect(ofType(events, 'carReversing')).toEqual([
        expect.objectContaining({ car: 0, step: lit + t.warningSteps }),
      ]);
      // Then it backs out, blocks the lane while half way out or more, and pulls back in.
      const blocking = log.filter((e) => e.blocks).map((e) => e.step);
      expect(blocking[0]).toBe(lit + t.warningSteps + CAR_REVERSE_STEPS / 2);
      expect(blocking.at(-1)).toBe(lit + carBlockEnd(t));
      expect(log.every((e, i) => i === 0 || e.step === (log[i - 1]?.step ?? 0) + 1)).toBe(true);
      expect(events.map((e) => e.type)).toEqual(['carReversing', 'carReturning', 'carParked']);
      expect(car.depth).toBe(0);
    }
  });

  it('a car out in the lane is a wobble; braking at its lights lets the trolley pass after it', () => {
    for (const d of DIFFICULTIES) {
      const t = CART_RUN_BALANCE[d];
      const course = buildCourse(1, t);
      const car = course.cars[0];
      if (car === undefined) throw new Error(`no car on ${d}`);
      const layout: Layout = { cars: [[car.x, car.triggerX]] };
      const rolling = onRamp(layout, d);
      place(rolling, car.triggerX - 20, t.band.cruise);
      runUntil(rolling, NO_INPUT, (s) => s.trolley.body.x > car.x + CAR.w);
      expect(rolling.wobbles).toBe(1);
      // Braking from the step after the lights come on, it reaches the car once it is back in.
      const braking = onRamp(layout, d);
      place(braking, car.triggerX - 20, t.band.cruise);
      runUntil(braking, NO_INPUT, (s) => s.cars[0]?.phase === 'lights');
      runUntil(braking, LEFT, (s) => s.cars[0]?.phase === 'done');
      runUntil(braking, NO_INPUT, (s) => s.trolley.body.x > car.x + CAR.w);
      expect(braking.wobbles).toBe(0);
    }
  });

  it('the third wobble tips the trolley', () => {
    const cones = [400, 600, 800, 1000].map((x): [ObstacleKind, number] => ['cone', x]);
    const s = onRamp({ obstacles: cones });
    const events = runUntil(s, NO_INPUT, (x) => x.trolley.body.x > 1100);
    expect(ofType(events, 'wobbled').map((e) => e.wobbles)).toEqual([1, 2, 3]);
    expect(ofType(events, 'tipped')).toHaveLength(1);
    expect(events.at(-1)?.type).toBe('tipped');
    expect(WOBBLE_LIMIT).toBe(3);
    expect(s.phase).toBe('tipped');
    expect(cartRun.status(s)).toBe('failed');
    expect(stepCartRun(s, RIGHT)).toEqual([]);
    expect(s.hit).toEqual([true, true, true, false]);
    expect(cartRunResult(s)).toEqual(expect.objectContaining({ cleared: false, score: 3 }));
  });

  it('a wobble costs speed and control for under 1 s and touches each thing once', () => {
    const { band } = CART_RUN_BALANCE.normal;
    expect(WOBBLE_STEPS).toBeLessThanOrEqual(60);
    // A cone with a kerb right behind it: the kerb comes during the wobble.
    const s = onRamp({
      obstacles: [
        ['cone', 400],
        ['kerb', 420],
      ],
    });
    const events = runUntil(s, RIGHT, (x) => x.wobbles > 0);
    expect(ofType(events, 'setback')).toHaveLength(1);
    expect(s.trolley.speed).toBe(band.min);
    // Holding right and pressing jump do nothing while it wobbles: it rolls.
    const during = run(s, JUMP, 1);
    during.push(...run(s, RIGHT, WOBBLE_STEPS - 2));
    expect(ofType(during, 'jumped')).toEqual([]);
    expect(s.trolley.speed).toBeCloseTo(
      Math.min(band.cruise, band.min + (WOBBLE_STEPS - 1) * RIDE.roll),
      6,
    );
    expect(s.wobbles).toBe(1);
    expect(s.hit).toEqual([true, false]);
    // Control is back after it: right pushes again; the cone, still under the trolley, is not
    // touched again.
    run(s, RIGHT, 2);
    expect(s.wobbleLeft).toBe(0);
    const speed = s.trolley.speed;
    run(s, RIGHT, 1);
    expect(s.trolley.speed).toBeCloseTo(speed + RIDE.push, 9);
    expect(s.wobbles).toBe(1);
  });

  it('reaching the bottom gate clears it; mastery is no wobble', () => {
    const clean = onRamp({ gateX: 800 });
    const events = runUntil(clean, RIGHT, () => false);
    expect(ofType(events, 'gateReached')).toEqual([expect.objectContaining({ x: 800 })]);
    expect(trolleyFront(clean)).toBeGreaterThanOrEqual(800);
    expect(cartRun.status(clean)).toBe('cleared');
    expect(cartRunProgress(clean)).toBe(1);
    expect(cartRunResult(clean)).toEqual(
      expect.objectContaining({ cleared: true, mastery: true, score: 0 }),
    );
    const bumped = onRamp({ obstacles: [['kerb', 400]], gateX: 800 });
    runUntil(bumped, RIGHT, () => false);
    expect(cartRun.status(bumped)).toBe('cleared');
    expect(cartRunResult(bumped)).toEqual(
      expect.objectContaining({ cleared: true, mastery: false, score: 1 }),
    );
    // Short of the gate there is no clear.
    const short = onRamp({ gateX: 800 });
    runUntil(short, NO_INPUT, (s) => trolleyFront(s) > 700);
    expect(cartRun.status(short)).toBe('running');
    expect(cartRunProgress(short)).toBeGreaterThan(0.8);
    expect(cartRunProgress(short)).toBeLessThan(1);
  });

  it('five cans float along the route, each taken by touching it once', () => {
    for (const d of DIFFICULTIES) {
      for (let seed = 1; seed <= 20; seed++) {
        const c = buildCourse(seed, CART_RUN_BALANCE[d]);
        expect(c.cans).toHaveLength(CAN_COUNT);
        expect(CAN_COUNT).toBe(5);
        // In order along the ramp, each over a different segment, all above a sitting cat's head.
        const xs = c.cans.map((can) => can.x);
        expect([...xs].sort((a, b) => a - b)).toEqual(xs);
        for (const can of c.cans) {
          expect(can.y).toBe(GROUND_Y - CAN_LIFT);
          expect(can.x).toBeGreaterThan(START_X + RUN_IN);
          expect(can.x).toBeLessThan(c.gateX);
        }
        const owners = c.cans.map((can) =>
          c.segments.findIndex((seg) => can.x >= seg.x && can.x <= seg.x + seg.length),
        );
        expect(owners.every((i) => i >= 0)).toBe(true);
        expect(new Set(owners).size).toBe(CAN_COUNT);
      }
    }
    // Rolling under a can does not reach it; a full hop under it does, once.
    const can = { x: 400, y: GROUND_Y - CAN_LIFT };
    const under = onRamp({ cans: [can] });
    runUntil(under, NO_INPUT, (s) => s.trolley.body.x > 420);
    expect(under.cans).toEqual([false]);
    const { band } = CART_RUN_BALANCE.normal;
    const hopped = onRamp({ cans: [can] });
    place(hopped, 400 - Math.round(band.cruise * 8), band.cruise);
    const events = fullHop(hopped);
    expect(ofType(events, 'canCollected')).toEqual([
      expect.objectContaining({ index: 0, x: can.x, y: can.y }),
    ]);
    expect(hopped.cans).toEqual([true]);
    expect(cartRunResult(hopped).cans).toBe(1);
  });

  it('seeded courses always leave a passable line', () => {
    for (const d of DIFFICULTIES) {
      const t: CartRunBalance = CART_RUN_BALANCE[d];
      const { band } = t;
      // A full hop at the top of the band lands before the next obstacle can be in the way.
      const spacing = hopReach(band.max) + TROLLEY.w;
      for (let seed = 1; seed <= 100; seed++) {
        const c = buildCourse(seed, t);
        expect(c.segments.length).toBeGreaterThanOrEqual(CAN_COUNT);
        // Everything in order along the ramp; a car's stretch runs from its trigger to its far side.
        const things = [
          ...c.obstacles.map((o) => ({ x: o.rect.x, end: o.rect.x + o.rect.w })),
          ...c.puddles.map((p) => ({ x: p.x, end: p.x + p.w })),
          ...c.cars.map((car) => ({ x: car.triggerX - band.max, end: car.x + CAR.w })),
        ].sort((a, b) => a.x - b.x);
        let end = START_X + TROLLEY.w / 2;
        for (const thing of things) {
          expect(thing.x - end, `${d} seed ${String(seed)}`).toBeGreaterThanOrEqual(spacing);
          end = thing.end;
        }
        expect(c.gateX - end).toBeGreaterThan(spacing);
        // At its rolling speed a trolley that brakes at once is past each car's lane only after
        // the car has pulled back in; rolling on, it would meet the car in the lane.
        for (const car of c.cars) {
          let v = band.cruise;
          let front = car.triggerX + v;
          for (let i = 1; i <= carBlockEnd(t); i++) {
            v = Math.max(band.min, v - RIDE.brake);
            front += v;
          }
          expect(front).toBeLessThanOrEqual(car.x);
          const arrival = (car.x - car.triggerX) / band.cruise;
          expect(arrival).toBeGreaterThan(t.warningSteps + CAR_REVERSE_STEPS / 2);
          expect(arrival).toBeLessThan(carBlockEnd(t));
        }
        // A slow line is in time too: rolling through every puddle, braking at every car's
        // lights until it is back in, the trolley reaches the gate before the time is up.
        if (seed <= 40) {
          const slow = onRamp(
            {
              cars: c.cars.map((car) => [car.x, car.triggerX] as const),
              puddles: c.puddles.map((p) => [p.x, p.w] as const),
              gateX: c.gateX,
            },
            d,
          );
          const waiting = (x: CartRunState): boolean =>
            x.cars.some(
              (car, i) =>
                car.phase !== 'parked' &&
                car.phase !== 'done' &&
                x.trolley.body.x <= (x.course.cars[i]?.x ?? 0) + CAR.w,
            );
          while (slow.phase === 'ride' && slow.steps < t.timeLimitSteps) {
            stepCartRun(slow, waiting(slow) ? LEFT : NO_INPUT);
          }
          expect(slow.phase, `${d} seed ${String(seed)}`).toBe('cleared');
          expect(slow.wobbles).toBe(0);
        }
      }
      // Every cone and kerb can be hopped from the speed a trolley pushed from the bottom of the
      // band over that spacing reaches, and at the top of the band.
      let v = band.min;
      for (let x = 0; x < spacing - hopReach(band.max); x += v)
        v = Math.min(band.max, v + RIDE.push);
      for (const kind of ['cone', 'kerb'] as const) {
        for (const speed of [v, band.max]) {
          expect(
            clearingTakeOffs({ obstacles: [[kind, 400]] }, speed, d).length,
            `${d} ${kind} at ${speed.toFixed(2)}`,
          ).toBeGreaterThan(0);
        }
      }
    }
    // And a player who knows it rides every one without a wobble.
    for (const d of DIFFICULTIES) {
      for (let seed = 1; seed <= 8; seed++) {
        const run = playBot(cartRun, cartRunBot, 'perfect', d, seed);
        expect(run.result.cleared, `${d} seed ${String(seed)}`).toBe(true);
        expect(run.result.score).toBe(0);
      }
    }
  }, 30_000);

  it('difficulty changes the speed band, the obstacle density and the warning time', () => {
    const [relaxed, normal, challenge] = DIFFICULTIES.map((d) => CART_RUN_BALANCE[d]);
    if (relaxed === undefined || normal === undefined || challenge === undefined) {
      throw new Error('missing level');
    }
    const width = (t: CartRunBalance): number => t.band.max - t.band.min;
    expect(width(relaxed)).toBeLessThan(width(normal));
    expect(width(normal)).toBeLessThan(width(challenge));
    expect(normal.band.max).toBeLessThan(challenge.band.max);
    expect(normal.band.min).toBeGreaterThan(challenge.band.min);
    // FR-20: the lights show 60 steps before a car moves on Normal.
    expect(normal.warningSteps).toBe(60);
    expect(relaxed.warningSteps).toBeGreaterThan(normal.warningSteps);
    expect(normal.warningSteps).toBeGreaterThan(challenge.warningSteps);
    expect(relaxed.reactSteps).toBeGreaterThan(normal.reactSteps);
    expect(normal.reactSteps).toBeGreaterThan(challenge.reactSteps);
    // Obstacles and cars per 1000 px of ramp, over many seeds.
    const density = (t: CartRunBalance): number => {
      let things = 0;
      let length = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const c = buildCourse(seed, t);
        things += c.obstacles.length + c.puddles.length + c.cars.length;
        length += c.gateX;
      }
      return (1000 * things) / length;
    };
    expect(density(relaxed)).toBeLessThan(density(normal));
    expect(density(normal)).toBeLessThan(density(challenge));
    expect(relaxed.gap[0]).toBeGreaterThan(normal.gap[0]);
    expect(normal.gap[0]).toBeGreaterThan(challenge.gap[0]);
    expect(relaxed.comboSpacing).toBeGreaterThan(normal.comboSpacing);
    expect(normal.comboSpacing).toBeGreaterThan(challenge.comboSpacing);
    // 45 s on Normal (FR-20).
    expect(normal.timeLimitSteps).toBe(45 * 60);
  });

  it('the course comes from the seed: obstacles of every kind, never moved by the trolley', () => {
    const t = CART_RUN_BALANCE.challenge;
    expect(buildCourse(7, t)).toEqual(buildCourse(7, t));
    expect(buildCourse(7, t)).not.toEqual(buildCourse(8, t));
    const kinds = new Set<string>();
    const obstacles = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const c = buildCourse(seed, t);
      for (const seg of c.segments) kinds.add(seg.kind);
      for (const o of c.obstacles) obstacles.add(o.kind);
      if (c.puddles.length > 0) obstacles.add('puddle');
      if (c.cars.length > 0) obstacles.add('car');
    }
    // FR-20: cones, reversing cars, puddles, kerbs, and the barriers to duck under.
    expect([...obstacles].sort()).toEqual(['barrier', 'car', 'cone', 'kerb', 'puddle']);
    expect([...kinds].sort()).toEqual([...SEGMENT_KINDS].sort());
    // Two attempts on the same seed, played differently, keep the same course and car triggers.
    const a = createCartRun(5, 'normal');
    const b = createCartRun(5, 'normal');
    run(a, RIGHT, 600);
    run(b, LEFT, 600);
    expect(a.course).toEqual(b.course);
    expect(a.course).toEqual(createCartRun(5, 'normal').course);
  });

  it('a car blocks only the lane box it backs into', () => {
    const r = carRect(900);
    expect(r).toEqual({ x: 900, y: GROUND_Y - CAR.h, w: CAR.w, h: CAR.h });
    // Too tall to hop over: a full hop lifts the trolley's wheels less than the car is tall.
    const s = onRamp({});
    let rise = 0;
    run(s, JUMP, 1);
    for (let i = 0; i < 40; i++) {
      run(s, HOLD, 1);
      rise = Math.max(rise, GROUND_Y - (s.trolley.body.y + s.trolley.body.h));
    }
    expect(rise).toBeLessThan(CAR.h);
  });

  it('a broken balance entry is refused', () => {
    const good = CART_RUN_BALANCE.normal;
    expect(() => {
      checkCartRunTuning(good);
    }).not.toThrow();
    const broken: CartRunBalance[] = [
      { ...good, timeLimitSteps: 0 },
      { ...good, band: { min: 3, cruise: 2, max: 4 } },
      { ...good, gap: [200, 100] },
      { ...good, comboSpacing: 0 },
      { ...good, weights: { ...good.weights, cone: -1 } },
      { ...good, warningSteps: 0 },
      { ...good, carSlack: -1 },
    ];
    for (const t of broken) {
      expect(() => {
        checkCartRunTuning(t);
      }).toThrow(/invalid cart-run tuning/);
    }
  });

  it('lists every event type it emits', () => {
    const seen = new Set<string>();
    const add = (events: readonly CartRunEvent[]): void => {
      for (const e of events) seen.add(e.type);
    };
    // A paw and a duck at the start, then the reasonable bot until it ends: hops, landings,
    // splashes, cars, wobbles, cans and the gate or the tip.
    for (const seed of [1, 2, 3, 4]) {
      const s = createCartRun(seed, 'normal');
      add(stepCartRun(s, { ...NO_INPUT, down: true, action: true, actionPressed: true }));
      const play = cartRunBot.player('reasonable', seed);
      while (s.phase === 'ride' && s.steps < tuningOf(s).timeLimitSteps)
        add(stepCartRun(s, play(s)));
    }
    const tip = onRamp({
      obstacles: [400, 600, 800].map((x): [ObstacleKind, number] => ['cone', x]),
    });
    add(runUntil(tip, NO_INPUT, () => false));
    expect([...seen].sort()).toEqual([...CART_RUN_EVENT_TYPES].sort());
  }, 30_000);

  it('the trolley starts at the top of the ramp, rolling, with the cat in it', () => {
    for (const d of DIFFICULTIES) {
      const s = createCartRun(3, d);
      expect(s.trolley.body.grounded).toBe(true);
      expect(s.trolley.body.x + TROLLEY.w / 2).toBe(START_X);
      expect(s.cat.baseMode).toBe('ride');
      expect(s.wobbles).toBe(0);
      expect(cartRunProgress(s)).toBe(0);
      const first = Math.min(
        ...s.course.obstacles.map((o) => o.x),
        ...s.course.puddles.map((p) => p.x),
        ...s.course.cars.map((c) => c.triggerX),
      );
      expect(first).toBeGreaterThanOrEqual(START_X + RUN_IN);
      // Played through the attempt frame it runs, with the HUD's progress and the focus.
      const attempt = createAttempt(cartRun, d, 3);
      stepAttempt(attempt, NO_INPUT);
      expect(attemptResult(attempt).status).toBe('running');
      expect(cartRun.focusX?.(attempt.state)).toBeGreaterThan(START_X);
    }
  });
});
