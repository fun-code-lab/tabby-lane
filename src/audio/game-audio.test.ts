import { describe, expect, it } from 'vitest';
import { KNEADING_BALANCE } from '../core/balance/kneading';
import { buildChart } from '../core/minigames/kneading';
import { createGameAudio, EVENING_MARGIN, EVENING_X } from './game-audio';
import type { AudioOutput } from './output';

const output: AudioOutput = {
  state: 'none',
  running: false,
  unlock: () => undefined,
  now: () => 0,
  play: () => 0,
  setVolumes: () => undefined,
  stopMusic: () => undefined,
  suspend: () => undefined,
  resume: () => undefined,
};
const win = { addEventListener: () => undefined, removeEventListener: () => undefined };

describe('street music', () => {
  it('turns to the evening variant on the far half, without flapping on the line', () => {
    const audio = createGameAudio(win as unknown as Window, output);
    const at = (catX?: number): string | null => {
      audio.update({ kind: 'street', catX });
      return audio.summary().song;
    };
    expect(at()).toBe('street-day');
    expect(at(EVENING_X)).toBe('street-day');
    expect(at(EVENING_X + EVENING_MARGIN + 1)).toBe('street-evening');
    expect(at(EVENING_X - 1)).toBe('street-evening');
    expect(at(EVENING_X - EVENING_MARGIN - 1)).toBe('street-day');
    expect(at(EVENING_X + 1)).toBe('street-day');
    expect(at(1800)).toBe('street-evening');
    // The title screen always has the day theme.
    expect(at()).toBe('street-day');
  });
});

describe('minigame music', () => {
  it('plays the theme of the verb', () => {
    const audio = createGameAudio(win as unknown as Window, output);
    for (const [verb, song] of [
      ['sneak', 'stealth'],
      ['jump', 'platform'],
      ['herd', 'herding'],
      ['aim', 'puzzle'],
    ] as const) {
      audio.update({ kind: 'minigame', verb, tension: 0 });
      expect(audio.summary().song).toBe(song);
    }
  });
});

describe('beat music', () => {
  it('replaces the song while an attempt plays, and gives way again', () => {
    const audio = createGameAudio(win as unknown as Window, output);
    const chart = buildChart(1, KNEADING_BALANCE.normal);
    audio.update({ kind: 'street' });
    audio.update({ kind: 'beats', chart, step: 0 });
    expect(audio.summary().song).toBe('kneading');
    audio.update({ kind: 'silence' });
    expect(audio.summary().song).toBeNull();
    audio.update({ kind: 'beats', chart, step: 0 });
    audio.update({ kind: 'street' });
    expect(audio.summary().song).toBe('street-day');
  });
});
