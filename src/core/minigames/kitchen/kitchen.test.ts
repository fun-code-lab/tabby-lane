// One test per rule of FR-11 (Kitchen Chaos), plus the two named in PLAN P3.S2. Positions and
// numbers come from `world.ts` and `balance/kitchen.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { kitchenBot, routeInput, WAYPOINTS } from '../../../../tests/support/bots/kitchen';
import type { Difficulty } from '../../balance/difficulty';
import { DIFFICULTIES } from '../../balance/difficulty';
import type { KitchenBalance } from '../../balance/kitchen';
import {
  HAZARD_KINDS,
  HIT_TIME_LOST_STEPS,
  INVULNERABLE_STEPS,
  KITCHEN_BALANCE,
  MASTERY_STEPS,
  STUN_STEPS,
} from '../../balance/kitchen';
import { CAT_GRAVITY, PLATFORM_MOVE } from '../../balance/cat';
import { createCat } from '../../cat/controller';
import { createAttempt, stepAttempt, timeLeft } from '../../framework/attempt';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { HazardDef, KitchenEvent, KitchenState } from '.';
import {
  CANS,
  canRect,
  catCentreX,
  checkKitchenTuning,
  createKitchen,
  FISH,
  FLOOR_Y,
  HAZARDS,
  hazardById,
  hazardDef,
  kitchen,
  KITCHEN_EVENT_TYPES,
  KITCHEN_W,
  kitchenProgress,
  kitchenResult,
  LEDGES,
  SOLIDS,
  START_X,
  stepKitchen,
  tuningOf,
  zoneOf,
} from '.';

const FOREVER = 1_000_000;
const RIGHT: GameInput = { ...NO_INPUT, right: true };
const LEFT: GameInput = { ...NO_INPUT, left: true };

type Stamped = KitchenEvent & { readonly step: number };

/** Steps `s` with `input` `steps` times; every event, stamped with the state's step. */
function run(s: KitchenState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepKitchen(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

const ofType = <T extends KitchenEvent['type']>(
  events: readonly Stamped[],
  type: T,
): (Extract<KitchenEvent, { type: T }> & { step: number })[] =>
  events.filter((e) => e.type === type) as (Extract<KitchenEvent, { type: T }> & {
    step: number;
  })[];

/** Every hazard stays quiet for good. */
function quiet(s: KitchenState): void {
  for (const h of s.hazards) {
    h.phase = 'idle';
    h.phaseStep = 0;
    h.phaseLength = FOREVER;
  }
}

/** Hazard `id` starts its warning on the next step; every other hazard stays quiet. */
function armOnly(s: KitchenState, id: string): void {
  quiet(s);
  hazardById(s, id).phaseLength = 0;
}

/** Puts the cat standing with its feet at `x` on the surface at `y`. */
function placeCat(s: KitchenState, x: number, y: number): void {
  s.cat = createCat(x, y, SOLIDS, { facing: 1 });
}

/** Where a cat stands inside the zone of `def` (the broom's middle of its reach). */
function insideZone(s: KitchenState, def: HazardDef): number {
  const zone = zoneOf(s, def.id);
  return zone.x + zone.w / 2;
}

describe('kitchen rules (FR-11)', () => {
  it('a platform route over counters, shelves and the fridge leads to the fish on the far shelf', () => {
    const far = LEDGES.farShelf;
    // The fish sits on the far shelf, high above the window counter where the cat starts.
    expect(FISH.y + FISH.h).toBe(far.y);
    expect(FISH.x).toBeGreaterThanOrEqual(far.x);
    expect(FISH.x + FISH.w).toBeLessThanOrEqual(far.x + far.w);
    const s = createKitchen(1, 'normal');
    expect(catCentreX(s)).toBe(START_X);
    expect(s.cat.body.grounded).toBe(true);
    // No step of the route is higher than a full jump.
    const apex = (PLATFORM_MOVE.jump?.speed ?? 0) ** 2 / (2 * CAT_GRAVITY);
    expect(LEDGES.hob.y - LEDGES.shelf.y).toBeLessThan(apex);
    expect(LEDGES.shelf.y - LEDGES.fridge.y).toBeLessThan(apex);
    expect(LEDGES.topShelf.y - LEDGES.farShelf.y).toBeLessThan(apex);
    // …and the far shelf is out of reach from the counters: the route must be climbed.
    expect(LEDGES.windowCounter.y - LEDGES.farShelf.y).toBeGreaterThan(2 * apex);

    // With every hazard quiet, following the route from waypoint to waypoint reaches the fish.
    quiet(s);
    const visited = new Set<string>();
    const fish = WAYPOINTS[WAYPOINTS.length - 1];
    if (fish === undefined) throw new Error('no route');
    for (let i = 0; i < 3000 && s.phase !== 'cleared'; i++) {
      stepKitchen(s, routeInput(s, fish));
      if (s.cat.body.grounded) visited.add(String(s.cat.body.ground));
    }
    expect(s.phase).toBe('cleared');
    // Over wooden counters and shelves and the metal fridge top.
    expect([...visited].sort()).toEqual(['metal', 'tile', 'wood']);
  });

  it('every hazard warns for its warning time before it can hit', () => {
    for (const d of DIFFICULTIES) {
      for (const def of HAZARDS) {
        const s = createKitchen(1, d);
        const t = tuningOf(s).hazards[def.kind];
        placeCat(s, insideZone(s, def), def.y);
        armOnly(s, def.id);
        const label = `${d} ${def.id}`;
        // The warning: the cat stands right where the hazard will hit, and nothing happens.
        const warned = run(s, NO_INPUT, t.warnSteps);
        expect(ofType(warned, 'hazardWarn'), label).toEqual([
          expect.objectContaining({ id: def.id, kind: def.kind, x: def.x, y: def.y, step: 1 }),
        ]);
        expect(ofType(warned, 'hit'), label).toEqual([]);
        expect(hazardById(s, def.id).phase, label).toBe('warn');
        // The first step it is active, it hits.
        const struck = run(s, NO_INPUT, 1);
        expect(ofType(struck, 'hazardStrike'), label).toHaveLength(1);
        expect(ofType(struck, 'hit'), label).toEqual([
          expect.objectContaining({ id: def.id, kind: def.kind }),
        ]);
      }
    }
  });

  it('every strike of a long run comes after a full warning (schedules on every level)', () => {
    for (const d of DIFFICULTIES) {
      for (const seed of [1, 2, 3]) {
        const s = createKitchen(seed, d);
        const events = run(s, NO_INPUT, 3000);
        for (const def of HAZARDS) {
          const t = tuningOf(s).hazards[def.kind];
          const warns = ofType(events, 'hazardWarn').filter((e) => e.id === def.id);
          const strikes = ofType(events, 'hazardStrike').filter((e) => e.id === def.id);
          const calms = ofType(events, 'hazardCalm').filter((e) => e.id === def.id);
          expect(strikes.length, `${d} ${def.id}`).toBeGreaterThan(3);
          strikes.forEach((strike, i) => {
            expect(strike.step - (warns[i]?.step ?? -FOREVER), `${d} ${def.id}`).toBe(t.warnSteps);
            const calm = calms[i];
            if (calm !== undefined) expect(calm.step - strike.step).toBe(t.activeSteps);
          });
        }
      }
    }
  });

  it('on normal the warnings are those of FR-11; every hazard of the four kinds is announced', () => {
    const { hazards } = KITCHEN_BALANCE.normal;
    expect(hazards.pot.warnSteps).toBe(45);
    expect(hazards.steam.warnSteps).toBe(40);
    expect(hazards.broom.warnSteps).toBe(30);
    // The pan's warning is its visible swing into the bottom of the arc.
    for (const d of DIFFICULTIES) {
      for (const kind of HAZARD_KINDS) {
        expect(KITCHEN_BALANCE[d].hazards[kind].warnSteps).toBeGreaterThan(0);
      }
    }
    expect(new Set(HAZARDS.map((h) => h.kind))).toEqual(new Set(HAZARD_KINDS));
  });

  it('only an active hazard hits: idle, warning and cooling down are harmless', () => {
    const s = createKitchen(1, 'normal');
    const def = hazardDef('steam1');
    placeCat(s, insideZone(s, def), def.y);
    quiet(s);
    const steam = hazardById(s, 'steam1');
    for (const phase of ['idle', 'warn', 'cooldown'] as const) {
      steam.phase = phase;
      steam.phaseStep = 0;
      steam.phaseLength = FOREVER;
      expect(ofType(run(s, NO_INPUT, 10), 'hit'), phase).toEqual([]);
    }
    steam.phase = 'active';
    expect(ofType(run(s, NO_INPUT, 1), 'hit')).toHaveLength(1);
    // Outside the zone an active hazard does nothing.
    const t = createKitchen(1, 'normal');
    quiet(t);
    placeCat(t, insideZone(t, def) + 40, def.y);
    const far = hazardById(t, 'steam1');
    far.phase = 'active';
    far.phaseLength = FOREVER;
    expect(ofType(run(t, NO_INPUT, 30), 'hit')).toEqual([]);
  });

  it('a hit knocks the cat back and costs 2 s', () => {
    const attempt = createAttempt(kitchen, 'normal', 1);
    const s = attempt.state;
    const def = hazardDef('pot2');
    // Walking right into the pot's column, the cat is thrown back to the left, the way it came.
    placeCat(s, insideZone(s, def) - 6, def.y);
    armOnly(s, 'pot2');
    for (let i = 0; i < tuningOf(s).hazards.pot.warnSteps; i++) stepAttempt(attempt, NO_INPUT);
    const before = catCentreX(s);
    const limitBefore = timeLeft(attempt);
    const events = stepAttempt(attempt, RIGHT) as KitchenEvent[];
    expect(events.map((e) => e.type)).toEqual(
      expect.arrayContaining(['hazardStrike', 'hit', 'setback', 'timeLost']),
    );
    expect(events.find((e) => e.type === 'timeLost')).toEqual({
      type: 'timeLost',
      steps: HIT_TIME_LOST_STEPS,
    });
    expect(HIT_TIME_LOST_STEPS).toBe(2 * 60);
    // 2 s off the clock, besides the step itself.
    expect(limitBefore - timeLeft(attempt)).toBe(HIT_TIME_LOST_STEPS + 1);
    expect(s.hits).toBe(1);
    expect(s.cat.facing).toBe(1); // it faces the pot that hit it

    // Knocked back: the cat cannot be steered for the stun, and flies back and up.
    let top = def.y;
    for (let i = 0; i < STUN_STEPS; i++) {
      stepAttempt(attempt, RIGHT);
      top = Math.min(top, s.cat.body.y + s.cat.body.h);
    }
    expect(catCentreX(s)).toBeLessThan(before - 16);
    expect(top).toBeLessThan(def.y - 4);
    // Then the controls come back.
    const stopped = catCentreX(s);
    for (let i = 0; i < 20; i++) stepAttempt(attempt, RIGHT);
    expect(catCentreX(s)).toBeGreaterThan(stopped);
  });

  it('after a hit the cat cannot be hit again for a moment, then it can', () => {
    const s = createKitchen(1, 'normal');
    const def = hazardDef('steam1');
    quiet(s);
    placeCat(s, insideZone(s, def), def.y);
    const steam = hazardById(s, 'steam1');
    steam.phase = 'active';
    steam.phaseLength = FOREVER;
    const first = run(s, NO_INPUT, 1);
    expect(ofType(first, 'hit')).toHaveLength(1);
    // Put it straight back into the jet: safe while invulnerable.
    placeCat(s, insideZone(s, def), def.y);
    s.stun = 0;
    expect(ofType(run(s, NO_INPUT, INVULNERABLE_STEPS - 2), 'hit')).toEqual([]);
    placeCat(s, insideZone(s, def), def.y);
    expect(ofType(run(s, NO_INPUT, 2), 'hit')).toHaveLength(1);
    expect(s.hits).toBe(2);
  });

  it('the broom sweeps towards the window; other hazards throw the cat away from them', () => {
    const s = createKitchen(1, 'normal');
    quiet(s);
    // Walking left on the high route into a pan: thrown back to the right.
    const pan = hazardDef('pan2');
    placeCat(s, insideZone(s, pan) + 8, pan.y);
    const p = hazardById(s, 'pan2');
    p.phase = 'active';
    p.phaseLength = FOREVER;
    const x = catCentreX(s);
    run(s, LEFT, 1);
    expect(s.cat.body.vx).toBeGreaterThan(0);
    run(s, LEFT, STUN_STEPS);
    expect(catCentreX(s)).toBeGreaterThan(x);
    // The broom, whatever side of its reach the cat is on: to the left.
    const t = createKitchen(1, 'normal');
    quiet(t);
    const broom = hazardDef('broom');
    // Right of the middle of its reach, against the hob.
    const zone = zoneOf(t, 'broom');
    const nearCook = LEDGES.floorByCook.x + LEDGES.floorByCook.w - 10;
    expect(nearCook).toBeGreaterThan(zone.x + zone.w / 2);
    placeCat(t, nearCook, FLOOR_Y);
    const b = hazardById(t, 'broom');
    b.phase = 'active';
    b.phaseLength = FOREVER;
    expect(broom.y).toBe(FLOOR_Y);
    run(t, RIGHT, 1);
    expect(t.cat.body.vx).toBeLessThan(0);
  });

  it('reaching the fish clears it', () => {
    const s = createKitchen(1, 'normal');
    quiet(s);
    placeCat(s, FISH.x + FISH.w + 20, LEDGES.farShelf.y);
    const events = run(s, LEFT, 30);
    expect(ofType(events, 'fishReached')).toHaveLength(1);
    expect(s.phase).toBe('cleared');
    expect(kitchen.status(s)).toBe('cleared');
    // Once cleared, nothing moves any more.
    const steps = s.steps;
    expect(stepKitchen(s, LEFT)).toEqual([]);
    expect(s.steps).toBe(steps);
  });

  it('four cans, each picked up once by touching it', () => {
    expect(CANS).toHaveLength(4);
    const s = createKitchen(1, 'normal');
    quiet(s);
    CANS.forEach((can, index) => {
      placeCat(s, can.x - 30, can.y);
      const got = ofType(run(s, RIGHT, 30), 'canCollected');
      expect(got, `can ${index}`).toEqual([expect.objectContaining({ index, x: can.x, y: can.y })]);
      // Walking over it again gives nothing.
      placeCat(s, can.x - 30, can.y);
      expect(ofType(run(s, RIGHT, 30), 'canCollected')).toEqual([]);
    });
    expect(kitchenResult(s)).toEqual(expect.objectContaining({ cans: 4, cansTotal: 4 }));
    // Every can lies on a surface the cat can stand on, inside the kitchen.
    for (const can of CANS) {
      const r = canRect(can);
      expect(r.x).toBeGreaterThan(0);
      expect(r.x + r.w).toBeLessThan(KITCHEN_W);
      expect(
        Object.values(LEDGES).some((l) => l.y === can.y && can.x > l.x && can.x < l.x + l.w),
      ).toBe(true);
    }
  });

  it('mastery: cleared with no hits in at most 30 s', () => {
    const s = createKitchen(1, 'normal');
    s.phase = 'cleared';
    s.steps = MASTERY_STEPS;
    expect(MASTERY_STEPS).toBe(30 * 60);
    expect(kitchenResult(s)).toEqual(
      expect.objectContaining({ cleared: true, mastery: true, score: 0, steps: MASTERY_STEPS }),
    );
    s.steps = MASTERY_STEPS + 1;
    expect(kitchenResult(s).mastery).toBe(false);
    s.steps = 600;
    s.hits = 1;
    expect(kitchenResult(s)).toEqual(expect.objectContaining({ mastery: false, score: 1 }));
    s.hits = 0;
    s.phase = 'play';
    expect(kitchenResult(s).mastery).toBe(false);
  });

  it('difficulty changes the warning times, hazard frequency, broom reach and time limit', () => {
    const mean = (b: KitchenBalance, kind: (typeof HAZARD_KINDS)[number]): number => {
      const { gap } = b.hazards[kind];
      return (gap[0] + gap[1]) / 2;
    };
    const [relaxed, normal, challenge] = DIFFICULTIES.map((d) => KITCHEN_BALANCE[d]);
    if (relaxed === undefined || normal === undefined || challenge === undefined) throw new Error();
    for (const kind of HAZARD_KINDS) {
      expect(relaxed.hazards[kind].warnSteps).toBeGreaterThan(normal.hazards[kind].warnSteps);
      expect(normal.hazards[kind].warnSteps).toBeGreaterThan(challenge.hazards[kind].warnSteps);
      expect(mean(relaxed, kind)).toBeGreaterThan(mean(normal, kind));
      expect(mean(normal, kind)).toBeGreaterThanOrEqual(mean(challenge, kind));
    }
    expect(relaxed.broomReach).toBeLessThan(normal.broomReach);
    expect(normal.broomReach).toBeLessThan(challenge.broomReach);
    expect(relaxed.timeLimitSteps).toBeGreaterThan(normal.timeLimitSteps);
    expect(normal.timeLimitSteps).toBe(45 * 60);
    expect(challenge.timeLimitSteps).toBeLessThan(normal.timeLimitSteps);
    // The broom's zone grows with its reach.
    const width = (d: Difficulty): number => zoneOf(createKitchen(1, d), 'broom').w;
    expect(width('relaxed')).toBeLessThan(width('normal'));
    expect(width('normal')).toBeLessThan(width('challenge'));
  });

  it('hazard schedules come from the seed, never from the cat', () => {
    const timeline = (seed: number, input: GameInput): string =>
      ofType(run(createKitchen(seed, 'normal'), input, 1500), 'hazardStrike')
        .map((e) => `${e.id}@${e.step}`)
        .join(' ');
    expect(timeline(7, NO_INPUT)).toBe(timeline(7, RIGHT));
    expect(timeline(7, NO_INPUT)).not.toBe(timeline(8, NO_INPUT));
  });

  it('a broken balance entry is refused', () => {
    const good = KITCHEN_BALANCE.normal;
    const broken = (patch: Partial<KitchenBalance['hazards']['pot']>): KitchenBalance => ({
      ...good,
      hazards: { ...good.hazards, pot: { ...good.hazards.pot, ...patch } },
    });
    expect(() => {
      checkKitchenTuning(good);
    }).not.toThrow();
    expect(() => {
      checkKitchenTuning(broken({ warnSteps: 0 }));
    }).toThrow(/pot/);
    expect(() => {
      checkKitchenTuning(broken({ gap: [10, 5] }));
    }).toThrow(/pot/);
    expect(() => {
      checkKitchenTuning({ ...good, broomReach: 0 });
    }).toThrow(/broom/);
    expect(() => hazardDef('nope')).toThrow(/nope/);
    expect(() => hazardById(createKitchen(1, 'normal'), 'nope')).toThrow(/nope/);
  });

  it('lists every event type it emits', () => {
    const seen = new Set<string>();
    // A crouch and a paw at the window…
    const s = createKitchen(3, 'challenge');
    for (const e of stepKitchen(s, { ...NO_INPUT, down: true, actionPressed: true })) {
      seen.add(e.type);
    }
    // …then the reasonable bot's climb, hits and all, to the fish.
    const play = kitchenBot.player('reasonable', 3);
    for (let i = 0; i < 20_000 && s.phase !== 'cleared'; i++) {
      for (const e of stepKitchen(s, play(s))) seen.add(e.type);
    }
    expect(s.hits).toBeGreaterThan(0);
    expect([...seen].sort()).toEqual([...KITCHEN_EVENT_TYPES].sort());
  });

  it('progress goes along the low route to the turn, back along the high route, 1 once cleared', () => {
    const s = createKitchen(1, 'normal');
    expect(kitchenProgress(s)).toBe(0);
    expect(kitchen.progress?.(s)).toBe(0);
    placeCat(s, 860, LEDGES.fridge.y);
    const low = kitchenProgress(s);
    placeCat(s, 860, LEDGES.topShelf.y);
    const high = kitchenProgress(s);
    placeCat(s, 400, LEDGES.kettleShelf.y);
    const higher = kitchenProgress(s);
    expect(low).toBeGreaterThan(0.4);
    expect(high).toBeGreaterThan(low);
    expect(higher).toBeGreaterThan(high);
    expect(higher).toBeLessThan(1);
    s.phase = 'cleared';
    expect(kitchenProgress(s)).toBe(1);
  });

  it('a cat standing where it starts touches nothing', () => {
    const s = createKitchen(1, 'normal');
    const rect = bodyRect(s.cat.body);
    for (const def of HAZARDS) expect(overlaps(rect, zoneOf(s, def.id)), def.id).toBe(false);
    for (const can of CANS) expect(overlaps(rect, canRect(can))).toBe(false);
  });
});
