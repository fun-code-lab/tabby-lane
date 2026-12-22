// One test per rule of FR-17 (Strike a Pose), plus the two named in PLAN P4.S4. Positions and
// numbers come from `world.ts` and `balance/plush-shop.ts`, so tuning does not break the tests.
import { describe, expect, it } from 'vitest';
import { plushShopBot } from '../../../../tests/support/bots/plush-shop';
import { playBot } from '../../../../tests/support/ladder';
import { allEvents, runAttempt } from '../../../../tests/support/run-attempt';
import { DIFFICULTIES } from '../../balance/difficulty';
import type { PlushShopBalance } from '../../balance/plush-shop';
import { CAN_PAW_STEPS, PLUSH_SHOP_BALANCE, SUSPICION_LIMIT } from '../../balance/plush-shop';
import { createAttempt, stepAttempt } from '../../framework/attempt';
import { registry } from '../../framework/registry';
import type { GameInput } from '../../game-input';
import { NO_INPUT } from '../../game-input';
import type { ClerkEvent, ClerkPhase, Pose, PlushShopEvent, PlushShopState } from '.';
import {
  CANS,
  checkPlushShopTuning,
  createClerk,
  createPlushShop,
  inputFor,
  plushShop,
  PLUSH_SHOP_EVENT_TYPES,
  plushShopProgress,
  plushShopResult,
  plushShopTension,
  poseAt,
  poseOf,
  POSES,
  rollSections,
  SECTION_COUNT,
  SECTION_W,
  sectionAt,
  START_X,
  stepClerk,
  stepPlushShop,
  STOCKROOM_X,
  tuningOf,
} from '.';

const RIGHT: GameInput = { ...NO_INPUT, right: true };
const LEFT: GameInput = { ...NO_INPUT, left: true };

type Stamped = PlushShopEvent & { readonly step: number };

/** Steps `s` with `input` `steps` times; every event, stamped with the state's step. */
function run(s: PlushShopState, input: GameInput, steps: number): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < steps; i++) {
    for (const e of stepPlushShop(s, input)) events.push({ ...e, step: s.steps });
  }
  return events;
}

/** Steps `s` with `input` until the clerk is about to enter `phase` on the next step. */
function runUntilBefore(s: PlushShopState, phase: ClerkPhase, input: GameInput): Stamped[] {
  const events: Stamped[] = [];
  for (let i = 0; i < 10_000; i++) {
    const { clerk } = s;
    const next: ClerkPhase =
      clerk.phase === 'humming' ? 'warning' : clerk.phase === 'warning' ? 'looking' : 'humming';
    if (clerk.phaseStep + 1 >= clerk.length && next === phase) return events;
    events.push(...run(s, input, 1));
  }
  throw new Error(`the clerk never reached ${phase}`);
}

const ofType = <T extends PlushShopEvent['type']>(
  events: readonly Stamped[],
  type: T,
): (Extract<PlushShopEvent, { type: T }> & { step: number })[] =>
  events.filter((e) => e.type === type) as (Extract<PlushShopEvent, { type: T }> & {
    step: number;
  })[];

/** A pose other than `pose`. */
const otherThan = (pose: Pose): Pose => POSES.find((p) => p !== pose) ?? 'sit';

/** A shop where the clerk never turns round (rules that have nothing to do with her). */
function quietShop(seed = 1): PlushShopState {
  const s = createPlushShop(seed, 'normal');
  s.clerk.length = 1_000_000;
  return s;
}

describe('plush-shop rules (FR-17)', () => {
  it('is registered as the freeze minigame of the toy shop window', () => {
    expect(registry.get('plush-shop')).toBe(plushShop);
    expect(plushShop.verb).toBe('freeze');
    expect(plushShop.survival).toBe(false);
    expect(PLUSH_SHOP_BALANCE.normal.timeLimitSteps).toBe(50 * 60);
  });

  it('the cat walks along the window and reaching the stockroom door clears it', () => {
    const s = quietShop();
    expect(s.cat.x).toBe(START_X);
    let last = s.cat.x;
    let events: Stamped[] = [];
    for (let i = 0; i < 2000 && s.phase === 'play'; i++) {
      events = events.concat(run(s, RIGHT, 1));
      expect(s.cat.x).toBeGreaterThanOrEqual(last);
      last = s.cat.x;
    }
    expect(s.phase).toBe('cleared');
    expect(s.cat.x).toBeGreaterThanOrEqual(STOCKROOM_X);
    expect(ofType(events, 'stockroomReached')).toHaveLength(1);
    expect(plushShopResult(s)).toEqual(expect.objectContaining({ cleared: true, mastery: true }));
    // Once cleared, nothing moves.
    expect(run(s, RIGHT, 10)).toEqual([]);
  });

  it('the humming stops for the warning time before every look', () => {
    for (const difficulty of DIFFICULTIES) {
      const tuning = PLUSH_SHOP_BALANCE[difficulty];
      for (let seed = 1; seed <= 5; seed++) {
        const clerk = createClerk(seed, tuning);
        const events: (ClerkEvent & { step: number })[] = [];
        for (let step = 1; step <= 4000; step++) {
          const cue = { pose: 'sit' as const, section: 0 };
          for (const e of stepClerk(clerk, seed, tuning, () => cue)) events.push({ ...e, step });
        }
        const looks = events.filter((e) => e.type === 'look');
        const stops = events.filter((e) => e.type === 'humStop');
        const ends = events.filter((e) => e.type === 'lookEnd');
        expect(looks.length).toBeGreaterThan(5);
        looks.forEach((look, i) => {
          // The humming stopped exactly `warningSteps` before this look, and never in between.
          expect(stops[i]?.step).toBe(look.step - tuning.warningSteps);
          expect(stops[i]?.look).toBe(look.look);
          // She looks for `lookSteps`, then hums again for a time within `humSteps`.
          const end = ends[i];
          if (end !== undefined) expect(end.step).toBe(look.step + tuning.lookSteps);
          const nextStop = stops[i + 1];
          if (end !== undefined && nextStop !== undefined) {
            const hum = nextStop.step - end.step;
            expect(hum).toBeGreaterThanOrEqual(tuning.humSteps[0]);
            expect(hum).toBeLessThanOrEqual(tuning.humSteps[1]);
          }
        });
        // The first humming too.
        const first = stops[0]?.step ?? 0;
        expect(first).toBeGreaterThanOrEqual(tuning.humSteps[0]);
        expect(first).toBeLessThanOrEqual(tuning.humSteps[1]);
      }
    }
  });

  it('the clerk turns on a timer of her own: what the cat does never changes it', () => {
    const timeline = (input: GameInput): string[] => {
      const s = createPlushShop(7, 'relaxed');
      s.suspicion = -100; // she never catches this cat, so the attempt runs on
      const events = run(s, input, 1500);
      return events
        .filter((e) => e.type === 'humStop' || e.type === 'look' || e.type === 'lookEnd')
        .map((e) => `${e.type}@${e.step}`);
    };
    const still = timeline(NO_INPUT);
    expect(still.length).toBeGreaterThan(6);
    expect(timeline(inputFor('lie'))).toEqual(still);
    expect(timeline(LEFT)).toEqual(still);
  });

  it('when she looks, the cue is the pose of the plushies around the cat', () => {
    for (const section of [0, 4, 9, SECTION_COUNT - 1]) {
      const s = createPlushShop(3, 'normal');
      // Near the left edge of the section: the middle of the last one is past the stockroom door.
      s.cat.x = section * SECTION_W + 12;
      expect(s.cat.x).toBeLessThan(STOCKROOM_X);
      const events = runUntilBefore(s, 'looking', NO_INPUT).concat(run(s, NO_INPUT, 1));
      const [look] = ofType(events, 'look');
      expect(look?.section).toBe(section);
      expect(look?.pose).toBe(s.sections[section]);
      expect(s.clerk.cue).toBe(poseAt(s, s.cat.x));
    }
  });

  it('every section of plushies has a pose rolled from the seed, never its neighbour’s', () => {
    expect(rollSections(5)).toEqual(rollSections(5));
    const all = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const poses = rollSections(seed);
      all.add(poses.join());
      expect(poses).toHaveLength(SECTION_COUNT);
      poses.forEach((p, i) => {
        expect(POSES).toContain(p);
        if (i > 0) expect(p).not.toBe(poses[i - 1]);
      });
      expect(new Set(poses).size).toBe(POSES.length);
    }
    expect(all.size).toBeGreaterThan(15);
    expect(createPlushShop(5, 'challenge').sections).toEqual(rollSections(5));
    expect(sectionAt(-5)).toBe(0);
    expect(sectionAt(99_999)).toBe(SECTION_COUNT - 1);
  });

  it('up sits, down lies and action raises a paw, only while held; a pose stops the cat at once', () => {
    expect(poseOf(NO_INPUT)).toBe('stand');
    expect(poseOf({ ...NO_INPUT, up: true })).toBe('sit');
    expect(poseOf({ ...NO_INPUT, down: true })).toBe('lie');
    expect(poseOf({ ...NO_INPUT, action: true })).toBe('paw');
    for (const pose of POSES) expect(poseOf(inputFor(pose))).toBe(pose);

    const s = quietShop();
    run(s, RIGHT, 30);
    expect(s.cat.vx).toBeGreaterThan(0);
    const x = s.cat.x;
    const events = run(s, { ...RIGHT, down: true }, 20);
    expect(s.cat.pose).toBe('lie');
    expect(s.cat.x).toBe(x);
    expect(s.cat.vx).toBe(0);
    expect(s.cat.moved).toBe(false);
    expect(ofType(events, 'posed')).toEqual([{ type: 'posed', pose: 'lie', x, step: 31 }]);
    // Changing pose is one more `posed`; letting go stands the cat up again.
    expect(ofType(run(s, inputFor('sit'), 1), 'posed')).toHaveLength(1);
    run(s, NO_INPUT, 1);
    expect(s.cat.pose).toBe('stand');
    run(s, RIGHT, 5);
    expect(s.cat.x).toBeGreaterThan(x);
  });

  it('the right pose held still during a look adds no suspicion; a wrong one adds 1', () => {
    for (const difficulty of DIFFICULTIES) {
      const right = createPlushShop(11, difficulty);
      runUntilBefore(right, 'looking', NO_INPUT);
      const cue = poseAt(right, right.cat.x);
      const fooled = runUntilBefore(right, 'humming', inputFor(cue)).concat(
        run(right, inputFor(cue), 1),
      );
      expect(right.suspicion).toBe(0);
      expect(ofType(fooled, 'suspicion')).toEqual([]);
      expect(ofType(fooled, 'lookEnd')).toEqual([
        expect.objectContaining({ look: 0, fooled: true }),
      ]);

      const wrong = createPlushShop(11, difficulty);
      runUntilBefore(wrong, 'looking', NO_INPUT);
      const pose = otherThan(cue);
      const seen = runUntilBefore(wrong, 'humming', inputFor(pose)).concat(
        run(wrong, inputFor(pose), 1),
      );
      // Wrong for the whole look, still only +1.
      expect(wrong.suspicion).toBe(1);
      expect(ofType(seen, 'suspicion')).toEqual([
        expect.objectContaining({ level: 1, reason: 'pose' }),
      ]);
      expect(ofType(seen, 'lookEnd')).toEqual([
        expect.objectContaining({ look: 0, fooled: false }),
      ]);
    }
  });

  it('the pose must be held from the end of the pose window to the end of the look', () => {
    const window = tuningOf(createPlushShop(11, 'normal')).poseWindowSteps;
    const late = (standFor: number): number => {
      const s = createPlushShop(11, 'normal');
      runUntilBefore(s, 'looking', NO_INPUT);
      const cue = poseAt(s, s.cat.x);
      run(s, NO_INPUT, standFor);
      runUntilBefore(s, 'humming', inputFor(cue));
      run(s, inputFor(cue), 1);
      return s.suspicion;
    };
    // Standing through the first `window` steps of the look is fine; one step more is not.
    expect(late(window)).toBe(0);
    expect(late(window + 1)).toBe(1);
    // Letting go of the pose before the look ends is seen too.
    const s = createPlushShop(11, 'normal');
    runUntilBefore(s, 'looking', NO_INPUT);
    const cue = poseAt(s, s.cat.x);
    run(s, inputFor(cue), tuningOf(s).lookSteps - 1);
    expect(s.suspicion).toBe(0);
    const events = run(s, NO_INPUT, 1);
    expect(s.suspicion).toBe(1);
    expect(ofType(events, 'suspicion')[0]?.reason).toBe('pose');
  });

  it('moving while she looks adds 1 suspicion, once a look; walking while she hums is never seen', () => {
    const s = createPlushShop(2, 'normal');
    // Walking through the humming and the warning: nothing.
    const before = runUntilBefore(s, 'looking', RIGHT);
    expect(ofType(before, 'humStop')).toHaveLength(1);
    expect(s.suspicion).toBe(0);
    // Walking on through the look: seen on its first step, and only once.
    const during = runUntilBefore(s, 'humming', RIGHT);
    expect(s.suspicion).toBe(1);
    const [sus] = ofType(during, 'suspicion');
    expect(sus?.reason).toBe('moved');
    expect(sus?.step).toBe(ofType(during, 'look')[0]?.step);

    // Letting go of the direction as she turns is too late: the cat slides, and she sees it.
    const slide = createPlushShop(2, 'normal');
    runUntilBefore(slide, 'looking', RIGHT);
    expect(slide.cat.vx).toBeGreaterThan(0);
    const slid = run(slide, NO_INPUT, 1);
    expect(slide.cat.moved).toBe(true);
    expect(ofType(slid, 'suspicion')).toEqual([expect.objectContaining({ reason: 'moved' })]);
  });

  it('a third suspicion is caught: the attempt fails', () => {
    const s = createPlushShop(4, 'normal');
    s.suspicion = SUSPICION_LIMIT - 1;
    const events = runUntilBefore(s, 'looking', RIGHT).concat(run(s, RIGHT, 1));
    expect(s.suspicion).toBe(SUSPICION_LIMIT);
    expect(s.phase).toBe('caught');
    expect(ofType(events, 'caught')).toHaveLength(1);
    expect(plushShop.status(s)).toBe('failed');
    expect(plushShopResult(s)).toEqual(expect.objectContaining({ cleared: false, mastery: false }));
    expect(run(s, RIGHT, 10)).toEqual([]);

    // Through the attempt frame: standing in the open is seen on three looks, then caught.
    const attempt = createAttempt(plushShop, 'relaxed', 4);
    const seen: string[] = [];
    while (attempt.status === 'running') {
      for (const e of stepAttempt(attempt, NO_INPUT)) seen.push(e.type);
    }
    expect(attempt.status).toBe('failed');
    expect(attempt.endReason).toBe('failure');
    expect(seen.filter((t) => t === 'suspicion')).toHaveLength(SUSPICION_LIMIT);
    expect(seen.filter((t) => t === 'look')).toHaveLength(SUSPICION_LIMIT);
  });

  it('three cans stand on stands: a paw kept raised under one knocks it down', () => {
    expect(CANS).toHaveLength(3);
    for (const can of CANS) {
      expect(can.x).toBeGreaterThan(START_X);
      expect(can.x).toBeLessThan(STOCKROOM_X);
    }
    const s = quietShop();
    const can = CANS[0];
    if (can === undefined) throw new Error('no can');
    // Walking under it takes nothing.
    s.cat.x = can.x - 20;
    run(s, RIGHT, 30);
    expect(s.cans).toEqual([false, false, false]);
    // A paw raised away from it takes nothing.
    s.cat.x = can.x - 40;
    s.cat.vx = 0;
    run(s, inputFor('paw'), CAN_PAW_STEPS * 2);
    expect(s.cans[0]).toBe(false);
    // A paw kept raised under it for `CAN_PAW_STEPS`; a lowered paw starts again.
    s.cat.x = can.x;
    run(s, inputFor('paw'), CAN_PAW_STEPS - 1);
    run(s, NO_INPUT, 1);
    run(s, inputFor('paw'), CAN_PAW_STEPS - 1);
    expect(s.cans[0]).toBe(false);
    const events = run(s, inputFor('paw'), 1);
    expect(s.cans[0]).toBe(true);
    expect(ofType(events, 'canCollected')).toEqual([
      expect.objectContaining({ index: 0, x: can.x, y: can.y }),
    ]);
    // Only once.
    expect(ofType(run(s, inputFor('paw'), CAN_PAW_STEPS * 2), 'canCollected')).toEqual([]);
    expect(plushShopResult(s).cans).toBe(1);
  });

  it('mastery is clearing with no suspicion', () => {
    const s = quietShop();
    run(s, RIGHT, 2000);
    expect(plushShopResult(s).mastery).toBe(true);
    const seen = quietShop();
    seen.suspicion = 1;
    run(seen, RIGHT, 2000);
    expect(plushShopResult(seen)).toEqual(
      expect.objectContaining({ cleared: true, mastery: false, score: 1 }),
    );
    const notThere = quietShop();
    expect(plushShopResult(notThere).mastery).toBe(false);
  });

  it('difficulty changes the warning time, the pose window and how often she turns', () => {
    const { relaxed, normal, challenge } = PLUSH_SHOP_BALANCE;
    const pairs: [PlushShopBalance, PlushShopBalance][] = [
      [relaxed, normal],
      [normal, challenge],
    ];
    for (const [easier, harder] of pairs) {
      expect(harder.warningSteps).toBeLessThan(easier.warningSteps);
      expect(harder.poseWindowSteps).toBeLessThan(easier.poseWindowSteps);
      expect(harder.humSteps[0]).toBeLessThanOrEqual(easier.humSteps[0]);
      expect(harder.humSteps[1]).toBeLessThan(easier.humSteps[1]);
    }
    for (const difficulty of DIFFICULTIES) {
      expect(() => {
        checkPlushShopTuning(PLUSH_SHOP_BALANCE[difficulty]);
      }).not.toThrow();
    }
  });

  it('a broken balance table is refused', () => {
    const ok = PLUSH_SHOP_BALANCE.normal;
    const broken: PlushShopBalance[] = [
      { ...ok, humSteps: [0, 10] },
      { ...ok, humSteps: [50, 40] },
      { ...ok, warningSteps: 0 },
      { ...ok, warningSteps: 1.5 },
      { ...ok, lookSteps: 0 },
      { ...ok, poseWindowSteps: 0 },
      { ...ok, poseWindowSteps: ok.lookSteps },
    ];
    for (const t of broken) {
      expect(() => {
        checkPlushShopTuning(t);
      }).toThrow();
    }
  });

  it('progress runs from the door in to the stockroom; tension follows suspicion', () => {
    const s = quietShop();
    expect(plushShopProgress(s)).toBe(0);
    s.cat.x = (START_X + STOCKROOM_X) / 2;
    expect(plushShopProgress(s)).toBeCloseTo(0.5);
    run(s, RIGHT, 2000);
    expect(plushShopProgress(s)).toBe(1);
    expect(plushShopTension(s)).toBe(0);
    s.suspicion = 2;
    expect(plushShopTension(s)).toBeCloseTo(2 / SUSPICION_LIMIT);
    expect(plushShop.focusX?.(s)).toBe(s.cat.x);
  });

  it('every event type it emits is listed for the view', () => {
    const types = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      for (const skill of ['perfect', 'reasonable'] as const) {
        const { inputs } = playBot(plushShop, plushShopBot, skill, 'challenge', seed);
        const r = runAttempt(plushShop, 'challenge', seed, inputs);
        for (const e of allEvents(r)) types.add(e.type);
      }
    }
    const frame = new Set(['attemptStarted', 'attemptEnded', 'timeLost']);
    expect([...types].filter((t) => !frame.has(t)).sort()).toEqual(
      [...PLUSH_SHOP_EVENT_TYPES].sort(),
    );
  });
});
