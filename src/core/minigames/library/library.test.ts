// One test per rule of FR-16 (Quiet, Please), plus the one named in PLAN P4.S2. Positions and
// numbers come from `world.ts` and `balance/library.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import {
  carefulPlayer,
  libraryBot,
  MAIN_ROUTE,
  ROUTE,
} from '../../../../tests/support/bots/library';
import { CAT_GRAVITY, CAT_WIDTH, PLATFORM_MOVE } from '../../balance/cat';
import { DIFFICULTIES } from '../../balance/difficulty';
import type { LibraryBalance } from '../../balance/library';
import {
  LIBRARY_BALANCE,
  LIBRARY_SURFACES,
  MASTERY_HUSH,
  SHUSH_STEPS,
} from '../../balance/library';
import { NOTICE_LEVEL } from '../../balance/stealth';
import { catFeetX, catFeetY, createCat } from '../../cat/controller';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { overlaps } from '../../math/rect';
import { bodyRect } from '../../physics/body';
import { footstepNoise, landingNoise } from '../../stealth/noise';
import type { LedgeId, LibraryEvent, LibraryState } from '.';
import {
  CANS,
  canRect,
  checkLibraryTuning,
  CHECKPOINTS,
  createLibrary,
  FLOOR_Y,
  isWobbly,
  LEDGE_IDS,
  LEDGES,
  ledgeUnder,
  library,
  LIBRARY_EVENT_TYPES,
  libraryProgress,
  libraryResult,
  libraryTension,
  PAPER_SLOTS,
  PILES,
  RADIATOR_ZONE,
  rollPaper,
  SOLIDS,
  START_X,
  stepLibrary,
  surfaceAt,
  tuningOf,
} from '.';

const RIGHT: GameInput = { ...NO_INPUT, right: true };
const SNEAK_RIGHT: GameInput = { ...RIGHT, down: true };
/** Highest a full jump lifts the cat's feet. */
const APEX = (PLATFORM_MOVE.jump?.speed ?? 0) ** 2 / (2 * CAT_GRAVITY);

type Stamped = LibraryEvent & { readonly step: number };

/** Steps `s` with `input` `steps` times; every event, stamped with the state's step. */
function run(s: LibraryState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepLibrary(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

const ofType = <T extends LibraryEvent['type']>(
  events: readonly Stamped[],
  type: T,
): (Extract<LibraryEvent, { type: T }> & { step: number })[] =>
  events.filter((e) => e.type === type) as (Extract<LibraryEvent, { type: T }> & {
    step: number;
  })[];

/** A library attempt with exactly these paper stacks. */
const withPaper = (s: LibraryState, paper: readonly number[]): LibraryState => ({ ...s, paper });

/** Puts the cat standing with its feet at `x` on `ledge`, or `above` px over it, in the air. */
function placeCat(s: LibraryState, x: number, ledge: LedgeId, above = 0): void {
  s.cat = createCat(x, LEDGES[ledge].y - above, SOLIDS, { facing: 1 });
}

/** Drops the cat from `above` px over `x` on `ledge`; the `noise` event of its landing. */
function dropOnto(s: LibraryState, x: number, ledge: LedgeId, above: number) {
  placeCat(s, x, ledge, above);
  const noise = ofType(run(s, NO_INPUT, 60), 'noise');
  expect(noise, `${ledge} from ${above}`).toHaveLength(1);
  const landing = noise[0];
  if (landing === undefined) throw new Error('no landing');
  return landing;
}

/** Plays `player` on `s` until it clears or `limit` steps pass; every event. */
function play(s: LibraryState, player: (s: LibraryState) => GameInput, limit = 6000): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < limit && s.phase !== 'cleared'; i++) {
    for (const e of stepLibrary(s, player(s))) events.push({ ...e, step: s.steps });
  }
  return events;
}

describe('library rules (FR-16)', () => {
  it('the way to the radiator is over the bookcases, along shelves and tables', () => {
    const s = createLibrary(1, 'normal');
    expect(catFeetX(s.cat)).toBe(START_X);
    expect(s.cat.body.grounded).toBe(true);
    // The radiator is at the far end, and a bookcase stands from the carpet up in the way.
    expect(RADIATOR_ZONE.x).toBeGreaterThan(START_X + 2 * 360);
    run(s, RIGHT, 400);
    expect(catFeetX(s.cat)).toBeLessThan(LEDGES.bookcase1.x);
    // Its top is out of reach from the carpet and from the reading table: it must be climbed.
    expect(FLOOR_Y - LEDGES.bookcase1.y).toBeGreaterThan(2 * APEX);
    expect(LEDGES.tableA.y - LEDGES.bookcase1.y).toBeGreaterThan(APEX);

    // No step up of the route is higher than a full jump, and the perfect player, following it,
    // stands on every ledge of it and reaches the radiator.
    const stood = new Set<LedgeId>();
    const player = libraryBot.player('perfect', 1);
    const fresh = createLibrary(1, 'normal');
    for (let i = 0; i < 6000 && fresh.phase !== 'cleared'; i++) {
      stepLibrary(fresh, player(fresh));
      const on = ledgeUnder(fresh.cat);
      if (on !== null) stood.add(on);
    }
    expect(fresh.phase).toBe('cleared');
    for (let i = 1; i < MAIN_ROUTE.length; i++) {
      const from = MAIN_ROUTE[i - 1];
      const to = MAIN_ROUTE[i];
      if (from === undefined || to === undefined) continue;
      expect(LEDGES[from.on].y - LEDGES[to.on].y, `${from.on} → ${to.on}`).toBeLessThan(APEX);
      expect(stood.has(to.on) || to.on === 'radiator', to.on).toBe(true);
    }
  });

  it('every stretch of carpet and every catalogue has a ledge within a jump above it', () => {
    const blocks = LEDGE_IDS.map((id) => LEDGES[id])
      .filter((l) => !l.oneWay && l.id !== 'floor' && l.bottom === FLOOR_Y)
      .sort((a, b) => a.x - b.x);
    // The carpet between two blocks standing on it (and the ends of the room).
    const stretches: [number, number][] = [];
    let x = 0;
    for (const b of blocks) {
      if (b.x - x >= CAT_WIDTH) stretches.push([x, b.x]);
      x = Math.max(x, b.x + b.w);
    }
    if (LEDGES.floor.w - x >= CAT_WIDTH) stretches.push([x, LEDGES.floor.w]);
    expect(stretches.length).toBeGreaterThanOrEqual(3);
    const stepUp = (left: number, right: number, from: number): boolean =>
      LEDGE_IDS.some((id) => {
        const l = LEDGES[id];
        const rise = from - l.y;
        return rise > 0 && rise < APEX && l.x < right + 8 && l.x + l.w > left - 8;
      });
    for (const [left, right] of stretches) {
      expect(stepUp(left, right, FLOOR_Y), `carpet ${left}–${right}`).toBe(true);
    }
    for (const id of ['catalogue1', 'catalogue2'] as const) {
      const c = LEDGES[id];
      expect(stepUp(c.x, c.x + c.w, c.y), id).toBe(true);
    }
  });

  it('every landing makes noise by fall height and surface: carpet, wood, paper, wobbly pile', () => {
    const s = withPaper(createLibrary(1, 'normal'), [1]);
    const { noise } = tuningOf(s);
    const slot = PAPER_SLOTS[1];
    if (slot === undefined) throw new Error('no paper slot 1');
    expect(slot.ledge).toBe('bookcase1');
    const pile = PILES[0] ?? 'pileB';
    expect(isWobbly(s, pile)).toBe(true);
    const spots = [
      { surface: 'carpet', x: START_X, ledge: 'floor' },
      { surface: 'wood', x: LEDGES.bookcase1.x + 12, ledge: 'bookcase1' },
      { surface: 'paper', x: slot.x + slot.w / 2, ledge: 'bookcase1' },
      { surface: 'pile', x: LEDGES[pile].x + LEDGES[pile].w / 2, ledge: pile },
    ] as const;
    for (const above of [12, 30]) {
      let quieter = 0;
      for (const spot of spots) {
        s.hush.level = 0;
        const landing = dropOnto(s, spot.x, spot.ledge, above);
        expect(landing.surface).toBe(spot.surface);
        expect(landing.amount).toBeCloseTo(landingNoise(noise, spot.surface, above), 9);
        // Each surface of the list is louder than the one before.
        expect(landing.amount).toBeGreaterThan(quieter);
        quieter = landing.amount;
      }
    }
    // From higher up, louder.
    s.hush.level = 0;
    const low = dropOnto(s, START_X, 'floor', 12).amount;
    s.hush.level = 0;
    const high = dropOnto(s, START_X, 'floor', 60).amount;
    expect(high).toBeGreaterThan(2 * low);
    // The landing noise is in the meter.
    s.hush.level = 0;
    const loud = dropOnto(s, slot.x + slot.w / 2, 'bookcase1', 30);
    expect(s.hush.peak).toBeGreaterThanOrEqual(loud.amount - tuningOf(s).drain);
  });

  it('sneaking is silent, running is not', () => {
    const s = withPaper(createLibrary(1, 'normal'), [1]);
    placeCat(s, LEDGES.bookcase1.x + 12, 'bookcase1');
    run(s, { ...NO_INPUT, down: true }, 2);
    // Sneaking across the bookcase top and over the paper stack: the meter never moves.
    run(s, SNEAK_RIGHT, 40);
    expect(s.cat.crouched).toBe(true);
    expect(catFeetX(s.cat)).toBeGreaterThan(LEDGES.bookcase1.x + 40);
    expect(s.hush.peak).toBe(0);
    // Walking upright the same way fills it, more on paper than on wood.
    const walkOn = (x: number, steps: number): number => {
      placeCat(s, x, 'bookcase1');
      s.hush.level = 0;
      run(s, RIGHT, steps);
      return s.hush.level;
    };
    const { noise, drain } = tuningOf(s);
    expect(
      footstepNoise(noise, 'wood', { grounded: true, crouched: false, moving: true }),
    ).toBeGreaterThan(drain);
    const wood = walkOn(LEDGES.bookcase1.x + 10, 8);
    const slot = PAPER_SLOTS[1];
    if (slot === undefined) throw new Error('no paper slot 1');
    const paper = walkOn(slot.x + 2, 8);
    expect(wood).toBeGreaterThan(0);
    expect(paper).toBeGreaterThan(wood);
    // Standing still is silent too: the meter only drains.
    s.hush.level = 0.3;
    run(s, NO_INPUT, 30);
    expect(s.hush.level).toBeLessThan(0.3);
  });

  it('the hush meter fills with noise and drains slowly; past half the librarian has heard', () => {
    const s = createLibrary(1, 'normal');
    const { drain } = tuningOf(s);
    s.hush.level = NOTICE_LEVEL - 0.05;
    const events = (() => {
      placeCat(s, START_X, 'floor', 60);
      return run(s, NO_INPUT, 60);
    })();
    const landing = ofType(events, 'noise')[0];
    if (landing === undefined) throw new Error('no landing');
    expect(ofType(events, 'heard')).toHaveLength(1);
    expect(ofType(events, 'heard')[0]?.step).toBe(landing.step);
    // Standing still, it drains by `drain` each step, all the way to empty.
    const before = s.hush.level;
    run(s, NO_INPUT, 10);
    expect(s.hush.level).toBeCloseTo(before - 10 * drain, 9);
    const toEmpty = Math.ceil(s.hush.level / drain) + 1;
    run(s, NO_INPUT, toEmpty);
    expect(s.hush.level).toBe(0);
    // Slowly: a full meter takes seconds to drain on every level.
    for (const d of DIFFICULTIES) expect(1 / LIBRARY_BALANCE[d].drain).toBeGreaterThan(5 * 60);
  });

  it('a full hush meter sends the cat back to the checkpoint', () => {
    const s = createLibrary(1, 'normal');
    // Past checkpoint 1, on bookcase 2, with the meter nearly full: one loud landing too many.
    s.checkpoint = 1;
    s.hush.level = 0.98;
    placeCat(s, LEDGES.bookcase2.x + 20, 'bookcase2', 30);
    const events = run(s, RIGHT, 30);
    const hushed = ofType(events, 'hushed');
    expect(hushed).toHaveLength(1);
    const at = hushed[0]?.step ?? 0;
    expect(ofType(events, 'setback')).toEqual([expect.objectContaining({ step: at })]);
    expect(s.shushes).toBe(1);
    expect(s.shush).toBeGreaterThan(0);
    // During the "shh!" the cat is frozen: input does nothing, the meter holds full.
    const frozenX = catFeetX(s.cat);
    const during = run(s, RIGHT, s.shush - 1);
    expect(catFeetX(s.cat)).toBe(frozenX);
    expect(s.hush.level).toBe(1);
    expect(ofType(during, 'putBack')).toEqual([]);
    // Then it is put back at the last checkpoint, standing, with the meter empty.
    const after = run(s, RIGHT, 1);
    const cp = CHECKPOINTS[1];
    if (cp === undefined) throw new Error('no checkpoint 1');
    expect(ofType(after, 'putBack')).toEqual([
      expect.objectContaining({ index: 1, x: cp.x, y: LEDGES[cp.ledge].y }),
    ]);
    expect(after.at(-1)?.step).toBe(at + SHUSH_STEPS);
    expect(catFeetX(s.cat)).toBe(cp.x);
    expect(catFeetY(s.cat)).toBe(LEDGES[cp.ledge].y);
    expect(s.cat.body.grounded).toBe(true);
    expect(s.hush.level).toBe(0);
    expect(s.shush).toBe(0);
    // It can move again, and the "shh!" is counted: score 1, no mastery.
    run(s, RIGHT, 5);
    expect(catFeetX(s.cat)).toBeGreaterThan(cp.x);
    s.phase = 'cleared';
    expect(libraryResult(s)).toEqual(expect.objectContaining({ score: 1, mastery: false }));
  });

  it('checkpoints are reached by standing on their ledges, never backwards', () => {
    const s = createLibrary(1, 'normal');
    expect(s.checkpoint).toBe(0);
    placeCat(s, LEDGES.bookcase3.x + 30, 'bookcase3');
    const ahead = run(s, NO_INPUT, 1);
    expect(ofType(ahead, 'checkpoint')).toEqual([expect.objectContaining({ index: 2 })]);
    expect(s.checkpoint).toBe(2);
    placeCat(s, LEDGES.bookcase1.x + 30, 'bookcase1');
    expect(ofType(run(s, NO_INPUT, 1), 'checkpoint')).toEqual([]);
    expect(s.checkpoint).toBe(2);
    // Every checkpoint stands on its ledge, in order along the way.
    for (let i = 1; i < CHECKPOINTS.length; i++) {
      const cp = CHECKPOINTS[i];
      const before = CHECKPOINTS[i - 1];
      if (cp === undefined || before === undefined) continue;
      const l = LEDGES[cp.ledge];
      expect(cp.x - CAT_WIDTH / 2).toBeGreaterThanOrEqual(l.x);
      expect(cp.x + CAT_WIDTH / 2).toBeLessThanOrEqual(l.x + l.w);
      expect(cp.x).toBeGreaterThan(before.x);
    }
  });

  it('clear: reach the radiator', () => {
    const s = createLibrary(1, 'normal');
    expect(library.status(s)).toBe('running');
    placeCat(s, LEDGES.armchair.x + LEDGES.armchair.w - 12, 'armchair');
    const events = run(s, { ...RIGHT, up: true, jumpPressed: true }, 1).concat(
      run(s, { ...RIGHT, up: true }, 60),
    );
    expect(ofType(events, 'radiatorReached')).toHaveLength(1);
    expect(s.phase).toBe('cleared');
    expect(library.status(s)).toBe('cleared');
    expect(overlaps(bodyRect(s.cat.body), RADIATOR_ZONE)).toBe(true);
    // Once cleared, nothing happens any more.
    const steps = s.steps;
    expect(stepLibrary(s, RIGHT)).toEqual([]);
    expect(s.steps).toBe(steps);
  });

  it('mastery: the hush meter never above half', () => {
    const s = createLibrary(1, 'normal');
    s.phase = 'cleared';
    s.hush.peak = MASTERY_HUSH;
    expect(libraryResult(s).mastery).toBe(true);
    // Above half once is enough to lose it, even if it drained since.
    s.hush.peak = MASTERY_HUSH + 0.01;
    s.hush.level = 0;
    expect(libraryResult(s).mastery).toBe(false);
    s.hush.peak = 0;
    s.phase = 'play';
    expect(libraryResult(s).mastery).toBe(false);
  });

  it('four cans, picked up by touching them', () => {
    expect(CANS).toHaveLength(4);
    const s = createLibrary(1, 'normal');
    expect(libraryResult(s)).toEqual(expect.objectContaining({ cans: 0, cansTotal: 4 }));
    CANS.forEach((can, index) => {
      s.cat = createCat(can.x, can.y, SOLIDS);
      const got = ofType(run(s, NO_INPUT, 1), 'canCollected');
      expect(got, `can ${index}`).toEqual([expect.objectContaining({ index, x: can.x, y: can.y })]);
      // Only once.
      expect(ofType(run(s, NO_INPUT, 1), 'canCollected')).toEqual([]);
    });
    expect(libraryResult(s).cans).toBe(4);
    // Each lies on something the cat can stand on, off the way the reasonable player takes.
    for (const can of CANS) {
      const on = LEDGE_IDS.filter((id) => {
        const l = LEDGES[id];
        return l.y === can.y && can.x >= l.x && can.x <= l.x + l.w;
      });
      expect(on.length, `${can.x},${can.y}`).toBeGreaterThan(0);
      expect(ROUTE.some((w) => w.can === true && on.includes(w.on))).toBe(true);
    }
  });

  it('difficulty: noise per surface, drain rate and the number of noisy surfaces', () => {
    const { relaxed, normal, challenge } = LIBRARY_BALANCE;
    for (const surface of LIBRARY_SURFACES) {
      expect(relaxed.noise[surface], surface).toBeLessThan(normal.noise[surface]);
      expect(normal.noise[surface], surface).toBeLessThanOrEqual(challenge.noise[surface]);
    }
    expect(relaxed.drain).toBeGreaterThan(normal.drain);
    expect(normal.drain).toBeGreaterThan(challenge.drain);
    expect(relaxed.paperStacks).toBeLessThan(normal.paperStacks);
    expect(normal.paperStacks).toBeLessThan(challenge.paperStacks);
    expect(relaxed.wobblyPiles).toBeLessThan(normal.wobblyPiles);
    expect(normal.wobblyPiles).toBeLessThan(challenge.wobblyPiles);
    // 60 s on every level (FR-16 lists no time change).
    for (const d of DIFFICULTIES) expect(LIBRARY_BALANCE[d].timeLimitSteps).toBe(60 * 60);
    // On every level the quietest surface is carpet and the loudest a wobbly pile.
    for (const d of DIFFICULTIES) {
      const n = LIBRARY_BALANCE[d].noise;
      expect(n.carpet).toBeLessThan(n.wood);
      expect(n.wood).toBeLessThan(n.paper);
      expect(n.paper).toBeLessThan(n.pile);
    }
    // Wobbly piles and paper stacks per level: on Relaxed every pile is steady.
    const steady = createLibrary(1, 'relaxed');
    for (const pile of PILES) expect(surfaceAt(steady, pile, LEDGES[pile].x + 8)).toBe('wood');
    const wobbly = createLibrary(1, 'challenge');
    for (const pile of PILES) expect(surfaceAt(wobbly, pile, LEDGES[pile].x + 8)).toBe('pile');
    for (const d of DIFFICULTIES) {
      expect(createLibrary(7, d).paper).toHaveLength(LIBRARY_BALANCE[d].paperStacks);
    }
  });

  it('paper stacks are rolled from the seed among the paper slots', () => {
    const count = LIBRARY_BALANCE.normal.paperStacks;
    const a = rollPaper(3, count);
    expect(rollPaper(3, count)).toEqual(a);
    expect(new Set(a).size).toBe(count);
    expect([...a].sort((x, y) => x - y)).toEqual(a);
    for (const i of a) expect(PAPER_SLOTS[i]).toBeDefined();
    const layouts = new Set(Array.from({ length: 20 }, (_, k) => rollPaper(k + 1, count).join()));
    expect(layouts.size).toBeGreaterThan(5);
    // A slot lies on its ledge; the surface there is paper only when the slot has a stack.
    const s = withPaper(createLibrary(1, 'normal'), [0]);
    const slot = PAPER_SLOTS[0];
    if (slot === undefined) throw new Error('no slot');
    expect(surfaceAt(s, slot.ledge, slot.x + 1)).toBe('paper');
    expect(surfaceAt(s, slot.ledge, slot.x + slot.w)).toBe(LEDGES[slot.ledge].surface);
    expect(surfaceAt(withPaper(s, []), slot.ledge, slot.x + 1)).toBe(LEDGES[slot.ledge].surface);
    for (const p of PAPER_SLOTS) {
      const l = LEDGES[p.ledge];
      expect(p.x).toBeGreaterThanOrEqual(l.x);
      expect(p.x + p.w).toBeLessThanOrEqual(l.x + l.w);
    }
  });

  it('a broken balance entry is refused', () => {
    const good = LIBRARY_BALANCE.normal;
    const broken = (patch: Partial<LibraryBalance>): LibraryBalance => ({ ...good, ...patch });
    expect(() => {
      checkLibraryTuning(good);
    }).not.toThrow();
    expect(() => {
      checkLibraryTuning(broken({ noise: { ...good.noise, paper: -1 } }));
    }).toThrow(/paper/);
    expect(() => {
      checkLibraryTuning(broken({ drain: 0 }));
    }).toThrow(/drain/);
    expect(() => {
      checkLibraryTuning(broken({ paperStacks: PAPER_SLOTS.length + 1 }));
    }).toThrow(/paperStacks/);
    expect(() => {
      checkLibraryTuning(broken({ wobblyPiles: -1 }));
    }).toThrow(/wobblyPiles/);
  });

  it('lists every event type it emits', { timeout: 30_000 }, () => {
    const seen = new Set<string>();
    // A crouch and a paw at the door…
    const s = createLibrary(2, 'normal');
    for (const e of stepLibrary(s, { ...NO_INPUT, down: true, actionPressed: true })) {
      seen.add(e.type);
    }
    // …the reasonable player's way, "shh!" and all, to the radiator…
    for (const e of play(s, libraryBot.player('reasonable', 2))) seen.add(e.type);
    expect(s.shushes).toBeGreaterThan(0);
    expect(s.phase).toBe('cleared');
    // …and the careful player's, cans and all.
    const careful = createLibrary(2, 'normal');
    for (const e of play(careful, carefulPlayer())) seen.add(e.type);
    expect(careful.cans.every(Boolean)).toBe(true);
    expect([...seen].sort()).toEqual([...LIBRARY_EVENT_TYPES].sort());
  });

  it('progress goes from the door to the radiator; tension is the hush meter', () => {
    const s = createLibrary(1, 'normal');
    expect(libraryProgress(s)).toBe(0);
    expect(library.progress?.(s)).toBe(0);
    placeCat(s, LEDGES.bookcase3.x + 20, 'bookcase3');
    const mid = libraryProgress(s);
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(0.7);
    s.phase = 'cleared';
    expect(libraryProgress(s)).toBe(1);
    s.hush.level = 0.4;
    expect(libraryTension(s)).toBe(0.4);
    expect(library.tension?.(s)).toBe(0.4);
    expect(library.focusX?.(s)).toBe(catFeetX(s.cat));
  });

  it('a cat standing where it starts touches nothing and makes no noise', () => {
    const s = createLibrary(1, 'normal');
    const rect = bodyRect(s.cat.body);
    for (const can of CANS) expect(overlaps(rect, canRect(can))).toBe(false);
    expect(overlaps(rect, RADIATOR_ZONE)).toBe(false);
    run(s, NO_INPUT, 120);
    expect(s.hush.peak).toBe(0);
    expect(s.steps).toBe(120);
  });
});
