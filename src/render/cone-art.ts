// The look of a vision cone (FR-10, NFR-7): a translucent wedge with a hatched pattern and a solid
// edge, so it is not told by colour alone. Pure pixel work, tested in Node; the view turns the
// result into a texture. Only palette colours are used (SPEC §7.1); the translucency is the alpha
// channel of the texture, never a blend of palette colours.

import { hexToRgb, paletteEntry } from '../art/format';
import type { PackedImage } from './textures';

/** The shape the raster needs (the same numbers as `ConeShape` in core). */
export interface ConeLook {
  readonly range: number;
  readonly nearHalf: number;
  readonly farHalf: number;
}

/** `solid`: the cone that sees now. `ghost`: where a turning watcher will look (outline, dotted). */
export type ConeStyle = 'solid' | 'ghost';

/** Alpha of the three parts of the solid cone (0–255). */
export const CONE_ALPHA = { edge: 230, hatch: 120, fill: 40 } as const;
/** Distance between two hatch lines, measured along the diagonal. */
export const HATCH_PERIOD = 6;
/** The palette character of the cone: lamp-yellow, the light of a watching eye. */
export const CONE_COLOUR = 'v';

/** Half-height of the wedge `x` pixels from the eye (the same line as `halfHeightAt` in core). */
const halfAt = (look: ConeLook, x: number): number =>
  look.nearHalf + ((look.farHalf - look.nearHalf) * x) / look.range;

/** Height in pixels of the raster (the eye is the middle row). */
export const coneHeight = (look: ConeLook): number => 2 * Math.ceil(look.farHalf) + 1;

/** Key of the texture of a cone look and style. */
export const coneKey = (look: ConeLook, style: ConeStyle): string =>
  `cone/${style}/${String(look.range)}-${String(look.nearHalf)}-${String(look.farHalf)}`;

/**
 * The cone as RGBA, `range × height` pixels, the eye at the middle of the left edge and the cone
 * opening to the right (flip it for a watcher that looks left). Rows of the edge and the far end
 * are solid; the inside carries diagonal hatch lines over a light fill.
 */
export function coneRaster(look: ConeLook, style: ConeStyle = 'solid'): PackedImage {
  const width = look.range;
  const height = coneHeight(look);
  const mid = Math.ceil(look.farHalf);
  const entry = paletteEntry(CONE_COLOUR);
  if (entry === undefined) throw new Error('cone colour is not in the palette');
  const [r, g, b] = hexToRgb(entry.hex);
  const data = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));

  for (let x = 0; x < width; x++) {
    const half = halfAt(look, x + 0.5);
    for (let y = 0; y < height; y++) {
      const dy = Math.abs(y - mid);
      if (dy > half) continue;
      const onEdge = dy > half - 1 || x === width - 1;
      let alpha: number;
      if (style === 'ghost') {
        // Only the edge, and dotted: two pixels on, two off.
        if (!onEdge || (x + y) % 4 >= 2) continue;
        alpha = CONE_ALPHA.edge;
      } else if (onEdge) {
        alpha = CONE_ALPHA.edge;
      } else {
        alpha = (x + y) % HATCH_PERIOD < 2 ? CONE_ALPHA.hatch : CONE_ALPHA.fill;
      }
      const at = (y * width + x) * 4;
      data[at] = r;
      data[at + 1] = g;
      data[at + 2] = b;
      data[at + 3] = alpha;
    }
  }
  return { width, height, data };
}
