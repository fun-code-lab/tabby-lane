// The pause menu (FR-5, FR-3): resume, restart (in a minigame), settings and back to the street.
// In the street it also lists every unlocked place and moves the cat there (fast travel, #19).
import type { PlaceId } from '../../core/street/places';
import type { I18n } from '../../i18n';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

export interface PauseOptions {
  readonly i18n: I18n;
  readonly context: 'street' | 'minigame';
  /** Unlocked places of this build, for fast travel (street only). */
  readonly places: readonly PlaceId[];
  readonly onResume: () => void;
  readonly onRestart: () => void;
  readonly onSettings: () => void;
  /** Minigame: back to the street. */
  readonly onStreet: () => void;
  /** Street: quit to the title screen. */
  readonly onTitle: () => void;
  readonly onTravel: (place: PlaceId) => void;
}

export function createPauseScreen(o: PauseOptions): Screen {
  return {
    id: 'pause',
    build() {
      const t = o.i18n.t;
      const items: HTMLButtonElement[] = [
        button(t('pause.resume'), o.onResume, {
          className: 'primary',
          attrs: { 'data-role': 'resume' },
        }),
      ];
      if (o.context === 'minigame') {
        items.push(button(t('pause.restart'), o.onRestart, { attrs: { 'data-role': 'restart' } }));
      } else {
        for (const place of o.places) {
          items.push(
            button(
              t('pause.travel', { place: t(`placeName.${place}`) }),
              () => {
                o.onTravel(place);
              },
              { attrs: { 'data-role': 'travel', 'data-place': place } },
            ),
          );
        }
      }
      items.push(button(t('pause.settings'), o.onSettings, { attrs: { 'data-role': 'settings' } }));
      items.push(
        o.context === 'minigame'
          ? button(t('pause.street'), o.onStreet, { attrs: { 'data-role': 'street' } })
          : button(t('pause.title-screen'), o.onTitle, { attrs: { 'data-role': 'title' } }),
      );
      const { root } = shell({ kind: 'dialog', title: t('pause.title'), className: 'pause' }, [
        el('div', { className: items.length > 6 ? 'menu-wrap scrolls' : 'menu-wrap' }, [
          menu(items),
        ]),
      ]);
      return root;
    },
    back: o.onResume,
  };
}
