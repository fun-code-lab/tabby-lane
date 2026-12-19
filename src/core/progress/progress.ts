// The player's progress (SPEC §7.5): best result per minigame and difficulty, plus what the den
// keeps. Pure functions; `platform/save-store.ts` stores and validates it.
import type { Difficulty } from '../balance/difficulty';
import type { AttemptResult, MinigameId } from '../framework/minigame';
import { starsFor, type Stars } from '../framework/stars';
import type { PlaceId } from '../street/places';

export type DenItemId = string;

export interface BestResult {
  cleared: boolean;
  stars: Stars;
  /** Fewest steps of a cleared attempt. */
  bestSteps: number | null;
  /** Most cans of a cleared attempt (FR-8). */
  bestCans: number;
  attempts: number;
}

export type MinigameResults = Partial<Record<Difficulty, BestResult>>;

export interface SaveV1 {
  results: Partial<Record<MinigameId, MinigameResults>>;
  cansSpent: number;
  den: { owned: DenItemId[]; hidden: DenItemId[] };
  endingSeen: boolean;
  lastPlace: PlaceId | null;
}

export function newSave(): SaveV1 {
  return {
    results: {},
    cansSpent: 0,
    den: { owned: [], hidden: [] },
    endingSeen: false,
    lastPlace: null,
  };
}

/** The stored best of one minigame at one level, if it was ever played. */
export function bestOf(save: SaveV1, id: MinigameId, d: Difficulty): BestResult | undefined {
  return save.results[id]?.[d];
}

/**
 * The save after an attempt (a new object; `save` is untouched). Every attempt counts; the best
 * stars, steps and cans are kept, and only a cleared attempt can set steps or cans (FR-6, FR-8).
 */
export function recordResult(
  save: SaveV1,
  id: MinigameId,
  d: Difficulty,
  result: AttemptResult,
): SaveV1 {
  const old = bestOf(save, id, d);
  const stars = starsFor(result);
  const next: BestResult = {
    cleared: (old?.cleared ?? false) || result.cleared,
    stars: Math.max(old?.stars ?? 0, stars) as Stars,
    bestSteps: old?.bestSteps ?? null,
    bestCans: old?.bestCans ?? 0,
    attempts: (old?.attempts ?? 0) + 1,
  };
  if (result.cleared) {
    next.bestSteps = old?.bestSteps == null ? result.steps : Math.min(old.bestSteps, result.steps);
    next.bestCans = Math.max(next.bestCans, result.cans);
  }
  return { ...save, results: { ...save.results, [id]: { ...save.results[id], [d]: next } } };
}

/** Minigames cleared at any difficulty (FR-4). */
export function clearedMinigames(save: SaveV1): MinigameId[] {
  const ids: MinigameId[] = [];
  for (const [id, byLevel] of Object.entries(save.results) as [MinigameId, MinigameResults][]) {
    if (Object.values(byLevel).some((r) => r.cleared)) ids.push(id);
  }
  return ids;
}
