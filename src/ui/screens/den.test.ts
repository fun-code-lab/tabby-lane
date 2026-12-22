// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { DEN_CATALOGUE, type DenItemId } from '../../core/den/catalogue';
import { buy, isShown, toggleShown } from '../../core/den/den';
import { newSave, recordResult, type SaveV1 } from '../../core/progress/progress';
import { walletBalance } from '../../core/progress/wallet';
import { createI18n } from '../../i18n';
import { ScreenManager } from '../screen-manager';
import { createDenScreen, denItemState } from './den';

afterEach(() => {
  document.body.innerHTML = '';
});

/** A save with `cans` cans earned in one cleared minigame. */
const saveWith = (cans: number): SaveV1 =>
  recordResult(newSave(), 'box-trip', 'normal', {
    cleared: true,
    cans,
    cansTotal: Math.max(3, cans),
    mastery: false,
    steps: 1,
    score: 0,
  });

function show(cans: number, language: 'en' | 'es' = 'en') {
  document.body.innerHTML = '';
  const root = document.createElement('div');
  document.body.append(root);
  const manager = new ScreenManager(root);
  const state = { save: saveWith(cans), backs: 0 };
  manager.push(
    createDenScreen({
      i18n: createI18n(language),
      get: () => state.save,
      onBuy: (id: DenItemId) => {
        const result = buy(state.save, id);
        if (result.ok) state.save = result.save;
        manager.refresh();
      },
      onToggle: (id: DenItemId) => {
        state.save = toggleShown(state.save, id);
        manager.refresh();
      },
      onBack: () => {
        state.backs += 1;
      },
    }),
  );
  const item = (id: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(`[data-item="${id}"]`);
    if (found === null) throw new Error(`no item ${id}`);
    return found;
  };
  return { root, manager, state, item };
}

describe('den screen', () => {
  it('lists the wallet and the whole catalogue with prices, one button per item', () => {
    const { root, item } = show(10);
    expect(root.querySelector('.den-wallet')?.textContent).toBe('Cans to spend: 10');
    expect(root.querySelector('h2')?.textContent).toBe('The den');
    const ids = Array.from(root.querySelectorAll<HTMLElement>('[data-item]')).map(
      (node) => node.dataset.item,
    );
    expect(ids).toEqual(DEN_CATALOGUE.map((entry) => entry.id));
    expect(item('blanket').textContent).toContain('Blanket');
    expect(item('blanket').textContent).toContain('Buy for 6 cans');
    expect(item('bowl').textContent).toContain('Buy for 3 cans');
  });

  it('buy and show/hide work by keyboard; disabled when not affordable, with the reason', () => {
    const { root, manager, state, item } = show(7);
    // Down moves the focus to the next item and action presses it (what Enter and Space do).
    expect(document.activeElement).toBe(item('blanket'));
    manager.handle('action');
    expect(state.save.den.owned).toEqual(['blanket']);
    expect(walletBalance(state.save)).toBe(1);
    expect(root.querySelector('.den-wallet')?.textContent).toBe('Cans to spend: 1');
    // The focus stays where it was after the redraw, and the item now offers to hide itself.
    expect(document.activeElement).toBe(item('blanket'));
    expect(item('blanket').dataset.state).toBe('hide');

    manager.handle('down');
    expect(document.activeElement).toBe(item('bowl'));
    // Not affordable (3 cans, 1 in the wallet): the button stays on the list, says why and does
    // nothing, and a keyboard or gamepad player can still focus it to read the reason.
    expect(item('bowl').getAttribute('aria-disabled')).toBe('true');
    expect(item('bowl').hasAttribute('disabled')).toBe(false);
    expect(item('bowl').textContent).toContain('Not enough cans: 3 needed, 2 more');
    manager.handle('action');
    expect(state.save.den.owned).toEqual(['blanket']);
    expect(walletBalance(state.save)).toBe(1);

    // Pressing the bought blanket hides it, and again shows it; it stays owned throughout.
    manager.handle('up');
    manager.handle('action');
    expect(isShown(state.save, 'blanket')).toBe(false);
    expect(state.save.den.owned).toEqual(['blanket']);
    expect(item('blanket').dataset.state).toBe('show');
    expect(item('blanket').textContent).toContain('Hidden');
    manager.handle('action');
    expect(isShown(state.save, 'blanket')).toBe(true);
    expect(item('blanket').dataset.state).toBe('hide');
    // An owned item is never bought twice.
    expect(state.save.cansSpent).toBe(6);
  });

  it('escape (back) leaves the den', () => {
    const { manager, state } = show(0);
    manager.handle('pause');
    expect(state.backs).toBe(1);
  });

  it('states follow the wallet: buy, poor, hide, show', () => {
    const save = saveWith(3);
    expect(denItemState(save, 'bowl')).toBe('buy');
    expect(denItemState(save, 'blanket')).toBe('poor');
    const bought = buy(save, 'bowl');
    if (!bought.ok) throw new Error('should have bought');
    expect(denItemState(bought.save, 'bowl')).toBe('hide');
    expect(denItemState(toggleShown(bought.save, 'bowl'), 'bowl')).toBe('show');
  });

  it('speaks Spanish: names, prices and the reason', () => {
    const { root, item } = show(1, 'es');
    expect(root.querySelector('.den-wallet')?.textContent).toBe('Latas para gastar: 1');
    expect(item('blanket').textContent).toContain('Manta');
    expect(item('blanket').textContent).toContain('cuesta 6, te faltan 5');
  });
});
