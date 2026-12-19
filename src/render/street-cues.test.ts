import { describe, expect, it } from 'vitest';
import { artRegistry } from '../art';
import { STREET_EVENT_TYPES, createStreet } from '../core/street/street';
import {
  glowAlpha,
  markerAnimation,
  markerBob,
  pigeonAnimation,
  STREET_CUES,
  streetCueFor,
} from './street-cues';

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
});
