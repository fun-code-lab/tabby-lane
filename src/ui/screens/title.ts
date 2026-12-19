// The title screen (FR-24): Continue (when there is something to continue), New game, Settings,
// Credits.
import type { I18n } from '../../i18n';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

export interface TitleOptions {
  readonly i18n: I18n;
  /** The product name (the one place it is written is `src/app/config.ts`). */
  readonly name: string;
  /** The save has progress to continue from. */
  readonly hasProgress: boolean;
  readonly onContinue: () => void;
  readonly onNewGame: () => void;
  readonly onSettings: () => void;
  readonly onCredits: () => void;
}

export function createTitleScreen(o: TitleOptions): Screen {
  return {
    id: 'title',
    build() {
      const t = o.i18n.t;
      const buttons = [
        o.hasProgress ? button(t('title.continue'), o.onContinue, { className: 'primary' }) : null,
        button(t('title.newGame'), o.onNewGame, { className: o.hasProgress ? '' : 'primary' }),
        button(t('title.settings'), o.onSettings),
        button(t('title.credits'), o.onCredits),
      ].filter((b): b is HTMLButtonElement => b !== null);
      const { root } = shell(
        { kind: 'main', title: o.name, level: 1, className: 'screen-title-page' },
        [el('p', { className: 'tagline', text: t('title.tagline') }), menu(buttons)],
      );
      return root;
    },
  };
}
