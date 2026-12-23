import { describe, expect, it } from 'vitest';
import { artRegistry } from '../../art';
import { TURN_TELEGRAPH_STEPS } from '../../core/balance/box-trip';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import { BOX_TRIP_EVENT_TYPES, boxTrip, createBoxTrip } from '../../core/minigames/box-trip';
import type { BoxTripState } from '../../core/minigames/box-trip';
import {
  BOX_TRIP_CUES,
  BOX_TRIP_EFFECTS,
  cueAnchor,
  cueFor,
  catPose,
  litSegments,
  METER_SEGMENTS,
  turnProgress,
  watcherPose,
} from './box-trip';
import { hasView, viewFor } from './index';

/** The value, or a failed test when it is missing. */
function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`missing: ${what}`);
  return value;
}

const fresh = (difficulty: 'relaxed' | 'normal' | 'challenge' = 'normal'): BoxTripState =>
  createBoxTrip(1, difficulty);

describe('box-trip view', () => {
  it('maps every event to an effect or sound', () => {
    for (const type of BOX_TRIP_EVENT_TYPES) {
      const found = need(cueFor({ type }), type);
      expect(found.effects.length > 0 || found.sound !== null, type).toBe(true);
      for (const effect of found.effects) expect(BOX_TRIP_EFFECTS).toContain(effect);
    }
    // The ends of an attempt and the framework's own event are covered as well.
    for (const status of ['cleared', 'failed', 'quit']) {
      const found = need(cueFor({ type: 'attemptEnded', status } as SimEvent), status);
      expect(found.effects.length > 0 || found.sound !== null, status).toBe(true);
    }
    expect(cueFor({ type: 'timeLost' })).not.toBeNull();
    // A cue exists only for an event that can happen, and an unknown event has none.
    for (const type of Object.keys(BOX_TRIP_CUES)) {
      expect([...BOX_TRIP_EVENT_TYPES, 'timeLost']).toContain(type);
    }
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
  });

  it('every event a real attempt emits has a cue, and a catch shakes and flashes', () => {
    const attempt = createAttempt(boxTrip, 'normal', 1);
    const seen = new Set<string>();
    // Walk right into the concierge's cone until caught and carried back.
    for (let i = 0; i < 600; i++) {
      for (const event of stepAttempt(attempt, { ...NO_INPUT, right: true })) seen.add(event.type);
    }
    expect(seen.has('caught')).toBe(true);
    for (const type of seen) expect(cueFor({ type }), type).not.toBeNull();
    expect(BOX_TRIP_CUES.caught.effects).toEqual(
      expect.arrayContaining(['shake', 'flash', 'puff']),
    );
  });

  it('places an effect at the event, the watcher or the cat', () => {
    const s = fresh();
    expect(cueAnchor({ type: 'canCollected', x: 332, y: 244 } as SimEvent, s)).toEqual({
      x: 332,
      y: 244,
    });
    expect(cueAnchor({ type: 'checkpoint', x: 320 } as SimEvent, s).x).toBe(320);
    const concierge = need(s.watchers[0], 'concierge');
    expect(cueAnchor({ type: 'noticed', watcher: 'concierge' } as SimEvent, s).x).toBe(concierge.x);
    expect(cueAnchor({ type: 'noticed', watcher: 'nobody' } as SimEvent, s).y).toBe(244);
    expect(cueAnchor({ type: 'crouched' }, s).x).toBe(s.cat.body.x + s.cat.body.w / 2);
  });

  it('shows the cat and the watchers in the right pose', () => {
    const s = fresh();
    expect(catPose(s, false).anim).toBe(s.cat.anim);
    s.phase = 'caught';
    expect(catPose(s, false).anim).toBe('fail');
    s.phase = 'carry';
    expect(catPose(s, false).lift).toBeGreaterThan(0);
    s.phase = 'cleared';
    expect(catPose(s, false).anim).toBe('cheer');
    s.phase = 'play';
    expect(catPose(s, true).anim).toBe('fail');
    // Wearing the box: the cat sheet's own box animation.
    const box = need(
      s.spots.find((spot) => spot.id === 'box'),
      'box',
    );
    box.wornOffset = { x: 0, y: 0 };
    s.cat.crouched = true;
    expect(catPose(s, false).anim).toBe('hideBox');

    const [concierge, neighbour, courier] = s.watchers as [
      BoxTripState['watchers'][0],
      BoxTripState['watchers'][0],
      BoxTripState['watchers'][0],
    ];
    expect(watcherPose(s, concierge)).toEqual({ visible: true, anim: 'idle' });
    expect(watcherPose(s, neighbour).visible).toBe(false); // not in the lobby yet
    expect(watcherPose(s, courier).visible).toBe(false);
    concierge.meter.noticed = true;
    expect(watcherPose(s, concierge).anim).toBe('notice');
    concierge.action = 'turn';
    expect(watcherPose(s, concierge).anim).toBe('turn');
    neighbour.present = true;
    neighbour.action = 'walk';
    neighbour.carrying = 'basket';
    expect(watcherPose(s, neighbour).anim).toBe('carry');
    neighbour.carrying = null;
    expect(watcherPose(s, neighbour).anim).toBe('walk');
    s.phase = 'fetch';
    expect(watcherPose(s, concierge).anim).toBe('walk');
    s.phase = 'carry';
    expect(watcherPose(s, concierge).anim).toBe('carry');
  });

  it('shows a turn coming for as long as the telegraph lasts', () => {
    const attempt = createAttempt(boxTrip, 'challenge', 1);
    const progress: number[] = [];
    for (let i = 0; i < 900; i++) {
      stepAttempt(attempt, NO_INPUT);
      const p = turnProgress(attempt.state.watchers[0] as never);
      if (p !== null) progress.push(p);
      if (p === 1) break; // the cone flips: one whole telegraph
    }
    expect(progress.length).toBeGreaterThanOrEqual(TURN_TELEGRAPH_STEPS);
    expect(progress[0]).toBeLessThan(0.1);
    expect(Math.max(...progress)).toBe(1);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress); // never goes back
    expect(turnProgress({ action: 'stand', present: true, legStep: 5 } as never)).toBeNull();
  });

  it('lights the meter segments from the first trace to full', () => {
    expect(litSegments(0)).toBe(0);
    expect(litSegments(0.01)).toBe(1);
    expect(litSegments(0.5)).toBe(METER_SEGMENTS / 2);
    expect(litSegments(0.51)).toBe(METER_SEGMENTS / 2 + 1);
    expect(litSegments(1)).toBe(METER_SEGMENTS);
  });

  it('only uses sheets that exist and has a view registered', () => {
    expect(hasView('box-trip')).toBe(true);
    // Every minigame has its view since P5.S4 (vet-escape was the last): an unknown id has none.
    expect(hasView('vet-escape')).toBe(true);
    expect(hasView('not-a-minigame' as never)).toBe(false);
    expect(() => viewFor('not-a-minigame' as never)).toThrow(/no view/);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      [
        'cat',
        ['idle', 'walk', 'sneak', 'jumpUp', 'fall', 'land', 'crouch', 'hideBox', 'fail', 'cheer'],
      ],
      ['concierge', ['idle', 'walk', 'turn', 'notice', 'carry']],
      ['neighbour', ['idle', 'walk', 'turn', 'notice', 'carry']],
      ['courier', ['idle', 'walk', 'turn', 'notice', 'carry']],
      ['lift', ['open']],
      ['can', ['shine']],
      ['trolley', ['still']],
      ['cardboardBox', ['still']],
      ['laundryBasket', ['still']],
      ['plant', ['still']],
      ['pram', ['still']],
    ];
    for (const [id, animations] of required) {
      const sheet = sheets.get(id);
      const found = need(sheet, id);
      for (const animation of animations) {
        expect(found.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
  });
});
