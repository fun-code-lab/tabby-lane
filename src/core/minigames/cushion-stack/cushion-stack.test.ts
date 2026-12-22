// One test per rule of FR-18 (Cushion Tower), plus the one named in PLAN P4.S6. Positions come from
// `layouts.ts` and numbers from `balance/cushion-stack.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { cushionStackBot, planOf, solveRoom } from '../../../../tests/support/bots/cushion-stack';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { script } from '../../../../tests/support/script';
import type { CushionLayoutId, CushionStackBalance } from '../../balance/cushion-stack';
import {
  CUSHION_STACK_BALANCE,
  OWNER_FOOTSTEPS_STEPS,
  OWNER_KEYS_STEPS,
  PUSH_SPEED,
} from '../../balance/cushion-stack';
import type { Difficulty } from '../../balance/difficulty';
import { DIFFICULTIES } from '../../balance/difficulty';
import { catFeetX, catFeetY, createCat } from '../../cat/controller';
import { registry } from '../../framework/registry';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { withPushables } from '../../physics/push';
import type { CushionStackEvent, CushionStackState, Layout } from '.';
import {
  BALL_SIZE,
  checkCushionStackTuning,
  checkLayout,
  createCushionStack,
  CUSHION_STACK_EVENT_TYPES,
  cushionStack,
  cushionStackProgress,
  cushionStackResult,
  FLOOR_Y,
  LAYOUT_IDS,
  LAYOUTS,
  layoutOf,
  layoutSolids,
  stepCushionStack,
} from '.';

const LEFT: GameInput = { ...NO_INPUT, left: true };
const RIGHT: GameInput = { ...NO_INPUT, right: true };

/** Steps `s` with `input` `steps` times; every event. */
function run(s: CushionStackState, input: GameInput, steps: number): CushionStackEvent[] {
  const events: CushionStackEvent[] = [];
  for (let i = 0; i < steps; i++) events.push(...stepCushionStack(s, input));
  return events;
}

/** Steps `s` with `input` until an event of `type` (at most `limit` steps); every event. */
function runUntil(
  s: CushionStackState,
  input: GameInput,
  type: CushionStackEvent['type'],
  limit = 600,
): CushionStackEvent[] {
  const events: CushionStackEvent[] = [];
  for (let i = 0; i < limit; i++) {
    const step = stepCushionStack(s, input);
    events.push(...step);
    if (step.some((e) => e.type === type)) return events;
  }
  throw new Error(`no ${type} in ${limit} steps`);
}

function ofType<T extends CushionStackEvent['type']>(
  events: readonly CushionStackEvent[],
  type: T,
): Extract<CushionStackEvent, { type: T }>[] {
  return events.filter((e): e is Extract<CushionStackEvent, { type: T }> => e.type === type);
}

/** The cat put down with its feet at `x`, `y` (standing, among the bodies where they are). */
function putCat(s: CushionStackState, x: number, y: number, facing: 1 | -1 = 1): void {
  s.cat = createCat(x, y, withPushables(layoutSolids(layoutOf(s)), s.bodies), { facing });
}

/** Moves body `i` to the left edge `x` on the floor (resting). */
function putOnFloor(s: CushionStackState, i: number, x: number): void {
  const b = s.bodies[i];
  if (b === undefined) throw new Error(`no body ${i}`);
  b.body.x = x;
  b.body.y = FLOOR_Y - b.body.h;
}

/** The relaxed room: index of each body. */
const STOOL = 0;
const CUSHION = 1;
const relaxed = (): CushionStackState => createCushionStack(1, 'relaxed');
const layoutOfLevel = (d: Difficulty): Layout => LAYOUTS[CUSHION_STACK_BALANCE[d].layout];

describe('cushion-stack rules (FR-18)', () => {
  it('is registered as the stack minigame of the living room, 60 s on Normal', () => {
    expect(registry.get('cushion-stack')).toBe(cushionStack);
    expect(cushionStack.verb).toBe('stack');
    expect(cushionStack.survival).toBe(false);
    expect(CUSHION_STACK_BALANCE.normal.timeLimitSteps).toBe(60 * 60);
    for (const d of DIFFICULTIES) {
      expect(() => {
        checkCushionStackTuning(CUSHION_STACK_BALANCE[d]);
      }).not.toThrow();
    }
  });

  it('walking into a body pushes it one cell along the floor, and every push is counted', () => {
    const s = relaxed();
    const stool = s.bodies[STOOL];
    if (stool === undefined) throw new Error('no stool');
    expect(stool.kind).toBe('stool');
    const x0 = stool.body.x;
    putCat(s, x0 + stool.body.w + 10, FLOOR_Y, -1);
    const events = run(s, LEFT, 1);
    expect(ofType(events, 'pushed')).toEqual([
      expect.objectContaining({ index: STOOL, kind: 'stool', dir: -1, pushes: 1 }),
    ]);
    run(s, NO_INPUT, 60);
    expect(stool.body.x).toBe(x0 - 16);
    expect(stool.body.y + stool.body.h).toBe(FLOOR_Y);
    expect(s.pushes).toBe(1);
    expect(cushionStackResult(s).score).toBe(1);
  });

  it('the stool is heavy: it moves slowest, and the cat pushing it is as slow', () => {
    expect(PUSH_SPEED.stool).toBeLessThan(PUSH_SPEED.basket);
    expect(PUSH_SPEED.basket).toBeLessThan(PUSH_SPEED.cushion);
    // Walking freely, then pushing the stool: the cat slows down to the stool's speed.
    const s = relaxed();
    const stool = s.bodies[STOOL];
    if (stool === undefined) throw new Error('no stool');
    putCat(s, stool.body.x + stool.body.w + 40, FLOOR_Y, -1);
    run(s, LEFT, 15);
    const free = s.cat.body.vx;
    runUntil(s, LEFT, 'pushed');
    run(s, LEFT, 2);
    const from = catFeetX(s.cat);
    run(s, LEFT, 10);
    expect(free).toBeLessThan(-PUSH_SPEED.stool);
    expect(from - catFeetX(s.cat)).toBeCloseTo(10 * PUSH_SPEED.stool, 6);
    // A light cushion on the armchair goes faster.
    const t = relaxed();
    const cushion = t.bodies[CUSHION];
    if (cushion === undefined) throw new Error('no cushion');
    putCat(t, cushion.body.x - 10, cushion.body.y + cushion.body.h);
    runUntil(t, RIGHT, 'pushed');
    run(t, RIGHT, 4);
    const start = catFeetX(t.cat);
    run(t, RIGHT, 6);
    expect(catFeetX(t.cat) - start).toBeCloseTo(6 * PUSH_SPEED.cushion, 6);
  });

  it('bodies pushed off a ledge fall and stack, and the cat climbs the stack to the treat', () => {
    const s = relaxed();
    const layout = layoutOfLevel('relaxed');
    const armchair = layout.furniture.find((f) => f.kind === 'armchair');
    if (armchair === undefined) throw new Error('no armchair');
    // The stool under the end of the armchair, the cat behind the cushion on it.
    putOnFloor(s, STOOL, armchair.x + armchair.w);
    const cushion = s.bodies[CUSHION];
    const stool = s.bodies[STOOL];
    if (cushion === undefined || stool === undefined) throw new Error('no bodies');
    const startX = cushion.body.x;
    putCat(s, startX - 10, armchair.y);
    const events = runUntil(s, RIGHT, 'bodyLanded');
    expect(ofType(events, 'bodyFell')).toEqual([
      expect.objectContaining({ index: CUSHION, kind: 'cushion' }),
    ]);
    expect(ofType(events, 'bodyLanded')).toEqual([
      expect.objectContaining({ index: CUSHION, kind: 'cushion', on: STOOL }),
    ]);
    expect(cushion.body.y + cushion.body.h).toBe(stool.body.y);
    const pushes = s.pushes;
    expect(pushes).toBe((armchair.x + armchair.w - startX) / 16);
    // From here the cat only climbs: the stack is the step up to the treat's shelf.
    const player = cushionStackBot.player('perfect', 1);
    for (let i = 0; i < 1500 && s.phase === 'play'; i++) stepCushionStack(s, player(s));
    expect(s.phase).toBe('cleared');
    expect(s.pushes).toBe(pushes);
  });

  it('a body with another on top or against furniture does not move, and the cat is told once', () => {
    const s = relaxed();
    const layout = layoutOfLevel('relaxed');
    const armchair = layout.furniture.find((f) => f.kind === 'armchair');
    if (armchair === undefined) throw new Error('no armchair');
    const end = armchair.x + armchair.w;
    // Against the armchair: blocked.
    putOnFloor(s, STOOL, end);
    putCat(s, end + 32 + 10, FLOOR_Y, -1);
    const blocked = run(s, LEFT, 20);
    expect(ofType(blocked, 'pushed')).toEqual([]);
    expect(ofType(blocked, 'pushRefused')).toEqual([
      expect.objectContaining({ index: STOOL, kind: 'stool', reason: 'blocked' }),
    ]);
    expect(s.bodies[STOOL]?.body.x).toBe(end);
    // With the cushion stacked on it: loaded, even towards the open floor.
    const t = relaxed();
    putOnFloor(t, STOOL, end + 32);
    const tc = t.bodies[CUSHION];
    if (tc === undefined) throw new Error('no cushion');
    tc.body.x = end + 32;
    tc.body.y = FLOOR_Y - 24 - tc.body.h;
    putCat(t, end + 64 + 10, FLOOR_Y, -1);
    const loaded = run(t, LEFT, 20);
    expect(ofType(loaded, 'pushed')).toEqual([]);
    expect(ofType(loaded, 'pushRefused')).toEqual([
      expect.objectContaining({ index: STOOL, reason: 'loaded' }),
    ]);
    // Walking away does not pull it.
    run(t, RIGHT, 20);
    expect(t.bodies[STOOL]?.body.x).toBe(end + 32);
    expect(t.pushes).toBe(0);
  });

  it('jumping while leaning on a body climbs it instead of pushing it', () => {
    const s = relaxed();
    const stool = s.bodies[STOOL];
    if (stool === undefined) throw new Error('no stool');
    const x0 = stool.body.x;
    putCat(s, x0 + stool.body.w + 10, FLOOR_Y, -1);
    const jump = run(s, { ...LEFT, up: true, jumpPressed: true }, 1);
    expect(ofType(jump, 'jumped')).toHaveLength(1);
    expect(ofType(jump, 'pushed')).toEqual([]);
    const climb = run(s, { ...LEFT, up: true }, 40);
    expect(ofType(climb, 'pushed')).toEqual([]);
    expect(stool.body.x).toBe(x0);
    expect(catFeetY(s.cat)).toBe(stool.body.y);
  });

  it('a ball rolls when kicked or bumped, bounces, slows down and is never stacked', () => {
    const s = relaxed();
    const ball = s.ball.body;
    expect(ball.y + ball.h).toBe(FLOOR_Y);
    // Kicked: the cat walks into it.
    putCat(s, ball.x - 30, FLOOR_Y);
    const kick = runUntil(s, RIGHT, 'ballKicked');
    expect(ofType(kick, 'ballKicked')[0]?.speed).toBeGreaterThan(0);
    const rolled = run(s, NO_INPUT, 900);
    expect(ofType(rolled, 'ballBounced').length).toBeGreaterThan(0);
    expect(ball.vx).toBe(0);
    expect(ball.y + ball.h).toBe(FLOOR_Y);
    // Put on top of a body, it rolls off: nothing rests on a ball, and a ball rests on nothing.
    const stool = s.bodies[STOOL];
    if (stool === undefined) throw new Error('no stool');
    ball.x = stool.body.x + (stool.body.w - BALL_SIZE) / 2 + 1;
    ball.y = stool.body.y - BALL_SIZE;
    ball.vx = 0;
    ball.vy = 0;
    run(s, NO_INPUT, 300);
    expect(ball.y + ball.h).toBe(FLOOR_Y);
    // Bumped by a pushed body: the push goes on, the ball rolls away.
    const t = relaxed();
    const ts = t.bodies[STOOL];
    if (ts === undefined) throw new Error('no stool');
    const x0 = ts.body.x;
    t.ball.body.x = x0 - BALL_SIZE;
    putCat(t, x0 + ts.body.w + 10, FLOOR_Y, -1);
    const bump = run(t, LEFT, 1).concat(run(t, NO_INPUT, 200));
    expect(ofType(bump, 'ballKicked').length).toBeGreaterThan(0);
    expect(ts.body.x).toBe(x0 - 16);
    expect(t.ball.body.y + t.ball.body.h).toBe(FLOOR_Y);
    expect(t.ball.body.x + BALL_SIZE <= ts.body.x || t.ball.body.x >= ts.body.x + 32).toBe(true);
  });

  it('each level plays its own hand-made room; the seed only places the ball', () => {
    const ids = DIFFICULTIES.map((d) => CUSHION_STACK_BALANCE[d].layout);
    expect(new Set(ids).size).toBe(3);
    expect([...ids].sort()).toEqual([...LAYOUT_IDS].sort());
    for (const d of DIFFICULTIES) {
      const layout = layoutOfLevel(d);
      expect(() => {
        checkLayout(layout);
      }).not.toThrow();
      const first = createCushionStack(1, d);
      const balls = new Set<number>();
      for (let seed = 1; seed <= 20; seed++) {
        const s = createCushionStack(seed, d);
        expect(s.bodies.map((b) => [b.kind, b.body.x, b.body.y])).toEqual(
          first.bodies.map((b) => [b.kind, b.body.x, b.body.y]),
        );
        expect(catFeetX(s.cat)).toBe(layout.startX);
        const x = s.ball.body.x + BALL_SIZE / 2;
        expect(layout.ballSpots).toContain(x);
        balls.add(x);
      }
      expect(balls.size).toBeGreaterThan(1);
      // Cushions, a basket and a stool, all of them in the harder rooms.
      expect(new Set(layout.bodies.map((b) => b.kind)).has('stool')).toBe(true);
    }
    expect(new Set(layoutOfLevel('challenge').bodies.map((b) => b.kind)).size).toBe(3);
  });

  it('touching the treat on its high shelf clears the room; nothing moves after', () => {
    const s = relaxed();
    const { treat } = layoutOfLevel('relaxed');
    expect(treat.y).toBeLessThan(FLOOR_Y - 48);
    putCat(s, treat.x - 24, treat.y);
    const events = runUntil(s, RIGHT, 'treatGrabbed', 60);
    expect(ofType(events, 'treatGrabbed')).toHaveLength(1);
    expect(s.phase).toBe('cleared');
    expect(cushionStack.status(s)).toBe('cleared');
    expect(cushionStackResult(s)).toEqual(
      expect.objectContaining({ cleared: true, cans: 0, cansTotal: 3, score: 0 }),
    );
    const steps = s.steps;
    expect(run(s, RIGHT, 10)).toEqual([]);
    expect(s.steps).toBe(steps);
  });

  it('the owner comes home when the time runs out, announced by footsteps and then the keys', () => {
    const limit = CUSHION_STACK_BALANCE.normal.timeLimitSteps;
    const r = runAttempt(cushionStack, 'normal', 1, script().wait(10), { untilEnd: true });
    expect(r.result).toEqual(
      expect.objectContaining({ status: 'failed', endReason: 'timeOut', cleared: false }),
    );
    const stepOf = (type: string): number =>
      r.events.findIndex((e) => e.some((x) => x.type === type));
    expect(stepOf('ownerFootsteps')).toBe(limit - OWNER_FOOTSTEPS_STEPS - 1);
    expect(stepOf('ownerKeys')).toBe(limit - OWNER_KEYS_STEPS - 1);
    expect(allEvents(r, 'ownerFootsteps')).toHaveLength(1);
    expect(allEvents(r, 'ownerKeys')).toHaveLength(1);
  });

  it('mastery is clearing in par pushes or fewer', () => {
    for (const d of DIFFICULTIES) {
      const { par } = layoutOfLevel(d);
      const s = createCushionStack(1, d);
      s.pushes = par;
      expect(cushionStackResult(s).mastery).toBe(false);
      s.phase = 'cleared';
      expect(cushionStackResult(s)).toEqual(expect.objectContaining({ mastery: true, score: par }));
      s.pushes = par + 1;
      expect(cushionStackResult(s).mastery).toBe(false);
    }
  });

  it('three cans lie on hard-to-reach furniture, each taken once', () => {
    for (const d of DIFFICULTIES) {
      const layout = layoutOfLevel(d);
      expect(layout.cans).toHaveLength(3);
      for (const can of layout.cans) {
        // Up on a piece of furniture, out of a standing jump from the floor.
        expect(can.y).toBeLessThan(FLOOR_Y - 36 + 1);
        const on = layout.furniture.some((f) => f.y === can.y && can.x > f.x && can.x < f.x + f.w);
        expect(on, `${d} can at ${can.x}`).toBe(true);
      }
    }
    const s = relaxed();
    const can = layoutOfLevel('relaxed').cans[0];
    if (can === undefined) throw new Error('no can');
    putCat(s, can.x, can.y);
    const events = run(s, NO_INPUT, 5);
    expect(ofType(events, 'canCollected')).toEqual([
      expect.objectContaining({ index: 0, x: can.x, y: can.y }),
    ]);
    expect(cushionStackResult(s).cans).toBe(1);
  });

  it('every layout is solvable in par pushes', () => {
    for (const d of DIFFICULTIES) {
      const layout = layoutOfLevel(d);
      // The search's fewest pushes is the par, and its plan is that long…
      expect(solveRoom(layout.id).pushes, layout.id).toBe(layout.par);
      expect(planOf(layout.id)).toHaveLength(layout.par);
      // …and the perfect bot carries it out with the real controls.
      const r = playBot(cushionStack, cushionStackBot, 'perfect', d, 1).result;
      expect(r, layout.id).toEqual(
        expect.objectContaining({ cleared: true, score: layout.par, mastery: true }),
      );
    }
  }, 30_000);

  it('a broken balance table or room is refused', () => {
    const ok = CUSHION_STACK_BALANCE.normal;
    const broken: CushionStackBalance[] = [
      { ...ok, timeLimitSteps: 0 },
      { ...ok, timeLimitSteps: 1.5 },
      { ...ok, timeLimitSteps: OWNER_FOOTSTEPS_STEPS },
      { ...ok, layout: 'attic' as CushionLayoutId },
    ];
    for (const t of broken) {
      expect(() => {
        checkCushionStackTuning(t);
      }).toThrow();
    }
    const room = LAYOUTS['living-room'];
    const rooms: Layout[] = [
      { ...room, cans: room.cans.slice(0, 2) },
      { ...room, par: -1 },
      { ...room, ballSpots: [] },
      { ...room, furniture: [{ kind: 'table', x: 30, w: 64, y: 200, h: 8 }] },
      { ...room, bodies: [{ kind: 'stool', x: 40, y: FLOOR_Y }] },
    ];
    for (const r of rooms) {
      expect(() => {
        checkLayout(r);
      }).toThrow();
    }
  });

  it('progress is how high the cat has stood, from the floor to the treat', () => {
    const s = relaxed();
    const { treat } = layoutOfLevel('relaxed');
    expect(cushionStackProgress(s)).toBe(0);
    s.bestY = (FLOOR_Y + treat.y) / 2;
    expect(cushionStackProgress(s)).toBeCloseTo(0.5);
    // Climbing the armchair raises it; it never goes down again.
    const t = relaxed();
    putCat(t, 40, 216);
    run(t, NO_INPUT, 2);
    expect(t.bestY).toBe(216);
    putCat(t, 456, FLOOR_Y);
    run(t, NO_INPUT, 2);
    expect(t.bestY).toBe(216);
    t.phase = 'cleared';
    expect(cushionStackProgress(t)).toBe(1);
  });

  it('every event type it emits is listed for the view', () => {
    const types = new Set<string>();
    const add = (events: readonly { type: string }[]): void => {
      for (const e of events) types.add(e.type);
    };
    for (const d of DIFFICULTIES) {
      for (const skill of ['perfect', 'reasonable'] as const) {
        for (let seed = 1; seed <= 3; seed++) {
          const { inputs } = playBot(cushionStack, cushionStackBot, skill, d, seed);
          add(allEvents(runAttempt(cushionStack, d, seed, inputs, { untilEnd: true })));
        }
      }
    }
    // What the bots never do: crouch, press action, lean on a loaded body, kick the ball.
    const s = relaxed();
    add(run(s, { ...NO_INPUT, down: true }, 5));
    add(run(s, { ...NO_INPUT, action: true, actionPressed: true }, 1));
    putCat(s, s.ball.body.x - 30, FLOOR_Y);
    add(run(s, RIGHT, 40));
    add(run(s, NO_INPUT, 600));
    const t = relaxed();
    const tc = t.bodies[CUSHION];
    if (tc === undefined) throw new Error('no cushion');
    const stoolX = t.bodies[STOOL]?.body.x ?? 0;
    tc.body.x = stoolX;
    tc.body.y = FLOOR_Y - 24 - tc.body.h;
    putCat(t, stoolX + 32 + 10, FLOOR_Y, -1);
    add(run(t, LEFT, 5));
    const frame = new Set(['attemptStarted', 'attemptEnded', 'timeLost']);
    expect([...types].filter((x) => !frame.has(x)).sort()).toEqual(
      [...CUSHION_STACK_EVENT_TYPES].sort(),
    );
  }, 30_000);
});
