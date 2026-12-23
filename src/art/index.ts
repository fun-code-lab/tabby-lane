// The art registry (SPEC §7.1). Every sprite sheet, tileset, tilemap and rig is registered here;
// `npm run art:check` and the registry test validate everything listed.
import type { ArtRegistry } from './format';
import { catCurlRig } from './rigs/cat-curl';
import { catIdle } from './rigs/cat-idle';
import { laundryRig } from './rigs/laundry';
import { buildingSiteSprites } from './sprites/building-site';
import { carParkSprites } from './sprites/car-park';
import { breathingRig } from './rigs/breathing';
import { bedroomSprites } from './sprites/bedroom';
import { poseSheets } from './sprites/cat-pose';
import { denSprites } from './sprites/den';
import { cushionStackSprites } from './sprites/cushion-stack';
import { mothSprites } from './sprites/moth';
import { plushShopSprites } from './sprites/plush-shop';
import { cat, catCarry, catClimb, catKnead, catParts, catPush, catSwat } from './sprites/cat';
import { hallwaySprites } from './sprites/hallway';
import { humanSheets, sleeper } from './sprites/human';
import { kitchenSprites } from './sprites/kitchen';
import { librarySprites } from './sprites/library';
import { courtyardSprites } from './sprites/courtyard';
import { kittenSheets } from './sprites/kitten';
import { lobbyProps } from './sprites/props';
import { shaftSprites } from './sprites/shaft';
import { streetSprites } from './sprites/street';
import { vetClinicSprites } from './sprites/vet-clinic';
import { bedroomMap, bedroomTiles } from './tiles/bedroom';
import { courtyardMap, courtyardTiles } from './tiles/courtyard';
import { denMap, denTiles } from './tiles/den';
import { hallwayMaps, hallwayTiles } from './tiles/hallway';
import { buildingSiteMap, buildingSiteTiles } from './tiles/building-site';
import { carParkMap, carParkTiles } from './tiles/car-park';
import { kitchenMap, kitchenTiles } from './tiles/kitchen';
import { libraryMap, libraryTiles } from './tiles/library';
import { livingRoomMaps, livingRoomTiles } from './tiles/living-room';
import { lobbyMap, lobbyTiles } from './tiles/lobby';
import { nightLampMap, nightLampTiles } from './tiles/night-lamp';
import { shaftMap, shaftTiles } from './tiles/shaft';
import { shopMap, shopTiles } from './tiles/shop';
import { streetMap, streetTiles } from './tiles/street';
import { vetClinicMaps, vetClinicTiles } from './tiles/vet-clinic';

export * from './format';

export const artRegistry: ArtRegistry = {
  sheets: [
    cat,
    catParts,
    catCarry,
    catKnead,
    catSwat,
    catClimb,
    catPush,
    ...humanSheets,
    sleeper,
    ...bedroomSprites,
    ...lobbyProps,
    ...streetSprites,
    ...kitchenSprites,
    ...kittenSheets,
    ...courtyardSprites,
    ...hallwaySprites,
    ...shaftSprites,
    ...librarySprites,
    ...poseSheets,
    ...plushShopSprites,
    ...cushionStackSprites,
    ...mothSprites,
    ...carParkSprites,
    ...buildingSiteSprites,
    ...denSprites,
    ...vetClinicSprites,
  ],
  tilesets: [
    lobbyTiles,
    streetTiles,
    kitchenTiles,
    courtyardTiles,
    bedroomTiles,
    hallwayTiles,
    shaftTiles,
    libraryTiles,
    shopTiles,
    livingRoomTiles,
    nightLampTiles,
    carParkTiles,
    buildingSiteTiles,
    denTiles,
    vetClinicTiles,
  ],
  tilemaps: [
    lobbyMap,
    streetMap,
    kitchenMap,
    courtyardMap,
    bedroomMap,
    ...hallwayMaps,
    shaftMap,
    libraryMap,
    shopMap,
    ...livingRoomMaps,
    nightLampMap,
    carParkMap,
    buildingSiteMap,
    denMap,
    ...vetClinicMaps,
  ],
  rigs: [catIdle, laundryRig, breathingRig, catCurlRig],
};
