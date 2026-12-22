// The Trolley Dash rules (`src/core/minigames/cart-run/world.ts`, `course.ts`) put the ramp, the
// obstacles and the cars where the car park and its sprites (`src/art/tiles/car-park.ts`,
// `src/art/sprites/car-park.ts`) draw them. Core may not import art, so the check lives here.
import { describe, expect, it } from 'vitest';
import {
  artRegistry,
  frameBounds,
  NO_TILE,
  TILE_SIZE,
  validateTilemap,
  validateTileset,
  type Frame,
} from '../src/art';
import {
  barrier,
  BARRIER as ART_BARRIER,
  CAR as ART_CAR,
  CAR_SHEETS,
  catRide,
  cone,
  CONE as ART_CONE,
  gate,
  KERB as ART_KERB,
  kerb,
  PUDDLE_FRAME,
  rampPuddle,
  rampTrolley,
  rampTrolleyBay,
  TROLLEY as ART_TROLLEY,
} from '../src/art/sprites/car-park';
import {
  CAR_PARK_GROUND_Y,
  CAR_PARK_HEIGHT,
  CAR_PARK_WIDTH,
  carParkMap,
  carParkTiles,
  CEILING_Y,
  FLOOR_TOP,
  LAMP_EVERY,
  LAYER_BACK,
  LAYER_MIDDLE,
  PILLAR_EVERY,
  PILLAR_W,
  PILLAR_X,
} from '../src/art/tiles/car-park';
import { CAT_CROUCH_HEIGHT, CAT_HEIGHT, RIDE } from '../src/core/balance/cat';
import { DIFFICULTIES } from '../src/core/balance/difficulty';
import {
  BARRIER,
  BARRIER_CLEARANCE,
  BARRIER_TOP,
  CAR,
  CONE,
  createCartRun,
  GROUND_Y,
  KERB,
  TROLLEY,
} from '../src/core/minigames/cart-run';

/** The pixel of a layer at (x, y): a character of the palette, or `.` when empty. */
function pixel(layer: number, x: number, y: number): string {
  const tile =
    carParkMap.layers[layer]?.[
      Math.floor(y / TILE_SIZE) * carParkMap.width + Math.floor(x / TILE_SIZE)
    ];
  if (tile === undefined || tile === NO_TILE) return '.';
  return carParkTiles.tiles[tile]?.[y % TILE_SIZE]?.charAt(x % TILE_SIZE) ?? '.';
}

const sheetOf = (id: string): (typeof artRegistry.sheets)[number] => {
  const found = artRegistry.sheets.find((sheet) => sheet.id === id);
  if (found === undefined) throw new Error(`no sheet ${id}`);
  return found;
};

const firstFrame = (sheet: { animations: Record<string, { frames: readonly Frame[] }> }): Frame => {
  const frame = Object.values(sheet.animations)[0]?.frames[0];
  if (frame === undefined) throw new Error('no frame');
  return frame;
};

describe('car park geometry', () => {
  it('draws the screen and the ramp of the rules: the rolling line and the ceiling', () => {
    expect(CAR_PARK_GROUND_Y).toBe(GROUND_Y);
    expect(CAR_PARK_HEIGHT).toBe(270);
    // A barrier hangs from the ceiling, and the floor lies between the wall and the rolling line.
    expect(CEILING_Y).toBe(BARRIER_TOP);
    expect(FLOOR_TOP).toBeLessThan(GROUND_Y);
    // The rolling line is painted: a lip along the whole width, floor above it, ramp face below.
    for (const x of [0, 100, 239, 479]) {
      expect(pixel(LAYER_MIDDLE, x, GROUND_Y), String(x)).not.toBe('.');
      expect(pixel(LAYER_MIDDLE, x, GROUND_Y - 4), String(x)).not.toBe('.');
      expect(pixel(LAYER_MIDDLE, x, GROUND_Y + 6), String(x)).not.toBe('.');
      // Nothing of the floor layer stands over the wall.
      expect(pixel(LAYER_MIDDLE, x, FLOOR_TOP - 10), String(x)).toBe('.');
    }
  });

  it('draws the obstacles at the size the rules test them with', () => {
    expect(ART_CONE).toEqual({ w: CONE.w, h: CONE.h });
    expect(ART_KERB).toEqual({ w: KERB.w, h: KERB.h });
    expect(ART_BARRIER.w).toBe(BARRIER.w);
    expect(ART_BARRIER.h).toBe(GROUND_Y - BARRIER_CLEARANCE - BARRIER_TOP);
    expect(ART_BARRIER.top).toBe(BARRIER_TOP);
    expect(ART_CAR).toEqual({ w: CAR.w, h: CAR.h });
    expect(ART_TROLLEY).toEqual({ w: TROLLEY.w, h: TROLLEY.h });

    // A sprite's anchor is the corner of its solid box, inside a 1 px outline.
    for (const [sheet, w, h] of [
      [cone, CONE.w, CONE.h],
      [kerb, KERB.w, KERB.h],
      [sheetOf('carA'), CAR.w, CAR.h],
      [sheetOf('carB'), CAR.w, CAR.h],
      [sheetOf('carC'), CAR.w, CAR.h],
    ] as const) {
      const bounds = frameBounds(firstFrame(sheet));
      expect(bounds, sheet.id).toBeDefined();
      expect(bounds?.left, sheet.id).toBe(sheet.anchor.x - 1);
      expect(bounds?.bottom, sheet.id).toBe(sheet.anchor.y);
      expect((bounds?.right ?? 0) - (bounds?.left ?? 0) - 1, sheet.id).toBe(w);
      expect((bounds?.bottom ?? 0) - (bounds?.top ?? 0) - 1, sheet.id).toBe(h);
    }
  });

  it('hangs the barrier pole from the ceiling to 25 px above the ramp, over the gap', () => {
    const frame = firstFrame(barrier);
    const { x, y } = barrier.anchor;
    // The pole's first solid row is at the ceiling; its last one is `h` rows down, then the ink.
    expect(frame[y]?.charAt(x)).not.toBe('.');
    expect(frame[y + ART_BARRIER.h - 1]?.charAt(x)).not.toBe('.');
    expect(frame[y + ART_BARRIER.h]?.charAt(x)).toBe('0');
    expect(frame[y + ART_BARRIER.h + 1] ?? '').toBe('');
    // Six columns wide, with ink on both sides at mid-height.
    const row = frame[100] ?? '';
    expect(row.charAt(x - 1)).toBe('0');
    expect(row.charAt(x + BARRIER.w)).toBe('0');
    expect(row.slice(x, x + BARRIER.w)).not.toContain('.');
    // The bottom of the solid pole is where the gap begins.
    expect(GROUND_Y - (BARRIER_TOP + ART_BARRIER.h)).toBe(BARRIER_CLEARANCE);
  });

  it('seats the rider as the rules do: a sitting cat reaches the bar, a ducked one passes under', () => {
    const trolleyTop = GROUND_Y - TROLLEY.h;
    const feet = trolleyTop + RIDE.seat;
    const above = (frame: Frame): number => {
      const top = frameBounds(frame)?.top ?? 0;
      // Row `r` of a cat frame is at y = feet - 31 + r (the feet are on row 31).
      return GROUND_Y - (feet - 31 + top);
    };
    const ride = catRide.animations.ride?.frames ?? [];
    const duck = catRide.animations.duck?.frames ?? [];
    expect(ride.length).toBeGreaterThan(1);
    for (const frame of ride) {
      expect(above(frame)).toBeGreaterThan(BARRIER_CLEARANCE);
      // Not much taller than its box (the ears and the tail may reach a pixel or two over).
      expect(above(frame)).toBeLessThanOrEqual(GROUND_Y - feet + CAT_HEIGHT + 2);
    }
    for (const frame of duck) {
      expect(above(frame)).toBeLessThan(BARRIER_CLEARANCE);
      expect(above(frame)).toBeLessThanOrEqual(GROUND_Y - feet + CAT_CROUCH_HEIGHT + 2);
    }
  });

  it('puts the wheels of the trolley on the rolling line and its handle behind the box', () => {
    const roll = rampTrolley.animations.roll?.frames[0] ?? [];
    const bounds = frameBounds(roll);
    expect(bounds?.bottom).toBe(rampTrolley.anchor.y);
    // The box starts at the anchor; the handle sticks out to its left; nothing sticks out in front.
    expect(bounds?.left).toBeLessThan(rampTrolley.anchor.x - 1);
    expect((bounds?.right ?? 0) - rampTrolley.anchor.x + 1).toBe(TROLLEY.w + 1);
    expect(rampTrolley.frameW).toBe(rampTrolley.anchor.x + TROLLEY.w + 1);
    // The bay of nested trolleys stands left of where the trolley starts.
    expect(rampTrolleyBay.animations.nested?.frames[0]).toBeDefined();
  });

  it('draws a puddle as wide as the rules have them, in both lengths', () => {
    const wide = frameBounds(rampPuddle.animations.wide?.frames[0] ?? []);
    const small = frameBounds(rampPuddle.animations.small?.frames[0] ?? []);
    expect(wide?.left).toBe(0);
    expect((wide?.right ?? 0) + 1).toBe(PUDDLE_FRAME.w);
    expect((small?.right ?? 0) + 1).toBe(40);
    const widths = new Set<number>();
    for (const difficulty of DIFFICULTIES) {
      for (let seed = 1; seed <= 20; seed++) {
        for (const p of createCartRun(seed, difficulty).course.puddles) widths.add(p.w);
      }
    }
    expect([...widths].sort((a, b) => a - b)).toEqual([40, 48]);
  });

  it('is a valid map that repeats every 480 px, so that copies join without a seam', () => {
    expect(validateTileset(carParkTiles)).toEqual([]);
    expect(validateTilemap(carParkMap, [carParkTiles])).toEqual([]);
    expect(carParkMap.layers).toHaveLength(2);
    expect(carParkMap.width * TILE_SIZE).toBe(CAR_PARK_WIDTH);
    expect(artRegistry.tilemaps).toContain(carParkMap);
    expect(artRegistry.tilesets).toContain(carParkTiles);
    const used = new Set(carParkMap.layers.flat());
    for (let id = 0; id < carParkTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
    // The pillars are the same every 160 px, and the lamps every 120 px.
    for (const layer of [LAYER_BACK]) {
      for (let k = 1; k < 3; k++) {
        for (let i = 0; i < PILLAR_W; i += 3) {
          for (const y of [60, 100, 180, 200]) {
            expect(pixel(layer, PILLAR_X + k * PILLAR_EVERY + i, y)).toBe(
              pixel(layer, PILLAR_X + i, y),
            );
          }
        }
      }
      for (let k = 1; k < 4; k++) {
        expect(pixel(layer, 20 + k * LAMP_EVERY + 10, 31)).toBe(pixel(layer, 30, 31));
      }
    }
    // The car that crosses the edge continues at the other side of the next copy.
    for (const y of [170, 190, 200]) {
      expect(pixel(LAYER_BACK, CAR_PARK_WIDTH - 1, y)).not.toBe('.');
      expect(pixel(LAYER_BACK, 0, y)).not.toBe('.');
    }
    // Along the whole screen the wall is painted.
    for (const x of [0, 77, 240, 479]) expect(pixel(LAYER_BACK, x, 120)).not.toBe('.');
  });

  it('lights the lane for the warning time and shows the gate as a full-height strip', () => {
    // Warning: a car's lamps are white in the first frame of `warn` and dark in the second.
    const sheets = CAR_SHEETS.map(sheetOf);
    for (const sheet of sheets) {
      const [on, off] = sheet.animations.warn?.frames ?? [];
      const lamp = (frame: Frame | undefined): string => (frame?.[25] ?? '').slice(4, 16);
      expect(lamp(on), sheet.id).not.toBe(lamp(off));
      expect(lamp(on), sheet.id).toContain('u');
      expect(lamp(off), sheet.id).not.toContain('u');
    }
    // The gate runs from the ceiling to the rolling line.
    const bounds = frameBounds(firstFrame(gate));
    expect(bounds?.top).toBe(gate.anchor.y - 1);
    // The last solid row is the one over the ink along its foot.
    expect((bounds?.bottom ?? 0) - 1 - gate.anchor.y + CEILING_Y + 1).toBe(GROUND_Y);
  });
});
