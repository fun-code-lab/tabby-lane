// One test per rule of FR-14 (Bottle-Cap Golf), plus the three named in PLAN P3.S8. Positions and
// numbers come from `world.ts` and `balance/cap-golf.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { capGolfBot } from '../../../../tests/support/bots/cap-golf';
import { playBot } from '../../../../tests/support/ladder';
import type { CapGolfBalance } from '../../balance/cap-golf';
import {
  AIM_ANGLES,
  CAP_FRICTION,
  CAP_GOLF_BALANCE,
  CAP_GRAVITY,
  CAPTURE_SPEED,
  CAT_WALK_SPEED,
  DOG_SNIFF_STEPS,
  HOLE_PAUSE_STEPS,
  SHOT_SPEED_MAX,
  SHOT_SPEED_MIN,
  WALL_RESTITUTION,
} from '../../balance/cap-golf';
import { DIFFICULTIES } from '../../balance/difficulty';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import type { Cap, CapEvent, CapGolfEvent, CapGolfState, Course, FloorPiece, HoleLayout } from '.';
import {
  CAN_SIZE,
  CAP_GOLF_EVENT_TYPES,
  CAP_H,
  capGolf,
  capGolfProgress,
  capGolfResult,
  CEILING_Y,
  checkCapGolfTuning,
  compileHole,
  COURSES,
  courseOf,
  createCapGolf,
  FLOOR_Y,
  gapCentre,
  HALL_W,
  HOLE_COUNT,
  HOLES,
  isCaptured,
  launchCap,
  powerAfter,
  restingCap,
  shotSpeed,
  slopeOf,
  standX,
  stepCap,
  stepCapGolf,
  strokeLimit,
  totalStrokes,
  tuningOf,
} from '.';

const F = FLOOR_Y;
const UP: GameInput = { ...NO_INPUT, up: true, jumpPressed: true };
const DOWN: GameInput = { ...NO_INPUT, down: true };
const LEFT: GameInput = { ...NO_INPUT, left: true };
const PRESS: GameInput = { ...NO_INPUT, action: true, actionPressed: true };
const HOLD: GameInput = { ...NO_INPUT, action: true };

type Stamped = CapGolfEvent & { readonly step: number };

/** Steps `s` with `input` `steps` times; every event, stamped with the state's step. */
function run(s: CapGolfState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepCapGolf(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

/** Steps with no input until `done` holds (or a limit is reached); every event. */
function until(s: CapGolfState, done: (s: CapGolfState) => boolean, limit = 4000): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < limit && !done(s); i++) events.push(...run(s, NO_INPUT, 1));
  return events;
}

const ofType = <T extends CapGolfEvent['type']>(
  events: readonly CapGolfEvent[],
  type: T,
): Extract<CapGolfEvent, { type: T }>[] =>
  events.filter((e) => e.type === type) as Extract<CapGolfEvent, { type: T }>[];

const piece = (x0: number, x1: number, y0: number, y1 = y0, surface = 'tile'): FloorPiece =>
  ({ x0, x1, y0, y1, surface }) as FloorPiece;

/** A test hall with `floor` and a cabinet at the far right, out of the way. */
function hall(floor: FloorPiece[], furniture: Partial<HoleLayout['furniture']> = {}): Course {
  return compileHole({
    name: 'test',
    floor,
    furniture: {
      kind: 'cabinet',
      x: 440,
      w: 40,
      top: F - 40,
      gap: 6,
      surface: 'wood',
      ...furniture,
    },
    teeX: 40,
    can: { x: 20, y: CEILING_Y + 20 },
  });
}

/** A cap at `x`, `y` already moving with `vx`, `vy`. */
function moving(x: number, y: number, vx: number, vy = 0, grounded = vy === 0): Cap {
  return { ...restingCap(x, y), vx, vy, grounded, moving: true };
}

/** Steps `cap` on `course` until it rests (or is captured, with `capture`); every event. */
function roll(cap: Cap, course: Course, capture = false): CapEvent[] {
  const events: CapEvent[] = [];
  for (let i = 0; i < 2000 && cap.moving; i++) {
    stepCap(cap, course, events);
    if (capture && isCaptured(cap, course)) break;
  }
  return events;
}

/** Puts the state's cap at rest at `x` on the floor of the hole being played. */
function placeCap(s: CapGolfState, x: number): void {
  const course = courseOf(s);
  const y = course.floor.find((p) => x >= p.x0 && x < p.x1)?.y0 ?? F;
  s.cap = restingCap(x, y);
}

describe('cap-golf cap physics (FR-14)', () => {
  it('a cap slows faster on rugs than on tiles and stops', () => {
    const tiles = hall([piece(0, HALL_W, F)]);
    const rug = hall([piece(0, HALL_W, F, F, 'carpet')]);
    const slide = (course: Course) => {
      const cap = moving(40, F, 4);
      const speeds: number[] = [];
      while (cap.moving) {
        stepCap(cap, course, null);
        speeds.push(cap.vx);
      }
      return { cap, speeds, distance: cap.x - 40 };
    };
    const onTiles = slide(tiles);
    const onRug = slide(rug);
    expect(CAP_FRICTION.carpet).toBeGreaterThan(CAP_FRICTION.tile);
    expect(onTiles.speeds[0]).toBeCloseTo(4 - CAP_FRICTION.tile, 9);
    expect(onRug.speeds[0]).toBeCloseTo(4 - CAP_FRICTION.carpet, 9);
    expect(onRug.speeds.length).toBeLessThan(onTiles.speeds.length);
    expect(onRug.distance).toBeLessThan(onTiles.distance);
    for (const { cap } of [onTiles, onRug]) {
      expect(cap.moving).toBe(false);
      expect(cap.vx).toBe(0);
    }
    // Crossing from tiles onto a rug: it brakes harder as soon as it is on the rug.
    const mixed = hall([piece(0, 120, F), piece(120, HALL_W, F, F, 'carpet')]);
    const cap = moving(60, F, 4);
    const losses: { x: number; loss: number }[] = [];
    while (cap.moving) {
      const before = { x: cap.x, vx: cap.vx };
      stepCap(cap, mixed, null);
      losses.push({ x: before.x, loss: before.vx - cap.vx });
    }
    const tileLoss = losses.filter((l) => l.x < 110).map((l) => l.loss);
    const rugLoss = losses.filter((l) => l.x > 125).map((l) => l.loss);
    expect(tileLoss.every((l) => Math.abs(l - CAP_FRICTION.tile) < 1e-9)).toBe(true);
    expect(rugLoss.slice(0, -1).every((l) => Math.abs(l - CAP_FRICTION.carpet) < 1e-9)).toBe(true);
    expect(cap.x).toBeGreaterThan(120);
  });

  it('bounces keep the angle mirrored and lose energy', () => {
    const course = hall([piece(0, HALL_W, F)], { x: 300, w: 40 });
    // In the air, against the near wall of the hall's end: (vx, vy) becomes (−e·vx, e·vy).
    const cap = moving(3.5 + 0.5, F - 60, -3, -1, false);
    const events: CapEvent[] = [];
    stepCap(cap, course, events);
    const vy = -1 + CAP_GRAVITY; // gravity comes first in a step
    const bounce = events.find((e) => e.type === 'capBounce');
    expect(bounce).toEqual(
      expect.objectContaining({ kind: 'wall', speed: Math.sqrt(9 + vy * vy), x: 3 }),
    );
    expect(cap.vx).toBeCloseTo(3 * WALL_RESTITUTION, 9);
    expect(cap.vy).toBeCloseTo(vy * WALL_RESTITUTION, 9);
    expect(cap.vy / cap.vx).toBeCloseTo(-(vy / -3), 9);
    expect(Math.sqrt(cap.vx * cap.vx + cap.vy * cap.vy)).toBeLessThan(Math.sqrt(9 + vy * vy));
    // The far wall, from the other side.
    const right = moving(HALL_W - 3.5, F - 60, 3, -1, false);
    stepCap(right, course, null);
    expect(right.vx).toBeCloseTo(-3 * WALL_RESTITUTION, 9);
    expect(right.vy).toBeCloseTo(vy * WALL_RESTITUTION, 9);
    // The ceiling mirrors the other way.
    const up = moving(100, CEILING_Y + CAP_H + 0.5, 2, -3, false);
    stepCap(up, course, events);
    expect(up.vx).toBeCloseTo(2 * WALL_RESTITUTION, 9);
    expect(up.vy).toBeCloseTo((3 - CAP_GRAVITY) * WALL_RESTITUTION, 9);
    expect(events.some((e) => e.type === 'capBounce' && e.kind === 'ceiling')).toBe(true);
    // A sliding cap off a riser (a step up) and off the side of the furniture comes straight back.
    const step = hall([piece(0, 200, F), piece(200, HALL_W, F - 8)]);
    const slider = moving(195, F, 3);
    stepCap(slider, step, null);
    expect(slider.vx).toBeCloseTo(-(3 - CAP_FRICTION.tile) * WALL_RESTITUTION, 9);
    expect(slider.x).toBe(197);
    const sofa = moving(296, F - 12, 2, 0, false);
    stepCap(sofa, course, null);
    expect(sofa.vx).toBeCloseTo(-2 * WALL_RESTITUTION, 9);
    expect(sofa.x).toBe(297);
  });

  it('a cap drops off a step and lands on the lower floor', () => {
    const course = hall([piece(0, 200, F - 16), piece(200, HALL_W, F)]);
    const cap = moving(150, F - 16, 3);
    const events = roll(cap, course);
    const drop = events.find((e) => e.type === 'capDrop');
    expect(drop).toEqual(expect.objectContaining({ y: F - 16 }));
    expect(drop?.x).toBeGreaterThan(200);
    const landed = events.filter((e) => e.type === 'capLand' || e.type === 'capBounce');
    expect(landed.length).toBeGreaterThan(0);
    expect(cap.y).toBe(F);
    expect(cap.x).toBeGreaterThan(200);
  });

  it('a cap rolls back down a ramp too steep for its speed, and hops off the top of one it climbs', () => {
    const course = hall([piece(0, 200, F), piece(200, 248, F, F - 12), piece(248, HALL_W, F - 12)]);
    const slow = moving(196, F, 2.2);
    const rose: number[] = [];
    for (let i = 0; i < 2000 && slow.moving; i++) {
      stepCap(slow, course, null);
      rose.push(slow.y);
    }
    expect(Math.min(...rose)).toBeLessThan(F - 1); // it went some way up
    expect(slow.y).toBeGreaterThan(F - 1);
    expect(slow.x).toBeLessThan(203);
    const fast = moving(150, F, 5);
    let hop: Cap | null = null;
    for (let i = 0; i < 2000 && fast.moving; i++) {
      stepCap(fast, course, null);
      if (hop === null && !fast.grounded) hop = { ...fast };
    }
    expect(hop).not.toBeNull();
    expect(hop?.vy).toBeLessThan(0);
    expect(hop?.x).toBeGreaterThan(240);
    expect(fast.y).toBe(F - 12);
    // No ramp of any hole is gentle enough to hold a cap on its tiles: it never rests on a slope.
    for (const d of DIFFICULTIES) {
      for (const c of COURSES[d]) {
        for (const p of c.floor.filter((q) => q.y0 !== q.y1)) {
          const k = slopeOf(p);
          expect(Math.abs((CAP_GRAVITY * k) / (1 + k * k))).toBeGreaterThan(
            CAP_FRICTION[p.surface],
          );
        }
      }
    }
  });

  it('the gap under the furniture holds a slow cap, lets a fast one through and stops a high one', () => {
    const course = hall([piece(0, HALL_W, F)], { kind: 'sofa', x: 300, w: 40, top: F - 30 });
    const slow = moving(290, F, 1.2);
    roll(slow, course, true);
    expect(isCaptured(slow, course)).toBe(true);
    expect(slow.x).toBeGreaterThanOrEqual(300);
    expect(Math.abs(slow.vx)).toBeLessThanOrEqual(CAPTURE_SPEED);
    const fast = moving(250, F, 4);
    let held = false;
    for (let i = 0; i < 2000 && fast.moving; i++) {
      stepCap(fast, course, null);
      held = held || isCaptured(fast, course);
    }
    expect(held).toBe(false);
    expect(fast.x).toBeGreaterThan(340);
    const high = moving(296, F - 12, 2, 0, false);
    const events: CapEvent[] = [];
    stepCap(high, course, events);
    expect(events).toContainEqual(expect.objectContaining({ type: 'capBounce', kind: 'wall' }));
    expect(high.vx).toBeLessThan(0);
    // In the air under it is not holed either: only on the floor.
    expect(isCaptured({ ...restingCap(320, F - 1), grounded: false }, course)).toBe(false);
  });

  it('touching the can is reported, on the floor or in the air', () => {
    const course = compileHole({
      name: 'can',
      floor: [piece(0, HALL_W, F)],
      furniture: { kind: 'sofa', x: 400, w: 40, top: F - 30, gap: 6, surface: 'fabric' },
      teeX: 40,
      can: { x: 200, y: F - 20 },
    });
    expect(course.can).toEqual({ x: 200 - CAN_SIZE / 2, y: F - 20 - CAN_SIZE, w: 8, h: 8 });
    expect(stepCap(moving(150, F, 3), course, null)).toBe(false);
    expect(stepCap(moving(192, F - 22, 3, 0.01, false), course, null)).toBe(true);
  });
});

describe('cap-golf rules (FR-14)', () => {
  it('three short holes in a row: holing one puts the cap on the next tee', () => {
    for (const d of DIFFICULTIES) {
      expect(HOLES[d]).toHaveLength(HOLE_COUNT);
      expect(HOLES[d].map((h) => h.furniture.kind)).toEqual(['sofa', 'fridge', 'cabinet']);
    }
    // Each level has layouts of its own.
    expect(HOLES.relaxed[0]).not.toEqual(HOLES.normal[0]);
    expect(HOLES.normal[2]).not.toEqual(HOLES.challenge[2]);

    const s = createCapGolf(1, 'normal');
    expect(s).toEqual(
      expect.objectContaining({ hole: 0, phase: 'aim', strokes: [0, 0, 0], angle: 0 }),
    );
    const course = courseOf(s);
    expect(s.cap).toEqual(expect.objectContaining({ x: course.tee.x, y: course.tee.y }));
    expect(capGolfProgress(s)).toBe(0);
    s.phase = 'roll';
    s.strokes[0] = 1;
    s.cap = moving(course.gap.x0 - 10, course.gap.y, 1.2);
    const holed = until(s, (t) => t.phase !== 'roll');
    expect(ofType(holed, 'capHoled')).toEqual([
      expect.objectContaining({ hole: 0, strokes: 1, par: tuningOf(s).par[0] }),
    ]);
    expect(s.phase).toBe('holed');
    expect(capGolfProgress(s)).toBeCloseTo(1 / 3, 9);
    const pause = until(s, (t) => t.phase !== 'holed');
    expect(ofType(pause, 'holeStart')).toEqual([expect.objectContaining({ hole: 1 })]);
    expect(pause.length).toBeGreaterThan(0);
    expect(s.steps - (holed.at(-1)?.step ?? 0)).toBe(HOLE_PAUSE_STEPS);
    const next = courseOf(s);
    expect(s).toEqual(expect.objectContaining({ hole: 1, phase: 'aim' }));
    expect(s.cap).toEqual(expect.objectContaining({ x: next.tee.x, y: next.tee.y, moving: false }));
    expect(s.catX).toBe(standX(next.tee.x, s.facing));
  });

  it('up and down choose among five fixed angles, on the press', () => {
    expect(AIM_ANGLES).toHaveLength(5);
    AIM_ANGLES.forEach((v, i) => {
      expect(v.x * v.x + v.y * v.y).toBeCloseTo(1, 9);
      expect(v.x).toBeGreaterThan(0);
      expect(v.y).toBeLessThanOrEqual(0);
      if (i > 0) expect(v.y).toBeLessThan(AIM_ANGLES[i - 1]?.y ?? 0);
    });
    expect(AIM_ANGLES[0]).toEqual({ x: 1, y: 0 });
    const s = createCapGolf(1, 'normal');
    const events: CapGolfEvent[] = [];
    for (let i = 0; i < 7; i++) events.push(...stepCapGolf(s, UP), ...stepCapGolf(s, NO_INPUT));
    expect(s.angle).toBe(4);
    expect(ofType(events, 'angleChanged').map((e) => e.angle)).toEqual([1, 2, 3, 4]);
    run(s, { ...NO_INPUT, down: true }, 20); // held: one press
    expect(s.angle).toBe(3);
    for (let i = 0; i < 5; i++) {
      stepCapGolf(s, NO_INPUT);
      stepCapGolf(s, DOWN);
    }
    expect(s.angle).toBe(0);
  });

  it('holding action charges a power bar that rises and falls; releasing swats', () => {
    const s = createCapGolf(1, 'normal');
    const speed = tuningOf(s).powerSpeed;
    const start = stepCapGolf(s, PRESS);
    expect(ofType(start, 'chargeStart')).toHaveLength(1);
    expect(s.phase).toBe('charge');
    expect(s.power).toBeCloseTo(speed, 9);
    const levels = [s.power];
    const full = Math.ceil(1 / speed);
    for (let i = 1; i < full + 10; i++) {
      stepCapGolf(s, HOLD);
      levels.push(s.power);
      expect(s.power).toBeCloseTo(powerAfter(i + 1, speed), 9);
    }
    const top = levels.indexOf(Math.max(...levels));
    expect(top).toBeGreaterThan(0);
    expect(levels.slice(0, top + 1).every((p, i, a) => i === 0 || p > (a[i - 1] ?? 0))).toBe(true);
    expect(levels.slice(top).every((p, i, a) => i === 0 || p < (a[i - 1] ?? 0))).toBe(true);
    expect(Math.max(...levels)).toBeLessThanOrEqual(1);
    const power = s.power;
    const swat = ofType(stepCapGolf(s, NO_INPUT), 'swat');
    expect(swat).toEqual([expect.objectContaining({ power, stroke: 1, facing: 1, angle: 0 })]);
    expect(s.strokes).toEqual([1, 0, 0]);
    expect(s.phase).toBe('roll');
    expect(s.cap.moving).toBe(true);
    expect(s.cap.vx).toBeGreaterThan(0);
    // The swat's velocity: the angle's unit vector times a speed that grows with the power.
    expect(shotSpeed(0)).toBe(SHOT_SPEED_MIN);
    expect(shotSpeed(1)).toBe(SHOT_SPEED_MAX);
    for (let a = 0; a < AIM_ANGLES.length; a++) {
      const cap = restingCap(100, F);
      launchCap(cap, -1, a, 0.5);
      const dir = AIM_ANGLES[a] ?? { x: 0, y: 0 };
      expect(cap.vx).toBeCloseTo(-dir.x * shotSpeed(0.5), 9);
      expect(cap.vy).toBeCloseTo(dir.y * shotSpeed(0.5), 9);
      expect(cap.grounded).toBe(a === 0);
    }
  });

  it('left and right turn the cat to swat the other way', () => {
    const s = createCapGolf(1, 'normal');
    expect(s.facing).toBe(1); // towards the gap
    expect(s.catX).toBe(standX(s.cap.x, 1));
    const turned = stepCapGolf(s, LEFT);
    expect(ofType(turned, 'facingChanged')).toEqual([{ type: 'facingChanged', facing: -1 }]);
    expect(s.catX).toBe(standX(s.cap.x, -1));
    expect(stepCapGolf(s, LEFT)).toEqual([]);
    stepCapGolf(s, PRESS);
    stepCapGolf(s, NO_INPUT);
    expect(s.cap.vx).toBeLessThan(0);
  });

  it('the cat walks to the cap between shots, and cannot swat until it is there', () => {
    const s = createCapGolf(1, 'normal');
    stepCapGolf(s, PRESS);
    run(s, HOLD, 9);
    stepCapGolf(s, NO_INPUT);
    const rolled = until(s, (t) => t.phase !== 'roll');
    expect(ofType(rolled, 'capStop')).toHaveLength(1);
    expect(s.phase).toBe('walk');
    expect(s.facing).toBe(s.cap.x <= gapCentre(courseOf(s)) ? 1 : -1);
    const from = s.catX;
    const walking = stepCapGolf(s, PRESS);
    expect(ofType(walking, 'chargeStart')).toEqual([]);
    expect(s.catX - from).toBeCloseTo(CAT_WALK_SPEED, 9);
    const arrived = until(s, (t) => t.phase !== 'walk');
    expect(ofType(arrived, 'catReady')).toHaveLength(1);
    expect(s.phase).toBe('aim');
    expect(s.catX).toBe(standX(s.cap.x, s.facing));
    expect(s.strokes).toEqual([1, 0, 0]);
  });

  it('the dog crosses now and then, sniffs a resting cap and nudges it, without a stroke', () => {
    for (const d of DIFFICULTIES) {
      const t = CAP_GOLF_BALANCE[d];
      const firsts = [1, 2, 3, 4, 5].map((seed) => createCapGolf(seed, d).dog.timer);
      for (const f of firsts) {
        expect(f).toBeGreaterThanOrEqual(t.dogFirst[0]);
        expect(f).toBeLessThanOrEqual(t.dogFirst[1]);
      }
      expect(new Set(firsts).size).toBeGreaterThan(1);
    }
    const s = createCapGolf(4, 'normal');
    placeCap(s, 200);
    s.catX = standX(200, 1);
    s.dog.timer = 1;
    const entered = run(s, NO_INPUT, 1);
    const enter = ofType(entered, 'dogEnter')[0];
    expect(enter).toBeDefined();
    const dir = enter?.dir ?? 1;
    const sniffed = until(s, (t) => t.dog.mode === 'sniff');
    expect(ofType(sniffed, 'dogSniff')).toHaveLength(1);
    expect(s.cap.moving).toBe(false);
    // The cat starts charging while the dog sniffs: the nudge spoils it.
    stepCapGolf(s, PRESS);
    const charged = run(s, HOLD, DOG_SNIFF_STEPS);
    const nudge = ofType(charged, 'dogNudge');
    expect(nudge).toEqual([expect.objectContaining({ dir, x: 200 })]);
    expect(s.phase).toBe('roll');
    expect(s.power).toBe(0);
    expect(Math.sign(s.cap.vx)).toBe(dir);
    const left = until(s, (t) => t.dog.mode === 'away');
    expect(ofType(left, 'dogNudge')).toEqual([]); // once per crossing
    expect(ofType(left, 'dogLeave')).toHaveLength(1);
    expect(totalStrokes(s)).toBe(0);
    expect(s.dog.timer).toBeGreaterThanOrEqual(tuningOf(s).dogGap[0]);
    expect(s.dog.timer).toBeLessThanOrEqual(tuningOf(s).dogGap[1]);
    // A cap on the furniture is out of the dog's reach.
    const high = createCapGolf(4, 'normal');
    const sofa = courseOf(high).blocks[0];
    high.cap = restingCap((sofa?.x ?? 0) + 10, sofa?.top ?? 0);
    high.dog.timer = 1;
    const passed = until(high, (t) => t.dog.crossings === 1 && t.dog.mode === 'away');
    expect(ofType(passed, 'dogSniff')).toEqual([]);
  });

  it('clearing needs every hole within par plus the allowance: 6, 3 and 1 strokes over', () => {
    expect(DIFFICULTIES.map((d) => CAP_GOLF_BALANCE[d].allowance)).toEqual([6, 3, 1]);
    // The last stroke allowed stops short: out of strokes, the attempt fails.
    const s = createCapGolf(1, 'normal');
    const limit = strokeLimit(s);
    expect(limit).toBe(tuningOf(s).par.reduce((a, b) => a + b, 0) + 3);
    s.strokes = [limit - 1, 0, 0];
    stepCapGolf(s, PRESS);
    stepCapGolf(s, NO_INPUT);
    const out = until(s, (t) => t.phase !== 'roll');
    expect(ofType(out, 'outOfStrokes')).toEqual([
      expect.objectContaining({ type: 'outOfStrokes', strokes: limit, limit }),
    ]);
    expect(capGolf.status(s)).toBe('failed');
    expect(stepCapGolf(s, PRESS)).toEqual([]);
    // Holing the first hole with the last stroke leaves none for the next one: also a fail.
    const early = createCapGolf(1, 'normal');
    early.strokes = [limit, 0, 0];
    early.phase = 'roll';
    early.cap = moving(courseOf(early).gap.x0 - 10, courseOf(early).gap.y, 1.2);
    const holedOut = until(early, (t) => t.phase !== 'roll');
    expect(ofType(holedOut, 'capHoled')).toHaveLength(1);
    expect(early.phase).toBe('failed');
    // Holing the last hole with the last stroke clears it.
    const last = createCapGolf(1, 'normal');
    last.hole = 2;
    last.strokes = [limit - 2, 1, 1];
    last.phase = 'roll';
    last.cap = moving(courseOf(last).gap.x1 + 10, courseOf(last).gap.y, -1.2);
    until(last, (t) => t.phase !== 'roll');
    expect(capGolf.status(last)).toBe('cleared');
    expect(capGolfProgress(last)).toBe(1);
    expect(capGolfResult(last)).toEqual(
      expect.objectContaining({ cleared: true, mastery: false, score: limit, cansTotal: 3 }),
    );
  });

  it('mastery is a total within par', () => {
    const s = createCapGolf(1, 'challenge');
    const par = tuningOf(s).par;
    s.phase = 'cleared';
    s.strokes = [...par];
    expect(capGolfResult(s).mastery).toBe(true);
    s.strokes = [par[0] + 1, par[1], par[2]];
    expect(capGolfResult(s).mastery).toBe(false);
    s.strokes = [...par];
    s.phase = 'failed';
    expect(capGolfResult(s).mastery).toBe(false);
  });

  it('each hole has a can; the cap collects it by touching it, once', () => {
    for (const d of DIFFICULTIES) {
      for (const c of COURSES[d]) {
        expect(c.can.x).toBeGreaterThan(0);
        expect(c.can.x + c.can.w).toBeLessThan(HALL_W);
        expect(c.can.y).toBeGreaterThan(CEILING_Y);
      }
    }
    const s = createCapGolf(1, 'normal');
    const { can } = courseOf(s);
    s.phase = 'roll';
    s.cap = moving(can.x - 4, can.y + can.h - 1, 2, 0.01, false);
    const first = run(s, NO_INPUT, 1);
    expect(ofType(first, 'canCollected')).toEqual([expect.objectContaining({ index: 0 })]);
    expect(s.cans).toEqual([true, false, false]);
    s.cap = moving(can.x - 4, can.y + can.h - 1, 2, 0.01, false);
    expect(ofType(run(s, NO_INPUT, 1), 'canCollected')).toEqual([]);
    expect(capGolfResult(s).cans).toBe(1);
  });

  it('every hole is reachable in par strokes by the perfect bot', () => {
    for (const d of DIFFICULTIES) {
      for (const seed of [1, 2, 3, 4]) {
        const strokes: number[] = [];
        const { result } = playBot(
          {
            ...capGolf,
            step: (s: CapGolfState, input: GameInput) => {
              const events = stepCapGolf(s, input);
              for (const e of events) if (e.type === 'capHoled') strokes.push(e.strokes);
              return events;
            },
          },
          capGolfBot,
          'perfect',
          d,
          seed,
        );
        expect(result.cleared, `${d} seed ${String(seed)}`).toBe(true);
        expect(strokes).toHaveLength(HOLE_COUNT);
        strokes.forEach((n, hole) => {
          expect(n).toBeLessThanOrEqual(CAP_GOLF_BALANCE[d].par[hole] ?? 0);
        });
      }
    }
  }, 30_000); // simulates beside the rest of the suite (DECISIONS #53)

  it('every event type it emits is listed', () => {
    const seen = new Set<string>();
    for (const d of DIFFICULTIES) {
      for (const skill of ['perfect', 'reasonable'] as const) {
        for (const seed of [1, 2, 3, 4, 5, 6]) {
          const s = createCapGolf(seed, d);
          const player = capGolfBot.player(skill, seed);
          for (let i = 0; i < 3600 && capGolf.status(s) === 'running'; i++) {
            for (const e of stepCapGolf(s, player(s))) seen.add(e.type);
          }
        }
      }
    }
    const s = createCapGolf(1, 'normal');
    for (const e of stepCapGolf(s, LEFT)) seen.add(e.type);
    expect([...seen].sort()).toEqual([...CAP_GOLF_EVENT_TYPES].sort());
  }, 30_000); // simulates beside the rest of the suite (DECISIONS #53)
});

describe('cap-golf balance and layouts', () => {
  it('harder levels allow fewer strokes over par, swing the power bar faster and send the dog more often', () => {
    const [r, n, c] = DIFFICULTIES.map((d) => CAP_GOLF_BALANCE[d]) as [
      CapGolfBalance,
      CapGolfBalance,
      CapGolfBalance,
    ];
    expect(n.timeLimitSteps).toBe(60 * 60); // FR-14: 60 s on Normal
    for (const t of [r, n, c]) {
      expect(t.timeLimitSteps).toBe(n.timeLimitSteps);
      expect(() => {
        checkCapGolfTuning(t);
      }).not.toThrow();
    }
    expect(r.allowance).toBeGreaterThan(n.allowance);
    expect(n.allowance).toBeGreaterThan(c.allowance);
    expect(r.powerSpeed).toBeLessThan(n.powerSpeed);
    expect(n.powerSpeed).toBeLessThan(c.powerSpeed);
    expect(r.dogGap[0]).toBeGreaterThan(n.dogGap[0]);
    expect(n.dogGap[0]).toBeGreaterThan(c.dogGap[0]);
    expect(r.dogGap[1]).toBeGreaterThan(n.dogGap[1]);
    expect(n.dogGap[1]).toBeGreaterThan(c.dogGap[1]);
  });

  it('refuses a broken tuning or layout', () => {
    const ok = CAP_GOLF_BALANCE.normal;
    const broken: CapGolfBalance[] = [
      { ...ok, timeLimitSteps: 0 },
      { ...ok, par: [2, 0, 2] },
      { ...ok, allowance: -1 },
      { ...ok, powerSpeed: 0 },
      { ...ok, dogGap: [500, 100] },
      { ...ok, dogFirst: [0.5, 100] },
    ];
    for (const t of broken) {
      expect(() => {
        checkCapGolfTuning(t);
      }).toThrow(/cap-golf tuning/);
    }
    const layout = HOLES.normal[0];
    if (layout === undefined) throw new Error('no layout');
    expect(() => compileHole({ ...layout, floor: layout.floor.slice(1) })).toThrow(/breaks/);
    expect(() => compileHole({ ...layout, floor: layout.floor.slice(0, -1) })).toThrow(/far wall/);
    expect(() => compileHole({ ...layout, furniture: { ...layout.furniture, x: 300 } })).toThrow(
      /uneven/,
    );
    expect(() => compileHole({ ...layout, teeX: layout.furniture.x - 4 })).toThrow(/close/);
    expect(() => compileHole({ ...layout, teeX: 300 })).toThrow(/ramp/);
  });

  it('every hole fits the hall: walls at both ends, furniture with a gap a cap fits in', () => {
    for (const d of DIFFICULTIES) {
      for (const c of COURSES[d]) {
        const f = c.layout.furniture;
        expect(c.walls.some((w) => w.x === 0)).toBe(true);
        expect(c.walls.some((w) => w.x === HALL_W)).toBe(true);
        expect(f.gap).toBeGreaterThan(CAP_H + 1);
        expect(c.gap).toEqual({ x0: f.x, x1: f.x + f.w, y: (c.blocks[0]?.bottom ?? 0) + f.gap });
        expect(c.tee.y).toBeLessThanOrEqual(F);
        expect(capGolf.hash(createCapGolf(1, d))).toMatch(/^[0-9a-f]{16}$/);
      }
    }
  });
});
