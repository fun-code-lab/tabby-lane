import { describe, expect, it } from 'vitest';
import { cushionStackBot } from '../../../tests/support/bots/cushion-stack';
import { playBot } from '../../../tests/support/ladder';
import { artRegistry } from '../../art';
import { CUSHION_SHEETS } from '../../art/sprites/cushion-stack';
import { OWNER_DOOR, roomMapId } from '../../art/tiles/living-room';
import { OWNER_FOOTSTEPS_STEPS, OWNER_KEYS_STEPS } from '../../core/balance/cushion-stack';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  createCushionStack,
  CUSHION_STACK_EVENT_TYPES,
  cushionStack,
  layoutOf,
  ROOM_W,
} from '../../core/minigames/cushion-stack';
import { EFFECT_CUES } from './cue';
import {
  bodySheets,
  catLook,
  cueFor,
  CUSHION_STACK_CUES,
  MAX_PIPS,
  ownerLook,
  pipKinds,
  pipX,
  pushingIndex,
} from './cushion-stack';
import { hasView, isPlayable } from './index';

describe('cushion-stack view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = CUSHION_STACK_EVENT_TYPES.map((type) => ({ type }));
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
    for (const type of Object.keys(CUSHION_STACK_CUES)) {
      expect(CUSHION_STACK_EVENT_TYPES).toContain(type);
    }
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    // The owner coming is seen as well as heard.
    expect(CUSHION_STACK_CUES.ownerFootsteps.effects.length).toBeGreaterThan(0);
    expect(CUSHION_STACK_CUES.ownerKeys.effects.length).toBeGreaterThan(0);
  });

  it('every event a real run emits has a cue', () => {
    const { inputs } = playBot(cushionStack, cushionStackBot, 'perfect', 'relaxed', 4);
    const attempt = createAttempt(cushionStack, 'relaxed', 4);
    const seen = new Set<string>();
    for (const input of inputs) {
      for (const event of stepAttempt(attempt, input)) {
        seen.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    for (const type of ['pushed', 'bodyFell', 'bodyLanded', 'treatGrabbed', 'canCollected']) {
      expect(seen.has(type), type).toBe(true);
    }
    // And the time running out, with the owner's two warnings first.
    const late = createAttempt(cushionStack, 'relaxed', 4);
    const types = new Set<string>();
    while (late.status === 'running') {
      for (const event of stepAttempt(late, NO_INPUT)) {
        types.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    expect(types.has('ownerFootsteps') && types.has('ownerKeys')).toBe(true);
  });

  it('tells the bodies apart: cushions in three colourings, one sheet for each other kind', () => {
    for (const difficulty of ['relaxed', 'normal', 'challenge'] as const) {
      const s = createCushionStack(1, difficulty);
      const sheets = bodySheets(s);
      expect(sheets).toHaveLength(s.bodies.length);
      s.bodies.forEach((b, i) => {
        if (b.kind === 'cushion') expect(CUSHION_SHEETS).toContain(sheets[i]);
        else expect(sheets[i]).toBe(b.kind === 'basket' ? 'wickerBasket' : 'stool');
      });
    }
    // Challenge has two cushions, and they are not the same colouring.
    const big = bodySheets(createCushionStack(1, 'challenge')).filter((id) =>
      id.startsWith('cushion'),
    );
    expect(new Set(big).size).toBe(big.length);
    expect(big.length).toBeGreaterThanOrEqual(2);
  });

  it('shows the cat leaning into a body that moves, and on one that will not', () => {
    const attempt = createAttempt(cushionStack, 'relaxed', 1);
    const s = attempt.state;
    expect(catLook(s, 'running')).toEqual({ sheet: 'cat', anim: 'idle', frame: null });
    // Walking west along the floor to the stool, and on into it.
    let pushing = false;
    for (let i = 0; i < 700 && !pushing; i++) {
      stepAttempt(attempt, { ...NO_INPUT, left: true });
      pushing = pushingIndex(s) >= 0;
    }
    expect(pushing).toBe(true);
    const moving = s.bodies[pushingIndex(s)];
    expect(moving?.kind).toBe('stool');
    expect(catLook(s, 'running')).toEqual({ sheet: 'cat-push', anim: 'push', frame: null });
    // Leaning on a body that does not move holds the first frame of the same pose.
    const idle = createCushionStack(1, 'relaxed');
    idle.leaning = 0;
    idle.cat.body.grounded = true;
    expect(catLook(idle, 'running')).toEqual({ sheet: 'cat-push', anim: 'push', frame: 0 });
    // The end of the attempt wins over everything.
    expect(catLook(s, 'failed').anim).toBe('fail');
    expect(catLook(s, 'cleared').anim).toBe('cheer');
    s.phase = 'cleared';
    expect(catLook(s, 'running').anim).toBe('cheer');
  });

  it('counts pushes in pips: par in rings and discs, then red squares over par', () => {
    const s = createCushionStack(1, 'normal');
    const { par } = layoutOf(s);
    expect(pipKinds(s)).toEqual(Array.from({ length: par }, () => 'left'));
    s.pushes = 3;
    expect(pipKinds(s).slice(0, 4)).toEqual(['used', 'used', 'used', 'left']);
    s.pushes = par;
    expect(pipKinds(s).every((kind) => kind === 'used')).toBe(true);
    s.pushes = par + 2;
    const over = pipKinds(s);
    expect(over).toHaveLength(par + 2);
    expect(over.slice(par)).toEqual(['over', 'over']);
    s.pushes = 500;
    expect(pipKinds(s)).toHaveLength(MAX_PIPS);
    // The row is centred on the screen and inside it, whatever its length.
    for (const count of [par, MAX_PIPS]) {
      expect(pipX(0, count) + pipX(count - 1, count)).toBe(ROOM_W);
      expect(pipX(0, count)).toBeGreaterThan(0);
    }
  });

  it('shows the owner in two steps: shoes under the door, then the keys', () => {
    const s = createCushionStack(1, 'normal');
    expect(ownerLook(s)).toEqual({ steps: false, keys: false });
    s.owner = 'footsteps';
    expect(ownerLook(s)).toEqual({ steps: true, keys: false });
    s.owner = 'keys';
    expect(ownerLook(s)).toEqual({ steps: true, keys: true });
    s.phase = 'cleared';
    expect(ownerLook(s)).toEqual({ steps: false, keys: false });
    // The telegraph comes in that order and in time (the rules decide when; the view must fit).
    expect(OWNER_FOOTSTEPS_STEPS).toBeGreaterThan(OWNER_KEYS_STEPS);
  });

  it('only uses sheets and maps that exist, and has a view registered', () => {
    expect(hasView('cushion-stack')).toBe(true);
    expect(isPlayable('cushion-stack')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['cat', ['idle', 'walk', 'jumpUp', 'fall', 'land', 'crouch', 'fail', 'cheer']],
      ['cat-push', ['push']],
      ['cushionA', ['rest']],
      ['cushionB', ['rest']],
      ['cushionC', ['rest']],
      ['wickerBasket', ['rest']],
      ['stool', ['rest']],
      ['ball', ['rest', 'roll']],
      ['treat', ['shine']],
      ['can', ['shine']],
      ['pushPip', ['left', 'used', 'over']],
      ['pushArrow', ['go']],
      ['refusal', ['blocked', 'loaded']],
      ['doorSteps', ['walk']],
      ['doorKeys', ['jingle']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    // Every level plays a room whose map exists, with its door.
    for (const difficulty of ['relaxed', 'normal', 'challenge'] as const) {
      const id = layoutOf(createCushionStack(1, difficulty)).id;
      expect(artRegistry.tilemaps.map((map) => map.id)).toContain(roomMapId(id));
      expect(OWNER_DOOR[id]).toBeDefined();
    }
  });
});
