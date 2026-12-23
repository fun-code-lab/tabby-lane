import { describe, expect, it } from 'vitest';
import { KNEADING_BALANCE } from '../core/balance/kneading';
import { buildChart } from '../core/minigames/kneading';
import { NIGHT_MUSIC_X } from '../core/balance/street';
import { createGameAudio, EVENING_MARGIN, EVENING_X, tempoFor } from './game-audio';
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

describe('street music at night', () => {
  it('plays the night song east of the night line, with the same hysteresis', () => {
    const audio = createGameAudio(win as unknown as Window, output);
    const at = (catX?: number): string | null => {
      audio.update({ kind: 'street', catX });
      return audio.summary().song;
    };
    expect(at(2400)).toBe('street-evening');
    expect(at(NIGHT_MUSIC_X + EVENING_MARGIN)).toBe('street-evening');
    expect(at(NIGHT_MUSIC_X + EVENING_MARGIN + 1)).toBe('street-night');
    expect(at(NIGHT_MUSIC_X)).toBe('street-night');
    expect(at(NIGHT_MUSIC_X - EVENING_MARGIN)).toBe('street-night');
    expect(at(NIGHT_MUSIC_X - EVENING_MARGIN - 1)).toBe('street-evening');
    // Straight from the far end back to the first screen (fast travel): the day song.
    expect(at(3300)).toBe('street-night');
    expect(at(100)).toBe('street-day');
    // And straight to the night from the start.
    expect(at(3000)).toBe('street-night');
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
      ['climb', 'climb'],
      ['hush', 'quiet'],
      ['stack', 'puzzle'],
      ['chase', 'night-chase'],
      ['dash', 'dash'],
      ['ride', 'climb'],
      ['all', 'finale'],
    ] as const) {
      audio.update({ kind: 'minigame', verb, tension: 0 });
      expect(audio.summary().song).toBe(song);
    }
  });

  it('plays the ending tune in the ending scene, and stops it after', () => {
    const audio = createGameAudio(win as unknown as Window, output);
    audio.update({ kind: 'ending' });
    expect(audio.summary().song).toBe('ending');
    audio.update({ kind: 'silence' });
    expect(audio.summary().song).toBeNull();
  });
});

describe('tempo', () => {
  it('slows the tense songs and speeds the climb up with the water', () => {
    expect(tempoFor('jump', 0.2)).toBe(1);
    expect(tempoFor('jump', 0.9)).toBe(0.75);
    const climb = [0, 0.1, 0.4, 0.7, 1, 2].map((tension) => tempoFor('climb', tension));
    [1, 1, 1.1, 1.2, 1.3, 1.3].forEach((want, i) => {
      expect(climb[i]).toBeCloseTo(want, 5);
    });
    for (let i = 1; i < climb.length; i++)
      expect(climb[i]).toBeGreaterThanOrEqual(climb[i - 1] ?? 0);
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

describe('shop music', () => {
  it("follows the clerk's timer and gives way again", () => {
    const audio = createGameAudio(win as unknown as Window, output);
    audio.update({ kind: 'street' });
    audio.update({ kind: 'shop', seed: 1, difficulty: 'normal', step: 0 });
    expect(audio.summary().song).toBe('shop');
    audio.update({ kind: 'shop', seed: 1, difficulty: 'normal', step: 30 });
    expect(audio.summary().song).toBe('shop');
    audio.update({ kind: 'silence' });
    expect(audio.summary().song).toBeNull();
    audio.update({ kind: 'street' });
    expect(audio.summary().song).toBe('street-day');
  });
});
