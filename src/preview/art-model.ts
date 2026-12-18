// The pure part of the art preview page (SPEC §7.3): which tiles the page shows, how the query
// string filters and freezes them, and which frame an animation shows at a given time.

import type { ArtRegistry } from '../art/format';

export type TileKind = 'animation' | 'tileset' | 'tilemap' | 'rig';

/** One tile of the grid. `key` is the stable `data-art` value, e.g. `cat/walk`. */
export interface TileSpec {
  readonly key: string;
  readonly kind: TileKind;
  /** Id of the sheet, tileset, tilemap or rig the tile belongs to. */
  readonly asset: string;
  readonly name: string;
  /** Number of frames (animations), tiles (tilesets) or 0 when time-based (rigs, maps). */
  readonly frames: number;
  readonly fps: number;
  readonly loop: boolean;
  /** Rig animation length in milliseconds (rigs only). */
  readonly duration: number;
}

export interface PreviewQuery {
  /** Only assets whose id (or tile key prefix) equals this. */
  readonly only?: string;
  /** Freeze every animation on this frame. */
  readonly frame?: number;
  /** Show a moving demo scene instead of the pixel check (`lobby`). */
  readonly scene?: string;
}

/** Milliseconds a rig advances per "frame" when frozen or stepped. */
export const RIG_STEP_MS = 100;

export function parseQuery(search: string): PreviewQuery {
  const params = new URLSearchParams(search);
  const only = params.get('only')?.trim();
  const rawFrame = params.get('frame');
  const frame = rawFrame !== null && /^\d+$/.test(rawFrame) ? Number(rawFrame) : undefined;
  const scene = params.get('scene')?.trim();
  return {
    ...(only ? { only } : {}),
    ...(scene ? { scene } : {}),
    ...(frame !== undefined ? { frame } : {}),
  };
}

export function matchesOnly(only: string | undefined, tile: TileSpec): boolean {
  if (only === undefined) return true;
  return tile.asset === only || tile.key === only || tile.key.startsWith(`${only}/`);
}

/** Every tile of the registry, in registry order: sheets, tilesets, tilemaps, then rigs. */
export function listTiles(registry: ArtRegistry): TileSpec[] {
  const tiles: TileSpec[] = [];
  for (const sheet of registry.sheets) {
    for (const [name, animation] of Object.entries(sheet.animations)) {
      tiles.push({
        key: `${sheet.id}/${name}`,
        kind: 'animation',
        asset: sheet.id,
        name,
        frames: animation.frames.length,
        fps: animation.fps,
        loop: animation.loop,
        duration: 0,
      });
    }
  }
  for (const tileset of registry.tilesets) {
    tiles.push({
      key: `tileset/${tileset.id}`,
      kind: 'tileset',
      asset: tileset.id,
      name: tileset.id,
      frames: tileset.tiles.length,
      fps: 0,
      loop: false,
      duration: 0,
    });
  }
  for (const map of registry.tilemaps) {
    tiles.push({
      key: `tilemap/${map.id}`,
      kind: 'tilemap',
      asset: map.id,
      name: map.id,
      frames: 0,
      fps: 0,
      loop: false,
      duration: 0,
    });
  }
  for (const rig of registry.rigs) {
    for (const [name, animation] of Object.entries(rig.animations)) {
      tiles.push({
        key: `rig/${rig.id}/${name}`,
        kind: 'rig',
        asset: rig.id,
        name,
        frames: 0,
        fps: 0,
        loop: animation.loop,
        duration: animation.duration,
      });
    }
  }
  return tiles;
}

/** Number of animation tiles (sheet animations and rig animations): what the page must list. */
export function countAnimations(registry: ArtRegistry): number {
  return listTiles(registry).filter((t) => t.kind === 'animation' || t.kind === 'rig').length;
}

/** The frame an animation of `count` frames at `fps` shows `ms` milliseconds after the start. */
export function frameAt(count: number, fps: number, loop: boolean, ms: number): number {
  if (count <= 0) return 0;
  const step = Math.floor((Math.max(ms, 0) * fps) / 1000);
  return loop ? step % count : Math.min(step, count - 1);
}

/** A frozen frame number applied to an animation of `count` frames (wraps, never out of range). */
export function frozenFrame(count: number, frame: number): number {
  return count <= 0 ? 0 : frame % count;
}
