import { describe, expect, it } from 'vitest';
import { artRegistry } from '../../art';
import { CAN_PAW_STEPS, SUSPICION_LIMIT } from '../../core/balance/plush-shop';
import { createAttempt, stepAttempt } from '../../core/framework/attempt';
import type { SimEvent } from '../../core/framework/events';
import { NO_INPUT } from '../../core/game-input';
import {
  CANS,
  CLERK_X,
  createPlushShop,
  inputFor,
  PLUSH_SHOP_EVENT_TYPES,
  plushShop,
  SECTION_COUNT,
  SECTION_W,
  SHOP_W,
  tuningOf,
} from '../../core/minigames/plush-shop';
import { EFFECT_CUES } from './cue';
import { hasView, isPlayable } from './index';
import {
  BAR,
  catLook,
  clerkLook,
  CLERK_CLEAR,
  cueFor,
  MARK_X,
  panelIcon,
  pawProgress,
  PLUSH_SHEETS,
  PLUSH_SHOP_CUES,
  plushSpots,
  sectionFrame,
  windowBar,
} from './plush-shop';

describe('plush-shop view', () => {
  it('maps every event to an effect or sound', () => {
    const events: SimEvent[] = PLUSH_SHOP_EVENT_TYPES.map((type) => ({ type }));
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
    for (const type of Object.keys(PLUSH_SHOP_CUES)) {
      expect(PLUSH_SHOP_EVENT_TYPES).toContain(type);
    }
    expect(cueFor({ type: 'nothing' })).toBeNull();
    expect(cueFor({ type: 'attemptEnded', status: 'weird' } as SimEvent)).toBeNull();
    // The humming breaking off is a visible event as well as a sound.
    expect(PLUSH_SHOP_CUES.humStop.effects.length).toBeGreaterThan(0);
  });

  it('every event a real attempt emits has a cue', () => {
    const attempt = createAttempt(plushShop, 'relaxed', 2);
    const seen = new Set<string>();
    // Walking, then sitting, lying and raising a paw in turn, until she has looked twice.
    for (let i = 0; i < 1800 && attempt.status === 'running'; i++) {
      const phase = Math.floor(i / 45) % 6;
      const input =
        phase === 0 || phase === 3
          ? { ...NO_INPUT, right: true }
          : inputFor((['sit', 'lie', 'paw'] as const)[phase % 3] ?? 'sit');
      for (const event of stepAttempt(attempt, input)) {
        seen.add(event.type);
        expect(cueFor(event), event.type).not.toBeNull();
      }
    }
    for (const type of ['humStop', 'look', 'lookEnd', 'posed']) {
      expect(seen.has(type), type).toBe(true);
    }
  });

  it("shows the clerk's timer: a note, the note crossed out, then the pose she wants", () => {
    const s = createPlushShop(1, 'normal');
    expect(clerkLook(s)).toBe('idle');
    expect(panelIcon(s)).toBe('hum');
    expect(windowBar(s)).toBeNull();
    s.clerk.phase = 'warning';
    s.clerk.phaseStep = 0;
    s.clerk.length = tuningOf(s).warningSteps;
    expect(clerkLook(s)).toBe('warn');
    expect(panelIcon(s)).toBe('stop');
    expect(windowBar(s)?.kind).toBe('warn');
    // The warning bar runs down to nothing on its last step.
    s.clerk.phaseStep = s.clerk.length - 1;
    expect(windowBar(s)?.fraction).toBe(0);
    s.clerk.phase = 'looking';
    s.clerk.length = tuningOf(s).lookSteps;
    for (const pose of ['sit', 'lie', 'paw'] as const) {
      s.clerk.cue = pose;
      expect(panelIcon(s)).toBe(pose);
    }
    expect(clerkLook(s)).toBe('look');
    // The bar tells "take the pose" until the pose window ends, then "hold it".
    s.clerk.phaseStep = 0;
    expect(windowBar(s)?.kind).toBe('pose');
    s.clerk.phaseStep = tuningOf(s).poseWindowSteps - 1;
    expect(windowBar(s)?.kind).toBe('pose');
    s.clerk.phaseStep = tuningOf(s).poseWindowSteps;
    expect(windowBar(s)?.kind).toBe('hold');
    s.clerk.suspicious = true;
    expect(clerkLook(s)).toBe('caught');
    // The bar and the marks fit beside the panel, inside the screen.
    expect(BAR.x).toBeGreaterThan(0);
    expect(BAR.x + BAR.w).toBeLessThan(480);
    expect(MARK_X).toHaveLength(SUSPICION_LIMIT);
  });

  it('shows the cat as itself walking and standing, and in a pose with the pose sheet', () => {
    const s = createPlushShop(1, 'normal');
    expect(catLook(s, false)).toEqual({ sheet: 'cat', anim: 'idle' });
    s.cat.moved = true;
    expect(catLook(s, false)).toEqual({ sheet: 'cat', anim: 'walk' });
    for (const pose of ['sit', 'lie', 'paw'] as const) {
      s.cat.pose = pose;
      expect(catLook(s, false)).toEqual({ sheet: 'cat-pose', anim: pose });
    }
    s.phase = 'caught';
    expect(catLook(s, false)).toEqual({ sheet: 'cat', anim: 'fail' });
    s.phase = 'play';
    expect(catLook(s, true).anim).toBe('fail');
    s.phase = 'cleared';
    expect(catLook(s, false).anim).toBe('cheer');
  });

  it('puts plush cats on the stage and both shelves of every section, none hiding the clerk', () => {
    const spots = plushSpots();
    for (let section = 0; section < SECTION_COUNT; section++) {
      const mine = spots.filter((spot) => spot.section === section);
      // The stockroom door takes the lower shelf of the last section.
      const rows = section === SECTION_COUNT - 1 ? ['front', 'high'] : ['front', 'low', 'high'];
      for (const row of rows) {
        expect(
          mine.some((spot) => spot.row === row),
          `section ${String(section)} ${row}`,
        ).toBe(true);
      }
      for (const spot of mine) {
        expect(spot.x).toBeGreaterThanOrEqual(section * SECTION_W);
        expect(spot.x).toBeLessThan((section + 1) * SECTION_W);
      }
    }
    for (const spot of spots.filter((s) => s.row === 'front')) {
      expect(Math.abs(spot.x - CLERK_X), String(spot.x)).toBeGreaterThanOrEqual(CLERK_CLEAR);
    }
    // All three colourings are used, so no plush is "the" fake one.
    expect(new Set(spots.map((spot) => spot.sheet))).toEqual(new Set(PLUSH_SHEETS));
    // Nothing stands in front of the stockroom door at the right end.
    const door = SHOP_W - 40;
    expect(spots.filter((s) => s.row === 'front' && s.x > door - 8)).toEqual([]);
  });

  it('shows the paw time under a can, and frames the section a cue is read from', () => {
    const s = createPlushShop(1, 'normal');
    expect(pawProgress(s)).toBeNull();
    const can = CANS[0];
    s.cat.x = can?.x ?? 0;
    s.cat.pawSteps = CAN_PAW_STEPS / 2;
    expect(pawProgress(s)).toEqual({ can: 0, fraction: 0.5 });
    s.cans[0] = true;
    expect(pawProgress(s)).toBeNull();
    const frame = sectionFrame(3);
    expect([frame.x, frame.w]).toEqual([3 * SECTION_W, SECTION_W]);
  });

  it('only uses sheets that exist, and has a view registered', () => {
    expect(hasView('plush-shop')).toBe(true);
    expect(isPlayable('plush-shop')).toBe(true);
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const required: [string, string[]][] = [
      ['cat', ['idle', 'walk', 'fail', 'cheer']],
      ['cat-pose', ['sit', 'lie', 'paw']],
      ['plushA', ['sit', 'lie', 'paw']],
      ['plushB', ['sit', 'lie', 'paw']],
      ['plushC', ['sit', 'lie', 'paw']],
      ['clerk', ['idle', 'warn', 'look', 'caught']],
      ['poseCue', ['hum', 'stop', 'sit', 'lie', 'paw']],
      ['suspicionMark', ['off', 'on']],
      ['humNotes', ['float']],
      ['canStand', ['idle']],
      ['can', ['shine']],
    ];
    for (const [id, animations] of required) {
      for (const animation of animations) {
        expect(sheets.get(id)?.animations[animation], `${id}/${animation}`).toBeDefined();
      }
    }
    expect(artRegistry.tilemaps.map((map) => map.id)).toContain('shop');
  });
});
