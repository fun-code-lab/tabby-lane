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
  /**
   * Where the place is on the full street of 7 screens (3360 px), in street pixels: the centre of
   * its door, window or lid. A build whose street is shorter has only the places left of its end.
   */
  readonly x: number;
}

export const PLACES: readonly PlaceDef[] = Object.freeze([
  { id: 'lobby-door', minigame: 'box-trip', gate: 0, x: 144 },
  { id: 'kitchen-window', minigame: 'kitchen', gate: 1, x: 416 },
  { id: 'manhole', minigame: 'rising-water', gate: 2, x: 736 },
  { id: 'courtyard-gate', minigame: 'kittens', gate: 1, x: 1100 },
  { id: 'bedroom-window', minigame: 'kneading', gate: 2, x: 1420 },
  { id: 'hallway-cat-flap', minigame: 'cap-golf', gate: 3, x: 1740 },
  { id: 'street-lamp', minigame: 'moth', gate: 3, x: 2060 },
  { id: 'library-door', minigame: 'library', gate: 4, x: 2300 },
  { id: 'toy-shop-window', minigame: 'plush-shop', gate: 4, x: 2560 },
  { id: 'living-room-window', minigame: 'cushion-stack', gate: 5, x: 2800 },
  { id: 'car-park-ramp', minigame: 'cart-run', gate: 6, x: 2960 },
  { id: 'building-site-fence', minigame: 'hoist', gate: 7, x: 3100 },
  { id: 'vet-clinic-door', minigame: 'vet-escape', gate: 10, x: 3320 },
  { id: 'alley-box', minigame: null, gate: 0, x: 3220 },
]);

/** The place `id`; throws if it is not in the table. */
export function placeById(id: PlaceId): PlaceDef {
  const place = PLACES.find((p) => p.id === id);
  if (place === undefined) throw new Error(`unknown place "${id}"`);
  return place;
}

/** The places that stand on a street `width` px long: this build only has those (FR-4). */
export function placesOnStreet(width: number): readonly PlaceDef[] {
  return PLACES.filter((place) => place.x < width);
}
