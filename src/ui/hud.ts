// The HUD (FR-5, HTML over the canvas): time left, goal progress, cans and the difficulty. It
// only touches the DOM when a value changes, so updating it every frame is cheap.
import type { Difficulty } from '../core/balance/difficulty';
import type { I18n } from '../i18n';
import { el, formatSeconds } from './dom';

export interface HudModel {
  /** Steps of 1/60 s left. */
  readonly timeLeftSteps: number;
  /** 0 to 1. */
  readonly progress: number;
  readonly cans: number;
  readonly cansTotal: number;
  readonly difficulty: Difficulty;
}

export interface Hud {
  readonly root: HTMLElement;
  update(model: HudModel): void;
  setVisible(visible: boolean): void;
  /** Writes every text again (the language changed). */
  refresh(): void;
  dispose(): void;
}

/** Time left as `m:ss`, rounded up like a countdown. */
export function formatTimeLeft(steps: number): string {
  return formatSeconds(steps / 60);
}

export function createHud(parent: HTMLElement, i18n: I18n): Hud {
  const timeLabel = el('span', { className: 'hud-label' });
  const timeValue = el('span', { className: 'hud-value hud-time' });
  const goalLabel = el('span', { className: 'hud-label' });
  const goalBar = el('progress', { className: 'hud-goal', attrs: { max: '100', value: '0' } });
  const cansLabel = el('span', { className: 'hud-label' });
  const cansValue = el('span', { className: 'hud-value hud-cans' });
  const badge = el('span', { className: 'hud-badge' });
  const root = el('div', { className: 'hud', attrs: { role: 'group' } }, [
    el('span', { className: 'hud-item' }, [timeLabel, timeValue]),
    el('span', { className: 'hud-item' }, [goalLabel, goalBar]),
    el('span', { className: 'hud-item' }, [cansLabel, cansValue]),
    badge,
  ]);
  root.hidden = true;
  parent.append(root);

  let last: HudModel | null = null;
  const write = (model: HudModel): void => {
    timeValue.textContent = formatTimeLeft(model.timeLeftSteps);
    goalBar.value = Math.round(Math.min(1, Math.max(0, model.progress)) * 100);
    goalBar.setAttribute('aria-label', i18n.t('hud.goal'));
    cansValue.textContent = `${String(model.cans)}/${String(model.cansTotal)}`;
    badge.textContent = i18n.t(`difficulty.${model.difficulty}`);
    badge.dataset.difficulty = model.difficulty;
  };
  const writeLabels = (): void => {
    root.setAttribute('aria-label', i18n.t('hud.label'));
    timeLabel.textContent = i18n.t('hud.time');
    goalLabel.textContent = i18n.t('hud.goal');
    cansLabel.textContent = i18n.t('hud.cans');
  };
  writeLabels();

  return {
    root,
    update(model) {
      const same =
        last !== null &&
        formatTimeLeft(last.timeLeftSteps) === formatTimeLeft(model.timeLeftSteps) &&
        Math.round(last.progress * 100) === Math.round(model.progress * 100) &&
        last.cans === model.cans &&
        last.cansTotal === model.cansTotal &&
        last.difficulty === model.difficulty;
      if (same) return;
      last = model;
      write(model);
    },
    setVisible(visible) {
      root.hidden = !visible;
    },
    refresh() {
      writeLabels();
      if (last !== null) write(last);
    },
    dispose() {
      root.remove();
    },
  };
}
