// The view of each minigame, by id. One line per view subtask (P2.S8 onwards); a minigame
// without a line cannot be played yet.
import type { MinigameId } from '../../core/framework/minigame';
import type { ViewFactory } from '../minigame-scene';
import { createBoxTripView } from './box-trip';

/** A view factory that reads the state as `unknown` (the registry stores minigames that way). */
const erase = <S>(factory: ViewFactory<S>): ViewFactory<unknown> =>
  factory as unknown as ViewFactory<unknown>;

const VIEWS: Readonly<Partial<Record<MinigameId, ViewFactory<unknown>>>> = {
  'box-trip': erase(createBoxTripView),
};

export function hasView(id: MinigameId): boolean {
  return VIEWS[id] !== undefined;
}

/** The view factory of minigame `id`; throws when it has none. */
export function viewFor(id: MinigameId): ViewFactory<unknown> {
  const view = VIEWS[id];
  if (view === undefined) throw new Error(`minigame "${id}" has no view yet`);
  return view;
}
