// The den's prices in cans (FR-23). Together they are about 70 % of the cans available on Normal
// across all minigames (`den.test.ts` checks 60–80 % from the registry, so a new minigame that
// changes the total is noticed).

/** The den's items, in catalogue order. */
export const DEN_ITEM_IDS = [
  'blanket',
  'bowl',
  'scratching-post',
  'lamp',
  'plant',
  'cushion',
  'poster',
  'toy-mouse',
] as const;

export type DenCatalogueId = (typeof DEN_ITEM_IDS)[number];

/** Price of each item in cans. */
export const DEN_PRICES: Readonly<Record<DenCatalogueId, number>> = {
  blanket: 6,
  bowl: 3,
  'scratching-post': 5,
  lamp: 4,
  plant: 3,
  cushion: 4,
  poster: 4,
  'toy-mouse': 3,
};

/** Cans of Vet Escape (FR-22), which the registry lists only from P5.S3. */
export const VET_ESCAPE_CANS = 5;

/** Share of the cans on Normal that the whole catalogue costs, as a range. */
export const DEN_PRICE_SHARE = { min: 0.6, max: 0.8 } as const;
