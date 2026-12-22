// The Cushion Tower rules (`src/core/minigames/cushion-stack/layouts.ts`) put the furniture, the
// bodies, the treat and the cans where the living-room art (`src/art/tiles/living-room.ts`) draws
// them, and the sprites have the sizes the rules need. Core may not import art, so the check
// lives here.
import { describe, expect, it } from 'vitest';
import { artRegistry, NO_TILE, TILE_SIZE, validateTilemap, validateTileset } from '../src/art';
import { BASKET, CUSHION, STOOL, TREAT } from '../src/art/sprites/cushion-stack';
import {
  doorLock,
  DOOR_SIZE,
  LAYER_BACK,
  LAYER_MIDDLE,
  livingRoomMaps,
  livingRoomTiles,
  OWNER_DOOR,
  ROOM_FLOOR_Y,
  ROOM_FURNITURE,
  ROOM_HEIGHT,
  ROOM_IDS,
  ROOM_WIDTH,
  roomMapId,
} from '../src/art/tiles/living-room';
import { CUSHION_STACK_BALANCE } from '../src/core/balance/cushion-stack';
import { DIFFICULTIES } from '../src/core/balance/difficulty';
import {
  BALL_SIZE,
  BODY_SIZE,
  FLOOR_Y,
  LAYOUT_IDS,
  LAYOUTS,
  ROOM_H,
  ROOM_W,
  TREAT_H,
  TREAT_W,
} from '../src/core/minigames/cushion-stack';
import { BALL_SPRITE } from '../src/art/sprites/cushion-stack';

const mapOf = (id: (typeof ROOM_IDS)[number]) => {
  const map = livingRoomMaps.find((m) => m.id === roomMapId(id));
  if (map === undefined) throw new Error(id);
  return map;
};

/** The pixel of a layer of room `id` at (x, y): a character of the palette, or `.` when empty. */
function pixel(id: (typeof ROOM_IDS)[number], layer: number, x: number, y: number): string {
  const map = mapOf(id);
  const tile =
    map.layers[layer]?.[Math.floor(y / TILE_SIZE) * map.width + Math.floor(x / TILE_SIZE)];
  if (tile === undefined || tile === NO_TILE) return '.';
  return livingRoomTiles.tiles[tile]?.[y % TILE_SIZE]?.charAt(x % TILE_SIZE) ?? '.';
}

describe('living room geometry', () => {
  it('draws the three rooms of the rules at their size, floor and furniture', () => {
    expect([ROOM_WIDTH, ROOM_HEIGHT, ROOM_FLOOR_Y]).toEqual([ROOM_W, ROOM_H, FLOOR_Y]);
    expect([...ROOM_IDS].sort()).toEqual([...LAYOUT_IDS].sort());
    for (const id of LAYOUT_IDS) {
      const drawn = ROOM_FURNITURE[id].map(({ kind, x, w, y, h }) => ({ kind, x, w, y, h }));
      const rules = LAYOUTS[id].furniture.map(({ kind, x, w, y, h }) => ({ kind, x, w, y, h }));
      expect(drawn, id).toEqual(rules);
    }
    // Every difficulty plays a room that is drawn.
    for (const d of DIFFICULTIES) expect(ROOM_IDS).toContain(CUSHION_STACK_BALANCE[d].layout);
  });

  it('is three valid maps of a full back wall and a floor, with no tile unused', () => {
    expect(validateTileset(livingRoomTiles)).toEqual([]);
    expect(livingRoomMaps).toHaveLength(3);
    for (const map of livingRoomMaps) {
      expect(validateTilemap(map, [livingRoomTiles]), map.id).toEqual([]);
      expect(map.layers).toHaveLength(2);
      expect(
        (map.layers[LAYER_BACK] ?? []).every((id) => id >= 0),
        map.id,
      ).toBe(true);
      expect(
        (map.layers[LAYER_MIDDLE] ?? []).some((id) => id >= 0),
        map.id,
      ).toBe(true);
      expect(artRegistry.tilemaps).toContain(map);
    }
    const used = new Set(livingRoomMaps.flatMap((map) => map.layers.flat()));
    for (let id = 0; id < livingRoomTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
    expect(artRegistry.tilesets).toContain(livingRoomTiles);
  });

  it('paints a surface at the top of every piece of furniture and of the floor', () => {
    for (const id of LAYOUT_IDS) {
      for (const f of LAYOUTS[id].furniture) {
        for (const x of [f.x + 1, f.x + f.w / 2, f.x + f.w - 2]) {
          expect(pixel(id, LAYER_MIDDLE, x, f.y), `${id} ${f.kind} at ${String(x)}`).not.toBe('.');
          // Nothing of the piece is drawn above its top: the cat and the bodies stand on it.
          expect(pixel(id, LAYER_MIDDLE, x, f.y - 2), `${id} ${f.kind} above ${String(x)}`).toBe(
            '.',
          );
        }
      }
      // Where no furniture stands, the floor's top is the first thing drawn.
      const free = [4, 100, 180, 300, 400, 470].filter((x) =>
        LAYOUTS[id].furniture.every((f) => x < f.x - 8 || x > f.x + f.w + 8),
      );
      expect(free.length, id).toBeGreaterThan(2);
      for (const x of free) {
        expect(pixel(id, LAYER_MIDDLE, x, FLOOR_Y), id).not.toBe('.');
        expect(pixel(id, LAYER_MIDDLE, x, FLOOR_Y - 2), id).toBe('.');
      }
    }
  });

  it('gives the bodies, the ball and the treat the sizes of the rules', () => {
    expect(CUSHION).toEqual(BODY_SIZE.cushion);
    expect(BASKET).toEqual(BODY_SIZE.basket);
    expect(STOOL).toEqual(BODY_SIZE.stool);
    expect(BALL_SPRITE.size).toBe(BALL_SIZE);
    expect([TREAT.w, TREAT.h]).toEqual([TREAT_W, TREAT_H]);
  });

  it('puts the treat and the cans on a shelf or a piece of furniture', () => {
    for (const id of LAYOUT_IDS) {
      const { treat, cans } = LAYOUTS[id];
      for (const spot of [treat, ...cans]) {
        // The pixel under the spot is the lip of what it stands on.
        const under = pixel(id, LAYER_MIDDLE, spot.x, spot.y);
        expect(under, `${id} ${String(spot.x)},${String(spot.y)}`).not.toBe('.');
      }
    }
  });

  it('hangs the owner’s door on the wall where nothing hides it, in front of no furniture', () => {
    for (const id of LAYOUT_IDS) {
      const door = OWNER_DOOR[id];
      expect(door.y + DOOR_SIZE.h, id).toBe(FLOOR_Y);
      expect(door.x + DOOR_SIZE.w, id).toBeLessThan(ROOM_W);
      for (const f of LAYOUTS[id].furniture) {
        const apart =
          f.x + f.w <= door.x - 3 || f.x >= door.x + DOOR_SIZE.w + 3 || f.y + f.h <= door.y;
        expect(apart, `${id} ${f.kind}`).toBe(true);
      }
      // The lock is on the door's slab, the keys hang from there.
      const lock = doorLock(id);
      expect(lock.x).toBeGreaterThan(door.x);
      expect(lock.x).toBeLessThan(door.x + DOOR_SIZE.w);
      expect(pixel(id, LAYER_BACK, lock.x - 1, lock.y + 2)).toBe('f');
    }
  });
});
