// The Vet Escape rules (`src/core/minigames/vet-escape/world.ts`) put the floor, the shelves, the
// cover, the obstacles and the doors where the clinic (`src/art/tiles/vet-clinic.ts` and
// `src/art/sprites/vet-clinic.ts`) draws them. Core may not import art, so the check lives here.
import { describe, expect, it } from 'vitest';
import { artRegistry, validateTilemap, validateTileset } from '../src/art';
import {
  BOX_FRAME,
  CLINIC_BUCKET,
  CLINIC_LAMP,
  CLINIC_SIGN,
  COUNTER_FRAME,
  COVER_H,
  COVER_WIDTHS,
  PARROT_FRAME,
  RABBIT_FRAME,
} from '../src/art/sprites/vet-clinic';
import {
  CORRIDOR_CEILING_Y,
  CORRIDOR_WIDTH,
  EXAM_DOOR,
  LAYER_BACK,
  SHELF_UNITS,
  STOREROOM_DOOR,
  STOREROOM_ENTRY_DOOR,
  STOREROOM_EXIT_DOOR,
  STOREROOM_WIDTH,
  vetClinicMaps,
  vetClinicTiles,
  VET_FLOOR_Y,
  WALL_FOOT_Y,
  WAITING_WIDTH,
} from '../src/art/tiles/vet-clinic';
import {
  BOX_SIZE,
  BUCKET,
  COUNTER,
  COUNTER_TOP_Y,
  FLOOR_Y,
  LAMP,
  LAMP_CLEARANCE,
  LAMP_TOP,
  PARROT,
  RABBIT,
  RECEPTIONIST,
  SHELVES,
  SIGN,
  STOREROOM_EXIT_X,
  STOREROOM_START_X,
  STOREROOM_W,
  WAITING_EXIT_X,
  WAITING_SPOTS,
  WAITING_START_X,
  WAITING_W,
} from '../src/core/minigames/vet-escape';

describe('vet clinic geometry', () => {
  it('draws the floor and the rooms of the rules', () => {
    expect(VET_FLOOR_Y).toBe(FLOOR_Y);
    expect(WAITING_WIDTH).toBe(WAITING_W);
    // The storeroom's map is a whole number of 16 px tiles, at least as wide as the rules' room.
    expect(STOREROOM_WIDTH).toBeGreaterThanOrEqual(STOREROOM_W);
    expect(STOREROOM_WIDTH - STOREROOM_W).toBeLessThan(16);
    expect(CORRIDOR_WIDTH).toBe(480);
  });

  it('puts the doors where the cat starts and where a section is won', () => {
    // The cat comes out of the exam-room door and its centre reaches the storeroom door.
    expect(WAITING_START_X).toBeGreaterThanOrEqual(EXAM_DOOR.x);
    expect(WAITING_START_X).toBeLessThanOrEqual(EXAM_DOOR.x + EXAM_DOOR.w);
    expect(WAITING_EXIT_X).toBeGreaterThanOrEqual(STOREROOM_DOOR.x);
    expect(WAITING_EXIT_X).toBeLessThanOrEqual(STOREROOM_DOOR.x + STOREROOM_DOOR.w);
    expect(STOREROOM_START_X).toBeGreaterThanOrEqual(STOREROOM_ENTRY_DOOR.x);
    expect(STOREROOM_START_X).toBeLessThanOrEqual(STOREROOM_ENTRY_DOOR.x + STOREROOM_ENTRY_DOOR.w);
    expect(STOREROOM_EXIT_X).toBeGreaterThanOrEqual(STOREROOM_EXIT_DOOR.x);
    expect(STOREROOM_EXIT_X).toBeLessThanOrEqual(STOREROOM_EXIT_DOOR.x + STOREROOM_EXIT_DOOR.w);
  });

  it('draws the shelving units as the rules have them', () => {
    expect(SHELF_UNITS.map(({ x, w, top }) => ({ x, w, top }))).toEqual(
      SHELVES.map(({ x, w, top }) => ({ x, w, top })),
    );
    // A box is a plain cube that fits its frame.
    expect(BOX_FRAME).toBeGreaterThanOrEqual(BOX_SIZE);
  });

  it('draws every cover as high as its box in the rules and as wide as it is', () => {
    const widths = Object.fromEntries(WAITING_SPOTS.map((s) => [s.id, s.cover.w]));
    expect(COVER_H).toBe(24);
    for (const spot of WAITING_SPOTS) {
      expect(spot.cover.h, spot.id).toBe(COVER_H);
      expect(spot.cover.y + spot.cover.h, spot.id).toBe(FLOOR_Y);
    }
    expect(COVER_WIDTHS.carrier).toBe(widths.carrier);
    expect(COVER_WIDTHS.plant).toBe(widths.plant);
    expect(COVER_WIDTHS.cabinet).toBe(widths.counter);
    expect(COVER_WIDTHS.rack).toBe(widths.rack);
    expect(COVER_WIDTHS.rabbit).toBe(widths.stool);
    expect(COVER_WIDTHS.chairs).toBe(widths.chairs);
  });

  it('draws the counter, the parrot and the rabbit where the rules stand them', () => {
    expect(COUNTER_FRAME.w).toBe(COUNTER.w);
    // The counter's top row is the ledge the cat jumps onto.
    expect(FLOOR_Y - (COUNTER_FRAME.h - 1) + COUNTER_FRAME.topRow).toBe(COUNTER_TOP_Y);
    // Eyes are where the rules put the eye of a watcher (the cone starts there).
    expect(FLOOR_Y - (PARROT_FRAME.h - 1) + PARROT_FRAME.eyeRow).toBe(PARROT.eyeY);
    expect(FLOOR_Y - (RABBIT_FRAME.h - 1) + RABBIT_FRAME.eyeRow).toBe(RABBIT.eyeY);
    expect(RECEPTIONIST.eyeY).toBeLessThan(COUNTER_TOP_Y);
  });

  it('draws the obstacles the size of their boxes', () => {
    expect(CLINIC_BUCKET).toEqual({ w: BUCKET.w, h: BUCKET.h });
    expect(CLINIC_SIGN).toEqual({ w: SIGN.w, h: SIGN.h });
    expect(CLINIC_LAMP.w).toBe(LAMP.w);
    expect(CLINIC_LAMP.top).toBe(LAMP_TOP);
    // The lamp hangs from the ceiling to its clearance above the floor.
    expect(CLINIC_LAMP.top + CLINIC_LAMP.h).toBe(FLOOR_Y - LAMP_CLEARANCE);
    expect(CORRIDOR_CEILING_Y).toBeLessThanOrEqual(LAMP_TOP);
  });

  it('is valid maps over one tileset, registered, with the wall painted', () => {
    expect(validateTileset(vetClinicTiles)).toEqual([]);
    expect(artRegistry.tilesets).toContain(vetClinicTiles);
    expect(vetClinicMaps).toHaveLength(3);
    for (const map of vetClinicMaps) {
      expect(validateTilemap(map, [vetClinicTiles]), map.id).toEqual([]);
      expect(artRegistry.tilemaps, map.id).toContain(map);
      expect(map.layers, map.id).toHaveLength(2);
      // The back layer is the wall: every tile above where the wall ends is painted.
      const back = map.layers[LAYER_BACK] ?? [];
      const wallRows = Math.floor(WALL_FOOT_Y / 16);
      expect(
        back.slice(0, wallRows * map.width).every((id) => id >= 0),
        map.id,
      ).toBe(true);
    }
    const used = new Set(vetClinicMaps.flatMap((m) => m.layers.flat()));
    for (let id = 0; id < vetClinicTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
  });
});
