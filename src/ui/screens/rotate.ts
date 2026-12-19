// The rotate notice (FR-2): on a touch device held upright the game pauses and asks for
// landscape. It is not a screen of the stack: nothing the player can press dismisses it, turning
// the device does.
import type { I18n } from '../../i18n';
import { el } from '../dom';

export interface RotateNotice {
  readonly root: HTMLElement;
  setVisible(visible: boolean): void;
  readonly visible: boolean;
  refresh(): void;
}

export function createRotateNotice(parent: HTMLElement, i18n: I18n): RotateNotice {
  const title = el('h2', { className: 'screen-title' });
  const body = el('p');
  const root = el('div', { className: 'screen rotate-notice', attrs: { role: 'alert' } }, [
    el('div', { className: 'card' }, [title, body]),
  ]);
  root.hidden = true;
  const write = (): void => {
    title.textContent = i18n.t('rotate.title');
    body.textContent = i18n.t('rotate.body');
  };
  write();
  parent.append(root);
  return {
    root,
    setVisible(visible) {
      root.hidden = !visible;
    },
    get visible() {
      return !root.hidden;
    },
    refresh: write,
  };
}
