// Hiding spots (SPEC §6.5, FR-10). The cat is hidden when its hitbox is inside a spot's cover box
// and it is crouched and still. A box can also be worn: crouched inside it, the cat sneaks and the
// box moves with it, seen only at close range while it moves. Movable spots (a laundry basket, a
// box on a trolley) can be carried by a watcher; whatever is inside moves with them and stays
// hidden.
import type { Body } from '../physics/body';
import type { Rect } from '../math/rect';
import { containsRect } from '../math/rect';
import type { Facing } from './cone';

/** `cover`: a static place to hide (plant, pram, basket). `box`: can also be worn (FR-10). */
export type SpotKind = 'cover' | 'box';

export interface SpotDef {
  readonly id: string;
  readonly kind: SpotKind;
  /** The cover box, in world px. The cat's whole hitbox must fit inside it to hide. */
  readonly cover: Rect;
  /** Whether a watcher can carry it (default `false`). */
  readonly movable?: boolean;
}

export interface HidingSpot {
  readonly id: string;
  readonly kind: SpotKind;
  readonly movable: boolean;
  /** Current cover box (moves when the spot is worn or carried). */
  readonly cover: { x: number; y: number; readonly w: number; readonly h: number };
  /** Being carried by a watcher right now. */
  carried: boolean;
  /** While the cat wears this box: the box's top-left corner relative to the cat's hitbox. */
  wornOffset: { readonly x: number; readonly y: number } | null;
}

/** What the stealth rules need to know about the cat in one step. */
export interface Hider {
  readonly rect: Rect;
  readonly facing: Facing;
  readonly crouched: boolean;
  /** The cat moved by itself this step (being carried does not count). */
  readonly moving: boolean;
}

/** `hidden`: never seen. `closeOnly`: seen only at close range. `exposed`: seen like any cat. */
export type Concealment = 'hidden' | 'closeOnly' | 'exposed';

export interface CoverState {
  readonly level: Concealment;
  /** The spot that gives `level`, or `null` when exposed. */
  readonly spot: HidingSpot | null;
}

const EXPOSED: CoverState = { level: 'exposed', spot: null };
const RANK: Readonly<Record<Concealment, number>> = { exposed: 0, closeOnly: 1, hidden: 2 };

export function createSpot(def: SpotDef): HidingSpot {
  const { x, y, w, h } = def.cover;
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) {
    throw new Error(`invalid hiding spot ${def.id}: ${x},${y} ${w}x${h}`);
  }
  return {
    id: def.id,
    kind: def.kind,
    movable: def.movable ?? false,
    cover: { x, y, w, h },
    carried: false,
    wornOffset: null,
  };
}

/** A `Hider` from a physics body: moving when it has any velocity after its last move. */
export function hiderFromBody(body: Body, crouched: boolean, facing: Facing): Hider {
  return {
    rect: { x: body.x, y: body.y, w: body.w, h: body.h },
    facing,
    crouched,
    moving: body.vx !== 0 || body.vy !== 0,
  };
}

/** True when the whole of `rect` is inside the spot's cover box (edges may touch). */
export const isInside = (spot: HidingSpot, rect: Rect): boolean => containsRect(spot.cover, rect);

export const isWorn = (spot: HidingSpot): boolean => spot.wornOffset !== null;

/** How well one spot hides the cat. */
function concealmentIn(spot: HidingSpot, hider: Hider): Concealment {
  if (!hider.crouched || !isInside(spot, hider.rect)) return 'exposed';
  if (spot.carried || !hider.moving) return 'hidden';
  return spot.kind === 'box' && isWorn(spot) ? 'closeOnly' : 'exposed';
}

/** The best cover any spot gives the cat this step (the first spot in list order on a tie). */
export function concealment(hider: Hider, spots: readonly HidingSpot[]): CoverState {
  let best = EXPOSED;
  for (const spot of spots) {
    const level = concealmentIn(spot, hider);
    if (RANK[level] > RANK[best.level]) best = { level, spot };
  }
  return best;
}

/**
 * Puts on, keeps or takes off a box. A crouched cat inside a box that is not carried wears it; a
 * worn box keeps its offset from the cat's hitbox, so it follows the cat as it sneaks. Standing up
 * (or the box being picked up) takes it off, and the box stays where it is. Call it after moving
 * the cat and before `concealment`. Returns whether the box is worn.
 */
export function updateWornBox(spot: HidingSpot, hider: Hider): boolean {
  if (spot.kind !== 'box' || spot.carried || !hider.crouched) {
    spot.wornOffset = null;
    return false;
  }
  const { rect } = hider;
  if (spot.wornOffset === null) {
    if (!isInside(spot, rect)) return false;
    spot.wornOffset = { x: spot.cover.x - rect.x, y: spot.cover.y - rect.y };
  }
  spot.cover.x = rect.x + spot.wornOffset.x;
  spot.cover.y = rect.y + spot.wornOffset.y;
  return true;
}

function requireMovable(spot: HidingSpot): void {
  if (!spot.movable) throw new Error(`hiding spot ${spot.id} cannot be carried`);
}

/** A watcher picks the spot up. A worn box is taken off the cat (it stays over it, carried). */
export function pickUpSpot(spot: HidingSpot): void {
  requireMovable(spot);
  spot.carried = true;
  spot.wornOffset = null;
}

export function putDownSpot(spot: HidingSpot): void {
  spot.carried = false;
}

/**
 * Moves a movable spot's cover box to `x`, `y` (top-left). If `passenger`'s hitbox was inside the
 * cover, it moves by the same amount (its highest point in the air too, so being carried is not a
 * fall) and `true` is returned. The minigame stops stepping a carried cat and refreshes its
 * contacts when it is put down.
 */
export function moveSpot(
  spot: HidingSpot,
  x: number,
  y: number,
  passenger: Body | null = null,
): boolean {
  requireMovable(spot);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error(`invalid position for hiding spot ${spot.id}: ${x},${y}`);
  }
  const dx = x - spot.cover.x;
  const dy = y - spot.cover.y;
  const carries = passenger !== null && isInside(spot, passenger);
  spot.cover.x = x;
  spot.cover.y = y;
  if (carries) {
    passenger.x += dx;
    passenger.y += dy;
    passenger.airTop += dy;
  }
  return carries;
}
