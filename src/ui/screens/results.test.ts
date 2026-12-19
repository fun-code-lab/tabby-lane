// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createI18n } from '../../i18n';
import { ScreenManager } from '../screen-manager';
import { createResultsScreen, type ResultsModel } from './results';

const MODEL: ResultsModel = {
  outcome: 'cleared',
  stars: 2,
  bestStars: 3,
  difficulty: 'normal',
  steps: 2100,
  cans: 3,
  cansTotal: 3,
};

function show(model: ResultsModel, language: 'en' | 'es' = 'en') {
  document.body.innerHTML = '';
  const root = document.createElement('div');
  document.body.append(root);
  const manager = new ScreenManager(root);
  const log: string[] = [];
  manager.push(
    createResultsScreen({
      i18n: createI18n(language),
      model,
      onRetry: () => log.push('retry'),
      onStreet: () => log.push('street'),
    }),
  );
  return { root, manager, log };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('results card', () => {
  it('focuses Retry and shows stars and best', () => {
    const { root, manager, log } = show(MODEL);
    expect(root.querySelector('h2')?.textContent).toBe('Cleared!');
    expect(root.querySelector('.earned .stars-row')?.textContent).toBe('★★☆');
    expect(root.querySelector('.earned .stars-row')?.getAttribute('aria-label')).toBe(
      '2 of 3 stars',
    );
    expect(root.querySelector('.best-stars .stars-row')?.textContent).toBe('★★★');
    expect(root.textContent).toContain('Time: 0:35');
    expect(root.textContent).toContain('Cans: 3 of 3');
    expect(root.querySelector('.difficulty')?.textContent).toBe('Normal');

    // Retry is the default focus (FR-5); the action button presses it; Street is next.
    const retry = root.querySelector<HTMLButtonElement>('[data-role="retry"]');
    expect(document.activeElement).toBe(retry);
    manager.handle('action');
    expect(log).toEqual(['retry']);
    manager.handle('down');
    manager.handle('action');
    expect(log).toEqual(['retry', 'street']);
    // Back leaves for the street too.
    manager.handle('pause');
    expect(log).toEqual(['retry', 'street', 'street']);
  });

  it('names a failure and a time out, and writes in Spanish', () => {
    expect(
      show({ ...MODEL, outcome: 'failed', stars: 0 }).root.querySelector('h2')?.textContent,
    ).toBe('Not this time');
    expect(
      show({ ...MODEL, outcome: 'timeOut', stars: 0 }).root.querySelector('h2')?.textContent,
    ).toBe("Time's up");
    const es = show(MODEL, 'es');
    expect(es.root.querySelector('h2')?.textContent).toBe('¡Superado!');
    expect(es.root.querySelector<HTMLElement>('[data-role="retry"]')?.textContent).toBe(
      'Reintentar',
    );
    expect(es.root.querySelector('.earned .stars-row')?.getAttribute('aria-label')).toBe(
      '2 de 3 estrellas',
    );
  });
});
