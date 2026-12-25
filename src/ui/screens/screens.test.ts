// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { MINIGAME_IDS } from '../../core/framework/minigame';
import type { PlaceId } from '../../core/street/places';
import { createI18n } from '../../i18n';
import { ScreenManager } from '../screen-manager';
import { createConfirmScreen } from './confirm';
import { createCreditsScreen } from './credits';
import { createIntroScreen, INPUTS_OF } from './intro';
import { createNoticeScreen } from './notice';
import { createPauseScreen } from './pause';
import { createRotateNotice } from './rotate';
import { createTitleScreen } from './title';

function open(screen: Parameters<ScreenManager['push']>[0]) {
  document.body.innerHTML = '';
  const root = document.createElement('div');
  document.body.append(root);
  const manager = new ScreenManager(root);
  manager.push(screen);
  return { root, manager };
}

afterEach(() => {
  document.body.innerHTML = '';
});

const i18n = createI18n('en');
const noop = (): void => undefined;

describe('title screen', () => {
  const make = (hasProgress: boolean, log: string[] = []) =>
    open(
      createTitleScreen({
        i18n,
        name: 'Test Name',
        hasProgress,
        onContinue: () => log.push('continue'),
        onNewGame: () => log.push('new'),
        onSettings: () => log.push('settings'),
        onCredits: () => log.push('credits'),
      }),
    );

  it('offers Continue only when there is progress, and focuses the first button', () => {
    const fresh = make(false);
    expect(fresh.root.querySelector('h1')?.textContent).toBe('Test Name');
    expect(Array.from(fresh.root.querySelectorAll('button')).map((b) => b.textContent)).toEqual([
      'New game',
      'Settings',
      'Credits',
    ]);
    expect(document.activeElement?.textContent).toBe('New game');

    const log: string[] = [];
    const saved = make(true, log);
    expect(Array.from(saved.root.querySelectorAll('button')).map((b) => b.textContent)).toEqual([
      'Continue',
      'New game',
      'Settings',
      'Credits',
    ]);
    expect(document.activeElement?.textContent).toBe('Continue');
    saved.manager.handle('action');
    expect(log).toEqual(['continue']);
  });
});

describe('confirm and notice', () => {
  it('confirm focuses the safe answer and Back keeps the game', () => {
    const log: string[] = [];
    const { manager } = open(
      createConfirmScreen({
        i18n,
        onErase: () => log.push('erase'),
        onKeep: () => log.push('keep'),
      }),
    );
    expect(document.activeElement?.getAttribute('data-role')).toBe('keep');
    manager.handle('pause');
    expect(log).toEqual(['keep']);
    manager.handle('down');
    manager.handle('action');
    expect(log).toEqual(['keep', 'erase']);
  });

  it('notice tells what happened to the save and closes', () => {
    const log: string[] = [];
    const corrupt = open(
      createNoticeScreen({ i18n, kind: 'corrupt', onClose: () => log.push('x') }),
    );
    expect(corrupt.root.textContent).toContain('could not be read');
    corrupt.manager.handle('action');
    expect(log).toEqual(['x']);
    const none = open(createNoticeScreen({ i18n, kind: 'noStorage', onClose: noop }));
    expect(none.root.textContent).toContain('does not let the game save');
  });
});

describe('credits and rotate notice', () => {
  it('credits goes back', () => {
    const log: string[] = [];
    const { manager, root } = open(createCreditsScreen({ i18n, onBack: () => log.push('back') }));
    expect(root.querySelector('h2')?.textContent).toBe('Credits');
    manager.handle('pause');
    expect(log).toEqual(['back']);
  });

  it('rotate notice shows and hides, and follows the language', () => {
    const parent = document.createElement('div');
    document.body.append(parent);
    const lang = createI18n('en');
    const notice = createRotateNotice(parent, lang);
    expect(notice.visible).toBe(false);
    notice.setVisible(true);
    expect(notice.visible).toBe(true);
    expect(parent.textContent).toContain('Please rotate your device');
    expect(notice.root.getAttribute('role')).toBe('alert');
    lang.setLanguage('es');
    notice.refresh();
    expect(parent.textContent).toContain('Gira el dispositivo');
  });
});

describe('intro card', () => {
  it('shows the goal and the inputs as icons with names, and Go! is focused', () => {
    const log: string[] = [];
    const { root } = open(
      createIntroScreen({ i18n, minigame: 'box-trip', onGo: () => log.push('go') }),
    );
    expect(root.querySelector('h2')?.textContent).toBe('The Travelling Box');
    expect(root.querySelector('.goal')?.textContent).toContain('Reach the lift');
    const items = Array.from(root.querySelectorAll('.input-item'));
    expect(items.map((i) => i.querySelector('span:last-child')?.textContent)).toEqual([
      'Left',
      'Right',
      'Jump',
      'Down',
      'Action',
    ]);
    // The glyph is decoration; the name is real text.
    expect(items[0]?.querySelector('[aria-hidden="true"]')?.textContent).toBe('◀');
    expect(document.activeElement?.textContent).toBe('Go!');
    expect(root.querySelector('.intro-hint')?.textContent).toBe('Press any key or button to start');
  });

  it('knows the inputs of every minigame of the spec', () => {
    for (const id of MINIGAME_IDS) {
      expect(INPUTS_OF[id].length, id).toBeGreaterThan(0);
      expect(new Set(INPUTS_OF[id]).size, id).toBe(INPUTS_OF[id].length);
    }
  });
});

describe('pause menu', () => {
  const make = (context: 'street' | 'minigame', places: PlaceId[], log: string[]) =>
    open(
      createPauseScreen({
        i18n,
        context,
        places,
        onResume: () => log.push('resume'),
        onRestart: () => log.push('restart'),
        onSettings: () => log.push('settings'),
        onStreet: () => log.push('street'),
        onTitle: () => log.push('title'),
        onTravel: (p) => log.push(`travel:${p}`),
      }),
    );
  const labels = (root: HTMLElement): (string | null)[] =>
    Array.from(root.querySelectorAll('button')).map((b) => b.textContent);

  it('in a minigame: resume, restart, settings, back to the street', () => {
    const log: string[] = [];
    const { root, manager } = make('minigame', ['lobby-door'], log);
    expect(labels(root)).toEqual(['Resume', 'Restart', 'Settings', 'Back to the street']);
    expect(document.activeElement?.getAttribute('data-role')).toBe('resume');
    manager.handle('pause'); // Escape or Start resumes
    expect(log).toEqual(['resume']);
  });

  it('in the street: lists every unlocked place for fast travel', () => {
    const log: string[] = [];
    const { root, manager } = make('street', ['lobby-door', 'kitchen-window'], log);
    expect(labels(root)).toEqual([
      'Resume',
      'Go to Building lobby',
      'Go to Kitchen window',
      'Settings',
      'Quit to title',
    ]);
    manager.handle('down');
    manager.handle('down');
    manager.handle('action');
    expect(log).toEqual(['travel:kitchen-window']);
  });

  it('in the street: groups the places by the part of the street they are in', () => {
    const log: string[] = [];
    const { root } = make(
      'street',
      ['lobby-door', 'kitchen-window', 'courtyard-gate', 'library-door', 'street-lamp'],
      log,
    );
    const rows = Array.from(root.querySelectorAll('.menu > *')).map((node) =>
      node.tagName === 'P' ? `# ${node.textContent}` : node.textContent,
    );
    expect(rows).toEqual([
      'Resume',
      '# The block',
      'Go to Building lobby',
      'Go to Kitchen window',
      '# Gardens',
      'Go to Courtyard gate',
      '# High street',
      'Go to Library door',
      '# After dark',
      'Go to Street lamp',
      'Settings',
      'Quit to title',
    ]);
    // The names are not buttons: the arrows only visit the buttons.
    expect(root.querySelectorAll('button')).toHaveLength(8);
  });
});
