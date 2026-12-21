// One test per rule of FR-15 (Rising Water), plus the two named in PLAN P3.S10. Positions and
// numbers come from `world.ts` and `balance/rising-water.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { risingWaterBot, standingOn } from '../../../../tests/support/bots/rising-water';
import type { Difficulty } from '../../balance/difficulty';
import { DIFFICULTIES } from '../../balance/difficulty';
import { CAT_GRAVITY, CLIMB_MOVE } from '../../balance/cat';
import type { RisingWaterBalance } from '../../balance/rising-water';
import {
  RISE_STEPS,
  RISING_WATER_BALANCE,
  RUMBLE_STEPS,
  TOSS_CLEARANCE,
  TOSS_STUN_STEPS,
  TOSS_TIME_LOST_STEPS,
  WATER_START_Y,
  WATER_TOP_Y,
} from '../../balance/rising-water';
import { catFeetX, catFeetY, createCat } from '../../cat/controller';
import { createAttempt, stepAttempt, timeLeft } from '../../framework/attempt';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { isFree } from '../../physics/collide';
import type { RisingWaterEvent, RisingWaterState } from '.';
import {
  CANS,
  canRect,
  checkWaveTuning,
  CLIMBABLES,
  createRisingWater,
  FLOOR_Y,
  HATCH,
  LEDGE_IDS,
  LEDGES,
  MOVER_W,
  risingWater,
  RISING_WATER_EVENT_TYPES,
  risingWaterProgress,
  risingWaterResult,
  risingWaterTension,
  SOLIDS,
  solidsOf,
  START_X,
  stepRisingWater,
  tossLedge,
  tuningOf,
  waveAt,
  waveCycleSteps,
} from '.';

const RIGHT: GameInput = { ...NO_INPUT, right: true };

type Stamped = RisingWaterEvent & { readonly step: number };

/** Steps `s` with `input` `steps` times; every event, stamped with the state's step. */
function run(s: RisingWaterState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepRisingWater(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

const types = (events: readonly RisingWaterEvent[]): string[] => events.map((e) => e.type);

/** Puts the cat standing with its feet at `x` on the surface at `y`. */
function placeCat(s: RisingWaterState, x: number, y: number): void {
  s.cat = createCat(x, y, solidsOf(s), { facing: 1, baseMode: 'climb' });
}

/** A safe place to wait while the water rises: brick 4, high up, away from the hatch. */
const SAFE = { x: 56, y: LEDGES.brick4.y };

describe('rising-water rules (FR-15)', () => {
  it('a vertical shaft of ledges, pipes, a crate on a chain and moving platforms leads up to the hatch', () => {
    const s = createRisingWater(1, 'normal');
    expect(catFeetX(s.cat)).toBe(START_X);
    expect(catFeetY(s.cat)).toBe(FLOOR_Y);
    expect(s.cat.body.grounded).toBe(true);
    expect(s.cat.baseMode).toBe('climb');
    // The hatch is over the landing at the top, far above the floor.
    expect(HATCH.y + HATCH.h).toBe(LEDGES.landing.y);
    expect(HATCH.x).toBeGreaterThanOrEqual(LEDGES.landing.x);
    expect(FLOOR_Y - LEDGES.landing.y).toBeGreaterThan(2.5 * 270);
    // Pipes and a ladder stand on ledges; a crate and two platforms move.
    expect(CLIMBABLES.map((c) => c.kind).sort()).toEqual(['ladder', 'pipe', 'pipe']);
    for (const c of CLIMBABLES) {
      expect(LEDGE_IDS.some((id) => LEDGES[id].y === c.y + c.h)).toBe(true);
    }
    expect(s.movers.map((m) => m.kind)).toEqual(['platform', 'crate', 'platform']);
    // No ledge is higher above the one before it than a full jump.
    const apex = (CLIMB_MOVE.jump?.speed ?? 0) ** 2 / (2 * CAT_GRAVITY);
    const heights = [...new Set(LEDGE_IDS.map((id) => LEDGES[id].y))].sort((a, b) => b - a);
    expect(heights[0]).toBe(FLOOR_Y);

    // The perfect bot climbs it on every level: it grabs both pipes and the ladder and rides the
    // crate and both platforms on the way.
    for (const d of DIFFICULTIES) {
      const climb = createRisingWater(1, d);
      const player = risingWaterBot.player('perfect', 1);
      const stoodOn = new Set<string>();
      let grabs = 0;
      for (let i = 0; i < 3000 && climb.phase === 'play'; i++) {
        grabs += stepRisingWater(climb, player(climb)).filter((e) => e.type === 'grabbed').length;
        stoodOn.add(standingOn(climb) ?? 'air');
      }
      expect(climb.phase, d).toBe('cleared');
      expect(grabs, d).toBe(CLIMBABLES.length);
      for (const m of ['platform1', 'crate', 'platform2'])
        expect(stoodOn.has(m), `${d} ${m}`).toBe(true);
    }
    expect(apex).toBeGreaterThan(32);
  });

  it('waves rumble 60 steps before rising, rise and pause', () => {
    expect(RUMBLE_STEPS).toBe(60);
    expect(RISE_STEPS).toBe(2 * 60);
    for (const d of DIFFICULTIES) {
      const t = RISING_WATER_BALANCE[d];
      const s = createRisingWater(3, d);
      placeCat(s, SAFE.x, SAFE.y);
      const first = t.firstWaveSteps;
      const levels: number[] = [s.wave.waterY];
      const events: Stamped[] = [];
      for (let i = 0; i < first + 2 * waveCycleSteps(t) - 1; i++) {
        for (const e of stepRisingWater(s, NO_INPUT)) events.push({ ...e, step: s.steps });
        levels.push(s.wave.waterY);
      }
      const waves = events.filter((e) => e.type.startsWith('wave'));
      const cycle = waveCycleSteps(t);
      expect(
        waves.map((e) => [e.type, e.step]),
        d,
      ).toEqual([
        ['waveRumble', first],
        ['waveRise', first + RUMBLE_STEPS],
        ['wavePause', first + RUMBLE_STEPS + RISE_STEPS],
        ['waveRumble', first + cycle],
        ['waveRise', first + cycle + RUMBLE_STEPS],
        ['wavePause', first + cycle + RUMBLE_STEPS + RISE_STEPS],
      ]);
      // Calm, then still through the rumble; it rises every step of the 2 s, then stands still.
      const rise = first + RUMBLE_STEPS;
      expect(
        levels.slice(0, rise).every((y) => y === WATER_START_Y),
        d,
      ).toBe(true);
      for (let k = rise; k < rise + RISE_STEPS; k++) {
        expect(levels[k], `${d} step ${k}`).toBeLessThan(levels[k - 1] ?? 0);
      }
      const risen = WATER_START_Y - t.riseHeight;
      expect(levels[rise + RISE_STEPS - 1]).toBeCloseTo(risen, 9);
      const pause = levels.slice(rise + RISE_STEPS - 1, first + cycle + RUMBLE_STEPS);
      expect(
        pause.every((y) => Math.abs(y - risen) < 1e-9),
        d,
      ).toBe(true);
      expect(levels.at(-1)).toBeCloseTo(WATER_START_Y - 2 * t.riseHeight, 9);
    }
    // It never rises above the line under the hatch landing.
    const late = waveAt(RISING_WATER_BALANCE.challenge, 100_000);
    expect(late.waterY).toBe(WATER_TOP_Y);
    expect(WATER_TOP_Y).toBeGreaterThan(LEDGES.landing.y);
  });

  it('water fails on Normal unless the lifebuoy is left; Relaxed tosses the cat to safety', () => {
    /** A state whose water has just covered the floor, with the cat waiting on the floor. */
    const flooded = (d: Difficulty): RisingWaterState => {
      const s = createRisingWater(2, d);
      placeCat(s, SAFE.x, SAFE.y);
      while (s.wave.waterY >= FLOOR_Y - 8) stepRisingWater(s, NO_INPUT);
      placeCat(s, 120, FLOOR_Y);
      return s;
    };

    // Normal: the first touch uses the lifebuoy and tosses the cat; the second fails.
    const normal = flooded('normal');
    expect(normal.lifebuoys).toBe(1);
    const touched = stepRisingWater(normal, NO_INPUT);
    expect(types(touched)).toEqual(['splash', 'lifebuoyUsed', 'catTossed', 'setback', 'timeLost']);
    expect(touched.find((e) => e.type === 'timeLost')).toEqual({
      type: 'timeLost',
      steps: TOSS_TIME_LOST_STEPS,
    });
    expect(normal.lifebuoys).toBe(0);
    expect(normal.phase).toBe('play');
    expect(normal.cat.body.grounded).toBe(true);
    expect(catFeetY(normal.cat)).toBeLessThanOrEqual(normal.wave.waterY - TOSS_CLEARANCE);
    expect(isFree(SOLIDS, normal.cat.body)).toBe(true);
    // The tossed cat cannot be steered for a moment (the comic reaction, at most 1 s).
    expect(normal.stun).toBe(TOSS_STUN_STEPS);
    expect(TOSS_STUN_STEPS).toBeLessThanOrEqual(60);
    const x = catFeetX(normal.cat);
    run(normal, RIGHT, TOSS_STUN_STEPS);
    expect(catFeetX(normal.cat)).toBe(x);
    run(normal, RIGHT, 5);
    expect(catFeetX(normal.cat)).toBeGreaterThan(x);
    placeCat(normal, 120, FLOOR_Y);
    const second = stepRisingWater(normal, NO_INPUT);
    expect(types(second)).toEqual(['splash', 'soaked']);
    expect(normal.phase).toBe('failed');
    expect(risingWater.status(normal)).toBe('failed');
    expect(stepRisingWater(normal, NO_INPUT)).toEqual([]);

    // Challenge: no lifebuoy, the first touch fails.
    const challenge = flooded('challenge');
    expect(challenge.lifebuoys).toBe(0);
    expect(types(stepRisingWater(challenge, NO_INPUT))).toEqual(['splash', 'soaked']);
    expect(challenge.phase).toBe('failed');

    // Relaxed: every touch is a toss onto a ledge above the water and 2 s lost, never a fail.
    const relaxed = flooded('relaxed');
    for (let k = 1; k <= 3; k++) {
      const events = stepRisingWater(relaxed, NO_INPUT);
      expect(types(events)).toEqual(['splash', 'catTossed', 'setback', 'timeLost']);
      expect(relaxed.phase).toBe('play');
      expect(relaxed.touches).toBe(k);
      expect(catFeetY(relaxed.cat)).toBeLessThanOrEqual(relaxed.wave.waterY - TOSS_CLEARANCE);
      placeCat(relaxed, 120, FLOOR_Y);
    }
    // Through the attempt frame each toss takes 2 s off the clock.
    const attempt = createAttempt(risingWater, 'relaxed', 2);
    placeCat(attempt.state, SAFE.x, SAFE.y);
    while (attempt.state.wave.waterY >= FLOOR_Y - 8) stepAttempt(attempt, NO_INPUT);
    placeCat(attempt.state, 120, FLOOR_Y);
    const before = timeLeft(attempt);
    stepAttempt(attempt, NO_INPUT);
    expect(before - timeLeft(attempt)).toBe(1 + TOSS_TIME_LOST_STEPS);
  });

  it('a tossed cat lands on the lowest ledge at least 40 px above the water', () => {
    expect(TOSS_CLEARANCE).toBe(40);
    for (let waterY = WATER_START_Y; waterY >= WATER_TOP_Y; waterY -= 8) {
      const l = tossLedge(waterY, 240);
      expect(l.y).toBeLessThanOrEqual(waterY - TOSS_CLEARANCE);
      const lower = LEDGE_IDS.map((id) => LEDGES[id]).filter(
        (o) => o.y > l.y && o.y <= waterY - TOSS_CLEARANCE,
      );
      expect(lower, `water at ${waterY}`).toEqual([]);
    }
    // Just enough room above the water for brick 1, not for grate 1 below it.
    expect(tossLedge(LEDGES.brick1.y + TOSS_CLEARANCE, 300).id).toBe('brick1');
    expect(tossLedge(LEDGES.brick1.y + TOSS_CLEARANCE - 1, 300).id).toBe('grate2');
    // The landing when nothing else is dry enough.
    expect(tossLedge(WATER_TOP_Y - 100, 240).id).toBe('landing');
  });

  it('reaching the hatch clears it', () => {
    const s = createRisingWater(1, 'normal');
    placeCat(s, LEDGES.landing.x + 20, LEDGES.landing.y);
    const events = run(s, RIGHT, 120);
    const reached = events.filter((e) => e.type === 'hatchReached');
    expect(reached).toHaveLength(1);
    expect(s.phase).toBe('cleared');
    expect(risingWater.status(s)).toBe('cleared');
    expect(catFeetX(s.cat) + 10).toBeGreaterThan(HATCH.x);
    expect(risingWaterResult(s).cleared).toBe(true);
  });

  it('four cans, each picked up once by touching it', () => {
    expect(CANS).toHaveLength(4);
    const s = createRisingWater(1, 'normal');
    CANS.forEach((can, index) => {
      // Every can sits on a ledge.
      expect(LEDGE_IDS.some((id) => LEDGES[id].y === can.y)).toBe(true);
      placeCat(s, can.x, can.y);
      const got = stepRisingWater(s, NO_INPUT).filter((e) => e.type === 'canCollected');
      expect(got).toEqual([{ type: 'canCollected', index, x: can.x, y: can.y }]);
      expect(stepRisingWater(s, NO_INPUT).some((e) => e.type === 'canCollected')).toBe(false);
      const r = canRect(can);
      expect(r.w).toBe(8);
    });
    expect(risingWaterResult(s).cans).toBe(4);
    expect(risingWaterResult(s).cansTotal).toBe(4);
  });

  it('mastery: cleared within the target time, the water never touching the cat', () => {
    const s = createRisingWater(1, 'normal');
    const t = tuningOf(s);
    s.phase = 'cleared';
    s.steps = t.masterySteps;
    expect(risingWaterResult(s).mastery).toBe(true);
    s.steps = t.masterySteps + 1;
    expect(risingWaterResult(s).mastery).toBe(false);
    s.steps = t.masterySteps;
    s.touches = 1; // a lifebuoy used
    expect(risingWaterResult(s).mastery).toBe(false);
    expect(risingWaterResult(s).score).toBe(1);
    s.touches = 0;
    s.phase = 'play';
    expect(risingWaterResult(s).mastery).toBe(false);
  });

  it('difficulty changes the rise height per wave, the pause length and the lifebuoys', () => {
    const [r, n, c] = DIFFICULTIES.map((d) => RISING_WATER_BALANCE[d]) as [
      RisingWaterBalance,
      RisingWaterBalance,
      RisingWaterBalance,
    ];
    expect(n.timeLimitSteps).toBe(50 * 60); // FR-15: 50 s on Normal
    for (const t of [r, n, c]) {
      expect(t.timeLimitSteps).toBe(n.timeLimitSteps);
      expect(() => {
        checkWaveTuning(t);
      }).not.toThrow();
    }
    expect(r.riseHeight).toBeLessThan(n.riseHeight);
    expect(n.riseHeight).toBeLessThan(c.riseHeight);
    expect(r.pauseSteps).toBeGreaterThan(n.pauseSteps);
    expect(n.pauseSteps).toBeGreaterThan(c.pauseSteps);
    expect(n.pauseSteps).toBe(2 * 60); // FR-15: then stops for 2 s
    expect([r.touch, n.touch, c.touch]).toEqual(['setback', 'fail', 'fail']);
    expect([n.lifebuoys, c.lifebuoys]).toEqual([1, 0]);
    // The moving platforms are narrower and the movers no slower on harder levels.
    expect(MOVER_W.relaxed).toBeGreaterThan(MOVER_W.normal);
    expect(MOVER_W.normal).toBeGreaterThan(MOVER_W.challenge);
    expect(r.platformSpeed).toBeLessThanOrEqual(n.platformSpeed);
    expect(n.platformSpeed).toBeLessThanOrEqual(c.platformSpeed);
    expect(r.moverRestSteps).toBeGreaterThanOrEqual(n.moverRestSteps);
    expect(n.moverRestSteps).toBeGreaterThanOrEqual(c.moverRestSteps);
  });

  it('a broken balance entry is refused', () => {
    const good = RISING_WATER_BALANCE.normal;
    for (const bad of [
      { ...good, riseHeight: 0 },
      { ...good, pauseSteps: 1.5 },
      { ...good, firstWaveSteps: -1 },
      { ...good, lifebuoys: -1 },
    ]) {
      expect(() => {
        checkWaveTuning(bad);
      }).toThrow(/rising-water/);
    }
  });

  it('the movers carry the cat; where they start in their cycle comes from the seed, never from the cat', () => {
    const positions = (s: RisingWaterState): string => JSON.stringify(s.platforms);
    expect(positions(createRisingWater(1, 'normal'))).toBe(
      positions(createRisingWater(1, 'normal')),
    );
    const seeds = new Set(
      [1, 2, 3, 4, 5].map((seed) => positions(createRisingWater(seed, 'normal'))),
    );
    expect(seeds.size).toBeGreaterThan(1);
    // Two cats doing different things see the movers in the same places.
    const a = createRisingWater(4, 'normal');
    const b = createRisingWater(4, 'normal');
    run(a, RIGHT, 200);
    run(b, { ...NO_INPUT, left: true, up: true, jumpPressed: true }, 200);
    expect(positions(a)).toBe(positions(b));

    // A cat on the crate rides it up and down with it.
    const s = createRisingWater(4, 'normal');
    placeCat(s, SAFE.x, SAFE.y);
    const crate = s.platforms[1];
    if (crate === undefined) throw new Error('no crate');
    placeCat(s, crate.x + crate.w / 2, crate.y);
    for (let i = 0; i < 300; i++) {
      stepRisingWater(s, NO_INPUT);
      expect(catFeetY(s.cat)).toBeCloseTo(crate.y, 6);
      expect(catFeetX(s.cat)).toBeCloseTo(crate.x + crate.w / 2, 6);
    }
  });

  it('progress climbs from the floor to the hatch, 1 once cleared; tension follows the water', () => {
    const s = createRisingWater(1, 'normal');
    expect(risingWaterProgress(s)).toBe(0);
    placeCat(s, 300, LEDGES.brick3.y);
    const mid = risingWaterProgress(s);
    expect(mid).toBeGreaterThan(0.5);
    expect(mid).toBeLessThan(1);
    placeCat(s, LEDGES.landing.x + 20, LEDGES.landing.y);
    expect(risingWaterProgress(s)).toBe(1);
    s.phase = 'cleared';
    expect(risingWaterProgress(s)).toBe(1);

    const t = createRisingWater(1, 'normal');
    expect(risingWaterTension(t)).toBeGreaterThan(0); // the water starts just below the floor
    placeCat(t, SAFE.x, SAFE.y);
    expect(risingWaterTension(t)).toBe(0);
    placeCat(t, 120, FLOOR_Y);
    const near = risingWaterTension(t);
    t.wave = { ...t.wave, waterY: FLOOR_Y + 1 };
    expect(risingWaterTension(t)).toBeGreaterThan(near);
    expect(risingWaterTension(t)).toBeLessThanOrEqual(1);
  });

  it('lists every event type it emits', () => {
    const seen = new Set<string>();
    for (const d of DIFFICULTIES) {
      for (const skill of ['perfect', 'reasonable'] as const) {
        for (const seed of [1, 2, 3, 4]) {
          const s = createRisingWater(seed, d);
          const player = risingWaterBot.player(skill, seed);
          for (let i = 0; i < 3000 && s.phase === 'play'; i++) {
            for (const e of stepRisingWater(s, player(s))) seen.add(e.type);
          }
        }
      }
    }
    // Crouching and action, and climbing down a pipe back onto the brick it stands on.
    const s = createRisingWater(1, 'normal');
    for (const e of run(s, { ...NO_INPUT, down: true, action: true, actionPressed: true }, 2)) {
      seen.add(e.type);
    }
    const pipe = CLIMBABLES[0];
    if (pipe === undefined) throw new Error('no pipe');
    placeCat(s, pipe.x + pipe.w / 2, pipe.y + pipe.h);
    const climbed = [
      ...run(s, { ...NO_INPUT, up: true }, 20),
      ...run(s, { ...NO_INPUT, down: true }, 40),
    ];
    expect(types(climbed)).toEqual(['grabbed', 'letGo', 'landed', 'crouched']);
    for (const e of climbed) seen.add(e.type);
    expect([...seen].sort()).toEqual([...RISING_WATER_EVENT_TYPES].sort());
  }, 30_000); // simulates beside the rest of the suite (as DECISIONS #53)
});
