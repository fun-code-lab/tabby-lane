// The art registry (SPEC §7.1). Every sprite sheet, tileset, tilemap and rig is registered here;
// `npm run art:check` and the registry test validate everything listed.
import type { ArtRegistry } from './format';
import { catIdle } from './rigs/cat-idle';
import { laundryRig } from './rigs/laundry';
import { cat, catCarry, catParts } from './sprites/cat';
import { humanSheets } from './sprites/human';
import { kitchenSprites } from './sprites/kitchen';
import { courtyardSprites } from './sprites/courtyard';
import { kittenSheets } from './sprites/kitten';
import { lobbyProps } from './sprites/props';
import { streetSprites } from './sprites/street';
import { courtyardMap, courtyardTiles } from './tiles/courtyard';
import { kitchenMap, kitchenTiles } from './tiles/kitchen';
import { lobbyMap, lobbyTiles } from './tiles/lobby';
import { streetMap, streetTiles } from './tiles/street';

export * from './format';

export const artRegistry: ArtRegistry = {
  sheets: [
    cat,
    catParts,
    catCarry,
    ...humanSheets,
    ...lobbyProps,
    ...streetSprites,
    ...kitchenSprites,
    ...kittenSheets,
    ...courtyardSprites,
  ],
  tilesets: [lobbyTiles, streetTiles, kitchenTiles, courtyardTiles],
  tilemaps: [lobbyMap, streetMap, kitchenMap, courtyardMap],
  rigs: [catIdle, laundryRig],
};
