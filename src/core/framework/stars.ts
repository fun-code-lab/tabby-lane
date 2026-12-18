// Stars of one attempt (FR-6): 1 = cleared; 2 = cleared with every can;
// 3 = cleared with every can and the minigame's mastery condition.
import type { AttemptResult } from './minigame';

export type Stars = 0 | 1 | 2 | 3;

export function starsFor(
  result: Pick<AttemptResult, 'cleared' | 'cans' | 'cansTotal' | 'mastery'>,
): Stars {
  if (!result.cleared) return 0;
  if (result.cans < result.cansTotal) return 1;
  return result.mastery ? 3 : 2;
}
