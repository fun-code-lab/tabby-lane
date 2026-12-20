import { describe, expect, it } from 'vitest';
import { capGolfBot } from '../../../tests/support/bots/cap-golf';
import { artRegistry } from '../../art';
import { ARROW_DIRECTIONS } from '../../art/sprites/hallway';
import { HALL_LEVELS, hallwayMapId } from '../../art/tiles/hallway';
import { AIM_ANGLES, CAP_GOLF_BALANCE } from '../../core/balance/cap-golf';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  CAP_GOLF_EVENT_TYPES,
  capGolf,
  courseOf,
  createCapGolf,
  HALL_W,
} from '../../core/minigames/cap-golf';
import type { CapGolfState } from '../../core/minigames/cap-golf';
import {
  aimDots,
  CAP_GOLF_CUES,
  catLook,
  cueFor,
  DOT_RADIUS,
  dogAlert,
  flagAt,
  holeMarks,
  POWER_BAR,
  POWER_SEGMENTS,
  powerBarAt,
  powerSegments,
  strokePips,
  SWAT_HIT_STEPS,
  SWAT_STEPS,
} from './cap-golf';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';

const state = (over: Partial<CapGolfState> = {}): CapGolfState => ({
  ...createCapGolf(1, 'normal'),
  ...over,
});

describe('cap-golf view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = CAP_GOLF_EVENT_TYPES.map((type) => ({ type }));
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
    for (const type of Object.keys(CAP_GOLF_CUES)) expect(CAP_GOLF_EVENT_TYPES).toContain(type);
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    expect(CAP_GOLF_CUES.dogEnter.effects).toContain('exclaim');
    expect(CAP_GOLF_CUES.capHoled.effects).toContain('sparkle');
  });

  it('every event a real attempt emits has a cue', () => {
    const seen = new Set<string>();
    // A player who plays well, and one who only swats along the floor.
    const good = capGolfBot.player('perfect', 1);
    let n = 0;
    const clumsy = () => {
      n++;
      const action = n % 40 > 0 && n % 40 < 20;
      return { ...NO_INPUT, action, actionPressed: n % 40 === 1 };
    };
    for (const input of [good, clumsy]) {
      const attempt = createAttempt(capGolf, 'normal', 1);
      while (attempt.status === 'running') {
        for (const event of stepAttempt(attempt, input(attempt.state))) {
          seen.add(event.type);
          expect(cueFor(event), event.type).not.toBeNull();
        }
      }
    }
    for (const type of ['swat', 'capHoled', 'holeStart', 'capStop', 'canCollected']) {
      expect(seen.has(type), type).toBe(true);
    }
  });

  it('shows the angle chosen as an arrow and the four others as dots', () => {
    // The arrow is drawn in the directions the rules swat in.
    expect(ARROW_DIRECTIONS).toEqual(
      AIM_ANGLES.map((d) => [Math.round(d.x * 100) + 0, Math.round(d.y * 100) + 0]),
    );
    for (let angle = 0; angle < AIM_ANGLES.length; angle++) {
      const right = aimDots(200, 244, 1, angle);
      const left = aimDots(200, 244, -1, angle);
      expect(right).toHaveLength(4);
      expect(new Set(right.map((d) => `${String(d.x)},${String(d.y)}`)).size).toBe(4);
      right.forEach((dot, i) => {
        expect(dot.x).toBeGreaterThan(200);
        expect(dot.y).toBeLessThan(244);
        expect((dot.x - 200) ** 2 + (dot.y - 242) ** 2).toBeCloseTo(DOT_RADIUS ** 2, -2);
        expect(left[i]?.x).toBeCloseTo(400 - dot.x, -0.5);
        expect(left[i]?.y).toBe(dot.y);
      });
    }
  });

  it('fills the power bar block by block and keeps it over the cat, on the screen', () => {
    expect(powerSegments(0)).toBe(0);
    expect(powerSegments(0.01)).toBe(1);
    expect(powerSegments(0.5)).toBe(POWER_SEGMENTS / 2);
    expect(powerSegments(0.51)).toBe(POWER_SEGMENTS / 2 + 1);
    expect(powerSegments(1)).toBe(POWER_SEGMENTS);
    expect(powerBarAt(200, 244).x + POWER_BAR.w / 2).toBeCloseTo(200, -0.5);
    expect(powerBarAt(200, 244).y + POWER_BAR.h).toBeLessThan(244 - 24);
    expect(powerBarAt(10, 244).x).toBeGreaterThanOrEqual(2);
    expect(powerBarAt(470, 244).x + POWER_BAR.w).toBeLessThanOrEqual(HALL_W - 2);
  });

  it('counts the strokes left, those past par apart', () => {
    for (const difficulty of ['relaxed', 'normal', 'challenge'] as const) {
      const s = createCapGolf(1, difficulty);
      const { par, allowance } = CAP_GOLF_BALANCE[difficulty];
      const total = par[0] + par[1] + par[2];
      expect(strokePips(s), difficulty).toHaveLength(total + allowance);
      expect(strokePips(s).filter((p) => p.overPar)).toHaveLength(allowance);
      s.strokes = [3, 1, 0];
      expect(strokePips(s).map((p) => p.used)).toEqual(strokePips(s).map((_, i) => i < 4));
    }
  });

  it('marks the holes done, being played and to come', () => {
    expect(holeMarks(state())).toEqual(['now', 'todo', 'todo']);
    expect(holeMarks(state({ hole: 1 }))).toEqual(['done', 'now', 'todo']);
    expect(holeMarks(state({ hole: 1, phase: 'holed' }))).toEqual(['done', 'done', 'todo']);
    expect(holeMarks(state({ hole: 2, phase: 'cleared' }))).toEqual(['done', 'done', 'done']);
  });

  it('puts the flag on the furniture over the gap', () => {
    for (let hole = 0; hole < 3; hole++) {
      const course = courseOf(state({ hole }));
      const flag = flagAt(course);
      expect(flag.y).toBe(course.layout.furniture.top);
      expect(flag.x).toBeGreaterThanOrEqual(course.gap.x0);
      expect(flag.x).toBeLessThan(course.gap.x1);
    }
  });

  it('shows the cat ready, swatting, walking to the cap, cheering or failing', () => {
    const s = state();
    expect(catLook(s, 'running', null)).toMatchObject({ sheet: 'cat', anim: 'idle', facing: 1 });
    s.phase = 'charge';
    expect(catLook(s, 'running', null)).toMatchObject({ sheet: 'cat-swat', anim: 'ready' });
    s.phase = 'roll';
    expect(catLook(s, 'running', 0)).toMatchObject({ sheet: 'cat-swat', anim: 'swat', frame: 0 });
    expect(catLook(s, 'running', SWAT_HIT_STEPS)).toMatchObject({ frame: 1 });
    expect(catLook(s, 'running', SWAT_STEPS)).toMatchObject({ sheet: 'cat', anim: 'idle' });
    // Walking, it looks where it goes, whichever way it will swat.
    s.phase = 'walk';
    s.catX = s.cap.x + 100;
    expect(catLook(s, 'running', null)).toMatchObject({ anim: 'walk', facing: -1 });
    s.catX = s.cap.x - 100;
    expect(catLook(s, 'running', null)).toMatchObject({ anim: 'walk', facing: 1 });
    s.phase = 'holed';
    expect(catLook(s, 'running', null)).toMatchObject({ anim: 'cheer' });
    expect(catLook(s, 'cleared', null)).toMatchObject({ anim: 'cheer' });
    expect(catLook(s, 'failed', null)).toMatchObject({ anim: 'fail' });
  });

  it('warns of a dog coming for the cap, urgently while it sniffs it', () => {
    const s = state();
    expect(dogAlert(s)).toBeNull();
    Object.assign(s.dog, { mode: 'walk', dir: 1, x: s.cap.x - 30 });
    expect(dogAlert(s)).toBe('warn');
    // Walking away from it, or done with it: nothing to fear.
    s.dog.dir = -1;
    expect(dogAlert(s)).toBeNull();
    s.dog.dir = 1;
    s.dog.nudged = true;
    expect(dogAlert(s)).toBeNull();
    s.dog.nudged = false;
    // A cap in the air or on the furniture is out of its reach.
    s.cap.y -= 30;
    expect(dogAlert(s)).toBeNull();
    s.dog.mode = 'sniff';
    expect(dogAlert(s)).toBe('urgent');
  });

  it('only uses sheets and maps that exist and has a view registered', () => {
    expect(hasView('cap-golf')).toBe(true);
    expect(isPlayable('cap-golf')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['cat', ['idle', 'walk', 'fail', 'cheer']],
      ['cat-swat', ['ready', 'swat']],
      ['bottleCap', ['rest', 'spin']],
      ['dog', ['walk', 'sniff', 'nudge']],
      ['aimArrow', ['a0', 'a1', 'a2', 'a3', 'a4']],
      ['aimDot', ['dot']],
      ['golfFlag', ['wave']],
      ['holeMarker', ['todo', 'now', 'done']],
      ['strokePip', ['left', 'used']],
      ['alert', ['warn', 'urgent']],
      ['can', ['shine']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    const maps = artRegistry.tilemaps.map((map) => map.id);
    for (const level of HALL_LEVELS) {
      for (let hole = 0; hole < 3; hole++) expect(maps).toContain(hallwayMapId(level, hole));
    }
  });
});
