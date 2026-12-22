// The supermarket car park ramp of Trolley Dash (FR-20): geometry only. Side view; the trolley rolls
// left to right down the ramp, which the simulation keeps flat (SPEC §6.4: no slopes; the view may
// draw it tilted), to the gate at the bottom. World pixels, y grows downwards.
//
//   barrier        lights                      gate
//     ┃              ▣▣▣▣ ←car backs out         ║
//   ▂▂┃▂▂ ▲ ▂▂▂ ▬ ▂▂▂▂▂▂▂▂▂▂▂▂ ≈≈≈ ▂▂▂▂▂▂▂▂▂▂▂▂▂▂▂║
//          cone   kerb             puddle
//
// The cars stand in bays beside the lane and back out across it: only while at least half way out
// do they block it (`CAR_REVERSE_STEPS`). Obstacles are not solids: the trolley never stops at
// one, it touches it (a wobble) or clears it. The only solid is the ramp's surface.
import type { Rect } from '../../math/rect';
import type { Solids } from '../../physics/solids';
import { createSolids } from '../../physics/solids';

/** The ramp's surface: the trolley's wheels line. */
export const GROUND_Y = 244;
/** The trolley's box (basket and wheels); the cat sits in it (`RIDE.seat`). */
export const TROLLEY = { w: 24, h: 18 } as const;
/** Where the trolley starts: the middle of its bottom edge. */
export const START_X = 48;
/** Empty ramp before the first segment and after the last one (before the gate). */
export const RUN_IN = 240;
export const RUN_OUT = 200;

/** Obstacles the trolley must hop over (cones, kerbs) or duck under (barriers). */
export type ObstacleKind = 'cone' | 'kerb' | 'barrier';

/** Sizes: hop obstacles stand on the ramp; a barrier's arm hangs `BARRIER_CLEARANCE` above it. */
export const CONE = { w: 8, h: 12 } as const;
export const KERB = { w: 12, h: 6 } as const;
export const BARRIER = { w: 6 } as const;
/**
 * A ducked cat passes under a barrier (its head 22 px above the ramp), a sitting one does not
 * (28 px), and a hopping trolley never does.
 */
export const BARRIER_CLEARANCE = 25;
/** A barrier's arm reaches this high: far above any hop. */
export const BARRIER_TOP = GROUND_Y - 200;
/** A car in the lane: too tall to hop over (a full hop lifts the trolley ≈ 34 px). */
export const CAR = { w: 72, h: 40 } as const;
/** A can is touched by this square round its centre. */
export const CAN_SIZE = 8;

/** The box an obstacle of `kind` occupies when its left edge is at `x`. */
export function obstacleRect(kind: ObstacleKind, x: number): Rect {
  switch (kind) {
    case 'cone':
      return { x, y: GROUND_Y - CONE.h, w: CONE.w, h: CONE.h };
    case 'kerb':
      return { x, y: GROUND_Y - KERB.h, w: KERB.w, h: KERB.h };
    case 'barrier':
      return {
        x,
        y: BARRIER_TOP,
        w: BARRIER.w,
        h: GROUND_Y - BARRIER_CLEARANCE - BARRIER_TOP,
      };
  }
}

/** The box a car blocks while it is out in the lane. */
export const carRect = (x: number): Rect => ({ x, y: GROUND_Y - CAR.h, w: CAR.w, h: CAR.h });

export const canRect = (can: { readonly x: number; readonly y: number }): Rect => ({
  x: can.x - CAN_SIZE / 2,
  y: can.y - CAN_SIZE / 2,
  w: CAN_SIZE,
  h: CAN_SIZE,
});

/** The ramp, from before the start to past the gate. */
export function rampSolids(gateX: number): Solids {
  return createSolids([{ x: -64, y: GROUND_Y, w: gateX + 640, h: 16, surface: 'stone' }]);
}
