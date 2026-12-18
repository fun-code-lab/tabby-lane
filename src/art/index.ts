// The art registry (SPEC §7.1). Every sprite sheet, tileset, tilemap and rig is registered here;
// `npm run art:check` and the registry test validate everything listed.
import type { ArtRegistry } from './format';
import { catIdle } from './rigs/cat-idle';
import { cat, catParts } from './sprites/cat';
import { humanSheets } from './sprites/human';

export * from './format';

export const artRegistry: ArtRegistry = {
  sheets: [cat, catParts, ...humanSheets],
  tilesets: [],
  tilemaps: [],
  rigs: [catIdle],
};
