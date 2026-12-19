// The results card (FR-5): the outcome, the stars of this attempt and the best ones, and
// Retry / Street, with Retry focused.
import type { Difficulty } from '../../core/balance/difficulty';
import type { Stars } from '../../core/framework/stars';
import type { I18n } from '../../i18n';
import { button, el, formatSeconds, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';
import { starsRow } from './stars';

export interface ResultsModel {
  readonly outcome: 'cleared' | 'failed' | 'timeOut';
  /** Stars of this attempt. */
  readonly stars: Stars;
  /** Best stars at this level so far (this attempt included). */
  readonly bestStars: Stars;
  readonly difficulty: Difficulty;
  readonly steps: number;
  readonly cans: number;
  readonly cansTotal: number;
}

export interface ResultsOptions {
  readonly i18n: I18n;
  readonly model: ResultsModel;
  readonly onRetry: () => void;
  readonly onStreet: () => void;
}

export function createResultsScreen(o: ResultsOptions): Screen {
  const m = o.model;
  return {
    id: 'results',
    build() {
      const t = o.i18n.t;
      const { root } = shell(
        { kind: 'dialog', title: t(`results.${m.outcome}`), className: 'results' },
        [
          el('p', { className: 'difficulty', text: t(`difficulty.${m.difficulty}`) }),
          el('p', { className: 'earned' }, [
            el('span', { text: `${t('results.stars')}: ` }),
            starsRow(o.i18n, m.stars),
          ]),
          el('p', { className: 'best-stars' }, [
            el('span', { text: `${t('results.best')}: ` }),
            starsRow(o.i18n, m.bestStars),
          ]),
          el('p', { text: t('results.time', { time: formatSeconds(m.steps / 60) }) }),
          el('p', { text: t('results.cans', { have: m.cans, total: m.cansTotal }) }),
          menu([
            button(t('results.retry'), o.onRetry, {
              className: 'primary',
              attrs: { 'data-role': 'retry' },
            }),
            button(t('results.street'), o.onStreet, { attrs: { 'data-role': 'street' } }),
          ]),
        ],
      );
      return root;
    },
    initialFocus: (root) => root.querySelector<HTMLElement>('[data-role="retry"]'),
    back: o.onStreet,
  };
}
