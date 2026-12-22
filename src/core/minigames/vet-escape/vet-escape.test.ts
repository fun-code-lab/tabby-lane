// One test per rule of FR-22 (Vet Escape), plus the one named in PLAN P5.S3. Positions and numbers
// come from `world.ts` and `balance/vet-escape.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { hopWindow, vetEscapeBot } from '../../../../tests/support/bots/vet-escape';
import { CAT_WIDTH, RIDE } from '../../balance/cat';
import type { Difficulty } from '../../balance/difficulty';
import { DIFFICULTIES } from '../../balance/difficulty';
import {
  CAUGHT_STEPS,
  RABBIT_STIR_STEPS,
  TURN_TELEGRAPH_STEPS,
  VET_ESCAPE_BALANCE,
} from '../../balance/vet-escape';
import { catFeetX, createCat } from '../../cat/controller';
import { attemptResult, createAttempt, stepAttempt } from '../../framework/attempt';
import { registry } from '../../framework/registry';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import { createCone } from '../../stealth/cone';
import { observe } from '../../stealth/detection';
import { placeById } from '../../street/places';
import type { CorridorCourse, VetEscapeEvent, VetEscapeState, Watcher } from '.';
import {
  BOX_SIZE,
  boxColumn,
  boxHitRect,
  CAN_COUNT,
  checkVetEscapeTuning,
  coneOf,
  CORRIDOR_CAN,
  COUNTER,
  COUNTER_TOP_Y,
  createVetEscape,
  FLOOR_Y,
  hashVetEscape,
  hiderOf,
  PARROT,
  RABBIT,
  RABBIT_FACING,
  RECEPTIONIST,
  ROOM_CANS,
  roomSeed,
  SECTIONS,
  shelfById,
  SHELVES,
  startSection,
  stepBox,
  STOREROOM_SOLIDS,
  stepVetEscape,
  stepWatchers,
  trolleyFront,
  tuningOf,
  vetEscape,
  VET_ESCAPE_EVENT_TYPES,
  vetEscapeProgress,
  vetEscapeResult,
  WAITING_EXIT_X,
  WAITING_OCCLUDERS,
  WAITING_SOLIDS,
  WAITING_SPOTS,
  WAITING_START_X,
} from '.';

const RIGHT: GameInput = { ...NO_INPUT, right: true };
const DOWN: GameInput = { ...NO_INPUT, down: true };
const FOREVER = 1_000_000;

type Stamped = VetEscapeEvent & { readonly step: number };

/** Steps `s` with `input` `steps` times; every event, stamped with the state's step. */
function run(s: VetEscapeState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepVetEscape(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

const types = (events: readonly VetEscapeEvent[]): string[] => events.map((e) => e.type);

/** An attempt's state put straight into section `index`, as on its first try. */
function inSection(index: number, difficulty: Difficulty = 'normal', seed = 1): VetEscapeState {
  const s = createVetEscape(seed, difficulty);
  const { room, cat } = startSection(seed, tuningOf(s), index, 1);
  s.section = index;
  s.room = room;
  s.cat = cat;
  s.tries = SECTIONS.map((_, i) => (i <= index ? 1 : 0));
  return s;
}

function waitingOf(s: VetEscapeState): Watcher[] {
  if (s.room.kind !== 'waiting') throw new Error('not in the waiting room');
  return s.room.watchers;
}

function watcher(s: VetEscapeState, id: Watcher['id']): Watcher {
  const w = waitingOf(s).find((x) => x.id === id);
  if (w === undefined) throw new Error(id);
  return w;
}

/** Freezes a watcher: looking `facing` for ever (or asleep for ever). */
function freeze(w: Watcher, facing: 1 | -1, action: 'look' | 'doze' = 'look'): void {
  w.facing = facing;
  w.action = action;
  w.phaseStep = 0;
  w.phaseLength = FOREVER;
}

/** A waiting room where only the parrot looks, left, at a cat standing at `x`. */
function parrotLooksAt(x: number): VetEscapeState {
  const s = inSection(0);
  freeze(watcher(s, 'parrot'), -1);
  freeze(watcher(s, 'receptionist'), 1);
  freeze(watcher(s, 'rabbit'), RABBIT_FACING, 'doze');
  s.cat = createCat(x, FLOOR_Y, WAITING_SOLIDS, { facing: 1 });
  return s;
}

describe('vet-escape rules (FR-22)', () => {
  it('is registered as the minigame of every verb, with 5 cans and 120 s on Normal', () => {
    expect(registry.get('vet-escape')).toBe(vetEscape);
    expect(vetEscape.verb).toBe('all');
    expect(vetEscape.survival).toBe(false);
    expect(VET_ESCAPE_BALANCE.normal.timeLimitSteps).toBe(120 * 60);
    expect(CAN_COUNT).toBe(5);
    expect(vetEscapeResult(createVetEscape(1, 'normal')).cansTotal).toBe(5);
    for (const d of DIFFICULTIES) {
      expect(() => {
        checkVetEscapeTuning(VET_ESCAPE_BALANCE[d]);
      }).not.toThrow();
    }
  });

  it('the vet clinic door, at the end of the street, opens at 10 cleared minigames', () => {
    const place = placeById('vet-clinic-door');
    expect(place.minigame).toBe('vet-escape');
    expect(place.gate).toBe(10);
  });

  it('three sections in order: clearing one starts the next at its door (the checkpoint)', () => {
    const s = createVetEscape(1, 'normal');
    expect(s.section).toBe(0);
    expect(s.room.kind).toBe('waiting');
    expect(catFeetX(s.cat)).toBe(WAITING_START_X);
    // Past every watcher's reach, the cat walks out of the waiting room.
    s.cat = createCat(WAITING_EXIT_X - 4, FLOOR_Y, WAITING_SOLIDS, { facing: 1 });
    const first = run(s, RIGHT, 10);
    expect(types(first)).toEqual(expect.arrayContaining(['sectionCleared', 'checkpoint']));
    expect(first.find((e) => e.type === 'checkpoint')).toMatchObject({ section: 'storeroom' });
    expect(s.room.kind).toBe('storeroom');
    expect(s.section).toBe(1);
    expect(s.tries).toEqual([1, 1, 0]);
    // The storeroom's far door leads to the corridor; its front door is the clear.
    const landing = shelfById('landing');
    s.cat = createCat(landing.x + 40, landing.top, STOREROOM_SOLIDS, { facing: 1 });
    run(s, RIGHT, 30);
    expect(s.room.kind).toBe('corridor');
    expect(s.section).toBe(2);
    const room = s.room;
    if (room.kind !== 'corridor') throw new Error('corridor');
    // An empty corridor: the trolley rolls to the door by itself.
    (room as { course: CorridorCourse }).course = { ...room.course, obstacles: [] };
    const end = run(s, NO_INPUT, 3000);
    expect(types(end)).toEqual(
      expect.arrayContaining(['doorReached', 'sectionCleared', 'escaped']),
    );
    expect(vetEscape.status(s)).toBe('cleared');
    expect(vetEscapeResult(s).cleared).toBe(true);
  });

  describe('1. waiting room: sneak past the receptionist and the pets (stealth by sight)', () => {
    it('a watcher whose meter fills catches the cat, and the section fails', () => {
      const s = parrotLooksAt(PARROT.x - 70);
      const events = run(s, NO_INPUT, 60);
      expect(types(events)).toContain('noticed');
      const caught = events.find((e) => e.type === 'caught');
      expect(caught).toMatchObject({ watcher: 'parrot' });
      const failed = events.find((e) => e.type === 'sectionFailed');
      expect(failed).toMatchObject({ section: 'waiting', cause: 'parrot' });
      expect(types(events)).toContain('setback');
      expect(s.phase).toBe('caught');
      expect(s.catches).toBe(1);
    });

    it('a crouched, still cat inside a hiding spot is not seen; the same cat standing is', () => {
      const bench = WAITING_SPOTS.find((x) => x.id === 'bench');
      if (bench === undefined) throw new Error('bench');
      const x = bench.cover.x + bench.cover.w / 2;
      const hidden = parrotLooksAt(x);
      const events = run(hidden, DOWN, 300);
      expect(types(events)).toContain('hid');
      expect(watcher(hidden, 'parrot').meter.level).toBe(0);
      expect(hidden.phase).toBe('play');
      // The parrot's cone does reach the bench: standing there the cat fills its meter.
      const standing = parrotLooksAt(x);
      run(standing, NO_INPUT, 30);
      expect(watcher(standing, 'parrot').meter.level).toBeGreaterThan(0);
    });

    it('every turn is telegraphed: the old cone still sees for the telegraph, then it flips', () => {
      const s = inSection(0);
      const t = tuningOf(s);
      if (s.room.kind !== 'waiting') throw new Error('waiting');
      const starts = new Map<string, number>();
      let turns = 0;
      for (let step = 1; step <= 3000; step++) {
        const before = s.room.watchers.map((w) => w.facing);
        for (const e of stepWatchers(s.room, t)) {
          if (e.type === 'turnStart') starts.set(e.watcher, step);
          if (e.type === 'turned') {
            expect(step - (starts.get(e.watcher) ?? -FOREVER), e.watcher).toBe(
              TURN_TELEGRAPH_STEPS,
            );
            turns++;
          }
        }
        s.room.watchers.forEach((w, i) => {
          // During the telegraph the cone looks the old way and still sees.
          if (w.action === 'turn') {
            expect(w.facing).toBe(before[i]);
            expect(coneOf(w, t)).not.toBeNull();
          }
        });
      }
      expect(turns).toBeGreaterThan(10);
    });

    it('the rabbit looks left only, sees nothing while it dozes, and its ears go up before it wakes', () => {
      const s = inSection(0);
      const t = tuningOf(s);
      if (s.room.kind !== 'waiting') throw new Error('waiting');
      let stirredAt = -1;
      let wakes = 0;
      for (let step = 1; step <= 4000; step++) {
        for (const e of stepWatchers(s.room, t)) {
          if (e.type === 'stirred') stirredAt = step;
          if (e.type === 'woke') {
            expect(step - stirredAt).toBe(RABBIT_STIR_STEPS);
            wakes++;
          }
        }
        const rabbit = watcher(s, 'rabbit');
        expect(rabbit.facing).toBe(RABBIT_FACING);
        const cone = coneOf(rabbit, t);
        if (rabbit.action === 'doze' || rabbit.action === 'stir') expect(cone).toBeNull();
        else expect(cone).not.toBeNull();
      }
      expect(wakes).toBeGreaterThan(3);
    });

    it('the counter hides the floor just in front of it from the receptionist, not a cat on top', () => {
      const t = VET_ESCAPE_BALANCE.normal;
      const cone = createCone({ x: RECEPTIONIST.x, y: RECEPTIONIST.eyeY }, -1, t.receptionist.cone);
      const seen = (x: number, y: number): boolean => {
        const cat = createCat(x, y, WAITING_SOLIDS, { facing: 1 });
        return (
          observe(cone, hiderOf(cat), { level: 'exposed', spot: null }, WAITING_OCCLUDERS) !== null
        );
      };
      expect(seen(COUNTER.x - 4, FLOOR_Y)).toBe(false);
      expect(seen(COUNTER.x + 16, COUNTER_TOP_Y)).toBe(true);
      // Farther along the floor she sees over the counter.
      expect(seen(RECEPTIONIST.x - 150, FLOOR_Y)).toBe(true);
    });

    it("the watchers' schedules never depend on the cat", () => {
      const a = inSection(0);
      const b = inSection(0);
      for (let i = 0; i < 1500; i++) {
        stepVetEscape(a, NO_INPUT);
        stepVetEscape(b, i % 90 < 45 ? DOWN : RIGHT);
        if (b.section !== 0 || b.phase !== 'play' || a.phase !== 'play') break;
        const schedule = (s: VetEscapeState): unknown =>
          waitingOf(s).map(({ facing, action, phase, phaseStep }) => [
            facing,
            action,
            phase,
            phaseStep,
          ]);
        expect(schedule(b)).toEqual(schedule(a));
      }
    });
  });

  describe('2. storeroom: across the shelves while boxes fall (jump)', () => {
    it('a box wobbles for the warning time before it falls, and only a falling box can hit', () => {
      const s = inSection(1);
      const t = tuningOf(s);
      if (s.room.kind !== 'storeroom') throw new Error('storeroom');
      const room = s.room;
      expect(room.boxes.map((b) => b.shelf)).toEqual(t.boxShelves);
      const wobbled = new Map<string, number>();
      let falls = 0;
      for (let step = 1; step <= 3000; step++) {
        for (const b of room.boxes) {
          const e = stepBox(b, room.seed, t);
          if (e?.type === 'boxWobble') wobbled.set(b.shelf, step);
          if (e?.type === 'boxFall') {
            expect(step - (wobbled.get(b.shelf) ?? -FOREVER)).toBe(t.boxWarnSteps);
            falls++;
          }
          expect(boxHitRect(b) === null).toBe(b.phase !== 'falling');
        }
      }
      expect(falls).toBeGreaterThan(5);
    });

    it('a falling box that hits the cat catches it; beside the box strip the cat is safe', () => {
      const shelf = shelfById('b');
      const strip = boxColumn(shelf);
      const fall = (feetX: number): Stamped[] => {
        const s = inSection(1);
        if (s.room.kind !== 'storeroom') throw new Error('storeroom');
        s.room.boxes = s.room.boxes.filter((b) => b.shelf === 'b');
        const box = s.room.boxes[0];
        if (box === undefined) throw new Error('box b');
        box.phase = 'wobble';
        box.phaseStep = 0;
        box.phaseLength = 1;
        s.cat = createCat(feetX, shelf.top, STOREROOM_SOLIDS, { facing: 1 });
        return run(s, NO_INPUT, 60);
      };
      const hit = fall((strip.left + strip.right) / 2);
      expect(hit.find((e) => e.type === 'sectionFailed')).toMatchObject({
        section: 'storeroom',
        cause: 'box',
      });
      const beside = fall(strip.right + CAT_WIDTH / 2 + 1);
      expect(types(beside)).toContain('boxLanded');
      expect(types(beside)).not.toContain('sectionFailed');
      expect(BOX_SIZE).toBeLessThan(shelf.w - 2 * CAT_WIDTH);
    });

    it('touching the storeroom floor is a catch', () => {
      const s = inSection(1);
      if (s.room.kind !== 'storeroom') throw new Error('storeroom');
      s.room.boxes = [];
      // Walking off the doorstep without jumping drops the cat to the floor.
      const events = run(s, RIGHT, 120);
      expect(events.find((e) => e.type === 'sectionFailed')).toMatchObject({ cause: 'floor' });
    });

    it('every gap between two units is a jump within the cat’s reach', () => {
      for (let i = 0; i + 1 < SHELVES.length; i++) {
        const from = SHELVES[i];
        const to = SHELVES[i + 1];
        if (from === undefined || to === undefined) continue;
        const s = inSection(1);
        if (s.room.kind !== 'storeroom') throw new Error('storeroom');
        s.room.boxes = [];
        s.cat = createCat(from.x + from.w - CAT_WIDTH / 2 - 8, from.top, STOREROOM_SOLIDS, {
          facing: 1,
        });
        // A short run-up, a full jump holding right, then stop.
        let jumped = false;
        for (let step = 0; step < 90 && s.phase === 'play' && s.section === 1; step++) {
          const edge = catFeetX(s.cat) >= from.x + from.w - CAT_WIDTH / 2 - 1;
          const press = edge && !jumped;
          if (press) jumped = true;
          const airborne = jumped && !s.cat.body.grounded;
          stepVetEscape(s, {
            ...NO_INPUT,
            right: !jumped || airborne || press,
            up: jumped,
            jumpPressed: press,
          });
          if (jumped && s.cat.body.grounded && !press) break;
        }
        expect(s.phase, `${from.id} → ${to.id}`).toBe('play');
        if (s.section === 1) {
          expect(s.cat.body.y + s.cat.body.h, `${from.id} → ${to.id}`).toBe(to.top);
        }
      }
    });
  });

  describe('3. corridor: dash to the front door as an auto-runner', () => {
    it('the trolley rolls by itself at the cruising speed; right pushes and left brakes within the band', () => {
      const t = VET_ESCAPE_BALANCE.normal;
      const roll = (input: GameInput): number => {
        const s = inSection(2);
        if (s.room.kind !== 'corridor') throw new Error('corridor');
        (s.room as { course: CorridorCourse }).course = { ...s.room.course, obstacles: [] };
        run(s, input, 100);
        return s.room.trolley.speed;
      };
      expect(roll(NO_INPUT)).toBeCloseTo(t.band.cruise, 6);
      expect(roll(RIGHT)).toBeCloseTo(t.band.max, 6);
      expect(roll({ ...NO_INPUT, left: true })).toBeCloseTo(t.band.min, 6);
      expect(RIDE.seat).toBeGreaterThan(0);
    });

    it('touching a bucket, a sign or a lamp is a catch; a hop clears a bucket, ducking passes a lamp', () => {
      const withOne = (kind: 'bucket' | 'sign' | 'lamp'): VetEscapeState => {
        const s = inSection(2);
        if (s.room.kind !== 'corridor') throw new Error('corridor');
        const course = s.room.course.obstacles.find((o) => o.kind === kind);
        if (course === undefined) throw new Error(`no ${kind} on this corridor`);
        const obstacle = { ...course, id: 0 };
        (s.room as { course: CorridorCourse }).course = { ...s.room.course, obstacles: [obstacle] };
        return s;
      };
      for (const kind of ['bucket', 'sign', 'lamp'] as const) {
        const s = withOne(kind);
        const events = run(s, NO_INPUT, 2000);
        expect(
          events.find((e) => e.type === 'sectionFailed'),
          kind,
        ).toMatchObject({
          section: 'corridor',
          cause: kind,
        });
      }
      const ducked = withOne('lamp');
      const passed = run(ducked, DOWN, 2000);
      expect(types(passed)).not.toContain('sectionFailed');
      expect(types(passed)).toContain('escaped');
      const hopped = withOne('bucket');
      const obstacle =
        hopped.room.kind === 'corridor' ? hopped.room.course.obstacles[0] : undefined;
      if (obstacle === undefined) throw new Error('bucket');
      // Roll up to it, then hop in the middle of the window that clears it.
      while (hopped.room.kind === 'corridor' && obstacle.rect.x - trolleyFront(hopped.room) > 100) {
        stepVetEscape(hopped, NO_INPUT);
      }
      const window = hopWindow(hopped, obstacle.rect.x + obstacle.rect.w);
      expect(window).not.toBeNull();
      const wait = window === null ? 0 : Math.floor((window[0] + window[1]) / 2);
      run(hopped, NO_INPUT, wait);
      stepVetEscape(hopped, { ...NO_INPUT, up: true, jumpPressed: true });
      const rest = run(hopped, { ...NO_INPUT, up: true }, 2000);
      expect(types(rest)).not.toContain('sectionFailed');
      expect(types(rest)).toContain('escaped');
    });

    it('seeded corridors always leave a passable line', () => {
      for (const d of DIFFICULTIES) {
        const t = VET_ESCAPE_BALANCE[d];
        for (let seed = 1; seed <= 8; seed++) {
          const s = inSection(2, d, seed);
          if (s.room.kind !== 'corridor') throw new Error('corridor');
          const { obstacles, doorX } = s.room.course;
          for (let i = 1; i < obstacles.length; i++) {
            const a = obstacles[i - 1];
            const b = obstacles[i];
            if (a !== undefined && b !== undefined) {
              expect(b.rect.x - (a.rect.x + a.rect.w)).toBeGreaterThanOrEqual(
                Math.min(t.gap[0], t.comboSpacing),
              );
            }
          }
          expect(doorX).toBeGreaterThan(obstacles.at(-1)?.rect.x ?? 0);
          const player = vetEscapeBot.player('perfect', seed);
          for (let i = 0; i < 4000 && s.phase === 'play'; i++) stepVetEscape(s, player(s));
          expect(s.phase, `${d} seed ${seed}`).toBe('cleared');
          expect(s.catches, `${d} seed ${seed}`).toBe(0);
        }
      }
    }, 30_000);
  });

  it('a failure in section 2 restarts section 2, not the whole attempt, until time runs out', () => {
    const attempt = createAttempt(vetEscape, 'normal', 3);
    const s = attempt.state;
    // Out of the waiting room by its own door, then into the storeroom.
    s.cat = createCat(WAITING_EXIT_X, FLOOR_Y, WAITING_SOLIDS, { facing: 1 });
    stepAttempt(attempt, RIGHT);
    expect(s.section).toBe(1);
    s.cans[0] = true; // a can from the waiting room
    const restarts: number[] = [];
    let fails = 0;
    // Walking straight off the doorstep: the floor, again and again.
    while (attempt.status === 'running') {
      for (const e of stepAttempt(attempt, RIGHT)) {
        if (e.type === 'sectionFailed') {
          fails++;
          expect(e).toMatchObject({ section: 'storeroom', cause: 'floor' });
        }
        if (e.type === 'sectionRestart') {
          restarts.push(s.steps);
          expect(e).toMatchObject({ section: 'storeroom' });
          // Back on the doorstep of the storeroom, not in the waiting room.
          expect(s.section).toBe(1);
          expect(s.room.kind).toBe('storeroom');
          expect(catFeetX(s.cat)).toBe(shelfById('doorstep').x + 24);
          expect(s.cans[0]).toBe(true);
        }
      }
    }
    expect(fails).toBeGreaterThan(5);
    expect(restarts.length).toBeGreaterThanOrEqual(fails - 1);
    expect(s.tries[0]).toBe(1);
    expect(s.tries[1]).toBe(restarts.length + 1);
    const result = attemptResult(attempt);
    expect(result).toEqual(expect.objectContaining({ status: 'failed', endReason: 'timeOut' }));
    expect(result.score).toBe(fails);
    expect(result.cans).toBe(1);
  });

  it('a section that starts again rolls its watchers and boxes afresh; the corridor stays the same', () => {
    expect(roomSeed(1, 0, 2)).not.toBe(roomSeed(1, 0, 1));
    expect(roomSeed(1, 1, 2)).not.toBe(roomSeed(1, 1, 1));
    expect(roomSeed(1, 1, 2)).toBe(roomSeed(1, 1, 2));
    const t = VET_ESCAPE_BALANCE.normal;
    const corridor = (tryNo: number): unknown => {
      const { room } = startSection(1, t, 2, tryNo);
      return room.kind === 'corridor' ? room.course : null;
    };
    expect(corridor(2)).toEqual(corridor(1));
    // After the reaction, the caught cat is back at the waiting room's door with empty meters.
    const s = parrotLooksAt(PARROT.x - 70);
    run(s, NO_INPUT, 60);
    expect(s.phase).toBe('caught');
    const restart = run(s, NO_INPUT, CAUGHT_STEPS);
    expect(types(restart)).toContain('sectionRestart');
    expect(s.phase).toBe('play');
    expect(s.tries[0]).toBe(2);
    expect(catFeetX(s.cat)).toBe(WAITING_START_X);
    expect(waitingOf(s).every((w) => w.meter.level === 0)).toBe(true);
    if (s.room.kind === 'waiting') expect(s.room.seed).toBe(roomSeed(1, 0, 2));
  });

  it('five cans, two per room and one in the corridor, each reached by a move of its section', () => {
    expect(ROOM_CANS.filter((c) => c.section === 'waiting')).toHaveLength(2);
    expect(ROOM_CANS.filter((c) => c.section === 'storeroom')).toHaveLength(2);
    expect(CORRIDOR_CAN).toBe(ROOM_CANS.length);
    /** A full jump from feet `x` on `ground` (holding right or not): the cans it picks up. */
    const reach = (section: 0 | 1, x: number, ground: number, right: boolean): number[] => {
      const s = inSection(section);
      if (s.room.kind === 'storeroom') s.room.boxes = [];
      if (s.room.kind === 'waiting') {
        for (const w of s.room.watchers) freeze(w, w.facing, 'doze');
      }
      s.cat = createCat(x, ground, section === 0 ? WAITING_SOLIDS : STOREROOM_SOLIDS, {
        facing: 1,
      });
      const events = run(s, { ...NO_INPUT, up: true, right, jumpPressed: true }, 1);
      events.push(...run(s, { ...NO_INPUT, up: true, right }, 40));
      return events.flatMap((e) => (e.type === 'canCollected' ? [e.index] : []));
    };
    const [counter, floor, gap, high] = ROOM_CANS;
    if (counter === undefined || floor === undefined || gap === undefined || high === undefined) {
      throw new Error('cans');
    }
    // Up onto the reception counter, and on the floor in front of the rabbit.
    expect(reach(0, counter.x, FLOOR_Y, false)).toContain(0);
    expect(reach(0, floor.x, FLOOR_Y, false)).toContain(1);
    // Over the gap before unit c: a jump from the end of unit b.
    const b = shelfById('b');
    const takeoffs = Array.from({ length: 30 }, (_, i) => b.x + b.w - CAT_WIDTH / 2 - i);
    expect(takeoffs.some((x) => reach(1, x, b.top, true).includes(2))).toBe(true);
    // High over the middle of unit d, in its box strip.
    const d = shelfById('d');
    expect(high.x).toBeGreaterThanOrEqual(boxColumn(d).left);
    expect(high.x).toBeLessThanOrEqual(boxColumn(d).right);
    expect(reach(1, high.x, d.top, false)).toContain(3);
    // The corridor's can: only a full hop reaches it.
    const hopAfter = (delay: number, full: boolean): boolean => {
      const s = inSection(2);
      if (s.room.kind !== 'corridor') throw new Error('corridor');
      (s.room as { course: CorridorCourse }).course = { ...s.room.course, obstacles: [] };
      run(s, NO_INPUT, delay);
      const events = run(s, { ...NO_INPUT, up: true, jumpPressed: true }, 1);
      events.push(...run(s, { ...NO_INPUT, up: full }, 40));
      return events.some((e) => e.type === 'canCollected' && e.index === CORRIDOR_CAN);
    };
    const corridor = inSection(2);
    if (corridor.room.kind !== 'corridor') throw new Error('corridor');
    const steps = Math.ceil((corridor.room.course.can.x - trolleyFront(corridor.room)) / 2.4);
    const delays = Array.from({ length: 60 }, (_, i) => Math.max(0, steps - 50 + i));
    expect(delays.some((dl) => hopAfter(dl, true))).toBe(true);
    expect(delays.some((dl) => hopAfter(dl, false))).toBe(false);
  });

  it('collected cans stay collected after a catch', () => {
    const s = parrotLooksAt(PARROT.x - 70);
    s.cans[1] = true;
    run(s, NO_INPUT, 60 + CAUGHT_STEPS);
    expect(s.tries[0]).toBe(2);
    expect(vetEscapeResult(s).cans).toBe(1);
  });

  it('mastery is a clear with no catch within the target time', () => {
    const t = VET_ESCAPE_BALANCE.normal;
    const s = createVetEscape(1, 'normal');
    s.phase = 'cleared';
    s.steps = t.masterySteps;
    expect(vetEscapeResult(s).mastery).toBe(true);
    s.steps = t.masterySteps + 1;
    expect(vetEscapeResult(s).mastery).toBe(false);
    s.steps = t.masterySteps;
    s.catches = 1;
    expect(vetEscapeResult(s).mastery).toBe(false);
    expect(vetEscapeResult(s).score).toBe(1);
    s.catches = 0;
    s.phase = 'play';
    expect(vetEscapeResult(s).mastery).toBe(false);
  });

  it('progress counts a third per section; the hash leaves out the corridor’s course', () => {
    expect(vetEscapeProgress(createVetEscape(1, 'normal'))).toBe(0);
    const store = inSection(1);
    expect(vetEscapeProgress(store)).toBeGreaterThanOrEqual(1 / 3);
    expect(vetEscapeProgress(store)).toBeLessThan(2 / 3);
    const a = inSection(2);
    const b = inSection(2);
    expect(vetEscapeProgress(a)).toBeGreaterThanOrEqual(2 / 3);
    if (b.room.kind === 'corridor') {
      (b.room as { course: CorridorCourse }).course = { ...b.room.course, obstacles: [] };
    }
    expect(hashVetEscape(b)).toBe(hashVetEscape(a));
    b.cans[0] = true;
    expect(hashVetEscape(b)).not.toBe(hashVetEscape(a));
  });

  it('every event type is listed for the view', () => {
    const seen = new Set<string>();
    for (const d of DIFFICULTIES) {
      const attempt = createAttempt(vetEscape, d, 2);
      const player = vetEscapeBot.player('reasonable', 2);
      while (attempt.status === 'running') {
        for (const e of stepAttempt(attempt, player(attempt.state))) seen.add(e.type);
      }
    }
    seen.delete('attemptEnded');
    seen.delete('timeLost');
    for (const type of seen) expect(VET_ESCAPE_EVENT_TYPES).toContain(type);
  }, 30_000);

  it('refuses a broken balance table', () => {
    const t = VET_ESCAPE_BALANCE.normal;
    expect(() => {
      checkVetEscapeTuning({ ...t, timeLimitSteps: 0 });
    }).toThrow();
    expect(() => {
      checkVetEscapeTuning({ ...t, parrot: { ...t.parrot, look: [5, 10] } });
    }).toThrow();
    expect(() => {
      checkVetEscapeTuning({ ...t, boxWarnSteps: 0 });
    }).toThrow();
    expect(() => {
      checkVetEscapeTuning({ ...t, band: { min: 3, cruise: 2, max: 4 } });
    }).toThrow();
    expect(() => {
      checkVetEscapeTuning({ ...t, boxShelves: ['a', 'a'] });
    }).toThrow();
  });

  it('the rabbit and the receptionist sit where the art puts them, inside the waiting room', () => {
    for (const def of [PARROT, RECEPTIONIST, RABBIT]) {
      expect(def.x).toBeGreaterThan(WAITING_START_X);
      expect(def.x).toBeLessThan(WAITING_EXIT_X);
      expect(def.eyeY).toBeLessThan(FLOOR_Y);
    }
    expect(RECEPTIONIST.x).toBeGreaterThan(COUNTER.x);
    expect(RECEPTIONIST.x).toBeLessThan(COUNTER.x + COUNTER.w);
  });
});
