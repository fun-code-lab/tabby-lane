// One test per rule of FR-12 (Kitten Daycare), plus the two named in PLAN P3.S4. Positions and
// numbers come from `world.ts` and `balance/kittens.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { kittensBot } from '../../../../tests/support/bots/kittens';
import { CARRY_MOVE, CAT_GRAVITY, PLATFORM_MOVE } from '../../balance/cat';
import { DIFFICULTIES } from '../../balance/difficulty';
import type { KittensBalance } from '../../balance/kittens';
import {
  HOP_OUT_PX,
  KITTENS_BALANCE,
  LOST_AWAY_STEPS,
  MASTERY_RESCUES,
} from '../../balance/kittens';
import { catFeetX, createCat } from '../../cat/controller';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import type { Kitten, KittensEvent, KittensState } from '.';
import {
  advanceKittens,
  atBasket,
  BASKET,
  BASKET_X,
  BENCH,
  CANS,
  canRect,
  checkKittensTuning,
  choose,
  COURTYARD_W,
  createKittens,
  FLOOR_Y,
  HAZARD_ZONES,
  hazardX,
  kittenRect,
  kittens,
  KITTENS_EVENT_TYPES,
  kittensResult,
  SHELF,
  SOLIDS,
  SPOTS,
  stepKittens,
  threatOnWay,
  tuningOf,
} from '.';

const FOREVER = 1_000_000;
const RIGHT: GameInput = { ...NO_INPUT, right: true };
const LEFT: GameInput = { ...NO_INPUT, left: true };
const ACT: GameInput = { ...NO_INPUT, action: true, actionPressed: true };

type Stamped = KittensEvent & { readonly step: number };

/** Steps `s` with `input` `steps` times; every event, stamped with the state's step. */
function run(s: KittensState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepKittens(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

const ofType = <T extends KittensEvent['type']>(
  events: readonly Stamped[],
  type: T,
): (Extract<KittensEvent, { type: T }> & { step: number })[] =>
  events.filter((e) => e.type === type) as (Extract<KittensEvent, { type: T }> & {
    step: number;
  })[];

function kitten(s: KittensState, id: number): Kitten {
  const k = s.kittens[id];
  if (k === undefined) throw new Error(`no kitten ${String(id)}`);
  return k;
}

/** Every kitten stays in the basket for good. */
function quiet(s: KittensState): void {
  for (const k of s.kittens) {
    k.mode = 'basket';
    k.x = BASKET_X;
    k.timer = FOREVER;
  }
}

/** Kitten `id` sits sniffing at `x` for good. */
function sniffing(s: KittensState, id: number, x: number): Kitten {
  const k = kitten(s, id);
  Object.assign(k, { mode: 'sniff', x, y: FLOOR_Y, targetX: x, target: 'test', timer: FOREVER });
  return k;
}

/** Kitten `id` walks from `x` towards `targetX`. */
function walking(s: KittensState, id: number, x: number, targetX: number): Kitten {
  const k = kitten(s, id);
  const hazards = tuningOf(s).hazards;
  Object.assign(k, {
    mode: 'wander',
    x,
    y: FLOOR_Y,
    targetX,
    target: 'test',
    threat: threatOnWay(hazards, x, targetX),
    facing: targetX > x ? 1 : -1,
  });
  return k;
}

/** Puts the cat standing with its feet at `x` on the floor (or at `y`). */
function placeCat(s: KittensState, x: number, y: number = FLOOR_Y, facing: 1 | -1 = 1): void {
  s.cat = createCat(x, y, SOLIDS, { facing });
}

/** Highest rise of a jump from the take-off speed alone (the continuous apex). */
const apex = (speed: number): number => speed ** 2 / (2 * CAT_GRAVITY);

describe('kittens rules (FR-12)', () => {
  it('three kittens, four on challenge, all start in the basket and come out one by one', () => {
    for (const d of DIFFICULTIES) {
      const s = createKittens(1, d);
      const t = tuningOf(s);
      expect(s.kittens).toHaveLength(d === 'challenge' ? 4 : 3);
      for (const k of s.kittens) {
        expect(k.mode, d).toBe('basket');
        expect(k.timer).toBeGreaterThanOrEqual(t.firstOut[0]);
        expect(k.timer).toBeLessThanOrEqual(t.firstOut[1]);
      }
      const outs = ofType(run(s, NO_INPUT, t.firstOut[1] + 1), 'kittenHopOut');
      expect(outs.map((e) => e.kitten).sort(), d).toEqual(s.kittens.map((k) => k.id));
    }
    expect(kittens.survival).toBe(true);
  });

  it('kittens wander from one point of interest to the next, sniffing at the harmless ones', () => {
    const s = createKittens(4, 'relaxed');
    const t = tuningOf(s);
    const places = new Set([...SPOTS.map((p) => p.x), ...t.hazards.map(hazardX)]);
    // The kittens alone (`advanceKittens` goes on after the losses that would end an attempt).
    const events: KittensEvent[] = [];
    for (let i = 0; i < 4000; i++) advanceKittens(s, events);
    const sniffs = events.filter((e) => e.type === 'kittenSniff');
    expect(sniffs.length).toBeGreaterThan(1);
    for (const e of sniffs) if ('x' in e) expect(SPOTS.map((p) => p.x)).toContain(e.x);
    for (const k of s.kittens) {
      if (k.mode === 'wander' || k.mode === 'sniff') expect(places).toContain(k.targetX);
    }
    // A sniff lasts a rolled time of the level's range, then the kitten moves on.
    const fresh = createKittens(4, 'relaxed');
    quiet(fresh);
    const k = sniffing(fresh, 0, SPOTS[1]?.x ?? 0);
    k.timer = 1;
    run(fresh, NO_INPUT, 1);
    expect(k.mode).toBe('wander');
    expect(k.sniffSteps).toBeGreaterThanOrEqual(t.sniff[0]);
    expect(k.sniffSteps).toBeLessThanOrEqual(t.sniff[1]);
  });

  it('curiosity weighs the hazards: a more curious kitten heads for them more often', () => {
    const hazardShare = (t: KittensBalance): number => {
      const s = createKittens(9, 'normal');
      const k = walking(s, 0, BASKET_X, BASKET_X);
      let hazards = 0;
      const rolls = 400;
      for (let i = 0; i < rolls; i++) {
        k.x = BASKET_X;
        choose(k, 9, t);
        if ((t.hazards as readonly string[]).includes(k.target)) hazards++;
      }
      return hazards / rolls;
    };
    const normal = KITTENS_BALANCE.normal;
    const curious = hazardShare(normal);
    const calm = hazardShare({ ...normal, curiosity: 1 });
    expect(curious).toBeGreaterThan(calm + 0.15);
    expect(hazardShare({ ...normal, curiosity: 0 })).toBe(0);
  });

  it('a kitten whose way leads into a hazard announces it', () => {
    const all = KITTENS_BALANCE.normal.hazards;
    const pot = SPOTS.find((p) => p.id === 'pot')?.x ?? 0;
    // To the flower pot past the puddle, to the gate, to the edge; to the yarn, nothing.
    expect(threatOnWay(all, BASKET_X, pot)).toBe('puddle');
    expect(threatOnWay(all, BASKET_X, hazardX('gate'))).toBe('gate');
    expect(threatOnWay(all, HAZARD_ZONES.puddle.x - 10, hazardX('edge'))).toBe('edge');
    expect(threatOnWay(all, BASKET_X, SPOTS.find((p) => p.id === 'yarn')?.x ?? 0)).toBeNull();
    // Without a puddle on the level, the way to the pot is safe.
    expect(threatOnWay(KITTENS_BALANCE.relaxed.hazards, BASKET_X, pot)).toBeNull();

    const s = createKittens(1, 'normal');
    quiet(s);
    const k = walking(s, 0, BASKET_X - 40, BASKET_X - 40);
    k.mode = 'sniff';
    k.timer = 1;
    // Roll choices until one leads to a hazard: the step it is chosen, `kittenCurious` names it;
    // a safe choice says nothing.
    let curious: Stamped[] = [];
    for (let i = 0; i < 50 && curious.length === 0; i++) {
      k.mode = 'sniff';
      k.x = BASKET_X - 40;
      k.timer = 1;
      curious = ofType(run(s, NO_INPUT, 1), 'kittenCurious');
      expect(curious.length).toBe(k.threat === null ? 0 : 1);
    }
    expect(curious).toEqual([expect.objectContaining({ kitten: 0, hazard: k.threat })]);
    expect(k.threat).not.toBeNull();
  });

  it('picks up one kitten at a time and drops it in the basket', () => {
    const s = createKittens(1, 'normal');
    quiet(s);
    const a = sniffing(s, 0, 150);
    const b = sniffing(s, 1, 166);
    placeCat(s, 132);
    // Action picks up the nearest kitten in reach by the scruff; the cat walks in `carry` mode.
    const picked = run(s, ACT, 1);
    expect(ofType(picked, 'kittenPicked')).toEqual([expect.objectContaining({ kitten: 0 })]);
    expect(s.carrying).toBe(0);
    expect(a.mode).toBe('carried');
    run(s, RIGHT, 1);
    expect(s.cat.mode).toBe('carry');
    run(s, RIGHT, 30);
    expect(s.cat.body.vx).toBe(CARRY_MOVE.walkSpeed);
    // The carried kitten hangs in front of the cat.
    expect(Math.abs(a.x - catFeetX(s.cat))).toBeLessThan(12);
    // With a kitten in its mouth the cat cannot pick up another: action sets this one down.
    expect(overlaps(bodyRect(s.cat.body), kittenRect(b))).toBe(true);
    const down = run(s, ACT, 1);
    expect(ofType(down, 'kittenPicked')).toEqual([]);
    expect(ofType(down, 'kittenPutDown')).toEqual([expect.objectContaining({ kitten: 0 })]);
    expect(s.carrying).toBeNull();
    expect(b.mode).toBe('sniff');
    expect(s.rescues).toBe(0);
    // Pick it up again and carry it to the basket: dropped there, it is rescued.
    placeCat(s, a.x + 16);
    run(s, ACT, 1);
    expect(s.carrying).toBe(0);
    let steps = 0;
    while (!atBasket(s) && steps++ < 200) run(s, RIGHT, 1);
    const rescued = run(s, ACT, 1);
    expect(ofType(rescued, 'kittenRescued')).toEqual([
      expect.objectContaining({ kitten: 0, rescues: 1 }),
    ]);
    expect(a.mode).toBe('basket');
    expect(a.x).toBe(BASKET_X);
    expect(s.rescues).toBe(1);
    expect(s.carrying).toBeNull();
    run(s, NO_INPUT, 1);
    expect(s.cat.mode).toBe('platform');
    // Kittens in the basket cannot be picked up.
    placeCat(s, BASKET_X);
    expect(ofType(run(s, ACT, 1), 'kittenPicked')).toEqual([]);
  });

  it('a kitten set down away from the basket carries on to where it was going', () => {
    const s = createKittens(1, 'normal');
    quiet(s);
    const k = walking(s, 0, 300, hazardX('gate'));
    const choices = k.choices;
    placeCat(s, 290, FLOOR_Y, -1);
    run(s, ACT, 1);
    expect(s.carrying).toBe(0);
    run(s, LEFT, 20);
    const down = run(s, ACT, 1);
    expect(k.mode).toBe('wander');
    expect(k.targetX).toBe(hazardX('gate'));
    expect(k.choices).toBe(choices);
    // It was carried away from the gate, so it is still heading there, and says so.
    expect(k.x).toBeLessThan(290);
    expect(ofType(down, 'kittenCurious')).toEqual([
      expect.objectContaining({ kitten: 0, hazard: 'gate' }),
    ]);
  });

  it('a kitten reaching a hazard is lost; the allowance per difficulty decides failure', () => {
    expect(DIFFICULTIES.map((d) => KITTENS_BALANCE[d].lostAllowed)).toEqual([2, 1, 0]);
    for (const d of DIFFICULTIES) {
      const s = createKittens(1, d);
      const { lostAllowed } = tuningOf(s);
      quiet(s);
      for (let n = 0; n <= lostAllowed; n++) {
        expect(kittens.status(s), `${d} before loss ${String(n + 1)}`).toBe('running');
        // Kitten n walks off the courtyard edge.
        walking(s, n, HAZARD_ZONES.edge.x + HAZARD_ZONES.edge.w + 4, hazardX('edge'));
        const events = run(s, NO_INPUT, 60);
        const lost = ofType(events, 'kittenLost');
        expect(lost, d).toEqual([expect.objectContaining({ kitten: n, hazard: 'edge' })]);
        expect(ofType(events, 'setback'), d).toHaveLength(1);
        expect(kitten(s, n).mode).toBe('lost');
        expect(s.lost).toBe(n + 1);
      }
      // One more than allowed: the attempt is failed.
      expect(s.phase, d).toBe('failed');
      expect(kittens.status(s), d).toBe('failed');
      expect(kittensResult(s).cleared).toBe(false);
      expect(stepKittens(s, NO_INPUT)).toEqual([]);
    }
  });

  it('every hazard of the level takes a kitten; the puddle is only on normal and challenge', () => {
    for (const d of DIFFICULTIES) {
      for (const id of ['edge', 'puddle', 'gate'] as const) {
        const s = createKittens(1, d);
        quiet(s);
        const zone = HAZARD_ZONES[id];
        const from = id === 'gate' ? zone.x - 4 : zone.x + zone.w + 4;
        walking(s, 0, from, hazardX(id));
        const lost = ofType(run(s, NO_INPUT, 60), 'kittenLost');
        const present = tuningOf(s).hazards.includes(id);
        expect(lost.length, `${d} ${id}`).toBe(present ? 1 : 0);
      }
    }
    expect(KITTENS_BALANCE.relaxed.hazards).not.toContain('puddle');
    expect(KITTENS_BALANCE.normal.hazards).toContain('puddle');
  });

  it('a lost kitten runs off to a neighbour and is brought back to the basket; the loss stays', () => {
    const s = createKittens(1, 'relaxed');
    quiet(s);
    const k = walking(s, 0, HAZARD_ZONES.gate.x - 2, hazardX('gate'));
    let lost = ofType(run(s, NO_INPUT, 1), 'kittenLost');
    while (lost.length === 0 && s.steps < 20) lost = ofType(run(s, NO_INPUT, 1), 'kittenLost');
    expect(lost).toHaveLength(1);
    expect(k.lostTo).toBe('gate');
    const away = run(s, NO_INPUT, LOST_AWAY_STEPS - 1);
    expect(ofType(away, 'kittenReturned')).toEqual([]);
    const back = run(s, NO_INPUT, 20);
    expect(ofType(back, 'kittenReturned')).toEqual([expect.objectContaining({ kitten: 0 })]);
    expect(k.mode).toBe('basket');
    expect(k.lostTo).toBeNull();
    expect(s.lost).toBe(1);
  });

  it('a carried kitten is safe, and one picked up on the edge of a hazard is saved', () => {
    const s = createKittens(1, 'normal');
    quiet(s);
    const k = walking(s, 0, HAZARD_ZONES.gate.x - 1 - tuningOf(s).kittenSpeed / 2, hazardX('gate'));
    placeCat(s, k.x - 12);
    // Next step the kitten would step into the gate; the cat acts first.
    expect(ofType(run(s, ACT, 1), 'kittenPicked')).toHaveLength(1);
    // Carried right into the gate and the puddle, nothing happens.
    run(s, RIGHT, 60);
    placeCat(s, HAZARD_ZONES.puddle.x + 8);
    s.cat.baseMode = 'carry';
    expect(ofType(run(s, LEFT, 30), 'kittenLost')).toEqual([]);
    expect(s.lost).toBe(0);
    // Set down inside a hazard, though, it is lost.
    placeCat(s, hazardX('puddle') - 8);
    s.cat.baseMode = 'carry';
    expect(ofType(run(s, ACT, 1), 'kittenLost')).toHaveLength(1);
  });

  it('kittens leap out of the basket again after a while, out of reach of a cat by it', () => {
    const s = createKittens(1, 'normal');
    const t = tuningOf(s);
    quiet(s);
    const k = sniffing(s, 0, 150);
    placeCat(s, 140);
    run(s, ACT, 1);
    let steps = 0;
    while (!atBasket(s) && steps++ < 200) run(s, RIGHT, 1);
    run(s, ACT, 1);
    expect(k.mode).toBe('basket');
    expect(k.timer).toBeGreaterThanOrEqual(t.basket[0] - 1);
    expect(k.timer).toBeLessThanOrEqual(t.basket[1]);
    placeCat(s, BASKET_X);
    const events = run(s, NO_INPUT, k.timer + 1);
    const out = ofType(events, 'kittenHopOut');
    expect(out).toHaveLength(1);
    const dx = Math.abs((out[0]?.x ?? 0) - BASKET_X);
    expect(dx).toBeGreaterThanOrEqual(HOP_OUT_PX[0]);
    expect(dx).toBeLessThanOrEqual(HOP_OUT_PX[1]);
    expect(k.mode === 'wander' || k.mode === 'lost').toBe(true);
    // Landed out of the reach of a cat standing at the basket.
    s.kittens.forEach((other) => {
      if (other.id !== 0) other.mode = 'basket';
    });
    expect(ofType(run(s, ACT, 1), 'kittenPicked')).toEqual([]);
  });

  it('clear: survive the time; mastery: no kitten lost and at least 8 rescues', () => {
    expect(MASTERY_RESCUES).toBe(8);
    const s = createKittens(1, 'normal');
    expect(kittens.status(s)).toBe('running');
    s.rescues = MASTERY_RESCUES;
    expect(kittensResult(s)).toEqual(
      expect.objectContaining({ cleared: true, mastery: true, score: MASTERY_RESCUES }),
    );
    s.rescues = MASTERY_RESCUES - 1;
    expect(kittensResult(s).mastery).toBe(false);
    s.rescues = MASTERY_RESCUES + 3;
    s.lost = 1;
    expect(kittensResult(s)).toEqual(expect.objectContaining({ mastery: false, score: 11 }));
    s.lost = 0;
    s.phase = 'failed';
    expect(kittensResult(s).mastery).toBe(false);
  });

  it('three cans, each picked up once by touching it; the shelf one is out of reach while carrying', () => {
    expect(CANS).toHaveLength(3);
    const s = createKittens(1, 'normal');
    CANS.forEach((can, index) => {
      quiet(s);
      const fromLeft = can.x > BASKET_X;
      const start = fromLeft ? Math.max(can.x - 30, SHELF.x + 2) : can.x + 30;
      const go = fromLeft ? RIGHT : LEFT;
      placeCat(s, start, can.y);
      const got = ofType(run(s, go, 30), 'canCollected');
      expect(got, `can ${String(index)}`).toEqual([
        expect.objectContaining({ index, x: can.x, y: can.y }),
      ]);
      placeCat(s, start, can.y);
      expect(ofType(run(s, go, 30), 'canCollected')).toEqual([]);
    });
    expect(kittensResult(s)).toEqual(expect.objectContaining({ cans: 3, cansTotal: 3 }));
    for (const can of CANS) {
      const r = canRect(can);
      expect(r.x).toBeGreaterThan(0);
      expect(r.x + r.w).toBeLessThan(COURTYARD_W);
    }
    // The bench is in reach while carrying; the shelf above it only without a kitten.
    const platformJump = PLATFORM_MOVE.jump?.speed ?? 0;
    const carryJump = CARRY_MOVE.jump?.speed ?? 0;
    expect(apex(carryJump)).toBeGreaterThan(FLOOR_Y - BENCH.y);
    expect(apex(carryJump)).toBeLessThan(BENCH.y - SHELF.y);
    expect(apex(platformJump)).toBeGreaterThan(BENCH.y - SHELF.y);
    expect(apex(platformJump)).toBeLessThan(FLOOR_Y - SHELF.y);
  });

  it('difficulty changes kitten speed and curiosity, time in the basket and the hazards', () => {
    const [relaxed, normal, challenge] = DIFFICULTIES.map((d) => KITTENS_BALANCE[d]);
    if (relaxed === undefined || normal === undefined || challenge === undefined) throw new Error();
    const mean = ([a, b]: readonly [number, number]): number => (a + b) / 2;
    expect(relaxed.kittenSpeed).toBeLessThan(normal.kittenSpeed);
    expect(relaxed.kittenSpeed).toBeLessThan(challenge.kittenSpeed);
    expect(relaxed.curiosity).toBeLessThan(normal.curiosity);
    expect(normal.curiosity).toBeLessThanOrEqual(challenge.curiosity);
    expect(mean(relaxed.basket)).toBeGreaterThan(mean(normal.basket));
    expect(mean(relaxed.basket)).toBeGreaterThan(mean(challenge.basket));
    expect(relaxed.hazards.length).toBeLessThan(normal.hazards.length);
    expect(normal.hazards.length).toBeLessThanOrEqual(challenge.hazards.length);
    expect([relaxed.kittens, normal.kittens, challenge.kittens]).toEqual([3, 3, 4]);
    expect(normal.timeLimitSteps).toBe(45 * 60);
  });

  it('where the kittens go comes from the seed, never from the cat', () => {
    const timeline = (seed: number, input: GameInput): string =>
      run(createKittens(seed, 'normal'), input, 1500)
        .filter((e) => e.type.startsWith('kitten'))
        .map((e) => `${e.type}@${String(e.step)}`)
        .join(' ');
    expect(timeline(7, NO_INPUT)).toBe(timeline(7, RIGHT));
    expect(timeline(7, NO_INPUT)).toBe(timeline(7, { ...LEFT, up: true, jumpPressed: true }));
    expect(timeline(7, NO_INPUT)).not.toBe(timeline(8, NO_INPUT));
  });

  it('a broken balance entry is refused', () => {
    const good = KITTENS_BALANCE.normal;
    expect(() => {
      checkKittensTuning(good);
    }).not.toThrow();
    const broken: [Partial<KittensBalance>, RegExp][] = [
      [{ kittens: 0 }, /kittens/],
      [{ kittens: 5 }, /kittens/],
      [{ lostAllowed: -1 }, /lostAllowed/],
      [{ kittenSpeed: 0 }, /kittenSpeed/],
      [{ curiosity: -1 }, /curiosity/],
      [{ sniff: [10, 5] }, /sniff/],
      [{ basket: [0, 5] }, /basket/],
      [{ firstOut: [1.5, 5] }, /firstOut/],
      [{ hazards: [] }, /hazards/],
      [{ hazards: ['edge', 'edge'] }, /hazards/],
    ];
    for (const [patch, message] of broken) {
      expect(() => {
        checkKittensTuning({ ...good, ...patch });
      }).toThrow(message);
    }
  });

  it('lists every event type it emits', () => {
    const seen = new Set<string>();
    const add = (events: readonly KittensEvent[]): void => {
      for (const e of events) seen.add(e.type);
    };
    // A crouch, a jump and a paw at the start.
    const s = createKittens(3, 'normal');
    add(stepKittens(s, { ...NO_INPUT, down: true, actionPressed: true }));
    add(run(s, { ...NO_INPUT, up: true, jumpPressed: true }, 40));
    // A kitten picked up and set down away from the basket; a can.
    const t = createKittens(3, 'normal');
    quiet(t);
    sniffing(t, 0, 150);
    placeCat(t, 140);
    add(run(t, ACT, 1));
    add(run(t, LEFT, 1));
    add(run(t, ACT, 1));
    placeCat(t, (CANS[0]?.x ?? 0) + 20);
    add(run(t, LEFT, 30));
    // A loss and the return from the neighbour's.
    const u = createKittens(3, 'relaxed');
    quiet(u);
    walking(u, 0, HAZARD_ZONES.gate.x - 2, hazardX('gate'));
    add(run(u, NO_INPUT, LOST_AWAY_STEPS + 20));
    // Then the reasonable bot herding for a while: curiosity, sniffs, leaps out, rescues.
    const play = kittensBot.player('reasonable', 3);
    for (let i = 0; i < 2000 && s.phase !== 'failed'; i++) add(stepKittens(s, play(s)));
    expect(s.rescues).toBeGreaterThan(0);
    expect([...seen].sort()).toEqual([...KITTENS_EVENT_TYPES].sort());
  });

  it('the cat starts on the floor, off the basket and off every can', () => {
    for (const d of DIFFICULTIES) {
      const s = createKittens(1, d);
      const rect = bodyRect(s.cat.body);
      for (const can of CANS) expect(overlaps(rect, canRect(can))).toBe(false);
      expect(overlaps(rect, BASKET)).toBe(false);
      expect(s.cat.body.grounded).toBe(true);
    }
  });
});
