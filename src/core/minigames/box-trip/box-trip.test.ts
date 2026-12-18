// One test per rule of FR-10 (The Travelling Box), plus the two named in PLAN P2.S7. Positions
// and rates come from `world.ts` and `balance/box-trip.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import {
  BOX_TRIP_BALANCE,
  EYE_HEIGHT,
  MASTERY_STEPS,
  TURN_TELEGRAPH_STEPS,
} from '../../balance/box-trip';
import type { Difficulty } from '../../balance/difficulty';
import { DIFFICULTIES } from '../../balance/difficulty';
import { BOX_SEEN_RANGE } from '../../balance/stealth';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import type { Facing } from '../../stealth/cone';
import type { BoxTripEvent, BoxTripState, WatcherId } from '.';
import {
  BASKET_DROP_X,
  BASKET_HOME_X,
  BOX_DROP_X,
  BOX_HOME_X,
  boxTrip,
  boxTripResult,
  CANS,
  catCentreX,
  CHECKPOINTS,
  coneOf,
  CONCIERGE_POSTS,
  createBoxTrip,
  DESK,
  DOOR_X,
  FIXED_SPOTS,
  FLOOR_Y,
  LIFT_ENTRY_X,
  LIFT_X,
  LOBBY_W,
  spotById,
  START_X,
  stepBoxTrip,
  tuningOf,
  watcherById,
} from '.';

const FOREVER = 1_000_000;
const HIDE: GameInput = { ...NO_INPUT, down: true };
const RIGHT: GameInput = { ...NO_INPUT, right: true };
const SNEAK_RIGHT: GameInput = { ...NO_INPUT, right: true, down: true };
const JUMP: GameInput = { ...NO_INPUT, up: true, jumpPressed: true };

type Stamped = BoxTripEvent & { readonly step: number };

/** Steps `s` with `input` `steps` times; every event, stamped with the state's step. */
function run(s: BoxTripState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepBoxTrip(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

const ofType = <T extends BoxTripEvent['type']>(
  events: readonly Stamped[],
  type: T,
): (Extract<BoxTripEvent, { type: T }> & { step: number })[] =>
  events.filter((e) => e.type === type) as (Extract<BoxTripEvent, { type: T }> & {
    step: number;
  })[];

/** Puts the cat's feet at `x` on the floor. */
function placeCat(s: BoxTripState, x: number): void {
  s.cat.body.x = x - s.cat.body.w / 2;
}

/** The concierge stands at `x` looking `facing` for good; the neighbour and courier stay out. */
function stage(s: BoxTripState, x: number, facing: Facing): void {
  const concierge = watcherById(s, 'concierge');
  concierge.x = x;
  concierge.facing = facing;
  concierge.legs = [{ kind: 'stand', steps: FOREVER }];
  concierge.legStep = 0;
  for (const id of ['neighbour', 'courier'] as const) {
    const w = watcherById(s, id);
    w.present = false;
    w.legs = [{ kind: 'away', steps: FOREVER }];
  }
}

/**
 * The first seed (1…40) for which `found` comes true within `steps` steps of a fresh state set up
 * by `setup`, with the cat hiding meanwhile. Returns the state at that step.
 */
function findSeed(
  difficulty: Difficulty,
  setup: (s: BoxTripState) => void,
  found: (s: BoxTripState, events: readonly Stamped[]) => boolean,
  steps: number,
): { seed: number; state: BoxTripState; events: Stamped[] } {
  for (let seed = 1; seed <= 40; seed++) {
    const state = createBoxTrip(seed, difficulty);
    setup(state);
    const events: Stamped[] = [];
    for (let i = 0; i < steps; i++) {
      events.push(...run(state, HIDE, 1));
      if (found(state, events)) return { seed, state, events };
    }
  }
  throw new Error('no seed found');
}

describe('box-trip', () => {
  it('is registered as a sneak minigame with the three tables', () => {
    expect(boxTrip.id).toBe('box-trip');
    expect(boxTrip.verb).toBe('sneak');
    expect(boxTrip.survival).toBe(false);
    for (const d of DIFFICULTIES) expect(boxTrip.balance[d]).toBe(BOX_TRIP_BALANCE[d]);
  });

  it('the lobby is two screens wide; the cat enters at the door and clears at the lift', () => {
    expect(LOBBY_W).toBe(2 * 480);
    const s = createBoxTrip(1, 'normal');
    expect(catCentreX(s)).toBe(START_X);
    expect(START_X).toBe(DOOR_X);
    expect(s.cat.facing).toBe(1);
    expect(boxTrip.status(s)).toBe('running');
    stage(s, CONCIERGE_POSTS[0], -1);
    placeCat(s, LIFT_ENTRY_X - 4);
    const events = run(s, RIGHT, 10);
    expect(ofType(events, 'liftReached')).toHaveLength(1);
    expect(LIFT_X).toBeGreaterThan(LIFT_ENTRY_X);
    expect(boxTrip.status(s)).toBe('cleared');
    // Once cleared, nothing moves any more.
    const steps = s.steps;
    expect(stepBoxTrip(s, RIGHT)).toEqual([]);
    expect(s.steps).toBe(steps);
  });

  it('checkpoints sit at a third and two thirds of the lobby', () => {
    expect(CHECKPOINTS).toEqual([START_X, LOBBY_W / 3, (LOBBY_W * 2) / 3]);
    const s = createBoxTrip(1, 'normal');
    stage(s, CONCIERGE_POSTS[1], 1);
    placeCat(s, (LOBBY_W * 2) / 3 + 2);
    const events = ofType(run(s, NO_INPUT, 1), 'checkpoint');
    expect(events.map((e) => e.index)).toEqual([1, 2]);
    expect(s.checkpoint).toBe(2);
  });

  it('the concierge patrols around the desk and turns on a timer, telegraphed 20 steps ahead', () => {
    expect(TURN_TELEGRAPH_STEPS).toBe(20);
    const s = createBoxTrip(3, 'normal');
    const tuning = tuningOf(s);
    for (const id of ['neighbour', 'courier'] as const) {
      watcherById(s, id).legs = [{ kind: 'away', steps: FOREVER }];
    }
    const concierge = watcherById(s, 'concierge');
    const xs: number[] = [];
    const facings: Facing[] = [];
    const events: Stamped[] = [];
    for (let i = 0; i < 3000; i++) {
      events.push(...stepBoxTrip(s, NO_INPUT).map((e) => ({ ...e, step: s.steps })));
      xs.push(concierge.x);
      facings.push(concierge.facing);
    }
    // Around the desk: between the two posts, which stand either side of it, and both reached.
    expect(Math.min(...xs)).toBe(CONCIERGE_POSTS[0]);
    expect(Math.max(...xs)).toBe(CONCIERGE_POSTS[1]);
    expect(CONCIERGE_POSTS[0]).toBeLessThan(DESK.x);
    expect(CONCIERGE_POSTS[1]).toBeGreaterThan(DESK.x + DESK.w);
    // Every turn: the animation starts, the cone keeps its side for 20 steps, then flips.
    const starts = ofType(events, 'turnStart').filter((e) => e.watcher === 'concierge');
    const turns = ofType(events, 'turned').filter((e) => e.watcher === 'concierge');
    expect(starts.length).toBeGreaterThan(5);
    starts.forEach((start, i) => {
      const turned = turns[i];
      if (turned === undefined) return; // the last one may still be under way
      expect(turned.step - start.step).toBe(TURN_TELEGRAPH_STEPS);
      expect(turned.facing).toBe(start.facing);
      for (let k = start.step; k < turned.step; k++) {
        expect(facings[k - 1]).toBe(start.facing === 1 ? -1 : 1);
      }
      expect(facings[turned.step - 1]).toBe(start.facing);
    });
    // On a timer: at most a look, a walk to the other post and another look between two turns.
    const walk = (CONCIERGE_POSTS[1] - CONCIERGE_POSTS[0]) / tuning.concierge.speed;
    for (let i = 1; i < starts.length; i++) {
      const gap = (starts[i]?.step ?? 0) - (turns[i - 1]?.step ?? 0);
      expect(gap).toBeLessThanOrEqual(2 * tuning.concierge.look[1] + walk + 1);
    }
  });

  it('the neighbour crosses the lobby and the courier comes in and goes out', () => {
    const s = createBoxTrip(2, 'normal');
    placeCat(s, FIXED_SPOTS.plant.cover.x + FIXED_SPOTS.plant.cover.w / 2);
    const xs: Record<WatcherId, number[]> = { concierge: [], neighbour: [], courier: [] };
    const events: Stamped[] = [];
    for (let i = 0; i < 4000; i++) {
      events.push(...stepBoxTrip(s, HIDE).map((e) => ({ ...e, step: s.steps })));
      for (const w of s.watchers) if (w.present) xs[w.id].push(w.x);
    }
    for (const id of ['neighbour', 'courier'] as const) {
      const enters = ofType(events, 'watcherEnter').filter((e) => e.watcher === id);
      const leaves = ofType(events, 'watcherLeave').filter((e) => e.watcher === id);
      expect(enters.map((e) => e.x)).toContain(DOOR_X);
      expect(enters.map((e) => e.x)).toContain(LIFT_X);
      expect(leaves.length).toBeGreaterThanOrEqual(2);
      expect(Math.min(...xs[id])).toBe(DOOR_X);
      expect(Math.max(...xs[id])).toBe(LIFT_X);
    }
    // The hidden cat was never seen meanwhile.
    expect(s.catches).toBe(0);
    expect(ofType(events, 'noticed')).toEqual([]);
  });

  it('every watcher has a vision cone at eye height, and none while out of the lobby', () => {
    const s = createBoxTrip(1, 'normal');
    const tuning = tuningOf(s);
    const concierge = watcherById(s, 'concierge');
    const cone = coneOf(concierge, tuning);
    expect(cone).not.toBeNull();
    expect(cone?.eye).toEqual({ x: concierge.x, y: FLOOR_Y - EYE_HEIGHT });
    expect(cone?.facing).toBe(concierge.facing);
    expect(cone?.range).toBe(tuning.cone.range);
    const neighbour = watcherById(s, 'neighbour');
    expect(neighbour.present).toBe(false);
    expect(coneOf(neighbour, tuning)).toBeNull();
    neighbour.present = true;
    expect(coneOf(neighbour, tuning)).not.toBeNull();
  });

  it('a meter fills while the cat is seen, faster when closer, and drains when it hides', () => {
    const level = (depth: number): number => {
      const s = createBoxTrip(1, 'normal');
      stage(s, 600, -1);
      placeCat(s, 600 - depth);
      run(s, NO_INPUT, 10);
      return watcherById(s, 'concierge').meter.level;
    };
    const near = level(40);
    const far = level(140);
    expect(far).toBeGreaterThan(0);
    expect(near).toBeGreaterThan(far);
    expect(level(-60)).toBe(0); // behind the concierge: not in the cone

    const s = createBoxTrip(1, 'relaxed');
    const pram = FIXED_SPOTS.pram.cover;
    stage(s, pram.x + pram.w / 2 + 100, -1);
    placeCat(s, pram.x + pram.w / 2);
    run(s, NO_INPUT, 10);
    const seen = watcherById(s, 'concierge').meter.level;
    expect(seen).toBeGreaterThan(0);
    const events = run(s, HIDE, 5);
    expect(s.cover).toBe('hidden');
    expect(ofType(events, 'hid').map((e) => e.spot)).toEqual(['pram']);
    expect(watcherById(s, 'concierge').meter.level).toBeLessThan(seen);
  });

  it('caught returns the cat to the last checkpoint with the meter reset', () => {
    const s = createBoxTrip(1, 'normal');
    stage(s, 500, -1);
    placeCat(s, 460);
    const events = run(s, NO_INPUT, 1000);
    expect(s.checkpoint).toBe(1);
    expect(ofType(events, 'caught')).toHaveLength(1);
    expect(ofType(events, 'setback')).toHaveLength(1);
    expect(ofType(events, 'carryStart')).toHaveLength(1);
    expect(ofType(events, 'catDropped')).toEqual([
      expect.objectContaining({ x: CHECKPOINTS[1], y: FLOOR_Y, checkpoint: 1 }),
    ]);
    expect(s.catches).toBe(1);
    expect(s.phase).toBe('play');
    expect(catCentreX(s)).toBe(CHECKPOINTS[1]);
    for (const w of s.watchers) expect(w.meter.level).toBe(0);
    // While carried back the cat does not move by itself.
    const caught = s.steps;
    const t = createBoxTrip(1, 'normal');
    stage(t, 500, -1);
    placeCat(t, 460);
    run(t, NO_INPUT, (ofType(events, 'caught')[0]?.step ?? caught) + 5);
    expect(t.phase).not.toBe('play');
    const x = catCentreX(t);
    run(t, RIGHT, 5);
    expect(catCentreX(t)).toBeLessThanOrEqual(x);
  });

  it('the plant, the basket and the pram hide a crouched cat that keeps still', () => {
    for (const id of ['plant', 'basket', 'pram']) {
      const s = createBoxTrip(1, 'relaxed');
      const spot = spotById(s, id);
      if (spot === undefined) throw new Error(id);
      const x = spot.cover.x + spot.cover.w / 2;
      stage(s, x + 50, -1);
      placeCat(s, x);
      run(s, HIDE, 60);
      expect(s.cover, id).toBe('hidden');
      expect(s.coverSpot, id).toBe(id);
      expect(watcherById(s, 'concierge').meter.level, id).toBe(0);
    }
  });

  it('the box can be worn: sneaking in it is seen only at close range', () => {
    // Challenge has the widest cone, so a crouched cat close by is inside it.
    const sneakPast = (depth: number): { level: number; cover: string } => {
      const s = createBoxTrip(1, 'challenge');
      const watcherX = BOX_HOME_X + depth + 40;
      stage(s, watcherX, -1);
      placeCat(s, BOX_HOME_X);
      run(s, HIDE, 3);
      const box = spotById(s, 'box');
      const from = box?.cover.x ?? 0;
      run(s, SNEAK_RIGHT, 50);
      return {
        level: watcherById(s, 'concierge').meter.level,
        cover: `${s.cover}:${(box?.cover.x ?? 0) > from}`,
      };
    };
    // The box moves with the cat; far away the cat is not seen, near it is.
    const far = sneakPast(BOX_SEEN_RANGE + 80);
    expect(far).toEqual({ level: 0, cover: 'closeOnly:true' });
    expect(sneakPast(10).level).toBeGreaterThan(0);
    // Standing up takes it off; the box stays where it was left.
    const s = createBoxTrip(1, 'normal');
    stage(s, 900, 1);
    placeCat(s, BOX_HOME_X);
    run(s, HIDE, 3);
    run(s, SNEAK_RIGHT, 20);
    const left = spotById(s, 'box')?.cover.x;
    run(s, RIGHT, 20);
    expect(spotById(s, 'box')?.cover.x).toBe(left);
    expect(s.cover).toBe('exposed');
  });

  it('the neighbour may carry the basket to another spot with the cat inside', () => {
    const { state, events } = findSeed(
      'normal',
      (s) => {
        placeCat(s, BASKET_HOME_X);
      },
      (_, ev) => ofType(ev, 'spotDropped').some((e) => e.spot === 'basket'),
      3000,
    );
    const picked = ofType(events, 'spotPicked').find((e) => e.spot === 'basket');
    const dropped = ofType(events, 'spotDropped').find((e) => e.spot === 'basket');
    expect(picked).toEqual(expect.objectContaining({ watcher: 'neighbour', withCat: true }));
    expect(dropped).toEqual(
      expect.objectContaining({ watcher: 'neighbour', x: BASKET_DROP_X, withCat: true }),
    );
    expect(catCentreX(state)).toBeCloseTo(BASKET_DROP_X, 6);
    expect(state.cover).toBe('hidden');
    expect(state.catches).toBe(0);
  });

  it('the courier wheels the box away with the cat inside', () => {
    const { state, events } = findSeed(
      'normal',
      (s) => {
        placeCat(s, BOX_HOME_X);
      },
      (_, ev) => ofType(ev, 'spotDropped').some((e) => e.spot === 'box'),
      3000,
    );
    const picked = ofType(events, 'spotPicked').find((e) => e.spot === 'box');
    const dropped = ofType(events, 'spotDropped').find((e) => e.spot === 'box');
    expect(picked).toEqual(expect.objectContaining({ watcher: 'courier', withCat: true }));
    expect(dropped).toEqual(
      expect.objectContaining({ watcher: 'courier', x: BOX_DROP_X, withCat: true }),
    );
    // On the way the cat rode in the box: it stayed hidden and its own input did nothing.
    expect(catCentreX(state)).toBeCloseTo(BOX_DROP_X, 6);
    expect(state.cover).toBe('hidden');
    expect(state.riding).toBeNull();
    expect(state.catches).toBe(0);
  });

  it('a riding cat cannot walk out of the carried spot', () => {
    const { state } = findSeed(
      'normal',
      (s) => {
        placeCat(s, BOX_HOME_X);
      },
      (s) => s.riding === 'box',
      3000,
    );
    const box = spotById(state, 'box');
    const before = catCentreX(state) - (box?.cover.x ?? 0);
    run(state, RIGHT, 10);
    expect(state.riding).toBe('box');
    expect(catCentreX(state) - (spotById(state, 'box')?.cover.x ?? 0)).toBeCloseTo(before, 6);
  });

  it('three cans: two on the floor and one above the desk, picked up by touching them', () => {
    expect(CANS).toHaveLength(3);
    const s = createBoxTrip(1, 'normal');
    stage(s, CONCIERGE_POSTS[0], -1);
    const [first, , high] = CANS;
    placeCat(s, first?.x ?? 0);
    const events = run(s, NO_INPUT, 1);
    expect(ofType(events, 'canCollected')).toEqual([
      expect.objectContaining({ index: 0, x: first?.x, y: first?.y }),
    ]);
    placeCat(s, high?.x ?? 0);
    expect(ofType(run(s, NO_INPUT, 5), 'canCollected')).toEqual([]);
    const jumped = run(s, JUMP, 1).concat(run(s, { ...NO_INPUT, up: true }, 30));
    expect(ofType(jumped, 'canCollected').map((e) => e.index)).toEqual([2]);
    expect(boxTripResult(s)).toEqual(expect.objectContaining({ cans: 2, cansTotal: 3 }));
  });

  it('clears at the lift; mastery needs no catch and at most 40 s', () => {
    expect(MASTERY_STEPS).toBe(40 * 60);
    const cleared = (steps: number, catches: number): BoxTripState => {
      const s = createBoxTrip(1, 'normal');
      s.phase = 'cleared';
      s.steps = steps;
      s.catches = catches;
      return s;
    };
    expect(boxTripResult(cleared(MASTERY_STEPS, 0))).toEqual({
      cleared: true,
      cans: 0,
      cansTotal: 3,
      mastery: true,
      steps: MASTERY_STEPS,
      score: 0,
    });
    expect(boxTripResult(cleared(MASTERY_STEPS + 1, 0)).mastery).toBe(false);
    expect(boxTripResult(cleared(100, 1)).mastery).toBe(false);
    const running = createBoxTrip(1, 'normal');
    expect(boxTripResult(running)).toEqual(
      expect.objectContaining({ cleared: false, mastery: false }),
    );
  });

  it('difficulty changes cones, rates, speeds, the turn timer and the fixed spots', () => {
    const [relaxed, normal, challenge] = DIFFICULTIES.map((d) => BOX_TRIP_BALANCE[d]);
    if (relaxed === undefined || normal === undefined || challenge === undefined) {
      throw new Error('missing table');
    }
    const ladder = [relaxed, normal, challenge];
    for (let i = 1; i < ladder.length; i++) {
      const easier = ladder[i - 1];
      const harder = ladder[i];
      if (easier === undefined || harder === undefined) continue;
      expect(harder.cone.range).toBeGreaterThan(easier.cone.range);
      expect(harder.cone.farHalf).toBeGreaterThan(easier.cone.farHalf);
      expect(harder.detection.bands[0]?.fill).toBeGreaterThan(easier.detection.bands[0]?.fill ?? 0);
      expect(harder.detection.drain).toBeLessThan(easier.detection.drain);
      expect(harder.concierge.speed).toBeGreaterThan(easier.concierge.speed);
      expect(harder.concierge.look[1]).toBeLessThan(easier.concierge.look[1]);
      expect(harder.fixedSpots.length).toBeLessThan(easier.fixedSpots.length);
      expect(harder.timeLimitSteps).toBeLessThanOrEqual(easier.timeLimitSteps);
    }
    expect(normal.timeLimitSteps).toBe(60 * 60);
    // The fixed spots of a level are the ones in the lobby, after the box and the basket.
    const s = createBoxTrip(1, 'challenge');
    expect(s.spots.map((spot) => spot.id)).toEqual(['box', 'basket', ...challenge.fixedSpots]);
  });

  it('the schedules depend on the seed, and the same seed gives the same lobby', () => {
    const firstTurn = (seed: number): number => {
      const s = createBoxTrip(seed, 'normal');
      const events = run(s, NO_INPUT, 400);
      return ofType(events, 'turnStart')[0]?.step ?? -1;
    };
    const turns = [1, 2, 3, 4, 5].map(firstTurn);
    expect(new Set(turns).size).toBeGreaterThan(1);
    expect(firstTurn(4)).toBe(turns[3]);
    const a = createBoxTrip(7, 'normal');
    const b = createBoxTrip(7, 'normal');
    run(a, RIGHT, 500);
    run(b, RIGHT, 500);
    expect(boxTrip.hash(a)).toBe(boxTrip.hash(b));
  });
});
