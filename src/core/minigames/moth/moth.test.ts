// One test per rule of FR-19 (Moth and Lamp), plus the two named in PLAN P4.S8. Positions and
// numbers come from `world.ts` and `balance/moth.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { mothBot } from '../../../../tests/support/bots/moth';
import { CAT_HEIGHT } from '../../balance/cat';
import { DIFFICULTIES } from '../../balance/difficulty';
import type { MothBalance } from '../../balance/moth';
import { COMBO_STEPS, MASTERY_CATCHES, MASTERY_COMBO, MOTH_BALANCE } from '../../balance/moth';
import { catFeetX, catFeetY, createCat, stepCat } from '../../cat/controller';
import { createAttempt, stepAttempt } from '../../framework/attempt';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { Leaf, Moth, MothEvent, MothState } from '.';
import {
  advanceFlight,
  CANS,
  canRect,
  checkMothTuning,
  comboLeft,
  createFlight,
  createMothGame,
  GROUND_Y,
  LAMP,
  LAMP_AREA,
  LEAF_SIZE,
  LEAF_TOP,
  LOOPS,
  moth,
  MOTH_EVENT_TYPES,
  MOTH_SIZE,
  mothMaxStep,
  mothProgress,
  mothResult,
  PERCHES,
  SOLIDS,
  START_X,
  stepMoth,
  tuningOf,
} from '.';

const JUMP: GameInput = { ...NO_INPUT, up: true, jumpPressed: true };
const HOLD: GameInput = { ...NO_INPUT, up: true };
const RIGHT: GameInput = { ...NO_INPUT, right: true };
const LEFT: GameInput = { ...NO_INPUT, left: true };

type Stamped = MothEvent & { readonly step: number };

function run(s: MothState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepMoth(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

const ofType = <T extends MothEvent['type']>(
  events: readonly Stamped[],
  type: T,
): (Extract<MothEvent, { type: T }> & { step: number })[] =>
  events.filter((e) => e.type === type) as (Extract<MothEvent, { type: T }> & {
    step: number;
  })[];

function slot(s: MothState, index: number): Moth {
  const m = s.flight.moths[index];
  if (m === undefined) throw new Error(`no moth ${String(index)}`);
  return m;
}

/** The cat standing with its feet at `x`, `y`. */
function stand(s: MothState, x: number, y: number = GROUND_Y): void {
  s.cat = createCat(x, y, SOLIDS);
}

/** The cat in mid-air (falling from rest) with its feet at `x`, `y`. */
function hang(s: MothState, x: number, y: number): void {
  s.cat = createCat(x, y, SOLIDS);
  s.cat.body.grounded = false;
}

/** Puts moth `index` (flying) at the middle of the cat's box: it is touched after one step. */
function moveOnto(s: MothState, index: number): Moth {
  const m = slot(s, index);
  const r = bodyRect(s.cat.body);
  Object.assign(m, { flying: true, x: r.x + r.w / 2, y: r.y + r.h / 2 });
  return m;
}

/** A leaf at the middle of the cat's box. */
function leafOnto(s: MothState, id: number): Leaf {
  const r = bodyRect(s.cat.body);
  const leaf: Leaf = { id, x0: r.x + r.w / 2, sway0: 0, age: 0, x: r.x + r.w / 2, y: r.y + 8 };
  s.flight.leaves.push(leaf);
  return leaf;
}

/** Catches moth `index` in the air above the lamp; the cat is then put back on the pavement. */
function catchOne(s: MothState, index: number): Stamped[] {
  s.flight.leaves = [];
  hang(s, START_X, 200);
  moveOnto(s, index);
  const events = run(s, NO_INPUT, 1);
  stand(s, START_X);
  return events;
}

/** The highest the top of the cat's box gets with a full jump from standing at `x`, `y`. */
function jumpTop(x: number, y: number): number {
  const cat = createCat(x, y, SOLIDS);
  let top = cat.body.y;
  stepCat(cat, JUMP, SOLIDS);
  for (let i = 0; i < 60 && !cat.body.grounded; i++) {
    stepCat(cat, HOLD, SOLIDS);
    top = Math.min(top, cat.body.y);
  }
  return top;
}

describe('moth', () => {
  it('paths stay within the lamp area and never move more than the max speed per step', () => {
    for (const d of DIFFICULTIES) {
      const t = MOTH_BALANCE[d];
      const max = mothMaxStep(t);
      for (const seed of [1, 2, 3, 17, 99]) {
        const flight = createFlight(seed, t);
        let before = flight.moths.map((m) => ({ ...m }));
        for (let step = 0; step < 3000; step++) {
          // Catch a moth now and then, so moths that fly in are checked too.
          if (step % 400 === 399) {
            const m = flight.moths.find((n) => n.flying);
            if (m !== undefined) m.flying = false;
          }
          advanceFlight(flight, seed, t);
          for (const m of flight.moths) {
            if (!m.flying) continue;
            expect(inLampArea(m), `${d} ${String(seed)}`).toBe(true);
            const prev = before[m.slot];
            if (prev?.flying === true && prev.gen === m.gen) {
              const moved = Math.sqrt((m.x - prev.x) ** 2 + (m.y - prev.y) ** 2);
              expect(moved, `${d} seed ${String(seed)} step ${String(step)}`).toBeLessThanOrEqual(
                max + 1e-9,
              );
            }
          }
          before = flight.moths.map((m) => ({ ...m }));
        }
      }
    }
  });

  it('catches within 3 s chain a combo; a leaf breaks nothing but gives no catch', () => {
    expect(COMBO_STEPS).toBe(3 * 60);
    const s = createMothGame(4, 'normal');
    const first = ofType(catchOne(s, 0), 'mothCaught');
    expect(first).toEqual([expect.objectContaining({ catches: 1, combo: 1 })]);
    const t1 = s.steps;
    // A leaf touched in the air between two catches: knocked away, nothing else changes.
    run(s, NO_INPUT, 60);
    hang(s, START_X, 200);
    leafOnto(s, 1000);
    const swipe = run(s, NO_INPUT, 1);
    expect(ofType(swipe, 'leafSwiped')).toEqual([expect.objectContaining({ leaf: 1000 })]);
    expect(ofType(swipe, 'mothCaught')).toEqual([]);
    expect([s.catches, s.combo, s.lastCatch, s.leavesSwiped]).toEqual([1, 1, t1, 1]);
    expect(s.flight.leaves.some((l) => l.id === 1000)).toBe(false);
    stand(s, START_X);
    // The second catch, one step inside the 3 s: a combo of 2.
    run(s, NO_INPUT, COMBO_STEPS - 2 - (s.steps - t1));
    expect(comboLeft(s)).toBe(2);
    const second = ofType(catchOne(s, 1), 'mothCaught');
    expect(s.steps - t1).toBe(COMBO_STEPS - 1);
    expect(second).toEqual([expect.objectContaining({ catches: 2, combo: 2 })]);
    const t2 = s.steps;
    // 3 s with no catch end the chain.
    const wait = run(s, NO_INPUT, COMBO_STEPS);
    expect(ofType(wait, 'comboEnded')).toEqual([
      expect.objectContaining({ combo: 2, step: t2 + COMBO_STEPS }),
    ]);
    expect([s.combo, s.bestCombo]).toEqual([0, 2]);
    // A catch exactly 3 s after the last starts a new chain.
    const again = createMothGame(4, 'normal');
    catchOne(again, 0);
    run(again, NO_INPUT, COMBO_STEPS - 1);
    expect(ofType(catchOne(again, 1), 'mothCaught')).toEqual([
      expect.objectContaining({ catches: 2, combo: 1 }),
    ]);
  });

  it('a moth touched while the cat is in the air is caught; touching it while standing is not', () => {
    const s = createMothGame(2, 'normal');
    s.flight.leaves = [];
    const postbox = PERCHES.find((p) => p.id === 'postbox');
    if (postbox === undefined) throw new Error('no postbox');
    stand(s, postbox.x + postbox.w / 2, postbox.y);
    expect(s.cat.body.grounded).toBe(true);
    moveOnto(s, 0);
    expect(run(s, NO_INPUT, 1).map((e) => e.type)).not.toContain('mothCaught');
    expect(slot(s, 0).flying).toBe(true);
    expect(s.catches).toBe(0);
    // The same moth, the cat jumping into it: caught and gone.
    stand(s, START_X);
    // Rising for ten steps puts the cat's box up among the moths' paths.
    const jumped = run(s, JUMP, 1).concat(run(s, HOLD, 9));
    expect(s.cat.body.grounded).toBe(false);
    expect(s.cat.body.y + s.cat.body.h / 2).toBeLessThan(LAMP_AREA.y + LAMP_AREA.h);
    expect(ofType(jumped, 'mothCaught')).toEqual([]);
    moveOnto(s, 0);
    const caught = ofType(run(s, HOLD, 1), 'mothCaught');
    expect(caught).toEqual([expect.objectContaining({ slot: 0, catches: 1 })]);
    expect(slot(s, 0).flying).toBe(false);
    expect(s.catches).toBe(1);
  });

  it('moths flutter round the lamp on loops from the table, and come back down after every high one', () => {
    expect(LOOPS.some((l) => l.high)).toBe(true);
    for (const loop of LOOPS) {
      // Every loop fits in the lamp area; the high ones are out of reach of any jump.
      expect(loop.cx - loop.rx).toBeGreaterThanOrEqual(LAMP_AREA.x);
      expect(loop.cx + loop.rx).toBeLessThanOrEqual(LAMP_AREA.x + LAMP_AREA.w);
      expect(loop.cy - loop.ry).toBeGreaterThanOrEqual(LAMP_AREA.y);
      expect(loop.cy + loop.ry).toBeLessThanOrEqual(LAMP_AREA.y + LAMP_AREA.h);
    }
    expect(LAMP_AREA.x).toBeLessThan(LAMP.x);
    expect(LAMP_AREA.x + LAMP_AREA.w).toBeGreaterThan(LAMP.x);
    const highest = Math.min(...PERCHES.map((p) => jumpTop(p.x + p.w / 2, p.y)));
    for (const loop of LOOPS.filter((l) => l.high)) {
      expect(loop.cy + loop.ry + MOTH_SIZE / 2).toBeLessThan(highest);
    }
    const t = MOTH_BALANCE.normal;
    const flight = createFlight(5, t);
    const flown = flight.moths.map((m) => [m.leg.kind === 'loop' ? m.leg.loop : -1]);
    for (let step = 0; step < 6000; step++) {
      advanceFlight(flight, 5, t);
      for (const m of flight.moths) {
        const list = flown[m.slot] ?? [];
        if (m.leg.kind === 'loop' && list.at(-1) !== m.leg.loop) list.push(m.leg.loop);
      }
    }
    for (const list of flown) {
      expect(list.length).toBeGreaterThan(5);
      expect(new Set(list).size).toBeGreaterThan(3);
      for (let i = 1; i < list.length; i++) {
        const a = LOOPS[list[i - 1] ?? 0];
        const b = LOOPS[list[i] ?? 0];
        expect(a?.high === true && b?.high === true).toBe(false);
      }
    }
  });

  it('the furniture lifts the cat to moths the pavement cannot reach; the postbox only from the bins', () => {
    const ground = jumpTop(START_X, GROUND_Y);
    for (const p of PERCHES) {
      expect(jumpTop(p.x + p.w / 2, p.y)).toBeLessThan(ground);
    }
    // The bench and the bins can be jumped onto from the pavement; the postbox cannot, but it can
    // be from the right bins.
    const rise = GROUND_Y - CAT_HEIGHT - ground;
    const byId = (id: string): (typeof PERCHES)[number] => {
      const p = PERCHES.find((q) => q.id === id);
      if (p === undefined) throw new Error(id);
      return p;
    };
    for (const id of ['bench', 'binsLeft', 'binsRight']) {
      expect(GROUND_Y - byId(id).y).toBeLessThan(rise);
    }
    expect(GROUND_Y - byId('postbox').y).toBeGreaterThan(rise);
    expect(byId('binsRight').y - byId('postbox').y).toBeLessThan(rise);
    const s = createMothGame(1, 'relaxed');
    const bins = byId('binsRight');
    stand(s, bins.x + bins.w - 4, bins.y);
    run(s, { ...JUMP, right: true }, 1);
    for (let i = 0; i < 60 && !s.cat.body.grounded; i++) run(s, { ...HOLD, right: true }, 1);
    expect(catFeetY(s.cat)).toBe(byId('postbox').y);
    // Every low loop comes down within reach of a jump from any piece of furniture.
    const reach = Math.max(...PERCHES.map((p) => jumpTop(p.x + p.w / 2, p.y)));
    for (const loop of LOOPS.filter((l) => !l.high)) {
      expect(loop.cy + loop.ry + MOTH_SIZE / 2).toBeGreaterThan(reach);
    }
  });

  it('leaves fall from the top, sway and land; they fall only on levels with decoys', () => {
    expect(MOTH_BALANCE.relaxed.leafEvery).toBeNull();
    const calm = createMothGame(3, 'relaxed');
    expect(ofType(run(calm, NO_INPUT, 2000), 'leafFell')).toEqual([]);
    const s = createMothGame(3, 'normal');
    const events = run(s, NO_INPUT, 2000);
    const fell = ofType(events, 'leafFell');
    const landed = ofType(events, 'leafLanded');
    const every = tuningOf(s).leafEvery ?? [1, 1];
    expect(fell.length).toBeGreaterThanOrEqual(Math.floor(2000 / every[1]));
    expect(fell.length).toBeLessThanOrEqual(Math.ceil(2000 / every[0]) + 1);
    expect(landed.length).toBeGreaterThan(0);
    for (const e of fell) expect(e.y).toBe(LEAF_TOP);
    for (const e of landed) {
      expect(e.y + LEAF_SIZE / 2).toBeGreaterThanOrEqual(GROUND_Y);
      const start = fell.find((f) => f.leaf === e.leaf);
      expect(start).toBeDefined();
      // It took (pavement − top) / fall speed steps.
      const fall = (GROUND_Y - LEAF_SIZE / 2 - LEAF_TOP) / tuningOf(s).leafFall;
      expect(Math.abs(e.step - (start?.step ?? 0) - fall)).toBeLessThanOrEqual(1);
    }
    // Leaves never count as catches, whatever the cat does.
    expect(s.catches).toBe(0);
  });

  it('a caught moth is replaced by a new one that flies in from the edge after a delay', () => {
    const s = createMothGame(6, 'normal');
    const [lo, hi] = tuningOf(s).respawnSteps;
    catchOne(s, 0);
    const m = slot(s, 0);
    expect(m.flying).toBe(false);
    expect(m.respawn).toBeGreaterThanOrEqual(lo);
    expect(m.respawn).toBeLessThanOrEqual(hi);
    const wait = m.respawn;
    const events = run(s, NO_INPUT, wait);
    const arrived = ofType(events, 'mothArrived');
    expect(arrived).toEqual([expect.objectContaining({ slot: 0 })]);
    expect(arrived[0]?.step).toBe(s.steps);
    expect(m.flying).toBe(true);
    expect(m.gen).toBe(1);
    expect([LAMP_AREA.x, LAMP_AREA.x + LAMP_AREA.w]).toContain(m.x);
    expect(s.flight.moths.filter((n) => n.flying)).toHaveLength(tuningOf(s).moths);
  });

  it('clear: the target caught when the time is up; short of it the attempt times out', () => {
    for (const d of DIFFICULTIES) {
      const t = MOTH_BALANCE[d];
      const play = (catches: number): ReturnType<typeof stepAttempt> => {
        const a = createAttempt(moth, d, 1);
        const s: MothState = a.state;
        s.catches = catches;
        // Reaching the target does not end the attempt: there is still mastery to play for.
        stepAttempt(a, NO_INPUT);
        expect(a.status).toBe('running');
        let last: ReturnType<typeof stepAttempt> = [];
        s.flight.moths.forEach((m) => {
          m.flying = false;
          m.respawn = Infinity;
        });
        while (a.status === 'running') last = stepAttempt(a, NO_INPUT);
        expect(a.steps).toBe(t.timeLimitSteps);
        return last;
      };
      expect(play(t.catchTarget).at(-1)).toEqual(
        expect.objectContaining({ status: 'cleared', reason: 'goal' }),
      );
      expect(play(t.catchTarget - 1).at(-1)).toEqual(
        expect.objectContaining({ status: 'failed', reason: 'timeOut' }),
      );
    }
    expect([5, 8, 11]).toEqual(DIFFICULTIES.map((d) => MOTH_BALANCE[d].catchTarget));
    const s = createMothGame(1, 'normal');
    expect(mothProgress(s)).toBe(0);
    s.catches = 4;
    expect(mothProgress(s)).toBe(0.5);
    s.catches = 20;
    expect(mothProgress(s)).toBe(1);
  });

  it('the target is announced once when it is reached', () => {
    const s = createMothGame(8, 'relaxed');
    s.catches = tuningOf(s).catchTarget - 1;
    const events = catchOne(s, 0);
    expect(ofType(events, 'goalReached')).toEqual([
      expect.objectContaining({ catches: tuningOf(s).catchTarget }),
    ]);
    run(s, NO_INPUT, 200);
    expect(ofType(catchOne(s, 1), 'goalReached')).toEqual([]);
  });

  it('mastery: 14 catches or a combo of 5, on a clear', () => {
    expect([MASTERY_CATCHES, MASTERY_COMBO]).toEqual([14, 5]);
    const s = createMothGame(1, 'normal');
    s.phase = 'cleared';
    s.catches = MASTERY_CATCHES;
    expect(mothResult(s)).toEqual(
      expect.objectContaining({ cleared: true, mastery: true, score: MASTERY_CATCHES }),
    );
    s.catches = MASTERY_CATCHES - 1;
    expect(mothResult(s).mastery).toBe(false);
    s.bestCombo = MASTERY_COMBO;
    expect(mothResult(s).mastery).toBe(true);
    s.bestCombo = MASTERY_COMBO - 1;
    expect(mothResult(s).mastery).toBe(false);
    s.catches = 30;
    s.phase = 'play';
    expect(mothResult(s)).toEqual(expect.objectContaining({ cleared: false, mastery: false }));
    // A chain of five quick catches, each as soon as a moth is flying again.
    const c = createMothGame(9, 'relaxed');
    for (let i = 0; i < MASTERY_COMBO; i++) {
      run(c, NO_INPUT, 20);
      while (!c.flight.moths.some((n) => n.flying)) run(c, NO_INPUT, 1);
      const m = c.flight.moths.find((n) => n.flying);
      catchOne(c, m?.slot ?? 0);
    }
    expect(c.bestCombo).toBe(MASTERY_COMBO);
    expect(c.catches).toBe(MASTERY_COMBO);
  });

  it('three cans on high spots, each picked up once and only from the furniture under it', () => {
    expect(CANS).toHaveLength(3);
    const ground = jumpTop(START_X, GROUND_Y);
    for (const can of CANS) {
      const r = canRect(can);
      // Out of reach from the pavement…
      expect(r.y + r.h).toBeLessThan(ground);
      // …but in reach of a jump from a piece of furniture under it.
      const under = PERCHES.find((p) => can.x >= p.x && can.x <= p.x + p.w);
      expect(under).toBeDefined();
      if (under !== undefined) expect(jumpTop(can.x, under.y)).toBeLessThan(r.y + r.h);
    }
    const s = createMothGame(1, 'normal');
    CANS.forEach((can, index) => {
      const under = PERCHES.find((p) => can.x >= p.x && can.x <= p.x + p.w);
      stand(s, can.x, under?.y);
      const got = ofType(run(s, JUMP, 1).concat(run(s, HOLD, 40)), 'canCollected');
      expect(got, `can ${String(index)}`).toEqual([
        expect.objectContaining({ index, x: can.x, y: can.y }),
      ]);
      stand(s, can.x, under?.y);
      expect(ofType(run(s, JUMP, 1).concat(run(s, HOLD, 40)), 'canCollected')).toEqual([]);
    });
    expect(mothResult(s)).toEqual(expect.objectContaining({ cans: 3, cansTotal: 3 }));
  });

  it('difficulty changes moth speed, decoys and the number of moths at once', () => {
    const [relaxed, normal, challenge] = DIFFICULTIES.map((d) => MOTH_BALANCE[d]);
    if (relaxed === undefined || normal === undefined || challenge === undefined) throw new Error();
    for (const t of [relaxed, normal, challenge]) expect(t.timeLimitSteps).toBe(45 * 60);
    expect(relaxed.mothSpeed).toBeLessThan(normal.mothSpeed);
    expect(normal.mothSpeed).toBeLessThan(challenge.mothSpeed);
    expect(relaxed.jitter).toBeLessThan(normal.jitter);
    expect(normal.jitter).toBeLessThan(challenge.jitter);
    expect(relaxed.leafEvery).toBeNull();
    const rate = (t: MothBalance): number =>
      t.leafEvery === null ? 0 : 2 / (t.leafEvery[0] + t.leafEvery[1]);
    expect(rate(normal)).toBeGreaterThan(0);
    expect(rate(challenge)).toBeGreaterThan(rate(normal));
    expect(relaxed.moths).toBeLessThanOrEqual(normal.moths);
    expect(normal.moths).toBeLessThan(challenge.moths);
    for (const d of DIFFICULTIES) {
      const s = createMothGame(1, d);
      expect(s.flight.moths).toHaveLength(MOTH_BALANCE[d].moths);
    }
  });

  it('where moths fly and leaves fall comes from the seed, never from the cat', () => {
    // The cat walks, crouches or stands on the pavement: nothing is caught.
    const timeline = (seed: number, input: GameInput): string => {
      const s = createMothGame(seed, 'challenge');
      const out: string[] = [];
      for (let i = 0; i < 1500; i++) {
        stepMoth(s, input);
        if (s.catches > 0) throw new Error('caught a moth');
        if (i % 50 === 0) {
          out.push(s.flight.moths.map((m) => `${m.x.toFixed(3)},${m.y.toFixed(3)}`).join(' '));
          out.push(s.flight.leaves.map((l) => `${String(l.id)}@${l.x.toFixed(3)}`).join(' '));
        }
      }
      return out.join('|');
    };
    expect(timeline(7, NO_INPUT)).toBe(timeline(7, RIGHT));
    expect(timeline(7, NO_INPUT)).toBe(timeline(7, LEFT));
    expect(timeline(7, NO_INPUT)).toBe(timeline(7, { ...NO_INPUT, down: true }));
    expect(timeline(7, NO_INPUT)).not.toBe(timeline(8, NO_INPUT));
  });

  it('a broken balance entry is refused', () => {
    const good = MOTH_BALANCE.normal;
    expect(() => {
      checkMothTuning(good);
    }).not.toThrow();
    const broken: [Partial<MothBalance>, RegExp][] = [
      [{ timeLimitSteps: 0 }, /timeLimitSteps/],
      [{ catchTarget: 0 }, /catchTarget/],
      [{ catchTarget: 2.5 }, /catchTarget/],
      [{ moths: 0 }, /moths/],
      [{ mothSpeed: 0 }, /mothSpeed/],
      [{ jitter: -1 }, /jitter/],
      [{ laps: [0, 1] }, /laps/],
      [{ laps: [2, 1] }, /laps/],
      [{ respawnSteps: [0, 10] }, /respawnSteps/],
      [{ leafEvery: [30, 10] }, /leafEvery/],
      [{ leafFall: 0 }, /leafFall/],
    ];
    for (const [patch, message] of broken) {
      expect(() => {
        checkMothTuning({ ...good, ...patch });
      }).toThrow(message);
    }
  });

  it('lists every event type it emits', () => {
    const seen = new Set<string>();
    const add = (events: readonly MothEvent[]): void => {
      for (const e of events) seen.add(e.type);
    };
    // A crouch and a paw at the start, then the reasonable bot for a whole attempt: jumps,
    // landings, catches, chains, leaves, cans and the target.
    const s = createMothGame(3, 'normal');
    add(stepMoth(s, { ...NO_INPUT, down: true, actionPressed: true, action: true }));
    const play = mothBot.player('reasonable', 3);
    while (s.steps < tuningOf(s).timeLimitSteps) add(stepMoth(s, play(s)));
    // A chain that runs out.
    const c = createMothGame(3, 'relaxed');
    add(catchOne(c, 0));
    run(c, NO_INPUT, 20);
    add(catchOne(c, 1));
    add(run(c, NO_INPUT, COMBO_STEPS));
    // A leaf knocked away, the target reached and a can.
    hang(c, START_X, 200);
    leafOnto(c, 500);
    add(run(c, NO_INPUT, 1));
    c.catches = tuningOf(c).catchTarget - 1;
    while (!c.flight.moths.some((n) => n.flying)) run(c, NO_INPUT, 1);
    add(catchOne(c, c.flight.moths.find((n) => n.flying)?.slot ?? 0));
    const can = CANS[0];
    const bench = PERCHES[0];
    if (can === undefined || bench === undefined) throw new Error('no can');
    stand(c, can.x, bench.y);
    add(run(c, JUMP, 1).concat(run(c, HOLD, 40)));
    expect([...seen].sort()).toEqual([...MOTH_EVENT_TYPES].sort());
  });

  it('the cat starts on the pavement under the lamp, clear of every can and moth', () => {
    for (const d of DIFFICULTIES) {
      for (const seed of [1, 2, 3]) {
        const s = createMothGame(seed, d);
        const rect = bodyRect(s.cat.body);
        expect(s.cat.body.grounded).toBe(true);
        expect([catFeetX(s.cat), catFeetY(s.cat)]).toEqual([LAMP.x, GROUND_Y]);
        for (const can of CANS) expect(overlaps(rect, canRect(can))).toBe(false);
        expect(s.flight.moths.every((m) => m.flying && m.gen === 0)).toBe(true);
        expect(moth.status(s)).toBe('running');
      }
    }
  });
});

/** A moth is inside the lamp area, its edges included. */
function inLampArea(m: { x: number; y: number }): boolean {
  return (
    m.x >= LAMP_AREA.x &&
    m.x <= LAMP_AREA.x + LAMP_AREA.w &&
    m.y >= LAMP_AREA.y &&
    m.y <= LAMP_AREA.y + LAMP_AREA.h
  );
}
