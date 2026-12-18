import { describe, expect, it } from 'vitest';
import { TEST_MINIGAME } from '../../../tests/support/test-minigame';
import type { AnyMinigameDef } from './minigame';
import { isMinigameId, MINIGAME_IDS } from './minigame';
import { createRegistry, registry } from './registry';

/** The test minigame under a real id, as a registry entry. */
const asReal = (id: AnyMinigameDef['id']): AnyMinigameDef => ({ ...TEST_MINIGAME, id });

describe('registry', () => {
  it('lists minigames in order and finds them by id', () => {
    const kitchen = asReal('kitchen');
    const moth = asReal('moth');
    const r = createRegistry([kitchen, moth]);
    expect(r.list).toEqual([kitchen, moth]);
    expect(r.has('moth')).toBe(true);
    expect(r.has('box-trip')).toBe(false);
    expect(r.get('kitchen')).toBe(kitchen);
    expect(() => r.get('box-trip')).toThrow(/not registered/);
  });

  it('refuses a minigame registered twice', () => {
    expect(() => createRegistry([asReal('moth'), asReal('moth')])).toThrow(/registered twice/);
  });

  it('the game registry holds only real minigames, each once', () => {
    const ids = registry.list.map((def) => def.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(MINIGAME_IDS).toContain(id);
  });

  it('isMinigameId accepts only the ids of the spec', () => {
    expect(MINIGAME_IDS).toHaveLength(13);
    for (const id of MINIGAME_IDS) expect(isMinigameId(id)).toBe(true);
    for (const v of ['test-minigame', 'Box-Trip', '', 3, null]) expect(isMinigameId(v)).toBe(false);
  });
});
