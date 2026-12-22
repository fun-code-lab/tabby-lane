import { describe, expect, it } from 'vitest';
import { hoistBot } from '../../../tests/support/bots/hoist';
import { playBot } from '../../../tests/support/ladder';
import { artRegistry } from '../../art';
import { BUILDING_SITE_MAP_ID } from '../../art/tiles/building-site';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import {
  cageAt,
  createHoist,
  HOIST_EVENT_TYPES,
  HOIST_FLOORS,
  hoist,
  PLANK_W,
  type HoistState,
} from '../../core/minigames/hoist';
import { EFFECT_CUES } from './cue';
import {
  BLINK_STEPS,
  cageLook,
  catAlpha,
  catLook,
  cueFor,
  HOIST_CUES,
  lampLooks,
  nextStop,
  ropesOf,
  shadowGrowth,
  shadowHalfWidth,
  SHADOW_MAX,
  SHADOW_MIN,
} from './hoist';
import { hasView, isPlayable } from './index';

const fresh = (difficulty: 'relaxed' | 'normal' | 'challenge' = 'normal', seed = 1): HoistState =>
  createHoist(seed, difficulty);

/** Puts the cage on its schedule at step `t` (the state's `steps` and `hoist`). */
function at(s: HoistState, t: number): HoistState {
  s.steps = t;
  s.hoist = cageAt(s.schedule, t);
  return s;
}

describe('hoist view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = HOIST_EVENT_TYPES.map((type) => ({ type }));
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
    for (const type of Object.keys(HOIST_CUES)) expect(HOIST_EVENT_TYPES).toContain(type);
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    // A bucket's warning is seen and heard; a hit shakes the screen.
    expect(HOIST_CUES.bucketShadow.effects).toContain('exclaim');
    expect(HOIST_CUES.bucketShadow.sound).not.toBeNull();
    expect(HOIST_CUES.hit.effects).toContain('shake');
  });

  it('every event a real run emits has a cue', () => {
    const seen = new Set<string>();
    const { inputs } = playBot(hoist, hoistBot, 'perfect', 'challenge', 2);
    const attempt = createAttempt(hoist, 'challenge', 2);
    for (const input of inputs) {
      for (const event of stepAttempt(attempt, input)) {
        seen.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    for (const type of [
      'hoistArrived',
      'hoistDeparted',
      'bucketShadow',
      'canCollected',
      'topReached',
    ]) {
      expect(seen.has(type), type).toBe(true);
    }
    // A cat that crosses without looking is hit by what falls and swings, and loses the time.
    const careless = playBot(hoist, hoistBot, 'reasonable', 'normal', 17);
    const second = createAttempt(hoist, 'normal', 17);
    for (const input of careless.inputs) {
      for (const event of stepAttempt(second, input)) {
        seen.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    for (const type of ['bucketFall', 'bucketLanded', 'hit', 'setback', 'timeLost']) {
      expect(seen.has(type), type).toBe(true);
    }
  }, 30_000);

  it('lights the stop the cage stands at green and the one it comes to next amber', () => {
    for (const difficulty of ['relaxed', 'normal', 'challenge'] as const) {
      const s = fresh(difficulty, 3);
      const cycle = 2 * (HOIST_FLOORS.length - 1) * (s.schedule.stopSteps + s.schedule.travelSteps);
      let stopped = 0;
      let moving = 0;
      for (let t = 0; t < cycle; t++) {
        const looks = lampLooks(at(s, t));
        expect(looks).toHaveLength(HOIST_FLOORS.length);
        expect(
          looks.filter((l) => l === 'next'),
          `t ${String(t)}`,
        ).toHaveLength(1);
        const next = nextStop(s);
        if (s.hoist.motion === 'stopped') {
          stopped++;
          expect(looks[HOIST_FLOORS.indexOf(s.hoist.floor)], `t ${String(t)}`).toBe('here');
          expect(looks.filter((l) => l === 'here')).toHaveLength(1);
          // The next stop is the one the cage reaches after leaving.
          const after = cageAt(s.schedule, t + next.steps);
          expect(looks[HOIST_FLOORS.indexOf(after.floor)]).toBe('next');
          expect(Math.abs(after.floor - s.hoist.floor)).toBe(1);
        } else {
          moving++;
          expect(looks.includes('here')).toBe(false);
          expect(looks[HOIST_FLOORS.indexOf(s.hoist.floor)]).toBe('next');
        }
      }
      expect(stopped).toBeGreaterThan(0);
      expect(moving).toBeGreaterThan(0);
    }
  });

  it('tells how long the cage stays and which way it goes after', () => {
    const s = fresh('normal', 4);
    const { stopSteps } = s.schedule;
    // Find the first step of a stop.
    let t = 0;
    while (cageAt(s.schedule, t).motion !== 'stopped' || cageAt(s.schedule, t).phaseStep !== 0) t++;
    const first = nextStop(at(s, t));
    expect(first).toMatchObject({ stopped: true, steps: stopSteps, stayLeft: 1 });
    expect(['up', 'down']).toContain(first.dir);
    const later = nextStop(at(s, t + stopSteps - 1));
    expect(later.steps).toBe(1);
    expect(later.stayLeft).toBeCloseTo(1 / stopSteps, 10);
    expect(later.dir).toBe(first.dir);
    // On the way: the floor it is heading for, and the steps until it gets there.
    const run = nextStop(at(s, t + stopSteps));
    expect(run.stopped).toBe(false);
    expect(run.dir).toBe(first.dir);
    expect(run.steps).toBe(s.schedule.travelSteps);
    expect(cageLook(s)).toBe(first.dir);
    at(s, t);
    expect(cageLook(s)).toBe('stopped');
  });

  it('grows a bucket shadow over the whole warning and shows nothing otherwise', () => {
    const s = fresh('normal');
    const bucket = s.buckets[0];
    if (bucket === undefined) throw new Error('the level has no bucket');
    expect(shadowGrowth(bucket)).toBe(0);
    bucket.phase = 'shadow';
    bucket.phaseLength = 50;
    const widths: number[] = [];
    for (let step = 1; step <= 50; step++) {
      bucket.phaseStep = step;
      widths.push(shadowHalfWidth(bucket));
    }
    expect(widths[0]).toBeGreaterThanOrEqual(SHADOW_MIN);
    expect(widths.at(-1)).toBe(SHADOW_MAX);
    for (let i = 1; i < widths.length; i++) {
      expect(widths[i]).toBeGreaterThanOrEqual(widths[i - 1] ?? 0);
    }
    bucket.phase = 'falling';
    expect(shadowGrowth(bucket)).toBe(0);
  });

  it('hangs a plank from two ropes that stay as long as the plank is wide apart', () => {
    const s = fresh('normal', 2);
    const plank = s.planks[0];
    if (plank === undefined) throw new Error('the level has no plank');
    const [a, b] = ropesOf(plank, 240, plank.floor);
    expect(b.x0 - a.x0).toBeLessThanOrEqual(PLANK_W);
    expect(b.x1 - a.x1).toBe(b.x0 - a.x0);
    expect(a.y1).toBe(Math.round(plank.y));
    expect(a.y0).toBeLessThan(a.y1);
  });

  it('draws the cat knocked back as failing, blinks it while it cannot be hit, and cheers at the top', () => {
    const s = fresh();
    expect(catLook(s, 'running').sheet).toBe('cat');
    s.cat.anim = 'climb';
    s.cat.body.vy = -1;
    expect(catLook(s, 'running')).toEqual({ sheet: 'cat-climb', anim: 'climb', frame: null });
    s.cat.body.vy = 0;
    expect(catLook(s, 'running').frame).toBe(1);
    s.stun = 10;
    expect(catLook(s, 'running')).toMatchObject({ sheet: 'cat', anim: 'fail' });
    s.stun = 0;
    s.invulnerable = 40;
    const alphas = new Set<number>();
    for (let steps = 0; steps < BLINK_STEPS * 4; steps++) {
      s.steps = steps;
      alphas.add(catAlpha(s));
    }
    expect(alphas.size).toBe(2);
    // Blinks at most 3 Hz (NFR-7): a half period is at least 10 steps of 60 per second.
    expect(BLINK_STEPS).toBeGreaterThanOrEqual(10);
    s.invulnerable = 0;
    expect(catAlpha(s)).toBe(1);
    expect(catLook(s, 'cleared')).toMatchObject({ anim: 'cheer' });
  });

  it('only uses sheets and maps that exist, and has a view registered', () => {
    expect(hasView('hoist')).toBe(true);
    expect(isPlayable('hoist')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['cat', ['idle', 'cheer', 'fail']],
      ['cat-climb', ['climb']],
      ['hoistCage', ['stopped', 'up', 'down']],
      ['hoistLamp', ['off', 'next', 'here']],
      ['swingPlank', ['swing']],
      ['siteBucket', ['fall', 'lie']],
      ['bucketWarn', ['blink']],
      ['siteFlag', ['wave']],
      ['builder', ['idle', 'look', 'cheer']],
      ['can', ['shine']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain(BUILDING_SITE_MAP_ID);
  });
});
