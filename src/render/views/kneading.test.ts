import { describe, expect, it } from 'vitest';
import { kneadingBot } from '../../../tests/support/bots/kneading';
import { artRegistry } from '../../art';
import { CHEST_RISE } from '../../art/rigs/breathing';
import { BAR_KINDS, KNEADING_BALANCE, STIR_WARN } from '../../core/balance/kneading';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  createKneading,
  kneading,
  KNEADING_EVENT_TYPES,
  stepKneading,
} from '../../core/minigames/kneading';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';
import {
  APPROACH_STEPS,
  BAR_CUES,
  beatRings,
  breathAt,
  BUBBLE_LEAD_STEPS,
  catLook,
  chestLift,
  circlePoints,
  cueFor,
  FLINCH_STEPS,
  floatingBubble,
  KNEADING_CUES,
  ownerMood,
  TARGET_RADIUS,
} from './kneading';

const LEVELS = ['relaxed', 'normal', 'challenge'] as const;

describe('kneading view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = [];
    for (const type of KNEADING_EVENT_TYPES) {
      if (type === 'barStart') {
        for (const kind of BAR_KINDS) events.push({ type, kind } as SimEvent);
      } else events.push({ type });
    }
    for (const status of ['cleared', 'failed', 'quit']) {
      events.push({ type: 'attemptEnded', status } as SimEvent);
    }
    for (const event of events) {
      const found = cueFor(event);
      const what = JSON.stringify(event);
      expect(found, what).not.toBeNull();
      expect((found?.effects.length ?? 0) > 0 || found?.sound != null, what).toBe(true);
      for (const effect of found?.effects ?? []) expect(EFFECT_CUES).toContain(effect);
    }
    // A cue exists only for an event that can happen, and an unknown event has none.
    for (const type of Object.keys(KNEADING_CUES)) expect(KNEADING_EVENT_TYPES).toContain(type);
    expect(Object.keys(BAR_CUES)).toEqual([...BAR_KINDS]);
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'barStart' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    expect(KNEADING_CUES.ownerWoke.effects).toContain('shake');
  });

  it('every event a real attempt emits has a cue', () => {
    const seen = new Set<string>();
    // A player who plays well, and one who never does anything.
    const bot = kneadingBot.player('perfect', 2);
    for (const input of [bot, () => NO_INPUT]) {
      const attempt = createAttempt(kneading, 'normal', 2);
      while (attempt.status === 'running') {
        for (const event of stepAttempt(attempt, input(attempt.state))) {
          seen.add(event.type);
          expect(cueFor(event), event.type).not.toBeNull();
        }
      }
    }
    for (const type of ['barStart', 'beat', 'pawHit', 'beatMissed', 'ownerStirs', 'ownerWoke']) {
      expect(seen.has(type), type).toBe(true);
    }
  });

  it('fills the chest so that it is at its top on every beat', () => {
    for (const difficulty of LEVELS) {
      const { chart } = createKneading(5, difficulty);
      for (const beat of chart.beats) {
        expect(breathAt(chart, beat.step), difficulty).toBe(1);
        // It was on its way up just before.
        expect(breathAt(chart, beat.step - 4)).toBeLessThan(1);
        expect(chestLift(breathAt(chart, beat.step))).toBe(-CHEST_RISE);
      }
      const lifts = new Set<number>();
      let previous = breathAt(chart, 0);
      for (let t = 0; t <= chart.end + 60; t++) {
        const breath = breathAt(chart, t);
        expect(breath).toBeGreaterThanOrEqual(0);
        expect(breath).toBeLessThanOrEqual(1);
        // No jumps: the chest is read as one movement.
        expect(Math.abs(breath - previous), `${difficulty} step ${String(t)}`).toBeLessThan(0.34);
        previous = breath;
        lifts.add(chestLift(breath));
      }
      expect(lifts.size).toBe(CHEST_RISE + 1);
    }
  });

  it('closes a ring on the target exactly on each beat, with the paws in turn', () => {
    const s = createKneading(1, 'normal');
    const [first, second] = s.chart.beats;
    if (first === undefined || second === undefined) throw new Error('no beats');
    expect(beatRings(s, first.step - APPROACH_STEPS - 1)).toEqual([]);
    const far = beatRings(s, first.step - APPROACH_STEPS)[0];
    expect(far).toMatchObject({ beat: 0, next: true, paw: 'left', radius: 100 });
    expect(beatRings(s, first.step)[0]).toMatchObject({ until: 0, radius: TARGET_RADIUS });
    const both = beatRings(s, second.step - APPROACH_STEPS);
    expect(both.map((r) => r.paw)).toEqual(['left', 'right']);
    expect(both.map((r) => r.next)).toEqual([true, false]);
    // Past its window a ring is gone, and after a hit with the right paw the left comes next.
    const window = KNEADING_BALANCE.normal.goodWindow;
    expect(beatRings(s, first.step + window + 1).some((r) => r.beat === 0)).toBe(false);
    s.judged[0] = 'good';
    s.lastPaw = 'right';
    expect(beatRings(s, second.step)[0]).toMatchObject({ beat: 1, paw: 'left', next: true });
  });

  it('marks the rings of a dream bubble bar until the bubble is lost', () => {
    const s = createKneading(1, 'normal');
    const bar = s.chart.bars.find((candidate) => candidate.bubble === 0);
    if (bar === undefined) throw new Error('no bubble bar');
    s.judged.fill('good', 0, bar.beats[0]);
    expect(beatRings(s, bar.start)[0]?.bubble).toBe(true);
    s.bubblesLost[0] = true;
    expect(beatRings(s, bar.start)[0]?.bubble).toBe(false);
  });

  it('floats a dream bubble before its bar until it is caught or lost', () => {
    const s = createKneading(1, 'normal');
    const [first, next] = s.chart.bars.filter((bar) => bar.bubble !== null);
    if (first === undefined || next === undefined) throw new Error('no bubble bars');
    expect(floatingBubble(s, first.start - BUBBLE_LEAD_STEPS - 1)).toBeNull();
    expect(floatingBubble(s, first.start - BUBBLE_LEAD_STEPS)).toBe(0);
    s.cans[0] = true;
    expect(floatingBubble(s, first.start)).toBeNull();
    s.bubblesLost[1] = true;
    expect(floatingBubble(s, next.start)).toBeNull();
  });

  it('draws a round, closed circle', () => {
    const points = circlePoints(TARGET_RADIUS);
    expect(new Set(points.map(([x, y]) => `${String(x)},${String(y)}`)).size).toBe(points.length);
    for (const [x, y] of points) {
      expect(Math.abs(Math.sqrt(x * x + y * y) - TARGET_RADIUS)).toBeLessThan(1);
    }
    expect(points).toEqual(expect.arrayContaining([[TARGET_RADIUS, 0]]));
    expect(points.length).toBeGreaterThan(5 * TARGET_RADIUS);
  });

  it('lifts the paw that goes next, presses it down and reacts to the end', () => {
    const s = createKneading(1, 'normal');
    expect(catLook(s, 'running', null)).toEqual({ sheet: 'cat-knead', anim: 'left', frame: 0 });
    expect(catLook(s, 'running', 'left')).toEqual({ sheet: 'cat-knead', anim: 'left', frame: 1 });
    expect(catLook(s, 'running', 'both').anim).toBe('sit');
    s.lastPaw = 'left';
    expect(catLook(s, 'running', null)).toEqual({ sheet: 'cat-knead', anim: 'right', frame: 0 });
    expect(catLook(s, 'cleared', null).anim).toBe('happy');
    expect(catLook(s, 'failed', null)).toEqual({ sheet: 'cat', anim: 'fail', frame: null });
  });

  it('shows the owner asleep, stirring or awake', () => {
    const s = createKneading(1, 'normal');
    expect(ownerMood(s, null)).toBe('asleep');
    s.steps = 100;
    expect(ownerMood(s, 100 - FLINCH_STEPS + 1)).toBe('stirring');
    expect(ownerMood(s, 100 - FLINCH_STEPS)).toBe('asleep');
    s.stir = STIR_WARN;
    expect(ownerMood(s, null)).toBe('stirring');
    // Mashing fills the meter and wakes them.
    const mashed = createKneading(1, 'normal');
    for (let i = 0; mashed.phase === 'play'; i++) {
      stepKneading(mashed, { ...NO_INPUT, left: i % 4 === 0, right: i % 4 === 2 });
    }
    expect(mashed.stir).toBeGreaterThan(0.99);
    expect(ownerMood(mashed, null)).toBe('awake');
  });

  it('only uses sheets that exist and has a view registered', () => {
    expect(hasView('kneading')).toBe(true);
    expect(isPlayable('kneading')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['sleeper', ['asleep', 'stirring', 'awake']],
      ['sleeper-chest', ['mound']],
      ['cat-knead', ['sit', 'left', 'right', 'happy']],
      ['cat', ['idle', 'fail']],
      ['zzz', ['sleep']],
      ['alert', ['warn', 'urgent']],
      ['chevron', ['right']],
      ['dreamBubble', ['float', 'pop']],
      ['can', ['shine']],
      ['pressMark', ['perfect', 'good', 'miss', 'wrong']],
      ['pawPad', ['idle', 'ready', 'down']],
      ['stirEye', ['shut', 'open']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain('bedroom');
    expect(artRegistry.rigs.map((rig) => rig.id)).toContain('breathing');
  });
});
