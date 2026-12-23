// The ending card (FR-22, FR-24): a few words over the picture of the sunset in the alley, and one
// button that goes on to the credits. The picture stays visible behind it (the card sits at the
// bottom of the screen, nothing dims it).
import type { I18n } from '../../i18n';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

export interface EndingOptions {
  readonly i18n: I18n;
  readonly onContinue: () => void;
}

export function createEndingScreen(o: EndingOptions): Screen {
  return {
    id: 'ending',
    build() {
      const t = o.i18n.t;
      const { root } = shell({ kind: 'dialog', title: t('ending.title'), className: 'ending' }, [
        el('p', { text: t('ending.text') }),
        menu([button(t('ending.continue'), o.onContinue, { className: 'primary' })]),
      ]);
      return root;
    },
    back: o.onContinue,
  };
}
