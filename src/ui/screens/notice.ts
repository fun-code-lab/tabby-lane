// The one-time save notice (FR-27): a corrupt save was replaced, or the device cannot save.
import type { I18n } from '../../i18n';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

export type NoticeKind = 'corrupt' | 'noStorage';

export interface NoticeOptions {
  readonly i18n: I18n;
  readonly kind: NoticeKind;
  readonly onClose: () => void;
}

export function createNoticeScreen(o: NoticeOptions): Screen {
  return {
    id: 'notice',
    build() {
      const t = o.i18n.t;
      const { root } = shell({ kind: 'dialog', title: t('notice.title') }, [
        el('p', { text: t(o.kind === 'corrupt' ? 'notice.corrupt' : 'notice.noStorage') }),
        menu([button(t('common.ok'), o.onClose, { className: 'primary' })]),
      ]);
      return root;
    },
    back: o.onClose,
  };
}
