// Every playable minigame (SPEC §6.3). Adding one is one line in `MINIGAMES`.
import { boxTrip } from '../minigames/box-trip';
import { capGolf } from '../minigames/cap-golf';
import { cartRun } from '../minigames/cart-run';
import { cushionStack } from '../minigames/cushion-stack';
import { hoist } from '../minigames/hoist';
import { kitchen } from '../minigames/kitchen';
import { kittens } from '../minigames/kittens';
import { kneading } from '../minigames/kneading';
import { library } from '../minigames/library';
import { moth } from '../minigames/moth';
import { plushShop } from '../minigames/plush-shop';
import { risingWater } from '../minigames/rising-water';
import { vetEscape } from '../minigames/vet-escape';
import type { AnyMinigameDef, MinigameId } from './minigame';

export interface Registry {
  /** Registered minigames, in registration order. */
  readonly list: readonly AnyMinigameDef[];
  has(id: MinigameId): boolean;
  /** The minigame `id`; throws if it is not registered. */
  get(id: MinigameId): AnyMinigameDef;
}

/** Builds a registry; throws on a duplicate id. */
export function createRegistry(defs: readonly AnyMinigameDef[]): Registry {
  const byId = new Map<MinigameId, AnyMinigameDef>();
  for (const def of defs) {
    if (byId.has(def.id)) throw new Error(`minigame "${def.id}" is registered twice`);
    byId.set(def.id, def);
  }
  const list = Object.freeze([...defs]);
  return {
    list,
    has: (id) => byId.has(id),
    get(id) {
      const def = byId.get(id);
      if (def === undefined) throw new Error(`minigame "${id}" is not registered`);
      return def;
    },
  };
}

/** One line per minigame, added by the subtask that builds its core. */
const MINIGAMES: readonly AnyMinigameDef[] = [
  boxTrip,
  kitchen,
  kittens,
  kneading,
  capGolf,
  risingWater,
  library,
  plushShop,
  cushionStack,
  moth,
  cartRun,
  hoist,
  vetEscape,
];

export const registry: Registry = createRegistry(MINIGAMES);
