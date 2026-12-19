// Stars as text with shapes (a filled star and an empty one), so they are never told by colour
// alone (NFR-7). The row has one accessible name, "2 of 3 stars".
import type { Stars } from '../../core/framework/stars';
import type { I18n } from '../../i18n';
import { el } from '../dom';

export function starsText(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}

export function starsRow(i18n: I18n, stars: Stars): HTMLElement {
  return el('span', {
    className: 'stars-row',
    text: starsText(stars),
    attrs: { role: 'img', 'aria-label': i18n.t('place.starsOf', { n: stars }) },
  });
}
