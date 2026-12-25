// The intro card (FR-5): the goal in one line and the inputs the minigame uses, as icons. It stays
// until the player presses a key, a gamepad button or Go (DECISIONS #81).
import type { MinigameId } from '../../core/framework/minigame';
import { BUTTON_GLYPHS } from '../../input/touch';
import type { ButtonId } from '../../input/buttons';
import type { I18n } from '../../i18n';
import { button, el, menu, shell } from '../dom';
import type { Screen } from '../screen-manager';

const MOVE: readonly ButtonId[] = ['left', 'right'];
const ALL: readonly ButtonId[] = ['left', 'right', 'up', 'down', 'action'];

/** The game inputs each minigame uses (SPEC FR-10 to FR-22). */
export const INPUTS_OF: Readonly<Record<MinigameId, readonly ButtonId[]>> = {
  'box-trip': ALL,
  kitchen: [...MOVE, 'up'],
  kittens: [...MOVE, 'up', 'action'],
  kneading: MOVE,
  'cap-golf': ['up', 'down', 'action', ...MOVE],
  'rising-water': [...MOVE, 'up', 'down'],
  library: [...MOVE, 'up', 'down'],
  'plush-shop': [...MOVE, 'up', 'down', 'action'],
  'cushion-stack': [...MOVE, 'up', 'action'],
  moth: [...MOVE, 'up'],
  'cart-run': [...MOVE, 'up', 'down'],
  hoist: [...MOVE, 'up', 'down'],
  'vet-escape': ALL,
};

export interface IntroOptions {
  readonly i18n: I18n;
  readonly minigame: MinigameId;
  readonly onGo: () => void;
}

export function createIntroScreen(o: IntroOptions): Screen {
  return {
    id: 'intro',
    build() {
      const t = o.i18n.t;
      const icons = INPUTS_OF[o.minigame].map((id) =>
        el('li', { className: 'input-item' }, [
          el('span', {
            className: 'input-glyph',
            text: BUTTON_GLYPHS[id],
            attrs: { 'aria-hidden': 'true' },
          }),
          el('span', { text: t(`button.${id}`) }),
        ]),
      );
      const { root } = shell(
        { kind: 'dialog', title: t(`minigame.${o.minigame}.name`), className: 'intro' },
        [
          el('p', { className: 'goal', text: t(`minigame.${o.minigame}.goal`) }),
          el('p', { className: 'inputs-title', text: t('intro.inputs') }),
          el('ul', { className: 'inputs' }, icons),
          el('p', { className: 'intro-hint', text: t('intro.anyKey') }),
          menu([button(t('intro.go'), o.onGo, { className: 'primary' })]),
        ],
      );
      return root;
    },
    back: o.onGo,
    anyKey: true,
  };
}
