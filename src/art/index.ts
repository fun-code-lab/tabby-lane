// The art registry (SPEC §7.1). Every sprite sheet, tileset, tilemap and rig is registered here;
// `npm run art:check` and the registry test validate everything listed.
import type { ArtRegistry } from './format';

export * from './format';

export const artRegistry: ArtRegistry = {
  sheets: [],
  tilesets: [],
  tilemaps: [],
  rigs: [],
};
