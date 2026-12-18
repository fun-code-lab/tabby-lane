// A moving rectangle: position of its hitbox, velocity in px/step and the contacts of the last move.
import type { Rect } from '../math/rect';
import type { Surface } from './solids';

export interface Body {
  /** Hitbox top-left corner and size, in world pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Velocity in px/step. `moveBody` zeroes the component that hits a solid. */
  vx: number;
  vy: number;
  /** Standing on a solid or a one-way platform after the last move. */
  grounded: boolean;
  /** Surface under the body while grounded, else `null`. */
  ground: Surface | null;
  /** Touching a solid above, on the left or on the right after the last move. */
  ceiling: boolean;
  wallLeft: boolean;
  wallRight: boolean;
  /** Highest bottom edge (smallest y) reached since the body last stood on something. */
  airTop: number;
  /** While dropping through: one-way platforms whose top is at or above this y are ignored. */
  dropY: number | null;
}

export function createBody(x: number, y: number, w: number, h: number): Body {
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) {
    throw new Error(`invalid body ${x},${y} ${w}x${h}`);
  }
  return {
    x,
    y,
    w,
    h,
    vx: 0,
    vy: 0,
    grounded: false,
    ground: null,
    ceiling: false,
    wallLeft: false,
    wallRight: false,
    airTop: y + h,
    dropY: null,
  };
}

export const bodyRect = (b: Body): Rect => ({ x: b.x, y: b.y, w: b.w, h: b.h });
export const bodyBottom = (b: Body): number => b.y + b.h;
export const bodyCenterX = (b: Body): number => b.x + b.w / 2;
