// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createI18n } from '../../i18n';
import { defaultSettings, type Settings } from '../../platform/settings';
import { ScreenManager } from '../screen-manager';
import { createSettingsScreen, SETTING_KEYS, settingValue, stepSetting } from './settings';

const base = (): Settings => defaultSettings({ language: 'en-GB', reducedMotion: false });

afterEach(() => {
  document.body.innerHTML = '';
});

describe('stepSetting', () => {
  it('cycles choices and wraps', () => {
    let s = base();
    expect(s.difficulty).toBe('normal');
    s = stepSetting(s, 'difficulty', 1, true);
    expect(s.difficulty).toBe('challenge');
    s = stepSetting(s, 'difficulty', 1, true);
    expect(s.difficulty).toBe('relaxed');
    s = stepSetting(s, 'difficulty', -1, false);
    expect(s.difficulty).toBe('challenge');
    expect(stepSetting(s, 'language', 1, true).language).toBe('es');
    expect(stepSetting(base(), 'touch', 1, true).touch).toBe('always');
    expect(stepSetting(base(), 'touch', -1, true).touch).toBe('never');
    expect(stepSetting(base(), 'shake', 1, true).shake).toBe(false);
    expect(stepSetting(base(), 'fullscreen', 1, true).fullscreen).toBe(true);
  });

  it('moves volumes by 10: the button wraps, left and right stop at the ends', () => {
    const at = (music: number): Settings => ({ ...base(), music });
    expect(stepSetting(at(60), 'music', 1, false).music).toBe(70);
    expect(stepSetting(at(60), 'music', -1, false).music).toBe(50);
    expect(stepSetting(at(100), 'music', 1, false).music).toBe(100);
    expect(stepSetting(at(0), 'music', -1, false).music).toBe(0);
    expect(stepSetting(at(100), 'music', 1, true).music).toBe(0);
    expect(stepSetting(at(0), 'music', -1, true).music).toBe(100);
    expect(stepSetting({ ...base(), effects: 80 }, 'effects', 1, true).effects).toBe(90);
  });
});

describe('settings screen', () => {
  function show(language: 'en' | 'es' = 'en') {
    document.body.innerHTML = '';
    const root = document.createElement('div');
    document.body.append(root);
    const manager = new ScreenManager(root);
    let settings = base();
    const i18n = createI18n(language);
    manager.push(
      createSettingsScreen({
        i18n,
        get: () => settings,
        set: (next) => {
          settings = next;
          manager.refresh();
        },
        fullscreenAvailable: true,
        onBack: () => {
          manager.pop();
        },
      }),
    );
    return { root, manager, get: () => settings };
  }

  it('has one button per setting and changes a value with the action button', () => {
    const { root, manager, get } = show();
    const rows = Array.from(root.querySelectorAll<HTMLElement>('[data-setting]'));
    expect(rows.map((r) => r.dataset.setting)).toEqual([...SETTING_KEYS]);
    expect(rows[0]?.textContent).toBe('Difficulty: Normal');
    expect(rows[1]?.textContent).toBe('Music volume: 60 %');
    // The first row has the focus; action cycles it; the focus stays on it after the redraw.
    manager.handle('action');
    expect(get().difficulty).toBe('challenge');
    expect(document.activeElement?.textContent).toBe('Difficulty: Challenge');
  });

  it('changes a value with left and right (a gamepad d-pad), without wrapping a volume', () => {
    const { manager, get } = show();
    manager.handle('down'); // music
    manager.handle('right');
    expect(get().music).toBe(70);
    manager.handle('left');
    manager.handle('left');
    expect(get().music).toBe(50);
    expect(document.activeElement?.textContent).toBe('Music volume: 50 %');
  });

  it('switches the whole screen to Spanish when the language changes', () => {
    const { root, manager, get } = show();
    manager.handle('down');
    manager.handle('down');
    manager.handle('down'); // language
    expect(document.activeElement?.getAttribute('data-setting')).toBe('language');
    manager.handle('action');
    expect(get().language).toBe('es');
    // Language is read from the i18n instance, which the session switches; here only the value.
    expect(root.querySelector('[data-setting="language"]')?.textContent).toContain('Español');
  });

  it('hides the full screen row when the browser cannot', () => {
    document.body.innerHTML = '';
    const root = document.createElement('div');
    document.body.append(root);
    new ScreenManager(root).push(
      createSettingsScreen({
        i18n: createI18n('en'),
        get: base,
        set: () => undefined,
        fullscreenAvailable: false,
        onBack: () => undefined,
      }),
    );
    expect(root.querySelector('[data-setting="fullscreen"]')).toBeNull();
    expect(settingValue(createI18n('en'), base(), 'fullscreen')).toBe('Off');
  });
});
