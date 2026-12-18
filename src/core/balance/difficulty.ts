// Shared difficulty types (FR-7). Every minigame keeps one table of numbers per level in its own
// balance file (`src/core/balance/<minigame>.ts`) and reads it with `byDifficulty`.

export type Difficulty = 'relaxed' | 'normal' | 'challenge';

/** The three levels, from easiest to hardest. */
export const DIFFICULTIES: readonly Difficulty[] = Object.freeze([
  'relaxed',
  'normal',
  'challenge',
]);

/** The level a new player starts on (FR-7). */
export const DEFAULT_DIFFICULTY: Difficulty = 'normal';

/** One value per difficulty level. */
export type DifficultyTable<T> = Readonly<Record<Difficulty, T>>;

export function isDifficulty(value: unknown): value is Difficulty {
  return value === 'relaxed' || value === 'normal' || value === 'challenge';
}

/** The entry of `table` for level `d`. Throws if the table lacks it (a broken balance file). */
export function byDifficulty<T>(table: DifficultyTable<T>, d: Difficulty): T {
  if (!Object.hasOwn(table, d)) throw new Error(`difficulty table has no "${d}" entry`);
  return table[d];
}

/** Levels missing from a table (empty when it has all three). */
export function missingDifficulties(
  table: Readonly<Partial<Record<string, unknown>>>,
): Difficulty[] {
  return DIFFICULTIES.filter((d) => !Object.hasOwn(table, d) || table[d] === undefined);
}
