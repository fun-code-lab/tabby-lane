// The lobby rules of The Travelling Box (`src/core/minigames/box-trip/world.ts`) stand where the
// lobby art of P1.S6 draws things (`src/art/tiles/lobby.ts`). Core may not import art, so the
// check lives here.
import { describe, expect, it } from 'vitest';
import {
  COLUMN_COLS,
  LOBBY_CHECKPOINTS,
  LOBBY_HEIGHT,
  LOBBY_PROPS,
  LOBBY_WIDTH,
  WALK_Y,
} from '../src/art/tiles/lobby';
import {
  BASKET_SPOT,
  BOX_SPOT,
  CANS,
  CHECKPOINTS,
  DESK,
  FIXED_SPOTS,
  FLOOR_Y,
  LIFT_X,
  LOBBY_H,
  LOBBY_W,
} from '../src/core/minigames/box-trip';
import type { Rect } from '../src/core/math/rect';

const prop = (sheet: string): number => {
  const found = LOBBY_PROPS.find((p) => p.sheet === sheet);
  if (found === undefined) throw new Error(sheet);
  return found.x;
};
const centre = (r: Rect): number => r.x + r.w / 2;

describe('box-trip geometry', () => {
  it('matches the lobby art: size, floor, checkpoints, desk, lift, hiding spots and cans', () => {
    expect([LOBBY_W, LOBBY_H]).toEqual([LOBBY_WIDTH, LOBBY_HEIGHT]);
    expect(FLOOR_Y).toBe(WALK_Y);
    expect(CHECKPOINTS.slice(1)).toEqual([...LOBBY_CHECKPOINTS]);
    expect(centre(DESK)).toBe(prop('desk'));
    expect(LIFT_X).toBe(prop('lift'));
    expect(centre(BOX_SPOT.cover)).toBe(prop('cardboardBox'));
    expect(centre(BASKET_SPOT.cover)).toBe(prop('laundryBasket'));
    expect(centre(FIXED_SPOTS.plant.cover)).toBe(prop('plant'));
    expect(centre(FIXED_SPOTS.pram.cover)).toBe(prop('pram'));
    // The tall plant is the foreground plant at tile column 35 (48 px wide).
    expect(centre(FIXED_SPOTS.tallPlant.cover)).toBe(35 * 16 + 24);
    expect(COLUMN_COLS.every((col) => col * 16 < LOBBY_W)).toBe(true);
    // The cans the art draws on the floor are the floor cans of the rules.
    const artCans = LOBBY_PROPS.filter((p) => p.sheet === 'can').map((p) => p.x);
    expect(artCans).toEqual(CANS.filter((c) => c.y === FLOOR_Y).map((c) => c.x));
    // Every cover box stands on the floor.
    for (const spot of [BOX_SPOT, BASKET_SPOT, ...Object.values(FIXED_SPOTS)]) {
      expect(spot.cover.y + spot.cover.h, spot.id).toBe(FLOOR_Y);
    }
  });
});
