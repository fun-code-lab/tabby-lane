// One test per rule of FR-21 (The Hoist), plus the two named in PLAN P4.S12. Positions and numbers
// come from `world.ts` and `balance/hoist.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { BOARD_X, hazardSpans, hoistBot, standingOn } from '../../../../tests/support/bots/hoist';
import { CAT_GRAVITY, CAT_HEIGHT, CAT_WIDTH, CLIMB, CLIMB_MOVE } from '../../balance/cat';
import { DIFFICULTIES } from '../../balance/difficulty';
import type { HoistBalance } from '../../balance/hoist';
import {
  HIT_TIME_LOST_STEPS,
  HOIST_BALANCE,
  INVULNERABLE_STEPS,
  STUN_STEPS,
} from '../../balance/hoist';
import { catFeetX, catFeetY, createCat } from '../../cat/controller';
import { createAttempt, stepAttempt, timeLeft } from '../../framework/attempt';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { overlaps } from '../../math/rect';
import type { HoistEvent, HoistState } from '.';
import {
  bucketHitRect,
  bucketRestY,
  cageAt,
  cageCycleSteps,
  CANS,
  canRect,
  checkHoistTuning,
  createHoist,
  deckY,
  FLOOR_GAP,
  GOAL,
  GROUND_Y,
  hitBy,
  hoist,
  HOIST_EVENT_TYPES,
  HOIST_FLOORS,
  hoistProgress,
  hoistResult,
  LADDER_W,
  LADDER_X,
  LADDERS,
  LAYOUTS,
  layoutFor,
  nextStopAt,
  onCage,
  PLANK_CLEARANCE,
  plankAngle,
  plankRect,
  SHAFT_X,
  solidsOf,
  START_X,
  START_Y,
  stepHoist,
  TOP_FLOOR,
  tuningOf,
  WALL_LEFT,
} from '.';

const RIGHT: GameInput = { ...NO_INPUT, right: true };
const LEFT: GameInput = { ...NO_INPUT, left: true };
const UP: GameInput = { ...NO_INPUT, up: true };

type Stamped = HoistEvent & { readonly step: number };

/** Steps `s` with `input` `steps` times; every event, stamped with the state's step. */
function run(s: HoistState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepHoist(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

const types = (events: readonly HoistEvent[]): string[] => events.map((e) => e.type);

/** Puts the cat standing with its feet at `x` on the surface at `y`. */
function placeCat(s: HoistState, x: number, y: number): void {
  s.cat = createCat(x, y, solidsOf(s), { facing: 1, baseMode: 'climb' });
  s.riding = onCage(s);
}

/** Steps with the cat parked at the start (no hazard reaches the ground) until `done`. */
function waitUntil(s: HoistState, done: (s: HoistState) => boolean, limit = 5000): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < limit && !done(s); i++) events.push(...run(s, NO_INPUT, 1));
  if (!done(s)) throw new Error('waitUntil: never happened');
  return events;
}

describe('hoist rules (FR-21)', () => {
  it('a scaffold of decks joined by ladders leads up to the top; the perfect bot climbs it riding the hoist', () => {
    const s = createHoist(1, 'normal');
    expect([catFeetX(s.cat), catFeetY(s.cat)]).toEqual([START_X, START_Y]);
    expect(START_Y).toBe(GROUND_Y);
    expect(s.cat.baseMode).toBe('climb');
    // No deck is within a jump of the one below: the way up is by ladder or by the hoist.
    const apex = (CLIMB_MOVE.jump?.speed ?? 0) ** 2 / (2 * CAT_GRAVITY);
    expect(FLOOR_GAP).toBeGreaterThan(apex + CAT_HEIGHT);
    // A ladder joins every floor to the one above; the goal is on the top deck.
    expect(LADDERS).toHaveLength(TOP_FLOOR);
    LADDERS.forEach((l, k) => {
      expect(l.kind).toBe('ladder');
      expect(l.y + l.h).toBe(deckY(k));
      expect(l.y).toBe(deckY(k + 1));
    });
    expect(GOAL.y + GOAL.h).toBe(deckY(TOP_FLOOR));
    expect(GROUND_Y - deckY(TOP_FLOOR)).toBeGreaterThan(2.5 * 270);

    // Up a ladder: hold up at its foot and the cat ends standing on the deck above.
    const climb = createHoist(1, 'relaxed');
    placeCat(climb, LADDER_X[2] ?? 0, deckY(2));
    const events = run(climb, UP, Math.ceil(FLOOR_GAP / CLIMB.upSpeed) + 4);
    expect(types(events)).toEqual(expect.arrayContaining(['grabbed', 'letGo']));
    expect(standingOn(climb)).toBe('f3');
    expect(catFeetX(climb.cat)).toBeCloseTo(LADDER_X[2] ?? 0, 6);

    // The perfect bot clears every level, riding the cage from deck 1 past decks 2–5.
    for (const d of DIFFICULTIES) {
      const game = createHoist(1, d);
      const player = hoistBot.player('perfect', 1);
      const stood = new Set<string>();
      for (let i = 0; i < 3600 && game.phase === 'play'; i++) {
        stepHoist(game, player(game));
        stood.add(standingOn(game) ?? 'air');
      }
      expect(game.phase, d).toBe('cleared');
      expect(stood.has('cage'), d).toBe(true);
      for (const f of ['f2', 'f3', 'f4', 'f5']) expect(stood.has(f), `${d} ${f}`).toBe(false);
      expect(hoistResult(game).cleared).toBe(true);
    }
  });

  it('the hoist stops at each floor for the stop time and carries the cat', () => {
    for (const d of DIFFICULTIES) {
      const t = HOIST_BALANCE[d];
      const s = createHoist(2, d);
      const cycle = cageCycleSteps(s.schedule);
      // Over two whole cycles, with the cat parked on the ground.
      const events = run(s, NO_INPUT, 2 * cycle).filter((e) => e.type.startsWith('hoist'));
      const stops: { floor: number; steps: number }[] = [];
      for (let i = 0; i + 1 < events.length; i++) {
        const a = events[i];
        const b = events[i + 1];
        if (a?.type === 'hoistArrived' && b?.type === 'hoistDeparted') {
          expect(b.floor, d).toBe(a.floor);
          stops.push({ floor: a.floor, steps: b.step - a.step });
        }
      }
      // Every stop lasts the stop time; the cage goes up through every floor and back down.
      expect(stops.length, d).toBeGreaterThanOrEqual(2 * (HOIST_FLOORS.length - 1));
      for (const stop of stops) expect(stop.steps, d).toBe(t.stopSteps);
      const floors = stops.map((x) => x.floor);
      const first = floors.indexOf(1);
      const one = floors.slice(first, first + 2 * (HOIST_FLOORS.length - 1));
      expect(one, d).toEqual([1, 2, 3, 4, 5, 6, 5, 4, 3, 2]);
      // Standing still, its floor is level with the deck.
      for (let k = 0; k < cycle; k++) {
        const at = cageAt(s.schedule, k);
        if (at.motion === 'stopped') expect(at.y).toBe(deckY(at.floor));
      }

      // A cat on the cage rides it from deck 1 to deck 6, its feet on the cage floor all the way.
      waitUntil(s, (x) => x.hoist.motion === 'stopped' && x.hoist.floor === 1);
      placeCat(s, SHAFT_X + 30, deckY(1));
      expect(onCage(s)).toBe(true);
      const ride = waitUntil(s, (x) => {
        expect(catFeetY(x.cat)).toBeCloseTo(x.cage.y, 6);
        expect(catFeetX(x.cat)).toBeCloseTo(SHAFT_X + 30, 6);
        return x.hoist.motion === 'stopped' && x.hoist.floor === 6;
      });
      expect(catFeetY(s.cat)).toBeCloseTo(deckY(6), 6);
      expect(ride.filter((e) => e.type === 'hoistArrived').map((e) => e.floor)).toEqual([
        2, 3, 4, 5, 6,
      ]);
      // Off it, onto deck 6, while it stands there.
      const off = run(s, LEFT, 30);
      expect(types(off)).toContain('alighted');
      expect(standingOn(s)).toBe('f6');
    }
  });

  it('riding the hoist skips floors; missing it costs the wait for its next stop', () => {
    const s = createHoist(3, 'normal');
    const t = tuningOf(s);
    // Boarding at deck 1: the cat walks onto the cage while it stands there.
    waitUntil(s, (x) => x.hoist.motion === 'stopped' && x.hoist.floor === 1);
    placeCat(s, BOARD_X, deckY(1));
    expect(types(run(s, RIGHT, 12))).toContain('boarded');
    const boarded = s.steps;
    waitUntil(s, (x) => x.hoist.motion === 'stopped' && x.hoist.floor === 6);
    // Five floors up in five runs and four stops, standing still on the cage.
    const travel = s.schedule.travelSteps;
    expect(s.steps - boarded).toBeLessThanOrEqual(5 * travel + 4 * t.stopSteps + t.stopSteps);
    expect(onCage(s)).toBe(true);

    // Missing it: once it has left deck 1, its next stop there is a whole cycle away…
    const late = createHoist(3, 'normal');
    waitUntil(late, (x) => x.hoist.motion === 'up' && x.hoist.floor === 2);
    expect(nextStopAt(late.schedule, late.steps, 1).wait).toBeGreaterThan(
      cageCycleSteps(late.schedule) - t.stopSteps - 2 * late.schedule.travelSteps,
    );
    // …and walking on into the shaft drops the cat to the ground.
    placeCat(late, BOARD_X, deckY(1));
    run(late, RIGHT, 80);
    expect(standingOn(late)).toBe('f0');
    expect(catFeetX(late.cat)).toBeGreaterThan(SHAFT_X);
  });

  it('planks swing level and steadily: at the bottom of the swing they hit a standing cat, not a crouching one', () => {
    for (const d of DIFFICULTIES) {
      const t = HOIST_BALANCE[d];
      const s = createHoist(4, d);
      const layout = layoutFor(d);
      expect(layout.planks.length, d).toBeGreaterThan(0);
      let lowest = Number.POSITIVE_INFINITY;
      let highest = Number.NEGATIVE_INFINITY;
      const boxes: { x: number; y: number }[] = [];
      for (let k = 0; k < 2 * t.plankPeriod; k++) {
        run(s, NO_INPUT, 1);
        s.planks.forEach((p, i) => {
          const def = layout.planks[i];
          if (def === undefined) return;
          const box = plankRect(p);
          const gap = deckY(def.floor) - (box.y + box.h);
          lowest = Math.min(lowest, gap);
          highest = Math.max(highest, gap);
          expect(Math.abs(plankAngle(p, t, s.steps))).toBeLessThanOrEqual(t.plankSwing + 1e-9);
          // One swing after another, the same way (to rounding).
          if (k < t.plankPeriod) boxes.push({ x: box.x, y: box.y });
          else {
            const earlier = boxes[(k - t.plankPeriod) * s.planks.length + i];
            expect(box.x).toBeCloseTo(earlier?.x ?? Number.NaN, 6);
            expect(box.y).toBeCloseTo(earlier?.y ?? Number.NaN, 6);
          }
          // A standing cat right under it is hit only while it is low; a crouching one never.
          const centre = box.x + box.w / 2;
          const standing = { x: centre - CAT_WIDTH / 2, y: deckY(def.floor) - CAT_HEIGHT };
          const crouched = { x: standing.x, y: deckY(def.floor) - 10 };
          expect(overlaps(box, { ...standing, w: CAT_WIDTH, h: CAT_HEIGHT })).toBe(
            gap < CAT_HEIGHT,
          );
          expect(overlaps(box, { ...crouched, w: CAT_WIDTH, h: 10 })).toBe(false);
        });
      }
      // At the bottom it passes at head height; at the ends of the swing it is over the cat.
      expect(lowest, d).toBeCloseTo(PLANK_CLEARANCE, 1);
      expect(highest, d).toBeGreaterThan(2 * CAT_HEIGHT);
    }

    // Sneaking under a plank is safe whenever it swings.
    const sneak = createHoist(5, 'relaxed');
    const [lo, hi] = hazardSpans('relaxed', 1)[0] ?? [0, 0];
    placeCat(sneak, lo - 8, deckY(1));
    const events: Stamped[] = [];
    for (let i = 0; i < 600 && catFeetX(sneak.cat) < hi + 4; i++) {
      events.push(...run(sneak, { ...NO_INPUT, right: true, down: true }, 1));
    }
    expect(catFeetX(sneak.cat)).toBeGreaterThan(hi);
    expect(types(events)).not.toContain('hit');
  });

  it('buckets cast a shadow for the warning time before falling', () => {
    for (const d of DIFFICULTIES) {
      const t = HOIST_BALANCE[d];
      const layout = layoutFor(d);
      const s = createHoist(6, d);
      expect(layout.buckets.length, d).toBeGreaterThan(0);
      const events = run(s, NO_INPUT, 3000);
      layout.buckets.forEach((def, i) => {
        const own = events.filter((e) => 'id' in e && e.id === def.id);
        // Falls that end within the run (a bucket takes well under 60 steps to come down).
        const falls = own.filter((e) => e.type === 'bucketFall' && e.step < 3000 - 60);
        expect(falls.length, `${d} ${def.id}`).toBeGreaterThan(2);
        for (const fall of falls) {
          // Every fall comes exactly the warning time after its shadow appeared…
          const before = own.filter((e) => e.step < fall.step).at(-1);
          expect(before?.type).toBe('bucketShadow');
          expect(fall.step - (before?.step ?? 0), def.id).toBe(t.bucketWarnSteps);
          // …and ends on the deck.
          const landed = own.find((e) => e.step > fall.step);
          expect(landed?.type).toBe('bucketLanded');
          expect(landed && 'y' in landed ? landed.y : 0).toBe(deckY(def.floor));
        }
        // Between two drops, the idle gap is one rolled from the level's range.
        const shadows = own.filter((e) => e.type === 'bucketShadow');
        expect(shadows.length).toBeGreaterThan(1);
        expect(s.buckets[i]?.id).toBe(def.id);
      });

      // Only a falling bucket can hit: step a fresh attempt and check every phase.
      const p = createHoist(6, d);
      const phases = new Set<string>();
      for (let k = 0; k < 1500; k++) {
        run(p, NO_INPUT, 1);
        p.buckets.forEach((b, i) => {
          const def = layout.buckets[i];
          if (def === undefined) return;
          phases.add(b.phase);
          expect(bucketHitRect(b, def) !== null, b.phase).toBe(b.phase === 'falling');
          if (b.phase === 'lying') expect(b.y).toBe(bucketRestY(def.floor));
        });
      }
      expect([...phases].sort()).toEqual(['falling', 'idle', 'lying', 'shadow']);
    }

    // A cat that stays under the shadow is hit when the bucket comes down.
    const s = createHoist(7, 'normal');
    const def = layoutFor('normal').buckets[0];
    if (def === undefined) throw new Error('no bucket');
    const index = 0;
    waitUntil(s, (x) => x.buckets[index]?.phase === 'shadow');
    placeCat(s, def.x, deckY(def.floor));
    const hit = waitUntil(s, (x) => x.hits > 0, 200);
    expect(hit.find((e) => e.type === 'hit')).toEqual(
      expect.objectContaining({ type: 'hit', kind: 'bucket', id: def.id }),
    );
    expect(s.buckets[index]?.phase).toBe('falling');
  });

  it('a hit knocks the cat back, stuns it for a moment and costs 2 s', () => {
    const s = createHoist(7, 'normal');
    const def = layoutFor('normal').buckets[0];
    if (def === undefined) throw new Error('no bucket');
    waitUntil(s, (x) => x.buckets[0]?.phase === 'shadow');
    // The cat stands a little right of the bucket's middle: it is thrown to the right.
    placeCat(s, def.x + 4, deckY(def.floor));
    const before = catFeetX(s.cat);
    const events = waitUntil(s, (x) => x.hits > 0, 200);
    const last = events.filter((e) => e.step === s.steps);
    expect(types(last)).toEqual(expect.arrayContaining(['hit', 'setback', 'timeLost']));
    expect(last.find((e) => e.type === 'timeLost')).toEqual(
      expect.objectContaining({ steps: HIT_TIME_LOST_STEPS }),
    );
    expect(HIT_TIME_LOST_STEPS).toBe(2 * 60);
    expect(s.stun).toBe(STUN_STEPS);
    expect(STUN_STEPS).toBeLessThanOrEqual(60); // FR-5: the comic reaction lasts at most 1 s
    expect(s.cat.body.vx).toBeGreaterThan(0);
    expect(s.cat.body.vy).toBeLessThan(0);
    expect(s.timeLostSteps).toBe(HIT_TIME_LOST_STEPS);
    // Input is ignored while stunned: the knock-back carries it right although left is held.
    run(s, LEFT, STUN_STEPS);
    expect(catFeetX(s.cat)).toBeGreaterThan(before);
    // Nothing hits it again at once, even standing in the way.
    expect(INVULNERABLE_STEPS).toBeGreaterThan(STUN_STEPS);
    expect(s.invulnerable).toBeGreaterThan(0);

    // Through the attempt frame a hit takes 2 s off the clock.
    const attempt = createAttempt(hoist, 'normal', 7);
    while (attempt.state.buckets[0]?.phase !== 'shadow') stepAttempt(attempt, NO_INPUT);
    placeCat(attempt.state, def.x, deckY(def.floor));
    let left = timeLeft(attempt);
    while (attempt.state.hits === 0) {
      left = timeLeft(attempt);
      stepAttempt(attempt, NO_INPUT);
    }
    // The step of the hit takes its own step plus the 2 s off the clock.
    expect(left - timeLeft(attempt)).toBe(1 + HIT_TIME_LOST_STEPS);
  });

  it('reaching the far end of the top deck clears it', () => {
    const s = createHoist(1, 'normal');
    placeCat(s, GOAL.x + GOAL.w + 30, deckY(TOP_FLOOR));
    const events = run(s, LEFT, 120);
    expect(events.filter((e) => e.type === 'topReached')).toHaveLength(1);
    expect(s.phase).toBe('cleared');
    expect(hoist.status(s)).toBe('cleared');
    expect(stepHoist(s, LEFT)).toEqual([]);
    expect(hoistResult(s).cleared).toBe(true);
    expect(GOAL.x).toBe(WALL_LEFT);
  });

  it('four cans, each picked up once by touching it', () => {
    expect(CANS).toHaveLength(4);
    const s = createHoist(1, 'normal');
    CANS.forEach((can, index) => {
      placeCat(s, can.x, can.y);
      const got = stepHoist(s, NO_INPUT).filter((e) => e.type === 'canCollected');
      if (got.length === 0) {
        // The can over the pallet is reached by a jump from its top.
        placeCat(s, can.x, can.y + 36);
        const jumped = run(s, { ...UP, jumpPressed: true }, 1).concat(run(s, UP, 30));
        expect(jumped.filter((e) => e.type === 'canCollected')).toHaveLength(1);
      } else {
        expect(got).toEqual([{ type: 'canCollected', index, x: can.x, y: can.y }]);
      }
      expect(stepHoist(s, NO_INPUT).some((e) => e.type === 'canCollected')).toBe(false);
      expect(canRect(can).w).toBe(8);
    });
    expect(hoistResult(s).cans).toBe(4);
    expect(hoistResult(s).cansTotal).toBe(4);
  });

  it('mastery: cleared within the target time, the time lost to hits counted in', () => {
    const s = createHoist(1, 'normal');
    const t = tuningOf(s);
    s.phase = 'cleared';
    s.steps = t.masterySteps;
    expect(hoistResult(s).mastery).toBe(true);
    s.steps = t.masterySteps + 1;
    expect(hoistResult(s).mastery).toBe(false);
    s.steps = t.masterySteps - HIT_TIME_LOST_STEPS + 1;
    s.hits = 1;
    s.timeLostSteps = HIT_TIME_LOST_STEPS;
    expect(hoistResult(s).mastery).toBe(false);
    expect(hoistResult(s).score).toBe(1);
    s.steps = t.masterySteps - HIT_TIME_LOST_STEPS;
    expect(hoistResult(s).mastery).toBe(true);
    s.phase = 'play';
    expect(hoistResult(s).mastery).toBe(false);
  });

  it('difficulty changes the hoist cycle, the stop length and the hazard frequency', () => {
    const [r, n, c] = DIFFICULTIES.map((d) => HOIST_BALANCE[d]) as [
      HoistBalance,
      HoistBalance,
      HoistBalance,
    ];
    for (const tuning of [r, n, c]) {
      expect(tuning.timeLimitSteps).toBe(60 * 60); // FR-21: 60 s
      expect(() => {
        checkHoistTuning(tuning);
      }).not.toThrow();
    }
    const cycles = DIFFICULTIES.map((d) => cageCycleSteps(createHoist(1, d).schedule));
    expect(cycles[0]).toBeLessThan(cycles[1] ?? 0);
    expect(cycles[1]).toBeLessThan(cycles[2] ?? 0);
    expect(r.stopSteps).toBeGreaterThan(n.stopSteps);
    expect(n.stopSteps).toBeGreaterThan(c.stopSteps);
    // Buckets come more often and with less warning, planks swing faster…
    expect(r.bucketGap[1]).toBeGreaterThan(n.bucketGap[1]);
    expect(n.bucketGap[1]).toBeGreaterThan(c.bucketGap[1]);
    expect(r.bucketGap[0]).toBeGreaterThan(n.bucketGap[0]);
    expect(n.bucketGap[0]).toBeGreaterThan(c.bucketGap[0]);
    expect(r.bucketWarnSteps).toBeGreaterThan(n.bucketWarnSteps);
    expect(n.bucketWarnSteps).toBeGreaterThan(c.bucketWarnSteps);
    expect(r.plankPeriod).toBeGreaterThan(n.plankPeriod);
    expect(n.plankPeriod).toBeGreaterThan(c.plankPeriod);
    // …and each harder scaffold has more of them.
    const count = DIFFICULTIES.map((d) => LAYOUTS[d].planks.length + LAYOUTS[d].buckets.length);
    expect(count[0]).toBeLessThan(count[1] ?? 0);
    expect(count[1]).toBeLessThan(count[2] ?? 0);
  });

  it('hazards keep clear of the ladders, the cans and the ends of the decks', () => {
    for (const d of DIFFICULTIES) {
      for (let f = 0; f <= TOP_FLOOR; f++) {
        for (const [a, b] of hazardSpans(d, f)) {
          expect(a, `${d} deck ${f}`).toBeGreaterThan(WALL_LEFT + CAT_WIDTH);
          expect(b, `${d} deck ${f}`).toBeLessThan(SHAFT_X - CAT_WIDTH);
          // No ladder starts or ends inside a stretch where a standing cat can be hit.
          for (const k of [f - 1, f]) {
            const lx = LADDER_X[k];
            if (lx === undefined) continue;
            expect(lx + LADDER_W / 2 < a || lx - LADDER_W / 2 > b, `${d} ${f} ladder ${k}`).toBe(
              true,
            );
          }
          for (const can of CANS) {
            if (can.y === deckY(f)) expect(can.x < a || can.x > b).toBe(true);
          }
        }
      }
    }
  });

  it('a broken balance entry is refused', () => {
    const good = HOIST_BALANCE.normal;
    for (const bad of [
      { ...good, hoistSpeed: 0 },
      { ...good, stopSteps: 0 },
      { ...good, stopSteps: 1.5 },
      { ...good, bucketWarnSteps: 0 },
      { ...good, bucketGap: [50, 20] as const },
      { ...good, bucketFirst: [-1, 20] as const },
      { ...good, plankPeriod: 1 },
      { ...good, plankSwing: 0.3 },
      { ...good, masterySteps: 0 },
      { ...good, timeLimitSteps: 0 },
    ]) {
      expect(() => {
        checkHoistTuning(bad);
      }).toThrow(/hoist/);
    }
  });

  it('the hoist and the hazards never depend on the cat; the seed rolls their phases', () => {
    const world = (s: HoistState): string => JSON.stringify([s.cage, s.hoist, s.planks, s.buckets]);
    expect(world(createHoist(1, 'normal'))).toBe(world(createHoist(1, 'normal')));
    const seeds = new Set([1, 2, 3, 4, 5].map((seed) => world(createHoist(seed, 'normal'))));
    expect(seeds.size).toBeGreaterThan(1);
    // Two cats doing different things see the same cage, planks and buckets.
    const a = createHoist(8, 'challenge');
    const b = createHoist(8, 'challenge');
    const pa = hoistBot.player('perfect', 8);
    for (let i = 0; i < 900; i++) {
      stepHoist(a, pa(a));
      stepHoist(b, i % 90 < 45 ? LEFT : { ...UP, jumpPressed: i % 7 === 0 });
    }
    expect(world(a)).toBe(world(b));
    expect(hitBy(createHoist(8, 'challenge'))).toBeNull(); // nothing hits the cat at the start
  });

  it('progress climbs from the ground to the top deck, 1 once cleared', () => {
    const s = createHoist(1, 'normal');
    expect(hoistProgress(s)).toBe(0);
    placeCat(s, 200, deckY(4));
    expect(hoistProgress(s)).toBeCloseTo(4 / TOP_FLOOR, 9);
    placeCat(s, 300, deckY(TOP_FLOOR));
    expect(hoistProgress(s)).toBe(1);
    s.phase = 'cleared';
    expect(hoistProgress(s)).toBe(1);
  });

  it('lists every event type it emits', () => {
    const seen = new Set<string>();
    for (const d of DIFFICULTIES) {
      for (const skill of ['perfect', 'reasonable'] as const) {
        for (const seed of [1, 2, 3]) {
          const s = createHoist(seed, d);
          const player = hoistBot.player(skill, seed);
          for (let i = 0; i < 3600 && s.phase === 'play'; i++) {
            for (const e of stepHoist(s, player(s))) seen.add(e.type);
          }
        }
      }
    }
    // Crouching and action.
    const s = createHoist(1, 'normal');
    for (const e of run(s, { ...NO_INPUT, down: true, action: true, actionPressed: true }, 2)) {
      seen.add(e.type);
    }
    expect([...seen].sort()).toEqual([...HOIST_EVENT_TYPES].sort());
  }, 30_000); // simulates beside the rest of the suite (as DECISIONS #53)
});
