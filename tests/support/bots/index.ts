// Every minigame bot, by minigame id. `sim:difficulty` and the ladder tests read this list.
import type { MinigameId } from '../../../src/core/framework/minigame';
import { boxTripBot } from './box-trip';
import { capGolfBot } from './cap-golf';
import { cartRunBot } from './cart-run';
import { cushionStackBot } from './cushion-stack';
import { hoistBot } from './hoist';
import { kitchenBot } from './kitchen';
import { kittensBot } from './kittens';
import { kneadingBot } from './kneading';
import { libraryBot } from './library';
import { mothBot } from './moth';
import { plushShopBot } from './plush-shop';
import { risingWaterBot } from './rising-water';
import type { MinigameBot } from './types';
import { vetEscapeBot } from './vet-escape';

export * from './types';

/** A bot whose player reads the state as `unknown` (the registry stores minigames that way). */
const erase = <S>(bot: MinigameBot<S>): MinigameBot<unknown> =>
  bot as unknown as MinigameBot<unknown>;

/** One line per minigame core subtask. */
export const BOTS: readonly MinigameBot<unknown>[] = [
  erase(boxTripBot),
  erase(kitchenBot),
  erase(kittensBot),
  erase(kneadingBot),
  erase(capGolfBot),
  erase(risingWaterBot),
  erase(libraryBot),
  erase(plushShopBot),
  erase(cushionStackBot),
  erase(mothBot),
  erase(cartRunBot),
  erase(hoistBot),
  erase(vetEscapeBot),
];

export function botFor(id: MinigameId): MinigameBot<unknown> | undefined {
  return BOTS.find((bot) => bot.id === id);
}
