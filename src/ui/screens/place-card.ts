// The place card (FR-3): name, verb, stars per difficulty, best time and cans, and Play. A locked
// place shows its gate ("Clear 3 minigames — 1/3"); one whose minigame is not built yet shows
// "Coming soon".
import { DIFFICULTIES, type Difficulty } from '../../core/balance/difficulty';
import type { MinigameId, Verb } from '../../core/framework/minigame';
import type { Stars } from '../../core/framework/stars';
import { bestOf, type SaveV1 } from '../../core/progress/progress';
import { gateProgress, placeStatus, type PlaceStatus } from '../../core/street/gates';
import { placeById, type PlaceId } from '../../core/street/places';
import type { I18n } from '../../i18n';
import { button, el, formatSeconds, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';
import { starsRow } from './stars';

/** Shapes standing for the verbs (decoration: the verb's name is always written too). */
export const VERB_ICONS: Readonly<Record<Verb, string>> = {
  sneak: '◐',
  jump: '▲',
  herd: '◆',
  rhythm: '♪',
  aim: '◎',
  climb: '↑',
  hush: '…',
  freeze: '■',
  stack: '▤',
  chase: '➤',
  dash: '»',
  ride: '⇅',
  all: '★',
};

export interface PlaceCardModel {
  readonly place: PlaceId;
  readonly minigame: MinigameId | null;
  readonly status: PlaceStatus;
  readonly gate: { readonly have: number; readonly need: number };
  readonly verb: Verb | null;
  /** Stars of the best result at each level (0 when not played). */
  readonly stars: Readonly<Record<Difficulty, Stars>>;
  /** The level the player will play, and its best time (in steps) and cans. */
  readonly difficulty: Difficulty;
  readonly bestSteps: number | null;
  readonly bestCans: number;
  readonly cansTotal: number;
}

/** What the game knows about the minigames that exist in this build. */
export interface MinigameCatalogue {
  has(id: MinigameId): boolean;
  verbOf(id: MinigameId): Verb | null;
  cansTotal(id: MinigameId): number;
}

export function placeCardModel(
  save: SaveV1,
  place: PlaceId,
  difficulty: Difficulty,
  catalogue: MinigameCatalogue,
): PlaceCardModel {
  const def = placeById(place);
  const id = def.minigame;
  const stars = {} as Record<Difficulty, Stars>;
  for (const level of DIFFICULTIES) {
    stars[level] = id === null ? 0 : (bestOf(save, id, level)?.stars ?? 0);
  }
  const current = id === null ? undefined : bestOf(save, id, difficulty);
  return {
    place,
    minigame: id,
    status: placeStatus(save, place, (m) => catalogue.has(m)),
    gate: gateProgress(save, place),
    verb: id === null ? null : catalogue.verbOf(id),
    stars,
    difficulty,
    bestSteps: current?.cleared === true ? current.bestSteps : null,
    bestCans: current?.bestCans ?? 0,
    cansTotal: id === null ? 0 : catalogue.cansTotal(id),
  };
}

export interface PlaceCardOptions {
  readonly i18n: I18n;
  readonly model: PlaceCardModel;
  readonly onPlay: () => void;
  readonly onBack: () => void;
}

export function createPlaceCardScreen(o: PlaceCardOptions): Screen {
  const m = o.model;
  return {
    id: 'place-card',
    build() {
      const t = o.i18n.t;
      const body: (Node | null)[] = [];
      if (m.minigame !== null) {
        body.push(el('p', { className: 'minigame-name', text: t(`minigame.${m.minigame}.name`) }));
      }
      if (m.verb !== null) {
        body.push(
          el('p', { className: 'verb' }, [
            el('span', {
              className: 'verb-icon',
              text: VERB_ICONS[m.verb],
              attrs: { 'aria-hidden': 'true' },
            }),
            el('span', { text: ` ${t('place.verb')}: ${t(`verb.${m.verb}`)}` }),
          ]),
        );
      }
      // The gate shows while it is not met, also for a place whose minigame is not built yet.
      const gateLine =
        m.gate.have < m.gate.need
          ? el('p', {
              className: 'gate',
              text: t(m.gate.need === 1 ? 'place.gateOne' : 'place.gate', {
                need: m.gate.need,
                have: m.gate.have,
              }),
            })
          : null;
      if (m.status === 'soon') {
        body.push(el('p', { className: 'soon', text: t('place.soon') }));
        body.push(el('p', { text: t('place.soonBody') }));
        if (gateLine !== null) body.push(gateLine);
      } else if (m.status === 'locked') {
        if (gateLine !== null) body.push(gateLine);
      } else {
        const rows = DIFFICULTIES.map((level) =>
          el('li', { className: 'stars-item', attrs: { 'data-level': level } }, [
            el('span', { className: 'stars-level', text: t(`difficulty.${level}`) }),
            starsRow(o.i18n, m.stars[level]),
          ]),
        );
        body.push(
          el('ul', { className: 'stars-list', attrs: { 'aria-label': t('place.stars') } }, rows),
        );
        body.push(
          el('p', {
            className: 'best',
            text:
              m.bestSteps === null
                ? t('place.bestNone')
                : t('place.best', { time: formatSeconds(m.bestSteps / 60) }),
          }),
        );
        body.push(
          el('p', {
            className: 'cans',
            text: t('place.cans', { have: m.bestCans, total: m.cansTotal }),
          }),
        );
      }
      const open = m.status === 'open';
      const back = button(t('common.back'), o.onBack, { attrs: { 'data-role': 'back' } });
      const actions = open
        ? [
            button(t('place.play'), o.onPlay, {
              className: 'primary',
              attrs: { 'data-role': 'play' },
            }),
            back,
          ]
        : [back];
      body.push(menu(actions));
      const { root } = shell(
        { kind: 'dialog', title: t(`placeName.${m.place}`), className: 'place-card' },
        body,
      );
      return root;
    },
    back: o.onBack,
  };
}
