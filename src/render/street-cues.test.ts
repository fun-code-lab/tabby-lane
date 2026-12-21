import { describe, expect, it } from 'vitest';
import { artRegistry } from '../art';
import { STREET_EVENT_TYPES, createStreet } from '../core/street/street';
import {
  glowAlpha,
  markerAnimation,
  markerBob,
  nightLevel,
  nightTint,
  pigeonAnimation,
  STREET_CUES,
  streetCueFor,
  windowShown,
} from './street-cues';
import { NIGHT_FROM_X, NIGHT_FULL_X, NIGHT_STEPS } from '../core/balance/street';

describe('street cues', () => {
  it('maps every street event to an effect or sound', () => {
    for (const type of STREET_EVENT_TYPES) {
      const found = streetCueFor({ type });
      expect(found, type).not.toBeNull();
      expect((found?.effects.length ?? 0) > 0 || found?.sound != null, type).toBe(true);
    }
    expect(Object.keys(STREET_CUES).sort()).toEqual([...STREET_EVENT_TYPES].sort());
    expect(streetCueFor({ type: 'nothing' })).toBeNull();
  });

  it('shows a paw on open places, a padlock on the others, and a glow only when open', () => {
    expect(markerAnimation('open')).toBe('open');
    expect(markerAnimation('locked')).toBe('locked');
    expect(markerAnimation('soon')).toBe('locked');
    const marker = artRegistry.sheets.find((sheet) => sheet.id === 'placeMarker');
    const frames = Object.values(marker?.animations ?? {}).map((a) => a.frames[0]?.join('/'));
    // Two different pictures, not one picture in two colours (NFR-7).
    expect(new Set(frames).size).toBe(2);
    expect(glowAlpha('locked', true)).toBe(0);
    expect(glowAlpha('soon', false)).toBe(0);
    expect(glowAlpha('open', true)).toBeGreaterThan(glowAlpha('open', false));
  });

  it('bobs the marker by whole pixels, and not at all with reduced motion', () => {
    for (let ms = 0; ms < 2000; ms += 50) {
      const bob = markerBob(ms, false);
      expect(Number.isInteger(bob)).toBe(true);
      expect(markerBob(ms, true)).toBe(0);
    }
    expect(new Set([0, 250, 500, 750].map((ms) => markerBob(ms, false))).size).toBeGreaterThan(1);
  });

  it('picks a sprite animation that exists for every pigeon at every time', () => {
    const pigeon = artRegistry.sheets.find((sheet) => sheet.id === 'pigeon');
    const street = createStreet({ seed: 1 });
    const seen = new Set<string>();
    for (const p of street.pigeons) {
      for (let steps = 0; steps < 1000; steps += 10) {
        const name = pigeonAnimation(p, steps);
        seen.add(name);
        expect(Object.keys(pigeon?.animations ?? {})).toContain(name);
      }
      expect(pigeonAnimation({ ...p, phase: 'fly' }, 0)).toBe('fly');
    }
    expect(seen).toEqual(new Set(['peck', 'still']));
  });

  it('the evening falls in equal steps between two x, and the street is day before and night after', () => {
    expect(nightLevel(0)).toBe(0);
    expect(nightLevel(NIGHT_FROM_X)).toBe(0);
    expect(nightLevel(NIGHT_FULL_X)).toBe(1);
    expect(nightLevel(NIGHT_FULL_X + 400)).toBe(1);
    const levels = new Set<number>();
    let last = 0;
    for (let x = NIGHT_FROM_X; x <= NIGHT_FULL_X; x += 5) {
      const level = nightLevel(x);
      expect(level).toBeGreaterThanOrEqual(last);
      last = level;
      levels.add(level);
    }
    // 0, then NIGHT_STEPS steps up to 1.
    expect(levels.size).toBe(NIGHT_STEPS + 1);
  });

  it('dims furniture to a cold grey at night and leaves it alone by day; most windows light up', () => {
    expect(nightTint(0)).toBe(0xffffff);
    expect(nightTint(1)).toBe(0x8890c8);
    expect(nightTint(0.5)).toBeGreaterThan(nightTint(1));
    // By day a window follows its own rhythm; at night two out of three are lit whatever it says.
    expect(windowShown(false, 1, 0)).toBe(false);
    expect(windowShown(true, 1, 0)).toBe(true);
    expect([0, 1, 2, 3, 4, 5].map((i) => windowShown(false, i, 1))).toEqual([
      false,
      true,
      true,
      false,
      true,
      true,
    ]);
    expect(windowShown(true, 0, 1)).toBe(true);
  });
});
