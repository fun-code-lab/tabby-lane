// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createI18n } from '../i18n';
import { createHud, formatTimeLeft, type HudModel } from './hud';

const MODEL: HudModel = {
  timeLeftSteps: 3600,
  progress: 0.25,
  cans: 1,
  cansTotal: 3,
  difficulty: 'normal',
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('formatTimeLeft', () => {
  it('counts down in whole seconds, rounding up, as m:ss', () => {
    expect(formatTimeLeft(3600)).toBe('1:00');
    expect(formatTimeLeft(3599)).toBe('1:00');
    expect(formatTimeLeft(3540)).toBe('0:59');
    expect(formatTimeLeft(61)).toBe('0:02');
    expect(formatTimeLeft(1)).toBe('0:01');
    expect(formatTimeLeft(0)).toBe('0:00');
    expect(formatTimeLeft(-10)).toBe('0:00');
  });
});

describe('HUD', () => {
  function make() {
    const parent = document.createElement('div');
    document.body.append(parent);
    const i18n = createI18n('en');
    return { hud: createHud(parent, i18n), i18n, parent };
  }

  it('shows time, goal progress, cans and the difficulty badge', () => {
    const { hud } = make();
    expect(hud.root.hidden).toBe(true);
    hud.setVisible(true);
    hud.update(MODEL);
    expect(hud.root.querySelector('.hud-time')?.textContent).toBe('1:00');
    expect(hud.root.querySelector('.hud-cans')?.textContent).toBe('1/3');
    expect(hud.root.querySelector<HTMLProgressElement>('.hud-goal')?.value).toBe(25);
    expect(hud.root.querySelector('.hud-goal')?.getAttribute('aria-label')).toBe('Goal');
    const badge = hud.root.querySelector<HTMLElement>('.hud-badge');
    expect(badge?.textContent).toBe('Normal');
    expect(badge?.dataset.difficulty).toBe('normal');
    expect(hud.root.getAttribute('aria-label')).toBe('Game status');
  });

  it('only writes to the DOM when something changes, and clamps the progress', () => {
    const { hud } = make();
    hud.update(MODEL);
    const time = hud.root.querySelector('.hud-time');
    if (!time) throw new Error('no time');
    // Mark the text: an update that changes nothing on screen must leave the mark alone.
    time.textContent = 'mark';
    hud.update({ ...MODEL, timeLeftSteps: 3599 }); // same second on screen
    hud.update({ ...MODEL, timeLeftSteps: 3590, progress: 0.251 });
    expect(time.textContent).toBe('mark');
    hud.update({ ...MODEL, timeLeftSteps: 3500, progress: 5 });
    expect(time.textContent).toBe('0:59');
    expect(hud.root.querySelector<HTMLProgressElement>('.hud-goal')?.value).toBe(100);
  });

  it('follows the language', () => {
    const { hud, i18n } = make();
    hud.update(MODEL);
    i18n.setLanguage('es');
    hud.refresh();
    expect(hud.root.textContent).toContain('Tiempo');
    expect(hud.root.querySelector('.hud-badge')?.textContent).toBe('Normal');
    hud.update({ ...MODEL, difficulty: 'challenge' });
    expect(hud.root.querySelector('.hud-badge')?.textContent).toBe('Desafío');
    hud.dispose();
    expect(document.querySelector('.hud')).toBeNull();
  });
});
