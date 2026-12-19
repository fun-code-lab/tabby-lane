import { describe, expect, it } from 'vitest';
import { PLACE_IDS } from '../core/street/places';
import { MINIGAME_IDS } from '../core/framework/minigame';
import { DIFFICULTIES } from '../core/balance/difficulty';
import { en } from './en';
import { es } from './es';
import { createI18n, fill, languageFromBrowser, placeholdersOf, translate } from './index';
import type { MessageKey } from './index';

const keys = Object.keys(en) as MessageKey[];

describe('i18n', () => {
  it('en and es have the same keys; browser language picks es', () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
    // Same `{name}` markers in both languages, and no empty text.
    for (const key of keys) {
      expect(es[key].trim(), key).not.toBe('');
      expect(placeholdersOf(es[key]).sort(), key).toEqual(placeholdersOf(en[key]).sort());
    }
    // First visit: Spanish if the browser language starts with "es", English otherwise (FR-26).
    expect(languageFromBrowser('es')).toBe('es');
    expect(languageFromBrowser('es-AR')).toBe('es');
    expect(languageFromBrowser('es_MX')).toBe('es');
    expect(languageFromBrowser('en-GB')).toBe('en');
    expect(languageFromBrowser('fr-FR')).toBe('en');
    expect(languageFromBrowser('esperanto')).toBe('en');
    const spanish = createI18n(languageFromBrowser('es-ES'));
    expect(spanish.t('title.newGame')).toBe(es['title.newGame']);
    expect(createI18n(languageFromBrowser('de')).t('title.newGame')).toBe(en['title.newGame']);
  });

  it('has a name for every place, minigame and difficulty, in both languages', () => {
    const needed: MessageKey[] = [
      ...PLACE_IDS.map((id) => `placeName.${id}` as const),
      ...MINIGAME_IDS.flatMap((id) => [`minigame.${id}.name`, `minigame.${id}.goal`] as const),
      ...DIFFICULTIES.map((d) => `difficulty.${d}` as const),
    ];
    for (const key of needed) {
      expect(key in en, key).toBe(true);
      expect(key in es, key).toBe(true);
    }
  });

  it('fills placeholders, leaves unknown ones, and tells listeners about a change', () => {
    expect(fill('Clear {need} — {have}/{need}', { need: 3, have: 1 })).toBe('Clear 3 — 1/3');
    expect(fill('Hello {who}', {})).toBe('Hello {who}');
    expect(translate('es', 'place.gate', { need: 2, have: 0 })).toBe('Supera 2 minijuegos — 0/2');

    const i18n = createI18n('en');
    const seen: string[] = [];
    const stop = i18n.onChange((language) => seen.push(language));
    i18n.setLanguage('en'); // no change, no call
    i18n.setLanguage('es');
    expect(i18n.language).toBe('es');
    stop();
    i18n.setLanguage('en');
    expect(seen).toEqual(['es']);
  });

  it('never writes the product name (it lives in src/app/config.ts)', () => {
    for (const key of keys) {
      expect(en[key], key).not.toMatch(/tabby/i);
      expect(es[key], key).not.toMatch(/tabby/i);
    }
  });
});
