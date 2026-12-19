// Settings (FR-25). Every row is one button that shows its value: pressing it, or left and right,
// changes the value (so a gamepad can use it too). The screen reads the settings it is given on
// every `build`, so the session just stores the new value and refreshes the screens.
import { DIFFICULTIES } from '../../core/balance/difficulty';
import type { I18n, MessageKey } from '../../i18n';
import type { Language, Settings, TouchMode } from '../../platform/settings';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

export type SettingKey =
  'difficulty' | 'music' | 'effects' | 'language' | 'shake' | 'touch' | 'fullscreen';

export const SETTING_KEYS: readonly SettingKey[] = [
  'difficulty',
  'music',
  'effects',
  'language',
  'shake',
  'touch',
  'fullscreen',
];

const LANGUAGES: readonly Language[] = ['en', 'es'];
const TOUCH_MODES: readonly TouchMode[] = ['auto', 'always', 'never'];
const VOLUME_STEP = 10;

function cycle<T>(list: readonly T[], value: T, direction: -1 | 1): T {
  const at = list.indexOf(value);
  return list[(at + direction + list.length) % list.length] ?? value;
}

/**
 * `settings` with `key` moved one step: cycling for choices (wrapping), 10 % for volumes (stopping
 * at the ends when `wrap` is false, i.e. with left and right; wrapping with the button itself).
 */
export function stepSetting(
  settings: Settings,
  key: SettingKey,
  direction: -1 | 1,
  wrap: boolean,
): Settings {
  switch (key) {
    case 'difficulty':
      return { ...settings, difficulty: cycle(DIFFICULTIES, settings.difficulty, direction) };
    case 'music':
    case 'effects': {
      const next = settings[key] + direction * VOLUME_STEP;
      const over = wrap ? 0 : 100;
      const under = wrap ? 100 : 0;
      const value = next > 100 ? over : next < 0 ? under : next;
      return { ...settings, [key]: value };
    }
    case 'language':
      return { ...settings, language: cycle(LANGUAGES, settings.language, direction) };
    case 'touch':
      return { ...settings, touch: cycle(TOUCH_MODES, settings.touch, direction) };
    case 'shake':
      return { ...settings, shake: !settings.shake };
    case 'fullscreen':
      return { ...settings, fullscreen: !settings.fullscreen };
  }
}

const LABELS: Readonly<Record<SettingKey, MessageKey>> = {
  difficulty: 'difficulty.label',
  music: 'settings.music',
  effects: 'settings.effects',
  language: 'settings.language',
  shake: 'settings.shake',
  touch: 'settings.touch',
  fullscreen: 'settings.fullscreen',
};

export function settingValue(i18n: I18n, settings: Settings, key: SettingKey): string {
  const t = i18n.t;
  switch (key) {
    case 'difficulty':
      return t(`difficulty.${settings.difficulty}`);
    case 'music':
    case 'effects':
      return `${String(settings[key])} %`;
    case 'language':
      return t(`language.${settings.language}`);
    case 'touch':
      return t(`touch.${settings.touch}`);
    case 'shake':
      return t(settings.shake ? 'common.on' : 'common.off');
    case 'fullscreen':
      return t(settings.fullscreen ? 'common.on' : 'common.off');
  }
}

export interface SettingsOptions {
  readonly i18n: I18n;
  readonly get: () => Settings;
  readonly set: (next: Settings) => void;
  /** False hides the full-screen row (the browser cannot do it). */
  readonly fullscreenAvailable: boolean;
  readonly onBack: () => void;
}

export function createSettingsScreen(o: SettingsOptions): Screen {
  const keys = SETTING_KEYS.filter((key) => key !== 'fullscreen' || o.fullscreenAvailable);
  return {
    id: 'settings',
    build() {
      const t = o.i18n.t;
      const settings = o.get();
      const rows = keys.map((key) =>
        button(
          `${t(LABELS[key])}: ${settingValue(o.i18n, settings, key)}`,
          () => {
            o.set(stepSetting(o.get(), key, 1, true));
          },
          { className: 'setting', attrs: { 'data-setting': key } },
        ),
      );
      const { root } = shell({ kind: 'main', title: t('settings.title'), className: 'settings' }, [
        el('p', { className: 'hint', text: t('settings.hint') }),
        menu(rows),
        menu([
          button(t('common.back'), o.onBack, {
            className: 'primary',
            attrs: { 'data-role': 'back' },
          }),
        ]),
      ]);
      return root;
    },
    horizontal(direction, focused) {
      const key = focused.dataset.setting as SettingKey | undefined;
      if (key === undefined) return false;
      o.set(stepSetting(o.get(), key, direction, false));
      return true;
    },
    back: o.onBack,
  };
}
