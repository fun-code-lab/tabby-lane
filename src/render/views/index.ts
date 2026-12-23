// The view of each minigame, by id. One line per view subtask (P2.S8 onwards); a minigame
// without a line cannot be played yet.
import type { MinigameId } from '../../core/framework/minigame';
import { registry } from '../../core/framework/registry';
import type { ViewFactory } from '../minigame-scene';
import { createBoxTripView } from './box-trip';
import { createCartRunView } from './cart-run';
import { createCapGolfView } from './cap-golf';
import { createCushionStackView } from './cushion-stack';
import { createHoistView } from './hoist';
import { createKitchenView } from './kitchen';
import { createKittensView } from './kittens';
import { createKneadingView } from './kneading';
import { createLibraryView } from './library';
import { createMothView } from './moth';
import { createPlushShopView } from './plush-shop';
import { createRisingWaterView } from './rising-water';
import { createVetEscapeView } from './vet-escape';

/** A view factory that reads the state as `unknown` (the registry stores minigames that way). */
const erase = <S>(factory: ViewFactory<S>): ViewFactory<unknown> =>
  factory as unknown as ViewFactory<unknown>;

const VIEWS: Readonly<Partial<Record<MinigameId, ViewFactory<unknown>>>> = {
  'box-trip': erase(createBoxTripView),
  kitchen: erase(createKitchenView),
  kittens: erase(createKittensView),
  kneading: erase(createKneadingView),
  'cap-golf': erase(createCapGolfView),
  'rising-water': erase(createRisingWaterView),
  library: erase(createLibraryView),
  'plush-shop': erase(createPlushShopView),
  'cushion-stack': erase(createCushionStackView),
  moth: erase(createMothView),
  'cart-run': erase(createCartRunView),
  hoist: erase(createHoistView),
  'vet-escape': erase(createVetEscapeView),
};

export function hasView(id: MinigameId): boolean {
  return VIEWS[id] !== undefined;
}

/**
 * Whether minigame `id` can be played in this build: its rules are registered and it has a view.
 * A core subtask registers the rules before its view subtask draws them; until then the place
 * shows "Coming soon" (PLAN P3.S1, FR-4).
 */
export function isPlayable(id: MinigameId): boolean {
  return registry.has(id) && hasView(id);
}

/** The view factory of minigame `id`; throws when it has none. */
export function viewFor(id: MinigameId): ViewFactory<unknown> {
  const view = VIEWS[id];
  if (view === undefined) throw new Error(`minigame "${id}" has no view yet`);
  return view;
}
