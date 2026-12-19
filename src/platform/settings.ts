// Settings (FR-25), kept under `tabbylane.settings`. Whatever is stored is untrusted (NFR-5):
// `normalizeSettings` clamps or defaults every field and drops the rest.
import { DEFAULT_DIFFICULTY, isDifficulty, type Difficulty } from '../core/balance/difficulty';
import { decodeEnvelope, encodeEnvelope, type Storage, type WriteStatus } from './storage';

export type Language = 'en' | 'es';
export type TouchMode = 'auto' | 'always' | 'never';

export interface Settings {
  difficulty: Difficulty;
  /** 0–100. */
  music: number;
  /** 0–100. */
  effects: number;
  language: Language;
  shake: boolean;
  touch: TouchMode;
  fullscreen: boolean;
}

/** What the defaults depend on, read from the browser by the caller. */
export interface SettingsEnv {
  /** `navigator.language`, e.g. "es-ES". */
  readonly language: string;
  /** `prefers-reduced-motion: reduce`. */
  readonly reducedMotion: boolean;
}

export const SETTINGS_KEY = 'settings';
export const SETTINGS_VERSION = 1;

export function languageFromBrowser(tag: string): Language {
  return /^es(?:[-_]|$)/i.test(tag) ? 'es' : 'en';
}

export function defaultSettings(env: SettingsEnv): Settings {
  return {
    difficulty: DEFAULT_DIFFICULTY,
    music: 60,
    effects: 80,
    language: languageFromBrowser(env.language),
    shake: !env.reducedMotion,
    touch: 'auto',
    fullscreen: false,
  };
}

function percent(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** A complete, in-range `Settings` from anything. */
export function normalizeSettings(raw: unknown, env: SettingsEnv): Settings {
  const base = defaultSettings(env);
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return base;
  const r = raw as Record<string, unknown>;
  const own = (k: string): unknown => (Object.hasOwn(r, k) ? r[k] : undefined);
  const language = own('language');
  const touch = own('touch');
  const difficulty = own('difficulty');
  return {
    difficulty: isDifficulty(difficulty) ? difficulty : base.difficulty,
    music: percent(own('music'), base.music),
    effects: percent(own('effects'), base.effects),
    language: language === 'en' || language === 'es' ? language : base.language,
    shake: typeof own('shake') === 'boolean' ? (own('shake') as boolean) : base.shake,
    touch: touch === 'auto' || touch === 'always' || touch === 'never' ? touch : base.touch,
    fullscreen:
      typeof own('fullscreen') === 'boolean' ? (own('fullscreen') as boolean) : base.fullscreen,
  };
}

/** Stored settings, or the defaults when missing, unreadable or broken. */
export function loadSettings(storage: Storage, env: SettingsEnv): Settings {
  const read = storage.read(SETTINGS_KEY);
  if (read.status !== 'ok' || read.value === null) return defaultSettings(env);
  return normalizeSettings(decodeEnvelope(read.value, SETTINGS_VERSION), env);
}

export function saveSettings(storage: Storage, settings: Settings, env: SettingsEnv): WriteStatus {
  const clean = normalizeSettings(settings, env);
  return storage.write(SETTINGS_KEY, encodeEnvelope(SETTINGS_VERSION, clean));
}
