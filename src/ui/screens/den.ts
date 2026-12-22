// The den screen (FR-23, FR-24): the wallet, the catalogue with prices, buying, and showing or
// hiding what is bought. Every item is one button, so the keyboard, a gamepad and a finger all use
// it the same way: press it to buy it, or to show or hide it once it is bought. An item that
// cannot be bought yet stays on the list and says why (`aria-disabled`: it keeps the focus, so a
// keyboard or gamepad player can read the reason). The screen reads the save it is given on every
// `build`; the session stores the change and refreshes the screens.
import { DEN_CATALOGUE, type DenItemId } from '../../core/den/catalogue';
import { isOwned, isShown } from '../../core/den/den';
import type { SaveV1 } from '../../core/progress/progress';
import { walletBalance } from '../../core/progress/wallet';
import type { I18n, MessageKey } from '../../i18n';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

/** What pressing an item's button does now. */
export type DenItemState = 'buy' | 'poor' | 'hide' | 'show';

export function denItemState(save: SaveV1, id: DenItemId): DenItemState {
  if (isOwned(save, id)) return isShown(save, id) ? 'hide' : 'show';
  const price = DEN_CATALOGUE.find((item) => item.id === id)?.price ?? 0;
  return walletBalance(save) >= price ? 'buy' : 'poor';
}

export interface DenOptions {
  readonly i18n: I18n;
  readonly get: () => SaveV1;
  readonly onBuy: (id: DenItemId) => void;
  readonly onToggle: (id: DenItemId) => void;
  readonly onBack: () => void;
}

export function createDenScreen(o: DenOptions): Screen {
  return {
    id: 'den',
    build() {
      const t = o.i18n.t;
      const save = o.get();
      const balance = walletBalance(save);
      const rows = DEN_CATALOGUE.map((item) => {
        const state = denItemState(save, item.id);
        const detail =
          state === 'buy'
            ? t('den.buy', { price: item.price })
            : state === 'poor'
              ? t('den.poor', { price: item.price, missing: item.price - balance })
              : t(state === 'hide' ? 'den.hide' : 'den.show');
        const name = t(`den.item.${item.id}` as MessageKey);
        const node = button(
          '',
          () => {
            if (state === 'buy') o.onBuy(item.id);
            else if (state === 'hide' || state === 'show') o.onToggle(item.id);
          },
          {
            className: 'den-item',
            attrs: {
              'data-item': item.id,
              'data-state': state,
              ...(state === 'poor' ? { 'aria-disabled': 'true' } : {}),
            },
          },
        );
        node.append(
          el('span', { className: 'den-name', text: name }),
          el('span', { className: 'den-detail', text: detail }),
        );
        return el('li', {}, [node]);
      });
      const { root } = shell(
        { kind: 'dialog', title: t('placeName.alley-box'), className: 'den' },
        [
          el('p', { className: 'den-wallet', text: t('den.wallet', { cans: balance }) }),
          el('p', { className: 'hint', text: t('den.hint') }),
          el('ul', { className: 'den-list', attrs: { 'aria-label': t('den.list') } }, rows),
          menu([
            button(t('common.back'), o.onBack, {
              className: 'primary',
              attrs: { 'data-role': 'back' },
            }),
          ]),
        ],
      );
      return root;
    },
    back: o.onBack,
  };
}
