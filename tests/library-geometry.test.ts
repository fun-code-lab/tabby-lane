// The library rules (`src/core/minigames/library/world.ts`) put the furniture where the library art
// (`src/art/tiles/library.ts`) draws it, and the sprites have the sizes the rules need. Core may
// not import art, so the check lives here. The last test is the acceptance criterion of PLAN P4.S3:
// the surfaces tell their noise level by look (paper, wood, carpet).
import { describe, expect, it } from 'vitest';
import { artRegistry, NO_TILE, TILE_SIZE, validateTilemap, validateTileset } from '../src/art';
import {
  LAYER_BACK,
  LAYER_MIDDLE,
  LIBRARIAN_CHAIR,
  LIBRARY_FLOOR_Y,
  LIBRARY_HEIGHT,
  LIBRARY_PLATFORMS,
  LIBRARY_WIDTH,
  LIBRARY_WINDOW,
  libraryMap,
  libraryTiles,
} from '../src/art/tiles/library';
import { PILE } from '../src/art/sprites/library';
import type { LedgeId } from '../src/core/minigames/library';
import {
  CHECKPOINTS,
  FLOOR_Y,
  LEDGES,
  LIBRARIAN_X,
  LIBRARY_H,
  LIBRARY_W,
  PAPER_SLOTS,
  PILES,
  RADIATOR_ZONE,
} from '../src/core/minigames/library';

/** The pixel of the middle layer at (x, y): a character of the palette, or `.` where it is empty. */
function middlePixel(x: number, y: number): string {
  const id =
    libraryMap.layers[LAYER_MIDDLE]?.[
      Math.floor(y / TILE_SIZE) * libraryMap.width + Math.floor(x / TILE_SIZE)
    ];
  if (id === undefined || id === NO_TILE) return '.';
  return libraryTiles.tiles[id]?.[y % TILE_SIZE]?.charAt(x % TILE_SIZE) ?? '.';
}

describe('library geometry', () => {
  it('draws every piece of furniture of the rules where the cat stands on it', () => {
    expect([LIBRARY_WIDTH, LIBRARY_HEIGHT]).toEqual([LIBRARY_W, LIBRARY_H]);
    expect(LIBRARY_FLOOR_Y).toBe(FLOOR_Y);
    const ledges = Object.values(LEDGES).filter((ledge) => ledge.id !== 'floor');
    const drawn = LIBRARY_PLATFORMS.map(({ id, x, w, y, kind }) => `${id} ${kind} ${x} ${w} ${y}`);
    expect(drawn.sort()).toEqual(
      ledges.map(({ id, kind, x, w, y }) => `${id} ${kind} ${x} ${w} ${y}`).sort(),
    );
    // Planks (chairs, tables, shelves, stools) are one-way; everything else is a block.
    for (const platform of LIBRARY_PLATFORMS) {
      const planked = ['chair', 'table', 'shelf', 'stool'].includes(platform.kind);
      expect(planked, platform.id).toBe(LEDGES[platform.id as LedgeId].oneWay);
    }
  });

  it('is a valid map that covers the whole room, with no tile unused', () => {
    expect(validateTileset(libraryTiles)).toEqual([]);
    expect(validateTilemap(libraryMap, [libraryTiles])).toEqual([]);
    expect(libraryMap.layers).toHaveLength(2);
    expect((libraryMap.layers[LAYER_BACK] ?? []).every((id) => id >= 0)).toBe(true);
    expect((libraryMap.layers[LAYER_MIDDLE] ?? []).some((id) => id >= 0)).toBe(true);
    const used = new Set(libraryMap.layers.flat());
    for (let id = 0; id < libraryTiles.tiles.length; id++) {
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
    }
  });

  it('has the sprites the rules need: piles as big as their ledges, a stack for each slot', () => {
    for (const id of PILES) {
      const ledge = LEDGES[id];
      expect([ledge.w, ledge.bottom - ledge.y], id).toEqual([PILE.solidW, PILE.solidH]);
    }
    const sheets = new Map(artRegistry.sheets.map((sheet) => [sheet.id, sheet]));
    const widths = new Set(PAPER_SLOTS.map((slot) => slot.w));
    // Every slot is 24 or 16 px wide, and each width has a stack drawn that wide (plus its outline).
    expect([...widths].sort()).toEqual([16, 24]);
    expect(sheets.get('paperStack')?.frameW).toBe(24 + 2);
    expect(sheets.get('paperStackSmall')?.frameW).toBe(16 + 2);
    expect(sheets.get('bookPile')?.frameW).toBeGreaterThanOrEqual(PILE.solidW);
  });

  it('seats the librarian behind the desk, and the radiator under the warm window', () => {
    const desk = LEDGES.desk;
    expect(LIBRARIAN_X).toBeGreaterThan(desk.x);
    expect(LIBRARIAN_X).toBeLessThan(desk.x + desk.w);
    // Her chair stands behind the desk top and rises above it, so she is seen from the chest up.
    const chair = LIBRARIAN_CHAIR;
    expect(chair.x).toBeLessThanOrEqual(LIBRARIAN_X);
    expect(chair.x + chair.w).toBeGreaterThanOrEqual(LIBRARIAN_X);
    expect(chair.y).toBeLessThan(desk.y);
    expect(chair.y + chair.h).toBeGreaterThan(desk.y);
    // The warm window is over the radiator and the goal is at the radiator.
    const radiator = LEDGES.radiator;
    expect(LIBRARY_WINDOW.x).toBeLessThanOrEqual(radiator.x);
    expect(LIBRARY_WINDOW.x + LIBRARY_WINDOW.w).toBeGreaterThanOrEqual(radiator.x + radiator.w);
    expect(LIBRARY_WINDOW.y + LIBRARY_WINDOW.h).toBeLessThan(radiator.y);
    expect(RADIATOR_ZONE.x).toBe(radiator.x);
    // A bookmark stands on every checkpoint's ledge, left of the cat's spot.
    for (const cp of CHECKPOINTS) {
      const ledge = LEDGES[cp.ledge];
      expect(cp.x - 10, cp.ledge).toBeGreaterThanOrEqual(ledge.x - 10);
      expect(cp.x, cp.ledge).toBeLessThan(ledge.x + ledge.w);
    }
  });

  it('tells the surfaces by look: wood is bright tan, carpet a teal weave, metal pale steel', () => {
    const top = (id: LedgeId): string => {
      const { x, w, y } = LEDGES[id];
      // Samples along the top edge: its colour is the colour of the surface.
      const row: string[] = [];
      for (let dx = 2; dx < w - 2; dx++) row.push(middlePixel(x + dx, y));
      return [...new Set(row)].sort().join('');
    };
    const WOOD_LIP = new Set(['c']);
    const CARPET = new Set(['g', 'r']);
    const METAL = new Set(['8', '9', 'u']);
    for (const id of [
      'tableA',
      'tableB',
      'chairB',
      'bookcase1',
      'bookcase4',
      'desk',
      'highShelf',
    ] as const) {
      for (const colour of top(id)) expect(WOOD_LIP.has(colour), `${id}: ${colour}`).toBe(true);
    }
    for (const id of ['floor', 'armchair'] as const) {
      for (const colour of top(id)) expect(CARPET.has(colour), `${id}: ${colour}`).toBe(true);
    }
    for (const colour of top('radiator'))
      expect(METAL.has(colour), `radiator: ${colour}`).toBe(true);
    // Three families that share no colour at all, so none can be mistaken for another.
    const families = [WOOD_LIP, CARPET, METAL];
    for (const [i, a] of families.entries()) {
      for (const b of families.slice(i + 1)) expect([...a].filter((c) => b.has(c))).toEqual([]);
    }
  });
});
