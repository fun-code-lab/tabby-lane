// The ball of Cushion Tower (FR-18: "a ball rolls and cannot be stacked"). The cat does not stand
// on it and nothing else does either: the cat walks through it and kicks it, a body pushed or
// dropped onto it pops it out on top, and a ball that comes to rest on a body rolls off. It rolls
// on the floor and the furniture, slows down, bounces off walls and bodies and falls off ledges.
// Nothing it does moves a body or the cat, so it never decides whether a room can be solved.
import type { BallTuning } from '../../balance/cushion-stack';
import type { Body } from '../../physics/body';
import { createBody } from '../../physics/body';
import { isFree, moveBody } from '../../physics/collide';
import type { Pushable } from '../../physics/push';
import { restsOn, withPushables } from '../../physics/push';
import type { Solids } from '../../physics/solids';
import { BALL_SIZE } from './layouts';

export interface Ball {
  readonly body: Body;
  /** The cat overlapped the ball after the last step (a kick needs a new touch). */
  touched: boolean;
}

export type BallEvent =
  | {
      readonly type: 'ballKicked';
      readonly x: number;
      readonly y: number;
      /** Speed it was given, signed by direction. */
      readonly speed: number;
    }
  | { readonly type: 'ballBounced'; readonly x: number; readonly y: number };

/** A ball resting with the centre of its bottom edge at `x`, `y`. */
export function createBall(x: number, y: number, solids: Solids): Ball {
  const body = createBody(x - BALL_SIZE / 2, y - BALL_SIZE, BALL_SIZE, BALL_SIZE);
  moveBody(body, solids);
  return { body, touched: false };
}

const centre = (b: Body): number => b.x + b.w / 2;
const overlaps = (a: Body, b: Body): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const at = (ball: Ball): { x: number; y: number } => ({
  x: centre(ball.body),
  y: ball.body.y + ball.body.h,
});

/**
 * Pops the ball out of a body it overlaps (a body pushed or dropped onto it): on top of the body if
 * there is room, else beside it. Returns the body, or `undefined` when it overlaps none.
 */
function popOut(ball: Ball, bodies: readonly Pushable[], solids: Solids): Pushable | undefined {
  const b = ball.body;
  const hit = bodies.find((p) => overlaps(b, p.body));
  if (hit === undefined) return undefined;
  const all = withPushables(solids, bodies);
  const h = hit.body;
  const spots = [
    { x: b.x, y: h.y - b.h },
    { x: h.x - b.w, y: b.y },
    { x: h.x + h.w, y: b.y },
  ];
  const free = spots.find((p) => isFree(all, { x: p.x, y: p.y, w: b.w, h: b.h }));
  if (free !== undefined) {
    b.x = free.x;
    b.y = free.y;
  }
  return hit;
}

/** One step of the ball: kicks and bumps, then rolling, bouncing and falling. */
export function stepBall(
  ball: Ball,
  cat: Body,
  catFacing: 1 | -1,
  bodies: readonly Pushable[],
  solids: Solids,
  tuning: BallTuning,
): BallEvent[] {
  const events: BallEvent[] = [];
  const b = ball.body;

  const bumped = popOut(ball, bodies, solids);
  if (bumped !== undefined && bumped.move !== null) {
    b.vx = bumped.move.dir * tuning.bumpSpeed;
    events.push({ type: 'ballKicked', ...at(ball), speed: b.vx });
  }

  const touching = overlaps(b, cat);
  if (touching && !ball.touched) {
    const side = centre(b) - centre(cat);
    const dir = side > 0 ? 1 : side < 0 ? -1 : catFacing;
    b.vx = dir * tuning.kickSpeed;
    events.push({ type: 'ballKicked', ...at(ball), speed: b.vx });
  }
  ball.touched = touching;

  const against = withPushables(solids, bodies);
  if (b.grounded) {
    b.vx = b.vx > 0 ? Math.max(0, b.vx - tuning.friction) : Math.min(0, b.vx + tuning.friction);
    if (Math.abs(b.vx) < tuning.stopSpeed) {
      // Round: it never stays on top of a body.
      const under = bodies.find((p) => restsOn(b, p.body));
      b.vx =
        under === undefined ? 0 : (centre(b) >= centre(under.body) ? 1 : -1) * tuning.rollOffSpeed;
    }
  }
  b.vy = Math.min(tuning.maxFall, b.vy + tuning.gravity);
  const vx = b.vx;
  moveBody(b, against);
  if (vx !== 0 && b.vx === 0) {
    const back = -vx * tuning.restitution;
    b.vx = Math.abs(back) < tuning.stopSpeed ? 0 : back;
    if (b.vx !== 0) events.push({ type: 'ballBounced', ...at(ball) });
  }
  return events;
}
