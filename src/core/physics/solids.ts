// Static solid rectangles and one-way platforms (SPEC §6.4). World pixels, y grows downwards.
import type { Rect } from '../math/rect';

/** What a solid is made of: drives footstep sounds and landing noise (FR-16). */
export const SURFACES = [
  'tile',
  'wood',
  'carpet',
  'metal',
  'paper',
  'cardboard',
  'fabric',
  'stone',
] as const;
export type Surface = (typeof SURFACES)[number];

export interface Solid extends Rect {
  /** One-way platforms block only from above and can be dropped through. */
  readonly oneWay: boolean;
  readonly surface: Surface;
}

export interface SolidInput {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly surface: Surface;
  readonly oneWay?: boolean;
}

/** The solids of a world, in a deterministic order (see `createSolids`). */
export type Solids = readonly Solid[];

function compareSolids(a: Solid, b: Solid): number {
  return (
    a.y - b.y ||
    a.x - b.x ||
    a.w - b.w ||
    a.h - b.h ||
    Number(a.oneWay) - Number(b.oneWay) ||
    SURFACES.indexOf(a.surface) - SURFACES.indexOf(b.surface)
  );
}

/**
 * Validates and freezes a list of solids, sorted by top, left, size, kind and surface, so that
 * the result never depends on the order in which a level lists them.
 */
export function createSolids(inputs: readonly SolidInput[]): Solids {
  const solids = inputs.map((s): Solid => {
    const values = [s.x, s.y, s.w, s.h];
    if (!values.every(Number.isFinite) || s.w <= 0 || s.h <= 0) {
      throw new Error(`invalid solid ${JSON.stringify(s)}`);
    }
    if (!SURFACES.includes(s.surface)) throw new Error(`unknown surface "${s.surface}"`);
    return Object.freeze({
      x: s.x,
      y: s.y,
      w: s.w,
      h: s.h,
      oneWay: s.oneWay ?? false,
      surface: s.surface,
    });
  });
  solids.sort(compareSolids);
  return Object.freeze(solids);
}
