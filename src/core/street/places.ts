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

/** The parts of the street, west to east; the fast-travel list groups places by them (FR-3). */
export const AREAS = ['home-block', 'gardens', 'high-street', 'works', 'night'] as const;
export type AreaId = (typeof AREAS)[number];

export interface PlaceDef {
  readonly id: PlaceId;
  readonly area: AreaId;
  /** The minigame the place opens; null for the den. */
  readonly minigame: MinigameId | null;
  /** Distinct cleared minigames needed to open it. */
  readonly gate: number;
  /**
   * Where the place is on the full street of 7 screens (3360 px), in street pixels: the centre of
   * its door, window or lid. A build whose street is shorter has only the places left of its end.
   * `x` is the 7-screen street of P4.S1 (library door 2016 … vet clinic 3328).
   */
  readonly x: number;
}

export const PLACES: readonly PlaceDef[] = Object.freeze([
  { id: 'lobby-door', area: 'home-block', minigame: 'box-trip', gate: 0, x: 144 },
  { id: 'kitchen-window', area: 'home-block', minigame: 'kitchen', gate: 1, x: 416 },
  { id: 'manhole', area: 'home-block', minigame: 'rising-water', gate: 2, x: 736 },
  { id: 'courtyard-gate', area: 'gardens', minigame: 'kittens', gate: 1, x: 1120 },
  { id: 'bedroom-window', area: 'gardens', minigame: 'kneading', gate: 2, x: 1608 },
  { id: 'hallway-cat-flap', area: 'home-block', minigame: 'cap-golf', gate: 3, x: 544 },
  { id: 'street-lamp', area: 'night', minigame: 'moth', gate: 3, x: 3096 },
  { id: 'library-door', area: 'high-street', minigame: 'library', gate: 4, x: 2016 },
  { id: 'toy-shop-window', area: 'high-street', minigame: 'plush-shop', gate: 4, x: 2320 },
  { id: 'living-room-window', area: 'high-street', minigame: 'cushion-stack', gate: 5, x: 2536 },
  { id: 'car-park-ramp', area: 'works', minigame: 'cart-run', gate: 6, x: 2832 },
  { id: 'building-site-fence', area: 'works', minigame: 'hoist', gate: 7, x: 2992 },
  { id: 'vet-clinic-door', area: 'night', minigame: 'vet-escape', gate: 10, x: 3328 },
  { id: 'alley-box', area: 'night', minigame: null, gate: 0, x: 3168 },
]);

/** The den (the alley box) is built in P5: until then it is not on the street. */
export const DEN_BUILT = false as boolean;

/** The place `id`; throws if it is not in the table. */
export function placeById(id: PlaceId): PlaceDef {
  const place = PLACES.find((p) => p.id === id);
  if (place === undefined) throw new Error(`unknown place "${id}"`);
  return place;
}

/** The places that stand on a street `width` px long: this build only has those (FR-4). */
export function placesOnStreet(width: number): readonly PlaceDef[] {
  return PLACES.filter((place) => place.x < width && (DEN_BUILT || place.minigame !== null));
}
