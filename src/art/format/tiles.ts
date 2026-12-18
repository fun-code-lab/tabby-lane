// Tilesets and tilemaps (SPEC §7.1): 16×16 tiles with the same encoding as sprites; backgrounds
// are tilemaps (tile ids per layer) plus prop sprites.

import type { Frame } from './sheet';

export const TILE_SIZE = 16;

export interface TileSet {
  readonly id: string;
  /** Every tile is `TILE_SIZE × TILE_SIZE`. */
  readonly tiles: readonly Frame[];
}

/** Tile id meaning "nothing here". Other ids index `TileSet.tiles`. */
export const NO_TILE = -1;

export interface TileMap {
  readonly id: string;
  /** Id of the tileset the layers use. */
  readonly tileset: string;
  /** Width and height in tiles. */
  readonly width: number;
  readonly height: number;
  /** Layers from back to front; each has `width × height` ids, row by row. */
  readonly layers: readonly (readonly number[])[];
}
