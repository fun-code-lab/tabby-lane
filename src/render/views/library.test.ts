import { describe, expect, it } from 'vitest';
import { artRegistry } from '../../art';
import { LIBRARY_BALANCE, MASTERY_HUSH } from '../../core/balance/library';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  CHECKPOINTS,
  createLibrary,
  LEDGES,
  library,
  LIBRARY_EVENT_TYPES,
  PAPER_SLOTS,
} from '../../core/minigames/library';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';
import {
  bookmarkAt,
  catAnim,
  cueFor,
  librarianLook,
  LIBRARY_CUES,
  meterColour,
  RING_FLATTEN,
  RING_MAX,
  RING_MIN,
  RING_STEPS,
  ringColour,
  ringRadius,
  ringReach,
  stackSheet,
} from './library';

describe('library view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = LIBRARY_EVENT_TYPES.map((type) => ({ type }));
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
    for (const type of Object.keys(LIBRARY_CUES)) expect(LIBRARY_EVENT_TYPES).toContain(type);
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    // The "shh!" is heard and shakes the room; the meter passing half is a warning.
    expect(LIBRARY_CUES.hushed.effects).toEqual(expect.arrayContaining(['puff', 'shake']));
    expect(LIBRARY_CUES.heard.sound).not.toBe(LIBRARY_CUES.hushed.sound);
  });

  it('every event a real attempt emits has a cue', () => {
    const attempt = createAttempt(library, 'relaxed', 2);
    const seen = new Set<string>();
    // Hopping up on the first table over and over: landings, then a noisy walk to the checkpoint.
    for (let i = 0; i < 900; i++) {
      const input = {
        ...NO_INPUT,
        right: i % 70 < 40,
        jump: i % 90 < 8,
        jumpPressed: i % 90 === 0,
      };
      for (const event of stepAttempt(attempt, input)) {
        seen.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    for (const type of ['jumped', 'landed', 'noise']) expect(seen.has(type), type).toBe(true);
  });

  it('sizes a noise ring by its noise, and lets it spread and fade', () => {
    // Wider for louder, never under the smallest or over the widest, and red when it is loud.
    const amounts = [0, 0.05, 0.12, 0.2, 0.33, 0.6, 1, 4];
    const reaches = amounts.map(ringReach);
    reaches.forEach((reach, i) => {
      expect(reach).toBeGreaterThanOrEqual(RING_MIN);
      expect(reach).toBeLessThanOrEqual(RING_MAX);
      if (i > 0) expect(reach).toBeGreaterThanOrEqual(reaches[i - 1] ?? 0);
    });
    expect(ringReach(0)).toBe(RING_MIN);
    expect(ringReach(1)).toBe(RING_MAX);
    expect(ringReach(0.8)).toBeGreaterThan(ringReach(0.2));
    expect([0.05, 0.12, 0.33].map(ringColour)).toEqual(['g', 'f', 'e']);
    // The ring grows with its age and ends at its reach; before it and after it there is none.
    expect(ringRadius(0.5, -1)).toBeNull();
    expect(ringRadius(0.5, RING_STEPS)).toBeNull();
    let last = 0;
    for (let age = 0; age < RING_STEPS; age++) {
      const radius = ringRadius(0.5, age);
      expect(radius).not.toBeNull();
      expect(radius ?? 0).toBeGreaterThanOrEqual(last);
      last = radius ?? 0;
    }
    expect(last).toBe(ringReach(0.5));
    expect(ringRadius(1, 5) ?? 0).toBeGreaterThan(ringRadius(0.05, 5) ?? 0);
    // Flattened to lie on the floor.
    expect(RING_FLATTEN).toBeLessThan(1);
  });

  it('shows the louder landings in the rules as wider rings', () => {
    // The noise of a landing in the rules (balance tables, Normal) runs from whispers to a full pile.
    const { noise } = LIBRARY_BALANCE.normal;
    const rings = (['carpet', 'wood', 'metal', 'paper', 'pile'] as const).map((surface) =>
      ringReach(noise[surface] * 0.35),
    );
    for (let i = 1; i < rings.length; i++) expect(rings[i]).toBeGreaterThan(rings[i - 1] ?? 0);
  });

  it('has the librarian read, look up above half the meter, and shush while the cat is frozen', () => {
    const s = createLibrary(1, 'normal');
    expect(librarianLook(s)).toBe('idle');
    s.hush.level = MASTERY_HUSH;
    expect(librarianLook(s)).toBe('idle');
    s.hush.level = MASTERY_HUSH + 0.01;
    expect(librarianLook(s)).toBe('listen');
    s.shush = 10;
    expect(librarianLook(s)).toBe('shush');
    // The meter's colour: teal up to half, mustard past it, red near full.
    expect([0, 0.5, 0.51, 0.79, 0.8, 1].map(meterColour)).toEqual(['g', 'g', 'f', 'f', 'e', 'e']);
  });

  it('shows the cat dazed while shushed, cheering at the radiator, or as the rules have it', () => {
    const s = createLibrary(1, 'normal');
    expect(catAnim(s, false)).toBe(s.cat.anim);
    s.shush = 5;
    expect(catAnim(s, false)).toBe('fail');
    s.shush = 0;
    expect(catAnim(s, true)).toBe('fail');
    s.phase = 'cleared';
    expect(catAnim(s, false)).toBe('cheer');
  });

  it('puts a bookmark by every checkpoint, on its ledge', () => {
    CHECKPOINTS.forEach((cp, i) => {
      const at = bookmarkAt(i);
      expect(at.y).toBe(LEDGES[cp.ledge].y);
      expect(at.x).toBeLessThan(cp.x);
    });
    expect(() => bookmarkAt(CHECKPOINTS.length)).toThrow();
  });

  it('only uses sheets that exist, and has a view registered', () => {
    expect(hasView('library')).toBe(true);
    expect(isPlayable('library')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['cat', ['idle', 'walk', 'sneak', 'jumpUp', 'fall', 'land', 'crouch', 'fail', 'cheer']],
      ['librarian', ['idle', 'listen', 'shush']],
      ['bookPile', ['steady', 'wobble']],
      ['paperStack', ['lie', 'rustle']],
      ['paperStackSmall', ['lie', 'rustle']],
      ['bookmark', ['idle', 'reached']],
      ['heat', ['rise']],
      ['shhBubble', ['pop']],
      ['hushIcon', ['calm', 'loud']],
      ['can', ['shine']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    // A stack for every slot of the rules.
    for (const slot of PAPER_SLOTS) expect(sheets.has(stackSheet(slot.w)), slot.ledge).toBe(true);
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain('library');
  });
});
