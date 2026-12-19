// "New game" asks before it erases the save (FR-27). The safe answer has the focus.
import type { I18n } from '../../i18n';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

export interface ConfirmOptions {
  readonly i18n: I18n;
  readonly onErase: () => void;
  readonly onKeep: () => void;
}

export function createConfirmScreen(o: ConfirmOptions): Screen {
  return {
    id: 'confirm',
    build() {
      const t = o.i18n.t;
      const { root } = shell({ kind: 'dialog', title: t('confirm.title') }, [
        el('p', { text: t('confirm.body') }),
        menu([
          button(t('confirm.keep'), o.onKeep, {
            className: 'primary',
            attrs: { 'data-role': 'keep' },
          }),
          button(t('confirm.erase'), o.onErase, { attrs: { 'data-role': 'erase' } }),
        ]),
      ]);
      return root;
    },
    back: o.onKeep,
  };
}
