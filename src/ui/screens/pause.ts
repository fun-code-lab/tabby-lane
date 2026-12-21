// The pause menu (FR-5, FR-3): resume, restart (in a minigame), settings and back to the street.
// In the street it also lists every unlocked place and moves the cat there (fast travel, #19).
import { placeById, type AreaId, type PlaceId } from '../../core/street/places';
import type { I18n } from '../../i18n';
import { button, el, shell } from '../dom';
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
      // What the menu holds, in order: the buttons, and between them the names of the areas.
      const nodes: Node[] = [...items];
      const add = (node: HTMLButtonElement): void => {
        items.push(node);
        nodes.push(node);
      };
      if (o.context === 'minigame') {
        add(button(t('pause.restart'), o.onRestart, { attrs: { 'data-role': 'restart' } }));
      } else {
        // Places are grouped by the part of the street they are in (when there is more than one).
        const areas = new Set(o.places.map((place) => placeById(place).area));
        let current: AreaId | null = null;
        for (const place of o.places) {
          const area = placeById(place).area;
          if (areas.size > 1 && area !== current) {
            current = area;
            nodes.push(el('p', { className: 'menu-area', text: t(`area.${area}`) }));
          }
          add(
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
      add(button(t('pause.settings'), o.onSettings, { attrs: { 'data-role': 'settings' } }));
      add(
        o.context === 'minigame'
          ? button(t('pause.street'), o.onStreet, { attrs: { 'data-role': 'street' } })
          : button(t('pause.title-screen'), o.onTitle, { attrs: { 'data-role': 'title' } }),
      );
      const { root } = shell({ kind: 'dialog', title: t('pause.title'), className: 'pause' }, [
        el('div', { className: items.length > 6 ? 'menu-wrap scrolls' : 'menu-wrap' }, [
          el('div', { className: 'menu' }, nodes),
        ]),
      ]);
      return root;
    },
    back: o.onResume,
  };
}
