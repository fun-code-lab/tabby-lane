// The credits screen (FR-24).
import type { I18n } from '../../i18n';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

export interface CreditsOptions {
  readonly i18n: I18n;
  readonly onBack: () => void;
}

export function createCreditsScreen(o: CreditsOptions): Screen {
  return {
    id: 'credits',
    build() {
      const t = o.i18n.t;
      const { root } = shell({ kind: 'main', title: t('credits.title') }, [
        el('p', { text: t('credits.free') }),
        el('p', { text: t('credits.art') }),
        el('p', { text: t('credits.tech') }),
        menu([button(t('common.back'), o.onBack, { className: 'primary' })]),
      ]);
      return root;
    },
    back: o.onBack,
  };
}
