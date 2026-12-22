// The den's catalogue (FR-23): 8 cosmetic items, each with a price and one fixed slot.
import { DEN_ITEM_IDS, DEN_PRICES, type DenCatalogueId } from '../balance/den';

export type DenItemId = DenCatalogueId;

/** Where in the box an item is placed; one item per slot. */
export type DenSlot =
  | 'floor-left'
  | 'floor-centre'
  | 'floor-right'
  | 'wall-left'
  | 'wall-right'
  | 'corner'
  | 'front'
  | 'ground';

export interface DenItem {
  readonly id: DenItemId;
  readonly price: number;
  readonly slot: DenSlot;
}

const SLOTS: Readonly<Record<DenItemId, DenSlot>> = {
  blanket: 'floor-centre',
  bowl: 'front',
  'scratching-post': 'floor-right',
  lamp: 'corner',
  plant: 'floor-left',
  cushion: 'ground',
  poster: 'wall-left',
  'toy-mouse': 'wall-right',
};

export const DEN_CATALOGUE: readonly DenItem[] = DEN_ITEM_IDS.map((id) => ({
  id,
  price: DEN_PRICES[id],
  slot: SLOTS[id],
}));

export function isDenItemId(value: unknown): value is DenItemId {
  return typeof value === 'string' && (DEN_ITEM_IDS as readonly string[]).includes(value);
}

export function denItem(id: DenItemId): DenItem {
  const item = DEN_CATALOGUE.find((i) => i.id === id);
  if (item === undefined) throw new Error(`unknown den item "${id}"`);
  return item;
}
