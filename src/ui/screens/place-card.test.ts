// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { newSave, recordResult, type SaveV1 } from '../../core/progress/progress';
import type { MinigameId } from '../../core/framework/minigame';
import { createI18n } from '../../i18n';
import { ScreenManager } from '../screen-manager';
import { createPlaceCardScreen, placeCardModel, type MinigameCatalogue } from './place-card';

const CATALOGUE: MinigameCatalogue = {
  has: () => true,
  verbOf: (id) => (id === 'box-trip' ? 'sneak' : 'jump'),
  cansTotal: () => 3,
};

const result = (cans: number, mastery: boolean, steps = 1500) => ({
  cleared: true,
  cans,
  cansTotal: 3,
  mastery,
  steps,
  score: 0,
});

function clearedTwice(): SaveV1 {
  let save = newSave();
  save = recordResult(save, 'box-trip', 'relaxed', result(1, false)); // 1 star
  save = recordResult(save, 'box-trip', 'normal', result(3, false, 1800)); // 2 stars
  return save;
}

function show(
  save: SaveV1,
  place: Parameters<typeof placeCardModel>[1],
  language: 'en' | 'es' = 'en',
) {
  document.body.innerHTML = '';
  const root = document.createElement('div');
  document.body.append(root);
  const manager = new ScreenManager(root);
  const log: string[] = [];
  const i18n = createI18n(language);
  manager.push(
    createPlaceCardScreen({
      i18n,
      model: placeCardModel(save, place, 'normal', CATALOGUE),
      onPlay: () => log.push('play'),
      onBack: () => log.push('back'),
    }),
  );
  return { root, log };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('place card', () => {
  it('shows stars per difficulty and the gate of a locked place', () => {
    // An open place: one row of stars per difficulty, with a text name ("2 of 3 stars").
    const open = show(clearedTwice(), 'lobby-door');
    expect(open.root.querySelector('h2')?.textContent).toBe('Building lobby');
    expect(open.root.querySelector('.minigame-name')?.textContent).toBe('The Travelling Box');
    const rows = Array.from(open.root.querySelectorAll('.stars-item')).map((row) => ({
      level: row.getAttribute('data-level'),
      text: row.querySelector('.stars-row')?.textContent,
      name: row.querySelector('.stars-row')?.getAttribute('aria-label'),
    }));
    expect(rows).toEqual([
      { level: 'relaxed', text: '★☆☆', name: '1 of 3 stars' },
      { level: 'normal', text: '★★☆', name: '2 of 3 stars' },
      { level: 'challenge', text: '☆☆☆', name: '0 of 3 stars' },
    ]);
    // Best time and cans of the level that will be played (Normal: 1800 steps = 0:30, 3 of 3).
    expect(open.root.querySelector('.best')?.textContent).toBe('Best time: 0:30');
    expect(open.root.querySelector('.cans')?.textContent).toBe('Most cans: 3 of 3');
    // Play has the focus and works.
    const play = open.root.querySelector<HTMLButtonElement>('[data-role="play"]');
    expect(document.activeElement).toBe(play);
    play?.click();
    expect(open.log).toEqual(['play']);

    // A locked place: its gate, with progress, and no Play button.
    const locked = show(newSave(), 'courtyard-gate');
    expect(locked.root.querySelector('.gate')?.textContent).toBe('Clear 1 minigame — 0/1');
    expect(locked.root.querySelector('[data-role="play"]')).toBeNull();
  });

  it('writes the gate of a place that is still locked, in both languages', () => {
    const none = newSave();
    const manhole = show(none, 'manhole');
    expect(manhole.root.querySelector('.gate')?.textContent).toBe('Clear 2 minigames — 0/2');
    expect(manhole.root.querySelector('[data-role="play"]')).toBeNull();
    expect(manhole.root.querySelector('.stars-list')).toBeNull();
    expect(document.activeElement?.getAttribute('data-role')).toBe('back');

    const spanish = show(none, 'manhole', 'es');
    expect(spanish.root.querySelector('.gate')?.textContent).toBe('Supera 2 minijuegos — 0/2');

    // One minigame cleared and a gate of 2: 1/2.
    const one = show(recordResult(none, 'box-trip', 'relaxed', result(0, false)), 'manhole');
    expect(one.root.querySelector('.gate')?.textContent).toBe('Clear 2 minigames — 1/2');
  });

  it('says "Coming soon" when the minigame does not exist yet', () => {
    document.body.innerHTML = '';
    const root = document.createElement('div');
    document.body.append(root);
    const manager = new ScreenManager(root);
    const missing: MinigameCatalogue = { ...CATALOGUE, has: (id: MinigameId) => id === 'box-trip' };
    manager.push(
      createPlaceCardScreen({
        i18n: createI18n('en'),
        model: placeCardModel(newSave(), 'kitchen-window', 'normal', missing),
        onPlay: () => undefined,
        onBack: () => undefined,
      }),
    );
    expect(root.querySelector('.soon')?.textContent).toBe('Coming soon');
    // It still says what opens it: the kitchen needs one cleared minigame.
    expect(root.querySelector('.gate')?.textContent).toBe('Clear 1 minigame — 0/1');
    expect(root.querySelector('[data-role="play"]')).toBeNull();
  });

  it('shows "not cleared yet" before the first clear, and names the verb', () => {
    const fresh = show(newSave(), 'lobby-door');
    expect(fresh.root.querySelector('.best')?.textContent).toBe('Best time: not cleared yet');
    expect(fresh.root.querySelector('.verb')?.textContent).toContain('Sneak');
    expect(fresh.root.querySelector('.verb-icon')?.getAttribute('aria-hidden')).toBe('true');
  });
});
