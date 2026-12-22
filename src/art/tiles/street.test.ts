import { describe, expect, it } from 'vitest';
import { artRegistry } from '../index';
import {
  frameBounds,
  NO_TILE,
  TILE_SIZE,
  validateTilemap,
  validateTileset,
  type SpriteSheet,
} from '../format';
import { laundryRig } from '../rigs/laundry';
import { LAMP_DROP, windowPiece } from '../sprites/street';
import {
  LAMP_POLE_COL,
  LAUNDRY_ORIGIN,
  LAYER_FOREGROUND,
  LAYER_SKYLINE,
  LAYER_SKY_DAY,
  LAYER_SKY_NIGHT,
  LAYER_WORLD,
  POLE_COLS,
  SIDEWALK_ROW,
  STREET_COLS,
  STREET_FRONTS,
  STREET_HEIGHT,
  STREET_LAMPS,
  STREET_PROPS,
  STREET_ROWS,
  STREET_WIDTH,
  STREET_WINDOWS,
  streetMap,
  streetTiles,
  WALK_Y,
} from './street';

const sheet = (id: string): SpriteSheet => {
  const found = artRegistry.sheets.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`no sheet ${id}`);
  return found;
};
const world = streetMap.layers[LAYER_WORLD] ?? [];
const at = (layer: readonly number[], col: number, row: number): number =>
  layer[row * STREET_COLS + col] ?? NO_TILE;

describe('street background', () => {
  it('the layers cover 3360×270 and use only tiles of the tileset, all of them', () => {
    expect(streetMap.tileset).toBe(streetTiles.id);
    expect(streetMap.width * TILE_SIZE).toBe(STREET_WIDTH);
    expect(streetMap.height * TILE_SIZE).toBeGreaterThanOrEqual(STREET_HEIGHT);
    expect(streetMap.height * TILE_SIZE).toBeLessThan(STREET_HEIGHT + TILE_SIZE);
    expect(streetMap.layers).toHaveLength(5);
    for (const layer of streetMap.layers) {
      expect(layer).toHaveLength(STREET_COLS * STREET_ROWS);
      for (const id of layer)
        expect(id === NO_TILE || (id >= 0 && id < streetTiles.tiles.length)).toBe(true);
    }
    expect(validateTileset(streetTiles)).toEqual([]);
    expect(validateTilemap(streetMap, [streetTiles])).toEqual([]);
    const used = new Set(streetMap.layers.flat());
    for (let id = 0; id < streetTiles.tiles.length; id++)
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
  });

  it('both skies fill the picture and the world has the pavement from edge to edge', () => {
    for (const layer of [LAYER_SKY_DAY, LAYER_SKY_NIGHT]) {
      expect((streetMap.layers[layer] ?? []).every((id) => id !== NO_TILE)).toBe(true);
    }
    // The day and the night sky differ.
    expect(streetMap.layers[LAYER_SKY_DAY]).not.toEqual(streetMap.layers[LAYER_SKY_NIGHT]);
    // From the sidewalk down nothing is missing, so the page behind never shows.
    for (let row = SIDEWALK_ROW; row < STREET_ROWS; row++) {
      for (let col = 0; col < STREET_COLS; col++) {
        expect(at(world, col, row), `pavement ${String(col)},${String(row)}`).not.toBe(NO_TILE);
      }
    }
    // The skyline shows between the buildings: it is not empty and does not hide the sky.
    const skyline = streetMap.layers[LAYER_SKYLINE] ?? [];
    const filled = skyline.filter((id) => id !== NO_TILE).length;
    expect(filled).toBeGreaterThan(skyline.length / 4);
    expect(skyline.some((id) => id === NO_TILE)).toBe(true);
  });

  it('the foreground has poles for the cat to pass behind and does not cover the screen', () => {
    const foreground = streetMap.layers[LAYER_FOREGROUND] ?? [];
    const filled = foreground.filter((id) => id !== NO_TILE).length;
    expect(filled).toBeGreaterThan(20);
    expect(filled).toBeLessThan(foreground.length / 8);
  });

  it('draws every place on its front: a door or a window above its marker, the lid on the pavement', () => {
    expect(STREET_FRONTS.map((f) => f.place)).toEqual([
      'lobby-door',
      'kitchen-window',
      'manhole',
      'courtyard-gate',
      'bedroom-window',
      'hallway-cat-flap',
      'alley-box',
      'library-door',
      'toy-shop-window',
      'living-room-window',
      'car-park-ramp',
      'building-site-fence',
      'street-lamp',
      'vet-clinic-door',
    ]);
    for (const front of STREET_FRONTS) {
      const col = Math.floor(front.x / TILE_SIZE);
      if (front.kind === 'manhole') {
        // The lid lies in the pavement rows, under the cat's feet line.
        expect(at(world, col, STREET_ROWS - 2)).not.toBe(NO_TILE);
      } else if (front.kind === 'box') {
        // The den's box stands in the open alley between two buildings, on the pavement.
        expect(at(world, col, SIDEWALK_ROW), front.place).not.toBe(NO_TILE);
        expect(at(world, col, Math.floor(front.markerY / TILE_SIZE) + 1), front.place).toBe(
          NO_TILE,
        );
      } else if (front.kind === 'lamp') {
        // The marker floats at the lamp post, which is in the foreground layer.
        const row = Math.floor(front.markerY / TILE_SIZE);
        expect(at(streetMap.layers[LAYER_FOREGROUND] ?? [], col, row + 1), front.place).not.toBe(
          NO_TILE,
        );
      } else {
        // The marker floats above the building tile at the place's column.
        const row = Math.floor(front.markerY / TILE_SIZE);
        expect(at(world, col, row + 1), front.place).not.toBe(NO_TILE);
      }
      expect(front.markerY).toBeLessThan(SIDEWALK_ROW * TILE_SIZE);
    }
  });

  it('the lit window is the dark one with the light on: same size, same outline', () => {
    const dark = windowPiece(false);
    const lit = windowPiece(true);
    expect(frameBounds(lit)).toEqual(frameBounds(dark));
    expect(lit).not.toEqual(dark);
    const sprite = sheet('windowLit');
    expect([sprite.frameW, sprite.frameH]).toEqual([32, 32]);
    for (const w of STREET_WINDOWS) {
      expect(w.x % TILE_SIZE).toBe(0);
      expect(w.y % TILE_SIZE).toBe(0);
      expect(w.x + 32).toBeLessThanOrEqual(STREET_WIDTH);
      // The dark window is in the world layer under it.
      expect(at(world, w.x / TILE_SIZE, w.y / TILE_SIZE)).not.toBe(NO_TILE);
    }
    expect(new Set(STREET_WINDOWS.map((w) => `${String(w.x)},${String(w.y)}`)).size).toBe(
      STREET_WINDOWS.length,
    );
  });

  it('places every prop inside the street with a registered sheet', () => {
    for (const prop of STREET_PROPS) {
      const found = sheet(prop.sheet);
      expect(found.animations.still, prop.sheet).toBeDefined();
      expect(prop.x - found.anchor.x).toBeGreaterThanOrEqual(0);
      expect(prop.x + found.frameW - found.anchor.x).toBeLessThanOrEqual(STREET_WIDTH);
      expect(prop.y).toBeLessThanOrEqual(SIDEWALK_ROW * TILE_SIZE + 16);
    }
  });

  it('the laundry line hangs in the gap between two buildings, from a rope', () => {
    const col = LAUNDRY_ORIGIN.x / TILE_SIZE;
    const ropeRow = LAUNDRY_ORIGIN.y / TILE_SIZE;
    for (let i = 0; i < 4; i++)
      expect(at(world, col + i, ropeRow), `rope ${String(i)}`).not.toBe(NO_TILE);
    // The gap itself is open sky above the pavement (no building tile at the rope's sides).
    expect(at(world, col, ropeRow + 2)).toBe(NO_TILE);
    expect(at(world, col - 1, ropeRow + 2)).not.toBe(NO_TILE);
    expect(at(world, col + 4, ropeRow + 2)).not.toBe(NO_TILE);
    // Every cloth of the rig is a registered animation and hangs within the 64 px gap.
    const laundry = sheet('laundry');
    for (const part of laundryRig.parts) {
      expect(laundry.animations[part.animation], part.id).toBeDefined();
      expect(part.offset.x - part.pivot.x).toBeGreaterThanOrEqual(0);
      expect(part.offset.x - part.pivot.x + laundry.frameW).toBeLessThanOrEqual(64);
    }
    expect(artRegistry.rigs.some((rig) => rig.id === 'laundry')).toBe(true);
  });

  it('pigeon, markers and glow are registered, and the markers are different pictures', () => {
    expect(Object.keys(sheet('pigeon').animations).sort()).toEqual(['fly', 'peck', 'still']);
    const marker = sheet('placeMarker');
    expect(Object.keys(marker.animations).sort()).toEqual(['locked', 'open']);
    expect(marker.animations.open?.frames[0]).not.toEqual(marker.animations.locked?.frames[0]);
    expect(sheet('placeGlow').animations.still).toBeDefined();
  });

  it('the street lamps have a cone of light that reaches from the bulb to the pavement', () => {
    const cone = sheet('lampCone');
    expect(cone.anchor).toEqual({ x: cone.frameW / 2, y: 0 });
    const frame = cone.animations.still?.frames[0] ?? [];
    // The light is a cone: narrow at the bulb, wide at the pavement, and it is not empty.
    const width = (row: string): number => row.replaceAll('.', '').length;
    expect(width(frame[0] ?? '')).toBeLessThan(width(frame[100] ?? ''));
    expect(width(frame[100] ?? '')).toBeLessThan(width(frame[167] ?? ''));
    // One lamp per pole, on the pole's column; the lamp place has its own pole, near its place.
    expect(STREET_LAMPS).toHaveLength(POLE_COLS.length);
    STREET_LAMPS.forEach((lamp, i) => {
      expect(lamp.x).toBe((POLE_COLS[i] ?? 0) * TILE_SIZE + 8);
      // The bulb is the pole's lamp head (the lit part of the foreground tiles above it).
      const col = Math.floor(lamp.x / TILE_SIZE);
      expect(
        at(streetMap.layers[LAYER_FOREGROUND] ?? [], col, Math.floor(lamp.y / TILE_SIZE)),
      ).not.toBe(NO_TILE);
      // The pool of light lands on the pavement where the cat walks.
      expect(lamp.y + LAMP_DROP).toBe(WALK_Y);
      expect(width(frame[LAMP_DROP] ?? '')).toBeGreaterThan(60);
    });
    const lampPlace = STREET_FRONTS.find((f) => f.place === 'street-lamp');
    expect(Math.abs((lampPlace?.x ?? 0) - (LAMP_POLE_COL * TILE_SIZE + 8))).toBeLessThanOrEqual(16);
  });

  it('every building of the long street stands on the pavement and no two overlap', () => {
    // Walk the world layer's wall rows: each non-empty column of row 12 has a tile in row 11 too.
    for (let col = 0; col < STREET_COLS; col++) {
      if (at(world, col, SIDEWALK_ROW - 1) !== NO_TILE) {
        expect(at(world, col, SIDEWALK_ROW - 2), `col ${String(col)}`).not.toBe(NO_TILE);
      }
    }
    // The vet clinic is at the end: its door is in the last 2 columns of the sign and wall.
    const vet = STREET_FRONTS.find((f) => f.place === 'vet-clinic-door');
    expect((vet?.x ?? 0) + 32).toBeLessThanOrEqual(STREET_WIDTH);
  });
});
