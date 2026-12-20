// The art registry (SPEC §7.1). Every sprite sheet, tileset, tilemap and rig is registered here;
// `npm run art:check` and the registry test validate everything listed.
import type { ArtRegistry } from './format';
import { catIdle } from './rigs/cat-idle';
import { laundryRig } from './rigs/laundry';
import { breathingRig } from './rigs/breathing';
import { bedroomSprites } from './sprites/bedroom';
import { cat, catCarry, catKnead, catParts, catSwat } from './sprites/cat';
import { hallwaySprites } from './sprites/hallway';
import { humanSheets, sleeper } from './sprites/human';
import { kitchenSprites } from './sprites/kitchen';
import { courtyardSprites } from './sprites/courtyard';
import { kittenSheets } from './sprites/kitten';
import { lobbyProps } from './sprites/props';
import { streetSprites } from './sprites/street';
import { bedroomMap, bedroomTiles } from './tiles/bedroom';
import { courtyardMap, courtyardTiles } from './tiles/courtyard';
import { hallwayMaps, hallwayTiles } from './tiles/hallway';
import { kitchenMap, kitchenTiles } from './tiles/kitchen';
import { lobbyMap, lobbyTiles } from './tiles/lobby';
import { streetMap, streetTiles } from './tiles/street';

export * from './format';

export const artRegistry: ArtRegistry = {
  sheets: [
    cat,
    catParts,
    catCarry,
    catKnead,
    catSwat,
    ...humanSheets,
    sleeper,
    ...bedroomSprites,
    ...lobbyProps,
    ...streetSprites,
    ...kitchenSprites,
    ...kittenSheets,
    ...courtyardSprites,
    ...hallwaySprites,
  ],
  tilesets: [lobbyTiles, streetTiles, kitchenTiles, courtyardTiles, bedroomTiles, hallwayTiles],
  tilemaps: [lobbyMap, streetMap, kitchenMap, courtyardMap, bedroomMap, ...hallwayMaps],
  rigs: [catIdle, laundryRig, breathingRig],
};
