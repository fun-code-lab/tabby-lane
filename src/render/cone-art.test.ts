import { describe, expect, it } from 'vitest';
import { BOX_TRIP_BALANCE } from '../core/balance/box-trip';
import { DIFFICULTIES } from '../core/balance/difficulty';
import { halfHeightAt, createCone } from '../core/stealth/cone';
import { CONE_ALPHA, coneHeight, coneKey, coneRaster } from './cone-art';

const alphaAt = (image: ReturnType<typeof coneRaster>, x: number, y: number): number =>
  image.data[(y * image.width + x) * 4 + 3] ?? 0;

describe('cone art', () => {
  it('draws a hatched wedge with a solid edge, not a flat colour (NFR-7)', () => {
    for (const d of DIFFICULTIES) {
      const look = BOX_TRIP_BALANCE[d].cone;
      const image = coneRaster(look);
      expect([image.width, image.height]).toEqual([look.range, coneHeight(look)]);
      const mid = Math.ceil(look.farHalf);

      // Inside the wedge: at least two different alphas (hatch lines over a light fill).
      const inside = new Set<number>();
      let solid = 0;
      for (let x = 2; x < look.range - 2; x++) {
        const half = Math.floor(look.nearHalf + ((look.farHalf - look.nearHalf) * x) / look.range);
        for (let dy = 0; dy < half - 1; dy++) inside.add(alphaAt(image, x, mid + dy));
        if (alphaAt(image, x, mid + half) === CONE_ALPHA.edge) solid++;
      }
      expect(inside).toEqual(new Set([CONE_ALPHA.hatch, CONE_ALPHA.fill]));
      expect(solid).toBeGreaterThan(look.range / 2);

      // Nothing outside the wedge, and the far end is a solid cap.
      expect(alphaAt(image, 0, 0)).toBe(0);
      expect(alphaAt(image, look.range - 1, mid)).toBe(CONE_ALPHA.edge);

      // The drawn wedge is the one the simulation uses.
      const cone = createCone({ x: 0, y: 0 }, 1, look);
      const edgeAt = Math.floor(look.range / 2);
      const half = halfHeightAt(cone, edgeAt + 0.5);
      expect(alphaAt(image, edgeAt, mid + Math.floor(half))).toBeGreaterThan(0);
      expect(alphaAt(image, edgeAt, mid + Math.ceil(half) + 2)).toBe(0);
    }
  });

  it('draws the ghost cone as a dotted outline, and keys differ by shape and style', () => {
    const look = BOX_TRIP_BALANCE.normal.cone;
    const ghost = coneRaster(look, 'ghost');
    let on = 0;
    let off = 0;
    for (let x = 0; x < look.range - 1; x++) {
      const half = Math.floor(look.nearHalf + ((look.farHalf - look.nearHalf) * x) / look.range);
      const a = alphaAt(ghost, x, Math.ceil(look.farHalf) + half);
      if (a > 0) on++;
      else off++;
      // The inside of a ghost is empty.
      expect(alphaAt(ghost, x, Math.ceil(look.farHalf))).toBe(0);
    }
    expect(on).toBeGreaterThan(10);
    expect(off).toBeGreaterThan(10);
    expect(coneKey(look, 'solid')).not.toBe(coneKey(look, 'ghost'));
    expect(coneKey(look, 'solid')).not.toBe(coneKey(BOX_TRIP_BALANCE.relaxed.cone, 'solid'));
  });
});
