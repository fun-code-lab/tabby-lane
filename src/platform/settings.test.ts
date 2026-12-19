import { describe, expect, it } from 'vitest';
import { createStorage, type StorageBackend } from './storage';
import {
  defaultSettings,
  loadSettings,
  normalizeSettings,
  saveSettings,
  type SettingsEnv,
} from './settings';

const env: SettingsEnv = { language: 'en-GB', reducedMotion: false };

function memory(): StorageBackend {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('settings', () => {
  it('has the documented defaults', () => {
    expect(defaultSettings(env)).toEqual({
      difficulty: 'normal',
      music: 60,
      effects: 80,
      language: 'en',
      shake: true,
      touch: 'auto',
      fullscreen: false,
    });
    expect(defaultSettings({ language: 'es-ES', reducedMotion: true })).toMatchObject({
      language: 'es',
      shake: false,
    });
    expect(defaultSettings({ language: 'fr', reducedMotion: false }).language).toBe('en');
  });

  it('normalises and clamps', () => {
    const s = normalizeSettings(
      {
        difficulty: 'impossible',
        music: 250,
        effects: -5.4,
        language: 'de',
        shake: 'yes',
        touch: 'always',
        fullscreen: true,
        extra: 1,
      },
      env,
    );
    expect(s).toEqual({
      difficulty: 'normal',
      music: 100,
      effects: 0,
      language: 'en',
      shake: true,
      touch: 'always',
      fullscreen: true,
    });
    expect(normalizeSettings({ music: 33.6, effects: NaN }, env)).toMatchObject({
      music: 34,
      effects: 80,
    });
    for (const junk of [null, 5, 'x', [], undefined]) {
      expect(normalizeSettings(junk, env)).toEqual(defaultSettings(env));
    }
    expect(normalizeSettings(JSON.parse('{"__proto__":{"music":1}}'), env).music).toBe(60);
  });

  it('round-trips through storage and ignores a broken value', () => {
    const backend = memory();
    const storage = createStorage(backend);
    const custom = { ...defaultSettings(env), difficulty: 'challenge' as const, music: 10 };
    expect(saveSettings(storage, custom, env)).toBe('saved');
    expect(loadSettings(storage, env)).toEqual(custom);
    backend.setItem('tabbylane.settings', '{oops');
    expect(loadSettings(storage, env)).toEqual(defaultSettings(env));
  });
});
