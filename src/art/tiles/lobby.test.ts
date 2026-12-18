import { describe, expect, it } from 'vitest';
import { artRegistry } from '../index';
import { NO_TILE, TILE_SIZE, validateSheet, validateTilemap, validateTileset } from '../format';
import { lobbyProps } from '../sprites/props';
import {
  FLOOR_ROW,
  LAYER_BACK,
  LAYER_FOREGROUND,
  LAYER_MIDDLE,
  LOBBY_CHECKPOINTS,
  LOBBY_COLS,
  LOBBY_HEIGHT,
  LOBBY_PROPS,
  LOBBY_ROWS,
  LOBBY_WIDTH,
  lobbyMap,
  lobbyTiles,
} from './lobby';

describe('lobby background', () => {
  it('the layers cover 960×270 and use only tiles of the tileset', () => {
    expect(lobbyMap.tileset).toBe(lobbyTiles.id);
    expect(lobbyMap.width * TILE_SIZE).toBeGreaterThanOrEqual(LOBBY_WIDTH);
    expect(lobbyMap.width * TILE_SIZE).toBe(LOBBY_WIDTH);
    expect(lobbyMap.height * TILE_SIZE).toBeGreaterThanOrEqual(LOBBY_HEIGHT);
    expect(lobbyMap.height * TILE_SIZE).toBeLessThan(LOBBY_HEIGHT + TILE_SIZE);
    expect(lobbyMap.layers).toHaveLength(3);
    for (const layer of lobbyMap.layers) {
      expect(layer).toHaveLength(LOBBY_COLS * LOBBY_ROWS);
      for (const id of layer) {
        expect(Number.isInteger(id)).toBe(true);
        expect(id === NO_TILE || (id >= 0 && id < lobbyTiles.tiles.length)).toBe(true);
      }
    }
    // The tileset and the map are valid for the validator.
    expect(validateTileset(lobbyTiles)).toEqual([]);
    expect(validateTilemap(lobbyMap, [lobbyTiles])).toEqual([]);
    // No tile of the tileset is unused.
    const used = new Set(lobbyMap.layers.flat());
    for (let id = 0; id < lobbyTiles.tiles.length; id++)
      expect(used.has(id), `tile ${String(id)}`).toBe(true);
  });

  it('back and middle layers leave no hole, so nothing shows the page behind', () => {
    const back = lobbyMap.layers[LAYER_BACK] ?? [];
    const middle = lobbyMap.layers[LAYER_MIDDLE] ?? [];
    for (let i = 0; i < LOBBY_COLS * LOBBY_ROWS; i++) {
      const row = Math.floor(i / LOBBY_COLS);
      // The back layer scrolls slower, so the floor must be in the middle layer alone.
      if (row >= FLOOR_ROW) expect(middle[i], `floor tile ${String(i)}`).not.toBe(NO_TILE);
      else
        expect(back[i] !== NO_TILE || middle[i] !== NO_TILE, `wall tile ${String(i)}`).toBe(true);
    }
  });

  it('the foreground has items for the cat to pass behind and does not cover the whole screen', () => {
    const foreground = lobbyMap.layers[LAYER_FOREGROUND] ?? [];
    const filled = foreground.filter((id) => id !== NO_TILE).length;
    expect(filled).toBeGreaterThan(20);
    expect(filled).toBeLessThan(foreground.length / 4);
  });

  it('places every prop inside the lobby with a registered sheet and animation', () => {
    for (const placed of LOBBY_PROPS) {
      const sheet = lobbyProps.find((s) => s.id === placed.sheet);
      expect(sheet, placed.sheet).toBeDefined();
      expect(
        sheet?.animations[placed.animation],
        `${placed.sheet}/${placed.animation}`,
      ).toBeDefined();
      expect(placed.x - (sheet?.anchor.x ?? 0)).toBeGreaterThanOrEqual(0);
      expect(placed.x + (sheet?.frameW ?? 0) - (sheet?.anchor.x ?? 0)).toBeLessThanOrEqual(
        LOBBY_WIDTH,
      );
      expect(placed.y).toBeLessThanOrEqual(LOBBY_HEIGHT);
    }
    // The four fixed hiding spots of FR-10 are marked and the lift is on the right.
    expect(
      LOBBY_PROPS.filter((p) => p.hiding === true)
        .map((p) => p.sheet)
        .sort(),
    ).toEqual(['cardboardBox', 'laundryBasket', 'plant', 'pram']);
    const lift = LOBBY_PROPS.find((p) => p.sheet === 'lift');
    expect(lift?.x).toBeGreaterThan((LOBBY_WIDTH * 3) / 4);
    expect(LOBBY_CHECKPOINTS).toEqual([LOBBY_WIDTH / 3, (LOBBY_WIDTH * 2) / 3]);
  });
});

describe('lobby props', () => {
  it('has every prop of the plan, with sizes that are multiples of 8 and a lift that opens', () => {
    expect(lobbyProps.map((s) => s.id)).toEqual([
      'desk',
      'lift',
      'plant',
      'laundryBasket',
      'pram',
      'cardboardBox',
      'trolley',
      'can',
      'mailboxes',
      'lamp',
    ]);
    for (const sheet of lobbyProps) {
      expect(validateSheet(sheet), sheet.id).toEqual([]);
      expect(sheet.frameW % 8, sheet.id).toBe(0);
      expect(sheet.frameH % 8, sheet.id).toBe(0);
      expect(sheet.anchor).toEqual({ x: sheet.frameW / 2, y: sheet.frameH - 1 });
      expect(artRegistry.sheets).toContain(sheet);
    }
    const lift = lobbyProps.find((s) => s.id === 'lift');
    expect(Object.keys(lift?.animations ?? {})).toEqual(['closed', 'open', 'opening']);
    expect(lift?.animations.closed?.frames[0]).not.toEqual(lift?.animations.open?.frames[0]);
  });

  it('hiding spots have a dark opening the cat fits in', () => {
    // The opening is the biggest run of dark interior (`2` ink-brown or `k`) of a hiding prop's
    // frame: at least 20 px wide and 10 px high, as wide as the creeping cat.
    for (const id of ['cardboardBox', 'plant', 'laundryBasket', 'pram']) {
      const frame = lobbyProps.find((s) => s.id === id)?.animations.still?.frames[0] ?? [];
      let bestWidth = 0;
      let bestHeight = 0;
      frame.forEach((row) => {
        const run = row.match(/[2k]+/g)?.reduce((a, b) => (b.length > a ? b.length : a), 0) ?? 0;
        bestWidth = Math.max(bestWidth, run);
      });
      for (let x = 0; x < (frame[0]?.length ?? 0); x++) {
        let run = 0;
        for (const row of frame) {
          run = /[2k]/.test(row.charAt(x)) ? run + 1 : 0;
          bestHeight = Math.max(bestHeight, run);
        }
      }
      expect(bestWidth, `${id} opening width`).toBeGreaterThanOrEqual(20);
      expect(bestHeight, `${id} opening height`).toBeGreaterThanOrEqual(10);
    }
  });

  it('the cardboard box uses the cardboard colours of the cat hiding in a box', () => {
    const rows = lobbyProps.find((s) => s.id === 'cardboardBox')?.animations.still?.frames[0] ?? [];
    const text = rows.join('');
    for (const colour of ['b', 'c', 'd', 'k']) expect(text).toContain(colour);
  });
});
