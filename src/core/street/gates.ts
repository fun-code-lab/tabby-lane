// Gates (FR-4): a place opens when enough distinct minigames are cleared, at any difficulty.
import { clearedMinigames, type SaveV1 } from '../progress/progress';
import type { MinigameId } from '../framework/minigame';
import { placeById, type PlaceId } from './places';

/** Distinct minigames cleared at any difficulty. */
export function clearedCount(save: SaveV1): number {
  return clearedMinigames(save).length;
}

export function isPlaceOpen(save: SaveV1, id: PlaceId): boolean {
  return clearedCount(save) >= placeById(id).gate;
}

/** "Clear 3 minigames — 1/3": what the locked place card shows. */
export function gateProgress(save: SaveV1, id: PlaceId): { have: number; need: number } {
  const need = placeById(id).gate;
  return { have: Math.min(clearedCount(save), need), need };
}

/** What the marker and the place card of a place show (FR-3, FR-4). */
export type PlaceStatus = 'open' | 'locked' | 'soon';

/**
 * `soon` when the place's minigame is not built in this build, else `locked` until its gate is
 * met, else `open`. `exists` says whether a minigame is registered.
 */
export function placeStatus(
  save: SaveV1,
  id: PlaceId,
  exists: (minigame: MinigameId) => boolean,
): PlaceStatus {
  const { minigame } = placeById(id);
  if (minigame !== null && !exists(minigame)) return 'soon';
  return isPlaceOpen(save, id) ? 'open' : 'locked';
}
