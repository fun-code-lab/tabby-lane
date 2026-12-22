import { describe, expect, it } from 'vitest';
import { mothBot } from '../../../tests/support/bots/moth';
import { playBot } from '../../../tests/support/ladder';
import { artRegistry } from '../../art';
import { NIGHT_MAP_ID } from '../../art/tiles/night-lamp';
import { COMBO_STEPS, MASTERY_COMBO } from '../../core/balance/moth';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  createMothGame,
  MOTH_EVENT_TYPES,
  moth,
  NIGHT_W,
  tuningOf,
} from '../../core/minigames/moth';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';
import {
  catAnim,
  catchPips,
  comboLook,
  cueFor,
  leafFrame,
  LEAF_FRAMES,
  MAX_STARS,
  MOTH_CUES,
  rowX,
} from './moth';

describe('moth view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = MOTH_EVENT_TYPES.map((type) => ({ type }));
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
    for (const type of Object.keys(MOTH_CUES)) expect(MOTH_EVENT_TYPES).toContain(type);
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    // A catch is seen and heard; a leaf touched is only a puff, never a sparkle.
    expect(MOTH_CUES.mothCaught.effects).toContain('sparkle');
    expect(MOTH_CUES.leafSwiped.effects).not.toContain('sparkle');
  });

  it('every event a real run emits has a cue', () => {
    const { inputs } = playBot(moth, mothBot, 'perfect', 'challenge', 2);
    const attempt = createAttempt(moth, 'challenge', 2);
    const seen = new Set<string>();
    for (const input of inputs) {
      for (const event of stepAttempt(attempt, input)) {
        seen.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    for (const type of ['mothArrived', 'mothCaught', 'leafFell', 'canCollected']) {
      expect(seen.has(type), type).toBe(true);
    }
    // An idle cat sees the sky, the leaves and the time run out.
    const idle = createAttempt(moth, 'challenge', 2);
    while (idle.status === 'running') {
      for (const event of stepAttempt(idle, NO_INPUT)) {
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
  }, 30_000);

  it('counts the catches in pips up to the target of the level', () => {
    for (const difficulty of ['relaxed', 'normal', 'challenge'] as const) {
      const s = createMothGame(1, difficulty);
      const target = tuningOf(s).catchTarget;
      expect(catchPips(s)).toEqual(Array.from({ length: target }, () => 'left'));
      s.catches = 3;
      expect(catchPips(s).slice(0, 4)).toEqual(['caught', 'caught', 'caught', 'left']);
      s.catches = target + 4;
      expect(catchPips(s).every((kind) => kind === 'caught')).toBe(true);
      expect(catchPips(s)).toHaveLength(target);
      // Centred on the screen and inside it.
      expect(rowX(0, target) + rowX(target - 1, target)).toBe(NIGHT_W);
    }
  });

  it('shows the chain as lit stars that run out with the 3 seconds', () => {
    const s = createMothGame(1, 'normal');
    expect(comboLook(s)).toEqual({ stars: MASTERY_COMBO, lit: 0, left: 0 });
    s.steps = 500;
    s.combo = 3;
    s.lastCatch = 500;
    expect(comboLook(s)).toEqual({ stars: MASTERY_COMBO, lit: 3, left: 1 });
    s.steps = 500 + COMBO_STEPS / 2;
    expect(comboLook(s).left).toBeCloseTo(0.5, 5);
    // After the 3 s the chain is over even before the next step says so.
    s.steps = 500 + COMBO_STEPS;
    expect(comboLook(s)).toEqual({ stars: MASTERY_COMBO, lit: 0, left: 0 });
    s.combo = 40;
    s.steps = 500;
    expect(comboLook(s).stars).toBe(MAX_STARS);
    expect(comboLook(s).lit).toBe(MAX_STARS);
  });

  it('turns the leaves out of step, through every frame of the sheet', () => {
    const at = (id: number, age: number): number => leafFrame(id, age);
    expect(new Set([0, 1, 2, 3].map((id) => at(id, 0))).size).toBe(4);
    expect(new Set([0, 12, 24, 36].map((age) => at(0, age))).size).toBe(4);
    for (let age = 0; age < 400; age += 5) expect(at(7, age)).toBeLessThan(LEAF_FRAMES);
  });

  it('cheers at the end of a clear and droops at a fail', () => {
    const s = createMothGame(1, 'normal');
    expect(catAnim(s, 'running')).toBe(s.cat.anim);
    expect(catAnim(s, 'failed')).toBe('fail');
    expect(catAnim(s, 'cleared')).toBe('cheer');
    s.phase = 'cleared';
    expect(catAnim(s, 'running')).toBe('cheer');
  });

  it('only uses sheets and maps that exist, and has a view registered', () => {
    expect(hasView('moth')).toBe(true);
    expect(isPlayable('moth')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['cat', ['idle', 'walk', 'jumpUp', 'fall', 'land', 'crouch', 'fail', 'cheer']],
      ['moth', ['flutter']],
      ['mothGlow', ['pulse']],
      ['leaf', ['fall']],
      ['catchSparkle', ['pop']],
      ['catchPip', ['left', 'caught']],
      ['comboStar', ['dim', 'lit']],
      ['can', ['shine']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain(NIGHT_MAP_ID);
  });
});
