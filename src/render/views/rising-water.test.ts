import { describe, expect, it } from 'vitest';
import { risingWaterBot } from '../../../tests/support/bots/rising-water';
import { artRegistry } from '../../art';
import { PLATFORM_WIDTHS } from '../../art/sprites/shaft';
import { RISING_WATER_BALANCE, WATER_START_Y, WATER_TOP_Y } from '../../core/balance/rising-water';
import { catFeetY, createCat } from '../../core/cat/controller';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  createRisingWater,
  FLOOR_Y,
  RISING_WATER_EVENT_TYPES,
  risingWater,
  SHAFT_H,
  SOLIDS,
  waveAt,
} from '../../core/minigames/rising-water';
import type { RisingWaterState } from '../../core/minigames/rising-water';
import { SHAFT_LOOK_UP } from '../camera';
import { BASE_HEIGHT } from '../scaling';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';
import {
  BLINK_STEPS,
  catLook,
  cueFor,
  lifebuoyIcons,
  RISING_WATER_CUES,
  riseTarget,
  scrollFor,
  surfaceOffsets,
  targetShown,
  WATER_COLUMNS,
  waveAmplitude,
} from './rising-water';

const state = (difficulty: 'relaxed' | 'normal' | 'challenge' = 'normal'): RisingWaterState =>
  createRisingWater(1, difficulty);

/** The state `steps` steps into the attempt, with the water where it is then. */
const at = (steps: number, difficulty: 'relaxed' | 'normal' | 'challenge' = 'normal') => {
  const s = state(difficulty);
  s.steps = steps;
  s.wave = waveAt(RISING_WATER_BALANCE[difficulty], steps);
  return s;
};

describe('rising-water view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = RISING_WATER_EVENT_TYPES.map((type) => ({ type }));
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
    for (const type of Object.keys(RISING_WATER_CUES)) {
      expect(RISING_WATER_EVENT_TYPES).toContain(type);
    }
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    expect(RISING_WATER_CUES.waveRumble.effects).toContain('shake');
    expect(RISING_WATER_CUES.splash.effects).toContain('puff');
  });

  it('every event a real attempt emits has a cue', () => {
    const seen = new Set<string>();
    // A player who climbs well, one who only stands and one who runs about without a plan.
    let n = 0;
    const idle = () => NO_INPUT;
    const restless = () => {
      n++;
      return {
        ...NO_INPUT,
        right: n % 90 < 60,
        up: n % 50 < 25,
        jump: n % 30 === 0,
        jumpPressed: n % 30 === 0,
      };
    };
    for (const [input, difficulty] of [
      [risingWaterBot.player('perfect', 1), 'normal'],
      [idle, 'relaxed'],
      [restless, 'normal'],
    ] as const) {
      const attempt = createAttempt(risingWater, difficulty, 1);
      while (attempt.status === 'running') {
        for (const event of stepAttempt(attempt, input(attempt.state))) {
          seen.add(event.type);
          expect(cueFor(event), event.type).not.toBeNull();
        }
      }
    }
    for (const type of [
      'waveRumble',
      'waveRise',
      'wavePause',
      'hatchReached',
      'splash',
      'grabbed',
    ]) {
      expect(seen.has(type), type).toBe(true);
    }
  });

  it('shows the cat climbing, holding on, tossed by the water, cheering or failing', () => {
    const s = state();
    expect(catLook(s, 'running')).toMatchObject({ sheet: 'cat', anim: 'idle' });
    s.cat.anim = 'climb';
    s.cat.body.vy = -1;
    expect(catLook(s, 'running')).toMatchObject({ sheet: 'cat-climb', anim: 'climb', frame: null });
    // Holding still on the pipe: a frame is held.
    s.cat.body.vy = 0;
    expect(catLook(s, 'running').frame).toBe(1);
    s.cat.anim = 'fall';
    expect(catLook(s, 'running')).toMatchObject({ sheet: 'cat', anim: 'fall' });
    s.stun = 10;
    expect(catLook(s, 'running')).toMatchObject({ sheet: 'cat', anim: 'fail' });
    s.stun = 0;
    expect(catLook(s, 'cleared')).toMatchObject({ anim: 'cheer' });
    expect(catLook(s, 'failed')).toMatchObject({ anim: 'fail' });
  });

  it('ripples the surface in whole pixels, more while the water announces a rise', () => {
    for (const amplitude of [2, 3, 4]) {
      const offsets = surfaceOffsets(10, amplitude);
      expect(offsets).toHaveLength(WATER_COLUMNS);
      for (const offset of offsets) {
        expect(Number.isInteger(offset)).toBe(true);
        expect(Math.abs(offset)).toBeLessThanOrEqual(amplitude);
      }
      // Not a flat line, and it moves as time goes by.
      expect(new Set(offsets).size).toBeGreaterThan(2);
      expect(surfaceOffsets(10 + 5, amplitude)).not.toEqual(offsets);
    }
    expect(surfaceOffsets(7, 3)).toEqual(surfaceOffsets(7, 3));
    const rumbling = at(RISING_WATER_BALANCE.normal.firstWaveSteps + 10);
    expect(rumbling.wave.phase).toBe('rumble');
    expect(waveAmplitude(rumbling.wave)).toBeGreaterThan(waveAmplitude(state().wave));
  });

  it('draws where the water will stop from the rumble until the end of the rise, blinking slowly', () => {
    const t = RISING_WATER_BALANCE.normal;
    expect(riseTarget(at(0))).toBeNull();
    const rumble = at(t.firstWaveSteps + 1);
    expect(riseTarget(rumble)).toBe(WATER_START_Y - t.riseHeight);
    // The first wave stops one rise above the start, the second one more, never above the top.
    const second = at(t.firstWaveSteps + 60 + 120 + t.pauseSteps + 1);
    expect(second.wave.index).toBe(1);
    expect(riseTarget(second)).toBe(WATER_START_Y - 2 * t.riseHeight);
    const last = at(t.firstWaveSteps + (60 + 120 + t.pauseSteps) * 20 + 1);
    expect(riseTarget(last)).toBe(WATER_TOP_Y);
    // It is gone in the pause.
    expect(riseTarget(at(t.firstWaveSteps + 60 + 120 + 1))).toBeNull();

    // Blinks at 2 Hz at most (NFR-7: 3 flashes a second) while rumbling, then stays on.
    const shown: boolean[] = [];
    for (let i = 0; i < 60; i++) shown.push(targetShown(at(t.firstWaveSteps + i)));
    expect(shown.filter((x) => x).length).toBeGreaterThan(0);
    expect(shown.filter((x) => !x).length).toBeGreaterThan(0);
    let flips = 0;
    shown.forEach((x, i) => {
      if (i > 0 && x !== shown[i - 1]) flips++;
    });
    // One flip at most every BLINK_STEPS steps.
    expect(flips).toBeLessThanOrEqual(Math.ceil(60 / BLINK_STEPS));
    expect(60 / (2 * BLINK_STEPS)).toBeLessThanOrEqual(3);
    for (let i = 60; i < 180; i++) expect(targetShown(at(t.firstWaveSteps + i))).toBe(true);
  });

  it('counts the lifebuoys of the level and greys the used ones', () => {
    expect(lifebuoyIcons(state('relaxed'))).toEqual([]);
    expect(lifebuoyIcons(state('challenge'))).toEqual([]);
    const normal = state('normal');
    expect(lifebuoyIcons(normal)).toEqual([{ anim: 'ready' }]);
    normal.lifebuoys = 0;
    expect(lifebuoyIcons(normal)).toEqual([{ anim: 'spent' }]);
  });

  it('keeps the cat, room above it and the waterline on the screen all the way up', () => {
    const s = state();
    let top = scrollFor(s, 0);
    // The start: the bottom of the shaft.
    expect(top).toBe(SHAFT_H - BASE_HEIGHT);
    // Raise the cat to each ledge on the way and let the water rise behind it.
    for (const feet of [FLOOR_Y, 640, 576, 464, 344, 232, 168, 136, 104]) {
      s.cat = createCat(240, feet, SOLIDS, { facing: 1, baseMode: 'climb' });
      for (const water of [WATER_START_Y, feet + 200, feet + 80, feet + 4]) {
        s.wave = { ...s.wave, waterY: Math.min(WATER_START_Y, water) };
        top = scrollFor(s, top);
        expect(catFeetY(s.cat) - top, `cat ${String(feet)}`).toBeGreaterThanOrEqual(
          Math.min(SHAFT_LOOK_UP, feet),
        );
        expect(catFeetY(s.cat)).toBeLessThan(top + BASE_HEIGHT);
        if (s.wave.waterY < WATER_START_Y && s.wave.waterY - feet <= 150) {
          expect(s.wave.waterY, `water ${String(water)}`).toBeLessThan(top + BASE_HEIGHT);
        }
      }
    }
  });

  it('only uses sheets and maps that exist and has a view registered', () => {
    expect(hasView('rising-water')).toBe(true);
    expect(isPlayable('rising-water')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['cat', ['idle', 'walk', 'jumpUp', 'fall', 'land', 'crouch', 'sneak', 'fail', 'cheer']],
      ['cat-climb', ['climb']],
      ['shaftPlatform', PLATFORM_WIDTHS.map((w) => `w${String(w)}`)],
      ['shaftCrate', ['hang']],
      ['lifebuoy', ['ready', 'spent', 'float']],
      ['splash', ['splash']],
      ['can', ['shine']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain('shaft');
    // The climbing frames of the cat: four, all standing on the anchor's row.
    expect(sheets.get('cat-climb')?.animations.climb?.frames).toHaveLength(4);
  });
});
