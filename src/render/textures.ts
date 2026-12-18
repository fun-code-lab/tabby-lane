// Textures from art data (SPEC §6.6, §7.1): every registered sprite sheet and tileset becomes one
// Phaser texture with named frames, and every sheet animation becomes a Phaser animation.
// The pixel work is in plain functions (`frameToRgba`, `packSheet`, `packTileset`) that are tested
// in Node; only `buildTextures` and `addTilemapImages` touch Phaser, and only through the
// objects they are given.

import type Phaser from 'phaser';
import {
  hexToRgb,
  NO_TILE,
  paletteEntry,
  TILE_SIZE,
  TRANSPARENT,
  type ArtRegistry,
  type Frame,
  type SpriteSheet,
  type TileMap,
  type TileSet,
} from '../art/format';

const BYTES_PER_PIXEL = 4;
/** Tiles per row in a tileset texture. */
const TILESET_COLUMNS = 16;

const RGB_BY_CHAR = new Map<string, readonly [number, number, number]>();

function rgbOf(char: string): readonly [number, number, number] | undefined {
  const known = RGB_BY_CHAR.get(char);
  if (known) return known;
  const entry = paletteEntry(char);
  if (!entry) return undefined;
  const rgb = hexToRgb(entry.hex);
  RGB_BY_CHAR.set(char, rgb);
  return rgb;
}

/** Writes `frame` into `data` (a `stride`-pixel-wide RGBA image) with its corner at (x0, y0). */
function blit(
  data: Uint8ClampedArray,
  stride: number,
  frame: Frame,
  width: number,
  height: number,
  x0: number,
  y0: number,
  label: string,
): void {
  for (let y = 0; y < height; y++) {
    const row = frame[y] ?? '';
    for (let x = 0; x < width; x++) {
      const char = row.charAt(x);
      if (char === '' || char === TRANSPARENT) continue; // already 0,0,0,0
      const rgb = rgbOf(char);
      if (!rgb) {
        throw new Error(
          `${label}: illegal character "${char}" at row ${String(y)}, col ${String(x)}`,
        );
      }
      const at = ((y0 + y) * stride + x0 + x) * BYTES_PER_PIXEL;
      data[at] = rgb[0];
      data[at + 1] = rgb[1];
      data[at + 2] = rgb[2];
      data[at + 3] = 255;
    }
  }
}

function emptyImage(width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
  return new Uint8ClampedArray(new ArrayBuffer(width * height * BYTES_PER_PIXEL));
}

/**
 * One frame as RGBA bytes, row by row: palette colours are opaque, `.` is fully transparent
 * (0,0,0,0). Missing pixels (a short row) are transparent; an illegal character throws.
 */
export function frameToRgba(frame: Frame, width: number, height: number): Uint8ClampedArray {
  const data = emptyImage(width, height);
  blit(data, width, frame, width, height, 0, 0, 'frame');
  return data;
}

export interface AtlasCell {
  /** Frame name inside the texture. */
  readonly name: string | number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Many frames drawn into one image, with where each one is. */
export interface PackedAtlas {
  readonly width: number;
  readonly height: number;
  /** RGBA, `width × height × 4` bytes. */
  readonly data: Uint8ClampedArray;
  readonly cells: readonly AtlasCell[];
}

/** Name of one frame of a sheet animation inside the sheet's texture: `walk/2`. */
export function frameName(animation: string, index: number): string {
  return `${animation}/${String(index)}`;
}

/** Key of the Phaser animation made from a sheet animation: `cat/walk`. */
export function animationKey(sheetId: string, animation: string): string {
  return `${sheetId}/${animation}`;
}

/** One row per animation, one column per frame. */
export function packSheet(sheet: SpriteSheet): PackedAtlas {
  const names = Object.keys(sheet.animations);
  const columns = Math.max(1, ...names.map((n) => sheet.animations[n]?.frames.length ?? 0));
  const width = columns * sheet.frameW;
  const height = Math.max(1, names.length) * sheet.frameH;
  const data = emptyImage(width, height);
  const cells: AtlasCell[] = [];
  names.forEach((name, row) => {
    sheet.animations[name]?.frames.forEach((frame, col) => {
      const x = col * sheet.frameW;
      const y = row * sheet.frameH;
      const label = `sheet ${sheet.id} › ${name} › frame ${String(col)}`;
      blit(data, width, frame, sheet.frameW, sheet.frameH, x, y, label);
      cells.push({ name: frameName(name, col), x, y, w: sheet.frameW, h: sheet.frameH });
    });
  });
  return { width, height, data, cells };
}

/** Tiles in a grid, `TILESET_COLUMNS` per row; the frame name of a tile is its id. */
export function packTileset(tileset: TileSet): PackedAtlas {
  const count = tileset.tiles.length;
  const columns = Math.max(1, Math.min(count, TILESET_COLUMNS));
  const rows = Math.max(1, Math.ceil(count / TILESET_COLUMNS));
  const width = columns * TILE_SIZE;
  const height = rows * TILE_SIZE;
  const data = emptyImage(width, height);
  const cells: AtlasCell[] = [];
  tileset.tiles.forEach((tile, id) => {
    const x = (id % TILESET_COLUMNS) * TILE_SIZE;
    const y = Math.floor(id / TILESET_COLUMNS) * TILE_SIZE;
    blit(
      data,
      width,
      tile,
      TILE_SIZE,
      TILE_SIZE,
      x,
      y,
      `tileset ${tileset.id} › tile ${String(id)}`,
    );
    cells.push({ name: id, x, y, w: TILE_SIZE, h: TILE_SIZE });
  });
  return { width, height, data, cells };
}

export interface TilePlacement {
  readonly layer: number;
  /** Position in tiles. */
  readonly col: number;
  readonly row: number;
  /** Frame (tile id) of the tileset texture. */
  readonly tile: number;
}

/** Every tile to draw for a tilemap, layer by layer from back to front, `NO_TILE` skipped. */
export function tilemapPlacements(map: TileMap): TilePlacement[] {
  const out: TilePlacement[] = [];
  map.layers.forEach((ids, layer) => {
    ids.forEach((tile, index) => {
      if (tile === NO_TILE) return;
      out.push({ layer, col: index % map.width, row: Math.floor(index / map.width), tile });
    });
  });
  return out;
}

export interface TextureReport {
  readonly textures: number;
  readonly frames: number;
  readonly animations: number;
  /** Milliseconds spent building. */
  readonly ms: number;
}

function addAtlas(
  textures: Phaser.Textures.TextureManager,
  key: string,
  atlas: PackedAtlas,
): number {
  const canvas = document.createElement('canvas');
  canvas.width = atlas.width;
  canvas.height = atlas.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas is needed to build textures');
  context.putImageData(
    new ImageData(new Uint8ClampedArray(atlas.data), atlas.width, atlas.height),
    0,
    0,
  );
  const texture = textures.addCanvas(key, canvas);
  if (!texture) throw new Error(`Texture "${key}" could not be created`);
  for (const cell of atlas.cells) texture.add(cell.name, 0, cell.x, cell.y, cell.w, cell.h);
  return atlas.cells.length;
}

/**
 * Builds every sheet and tileset of the registry as a texture (key = id) and every sheet
 * animation as a Phaser animation (key = `sheet/animation`). Things that already exist are left
 * alone, so a second call (a restarted scene) builds nothing.
 */
export function buildTextures(
  textures: Phaser.Textures.TextureManager,
  anims: Phaser.Animations.AnimationManager,
  registry: Pick<ArtRegistry, 'sheets' | 'tilesets'>,
): TextureReport {
  const start = performance.now();
  let built = 0;
  let frames = 0;
  let animations = 0;

  for (const sheet of registry.sheets) {
    if (textures.exists(sheet.id)) continue;
    frames += addAtlas(textures, sheet.id, packSheet(sheet));
    built++;
    for (const [name, animation] of Object.entries(sheet.animations)) {
      const key = animationKey(sheet.id, name);
      if (anims.exists(key)) continue;
      anims.create({
        key,
        frames: animation.frames.map((_frame, index) => ({
          key: sheet.id,
          frame: frameName(name, index),
        })),
        frameRate: animation.fps,
        repeat: animation.loop ? -1 : 0,
      });
      animations++;
    }
  }

  for (const tileset of registry.tilesets) {
    if (textures.exists(tileset.id)) continue;
    frames += addAtlas(textures, tileset.id, packTileset(tileset));
    built++;
  }

  return { textures: built, frames, animations, ms: performance.now() - start };
}

/**
 * Draws a tilemap as a container of images (one per tile, layers back to front), its top-left
 * corner at (x, y). The tileset must already be built.
 */
export function addTilemapImages(
  scene: Phaser.Scene,
  map: TileMap,
  x = 0,
  y = 0,
): Phaser.GameObjects.Container {
  if (!scene.textures.exists(map.tileset)) {
    throw new Error(`Tilemap ${map.id}: tileset "${map.tileset}" has no texture`);
  }
  const container = scene.add.container(x, y);
  for (const { col, row, tile } of tilemapPlacements(map)) {
    container.add(
      scene.add.image(col * TILE_SIZE, row * TILE_SIZE, map.tileset, tile).setOrigin(0, 0),
    );
  }
  return container;
}
