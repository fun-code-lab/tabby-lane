// Which minigames the street may open: a core subtask registers the rules before its view subtask
// draws them, and until then the place must stay "Coming soon" (FR-4) instead of crashing on Play.
import { describe, expect, it } from 'vitest';
import { MINIGAME_IDS } from '../../core/framework/minigame';
import { registry } from '../../core/framework/registry';
import { hasView, isPlayable } from './index';

describe('views', () => {
  it('a minigame is playable only when its rules are registered and it has a view', () => {
    expect(isPlayable('box-trip')).toBe(true);
    for (const id of MINIGAME_IDS) {
      expect(isPlayable(id), id).toBe(registry.has(id) && hasView(id));
    }
    // Registered rules alone are not enough (a core subtask lands before its view).
    const rulesOnly = MINIGAME_IDS.filter((id) => registry.has(id) && !hasView(id));
    for (const id of rulesOnly) expect(isPlayable(id), id).toBe(false);
    // Nor is a minigame that is not built yet (none is left since P5.S3 registered vet-escape).
    for (const id of MINIGAME_IDS.filter((x) => !registry.has(x))) {
      expect(isPlayable(id), id).toBe(false);
    }
    // vet-escape's rules land in P5.S3 and its view in P5.S4: until the view exists, the vet
    // clinic door stays "Coming soon".
    expect(registry.has('vet-escape')).toBe(true);
    expect(isPlayable('vet-escape')).toBe(hasView('vet-escape'));
  });
});
