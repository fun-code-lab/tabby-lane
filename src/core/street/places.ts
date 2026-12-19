// Places of the street and their gates (SPEC §7.4). A gate is the number of distinct cleared
// minigames needed to open the place (FR-4).
import type { MinigameId } from '../framework/minigame';

export const PLACE_IDS = [
  'lobby-door',
  'kitchen-window',
  'manhole',
  'courtyard-gate',
  'bedroom-window',
  'hallway-cat-flap',
  'street-lamp',
  'library-door',
  'toy-shop-window',
  'living-room-window',
  'car-park-ramp',
  'building-site-fence',
  'vet-clinic-door',
  'alley-box',
] as const;

export type PlaceId = (typeof PLACE_IDS)[number];

export function isPlaceId(value: unknown): value is PlaceId {
  return typeof value === 'string' && (PLACE_IDS as readonly string[]).includes(value);
}

export interface PlaceDef {
  readonly id: PlaceId;
  /** The minigame the place opens; null for the den. */
  readonly minigame: MinigameId | null;
  /** Distinct cleared minigames needed to open it. */
  readonly gate: number;
}

export const PLACES: readonly PlaceDef[] = Object.freeze([
  { id: 'lobby-door', minigame: 'box-trip', gate: 0 },
  { id: 'kitchen-window', minigame: 'kitchen', gate: 1 },
  { id: 'manhole', minigame: 'rising-water', gate: 2 },
  { id: 'courtyard-gate', minigame: 'kittens', gate: 1 },
  { id: 'bedroom-window', minigame: 'kneading', gate: 2 },
  { id: 'hallway-cat-flap', minigame: 'cap-golf', gate: 3 },
  { id: 'street-lamp', minigame: 'moth', gate: 3 },
  { id: 'library-door', minigame: 'library', gate: 4 },
  { id: 'toy-shop-window', minigame: 'plush-shop', gate: 4 },
  { id: 'living-room-window', minigame: 'cushion-stack', gate: 5 },
  { id: 'car-park-ramp', minigame: 'cart-run', gate: 6 },
  { id: 'building-site-fence', minigame: 'hoist', gate: 7 },
  { id: 'vet-clinic-door', minigame: 'vet-escape', gate: 10 },
  { id: 'alley-box', minigame: null, gate: 0 },
]);

/** The place `id`; throws if it is not in the table. */
export function placeById(id: PlaceId): PlaceDef {
  const place = PLACES.find((p) => p.id === id);
  if (place === undefined) throw new Error(`unknown place "${id}"`);
  return place;
}
