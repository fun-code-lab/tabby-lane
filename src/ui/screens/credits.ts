// The credits screen (FR-24).
import type { I18n } from '../../i18n';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

export interface CreditsOptions {
  readonly i18n: I18n;
  readonly onBack: () => void;
  /** Shown after the ending: adds a thank-you line. */
  readonly afterEnding?: boolean;
}

export function createCreditsScreen(o: CreditsOptions): Screen {
  return {
    id: 'credits',
    build() {
      const t = o.i18n.t;
      const { root } = shell({ kind: 'main', title: t('credits.title') }, [
        el('p', { text: t('credits.free') }),
        el('p', { text: t('credits.art') }),
        el('p', { className: 'credits-generated', text: t('credits.generated') }),
        el('p', { text: t('credits.tech') }),
        o.afterEnding === true
          ? el('p', { className: 'credits-thanks', text: t('credits.thanks') })
          : null,
        menu([button(t('common.back'), o.onBack, { className: 'primary' })]),
      ]);
      return root;
    },
    back: o.onBack,
  };
}
