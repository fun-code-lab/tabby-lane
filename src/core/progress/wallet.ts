// The den wallet (FR-8, FR-23): per minigame and difficulty, the best cans of a cleared attempt,
// counted once however often it is replayed, minus what was spent.
import type { SaveV1 } from './progress';

/** Cans earned so far. */
export function cansEarned(save: SaveV1): number {
  let total = 0;
  for (const byLevel of Object.values(save.results)) {
    for (const r of Object.values(byLevel)) if (r.cleared) total += r.bestCans;
  }
  return total;
}

/** Cans available to spend (never negative). */
export function walletBalance(save: SaveV1): number {
  return Math.max(0, cansEarned(save) - save.cansSpent);
}
