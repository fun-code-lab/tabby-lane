// Translation (FR-26): `t(key, params)` looks the key up in the language in use. `en` and `es`
// have the same keys (a test checks it), so a lookup never fails for a valid key.
import type { Language } from '../platform/settings';
import { en, type MessageKey } from './en';
import { es } from './es';

export type { MessageKey } from './en';
export { languageFromBrowser } from '../platform/settings';

export type Params = Readonly<Record<string, string | number>>;

const TABLES: Readonly<Record<Language, Readonly<Record<MessageKey, string>>>> = { en, es };

/** The `{name}` markers a message contains, in order. */
export function placeholdersOf(message: string): string[] {
  return Array.from(message.matchAll(/\{(\w+)\}/g), (m) => m[1] ?? '');
}

/** `message` with each `{name}` replaced by `params.name`; an unknown name is left as it is. */
export function fill(message: string, params: Params = {}): string {
  return message.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : whole,
  );
}

export function translate(language: Language, key: MessageKey, params?: Params): string {
  return fill(TABLES[language][key], params);
}

export interface I18n {
  readonly language: Language;
  /** A property, not a method: screens take `const t = i18n.t`. */
  readonly t: (key: MessageKey, params?: Params) => string;
  setLanguage(language: Language): void;
  /** Calls `listener` after every language change; returns the way to stop listening. */
  onChange(listener: (language: Language) => void): () => void;
}

export function createI18n(initial: Language): I18n {
  let language = initial;
  const listeners = new Set<(language: Language) => void>();
  return {
    get language() {
      return language;
    },
    t: (key, params) => translate(language, key, params),
    setLanguage(next) {
      if (next === language) return;
      language = next;
      for (const listener of [...listeners]) listener(language);
    },
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
