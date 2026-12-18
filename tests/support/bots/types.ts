// The shape every minigame bot has (SPEC §8): a deterministic player with a skill.
import type { MinigameId } from '../../../src/core/framework/minigame';
import type { GameInput } from '../../../src/core/game-input';

/** `perfect` must clear every seed (solvability); `reasonable` reacts 12 steps late. */
export type BotSkill = 'perfect' | 'reasonable';
export const BOT_SKILLS: readonly BotSkill[] = ['perfect', 'reasonable'];

/** Reads the minigame state (never changes it) and returns this step's input. */
export type BotPlayer<S> = (state: S) => GameInput;

export interface MinigameBot<S> {
  readonly id: MinigameId;
  /** A fresh player for one attempt; `seed` feeds its noise. */
  player(skill: BotSkill, seed: number): BotPlayer<S>;
}
