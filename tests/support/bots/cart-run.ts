// Bot for Trolley Dash (SPEC §8). Both skills ride the same way:
// - Speed: brake (left) for a car whose lights are on until it has pulled back in. Otherwise the
//   perfect bot pushes (right: hops are longest at the top of the band) but keeps to the rolling
//   speed when a parked car's lights may come on; the reasonable bot lets the trolley roll.
// - Barriers: duck (down) as the barrier comes, sit up once the cat is past it.
// - Hops: when the next cone, kerb or puddle (or, for the perfect bot, can) comes within reach, it
//   plays every take-off step of the next 30 on a copy of the state (the rest of the policy as it
//   would play it) and keeps those that clear it without a wobble or a splash. It takes off in the
//   middle of the longest run of them (the perfect bot: of those that also catch the most cans).
// The reasonable bot (SPEC §8: reaction 12 steps) notices a car's lights 12 steps late and hesitates
// 0–24 more before braking, and after each landing or sitting up it needs 12 steps before its next
// move. Its aim noise, from a seeded generator: each take-off up to 7 steps early or late (mostly
// 2–3), each duck started a little early or late, sitting up a little late. It does not go out of
// its way for cans.
import { CAR_REVERSE_STEPS } from '../../../src/core/balance/cart-run';
import type { CartRunState, CourseCan } from '../../../src/core/minigames/cart-run';
import {
  CAR,
  carBlocks,
  stepCartRun,
  tuningOf,
  trolleyFront,
} from '../../../src/core/minigames/cart-run';
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import type { Rng } from '../../../src/core/math/rng';
import { createRng } from '../../../src/core/math/rng';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };

/** Take-off steps tried in a plan. */
const PLAN_STEPS = 30;
/** Jump is held this long for a full hop. */
const HOLD_STEPS = 14;
/** A plan's run ends once the trolley has landed past its target, or after this many steps. */
const PLAN_LIMIT = 90;
/** The perfect bot ducks this many steps of travel before the cat's head would reach the arm. */
const DUCK_LEAD_STEPS = 4;
/** The perfect bot slows to the rolling speed this far before a parked car's trigger. */
const CAR_ZONE = 160;
/** Sitting up waits until the cat is this far past the arm. */
const DUCK_CLEAR = 2;

/** Reasonable bot: hesitation before braking for lit lights, once noticed. */
const BRAKE_HESITATION = 24;
/**
 * Reasonable bot: a take-off up to this many steps early or late (two rolls added: a spread of
 * about 3 steps, a player's timing, the same on every level).
 */
const HOP_NOISE = 7;
/** Reasonable bot: a duck started this many steps of travel early, give or take `DUCK_NOISE`. */
const REASONABLE_DUCK_LEAD = 4;
const DUCK_NOISE = 5;
/** Reasonable bot: sits up 0 to this many steps late after a barrier. */
const SIT_UP_LATE = 14;

/** Copies the parts of the state a step changes (the course and the ramp are shared). */
export const copyState = (s: CartRunState): CartRunState => ({
  ...s,
  trolley: { ...s.trolley, body: { ...s.trolley.body } },
  cat: { ...s.cat, body: { ...s.cat.body } },
  hit: [...s.hit],
  cars: s.cars.map((c) => ({ ...c })),
  cans: [...s.cans],
});

/** Two rolls in [−n/2, n/2] added: an error up to ±n, most often small. */
const noise = (rng: Rng, n: number): number => (rng.next() - 0.5) * n + (rng.next() - 0.5) * n;

interface Target {
  readonly key: string;
  /** Left and right edges in x. */
  readonly x: number;
  readonly end: number;
  readonly kind: 'hop' | 'puddle' | 'can';
  readonly index: number;
}

interface Plan {
  readonly key: string;
  /** The hop is pressed when the state has this many steps. */
  readonly at: number;
}

interface Noise {
  /** Per barrier: duck lead in steps (negative: late) and sitting-up delay. */
  readonly duckLead: (id: number) => number;
  readonly sitUp: (id: number) => number;
  /** Per car: steps between the lights and braking. */
  readonly brakeAfter: (id: number) => number;
  /** Per target: take-off error in steps. */
  readonly hop: (key: string) => number;
}

function noiseFor(skill: BotSkill, seed: number): Noise {
  if (skill === 'perfect') {
    return { duckLead: () => DUCK_LEAD_STEPS, sitUp: () => 0, brakeAfter: () => 0, hop: () => 0 };
  }
  const rng = createRng(seed).fork('cart-run:bot');
  const memo = new Map<string, number>();
  const rolled = (key: string, roll: (r: Rng) => number): number => {
    const known = memo.get(key);
    if (known !== undefined) return known;
    const value = roll(rng.fork(key));
    memo.set(key, value);
    return value;
  };
  return {
    duckLead: (id) =>
      rolled(`duck:${id}`, (r) => REASONABLE_DUCK_LEAD + Math.round(noise(r, DUCK_NOISE))),
    sitUp: (id) => rolled(`sit:${id}`, (r) => r.int(0, SIT_UP_LATE)),
    brakeAfter: (id) =>
      rolled(`car:${id}`, (r) => REACTION_STEPS.reasonable + r.int(0, BRAKE_HESITATION)),
    hop: (key) => rolled(`hop:${key}`, (r) => Math.round(noise(r, HOP_NOISE))),
  };
}

/** Steps since car `index`'s lights came on (or `null` while it is still parked). */
function sinceLights(s: CartRunState, index: number): number | null {
  const car = s.cars[index];
  if (car === undefined || car.phase === 'parked') return null;
  const t = tuningOf(s);
  switch (car.phase) {
    case 'lights':
      return car.phaseStep;
    case 'out':
      return t.warningSteps + car.phaseStep;
    case 'back':
      return t.warningSteps + CAR_REVERSE_STEPS + t.carOutSteps + car.phaseStep;
    case 'done':
      return Number.POSITIVE_INFINITY;
  }
}

/** Speed and duck of this step, from the state alone (the hop comes from the plan). */
function basePolicy(
  s: CartRunState,
  skill: BotSkill,
  n: Noise,
  busyUntil: number,
): { readonly dir: number; readonly down: boolean } {
  const front = trolleyFront(s);
  const body = s.trolley.body;
  // Brake for a car whose lights are on until it no longer blocks the lane (as seen late).
  const late = REACTION_STEPS[skill];
  let brake = false;
  for (const [index, def] of s.course.cars.entries()) {
    const car = s.cars[index];
    if (car === undefined || car.phase === 'parked' || body.x > def.x + CAR.w) continue;
    const since = sinceLights(s, index);
    if (since === null || since < n.brakeAfter(index)) continue;
    const pastIt = car.phase === 'done' || (car.phase === 'back' && !carBlocks(car));
    const seenPast =
      pastIt && (car.phase === 'done' || car.phaseStep >= CAR_REVERSE_STEPS / 2 + late);
    if (!seenPast) brake = true;
  }
  const speed = s.trolley.speed;
  let down = false;
  for (const o of s.course.obstacles) {
    if (o.kind !== 'barrier' || s.hit[o.id] === true) continue;
    // The cat's head is in the arm's way while its box (2 px in from the trolley's sides) overlaps.
    const reach = o.x + 2 - speed * n.duckLead(o.id);
    const clear = o.x + o.rect.w + DUCK_CLEAR + speed * n.sitUp(o.id);
    if (front >= reach && body.x <= clear && (s.cat.crouched || s.steps >= busyUntil)) down = true;
  }
  // The perfect bot keeps to the rolling speed while a parked car's lights may come on.
  const t = tuningOf(s);
  const nearCar = s.course.cars.some((def, index) => {
    const car = s.cars[index];
    return car?.phase === 'parked' && def.triggerX - front < CAR_ZONE;
  });
  let dir = skill === 'perfect' ? 1 : 0;
  if (skill === 'perfect' && nearCar) dir = s.trolley.speed > t.band.cruise ? -1 : 0;
  if (brake) dir = -1;
  return { dir, down };
}

const inputOf = (dir: number, down: boolean, up: boolean, pressed: boolean): GameInput => ({
  ...NO_INPUT,
  left: dir < 0,
  right: dir > 0,
  down,
  up,
  jumpPressed: pressed,
});

/** The next thing ahead to hop over or for. */
function nextTarget(s: CartRunState, skill: BotSkill, skipped: ReadonlySet<string>): Target | null {
  const body = s.trolley.body;
  const targets: Target[] = [];
  for (const o of s.course.obstacles) {
    if (o.kind === 'barrier' || s.hit[o.id] === true) continue;
    if (o.rect.x + o.rect.w > body.x) {
      targets.push({
        key: `o${o.id}`,
        x: o.rect.x,
        end: o.rect.x + o.rect.w,
        kind: 'hop',
        index: o.id,
      });
    }
  }
  for (const p of s.course.puddles) {
    if (p.x + p.w >= body.x + body.w / 2 && s.puddle !== p.id) {
      targets.push({ key: `p${p.id}`, x: p.x, end: p.x + p.w, kind: 'puddle', index: p.id });
    }
  }
  if (skill === 'perfect') {
    s.course.cans.forEach((can: CourseCan, index) => {
      if (s.cans[index] !== true && can.x + 4 > body.x) {
        targets.push({ key: `c${index}`, x: can.x - 4, end: can.x + 4, kind: 'can', index });
      }
    });
  }
  const left = targets.filter((t) => !skipped.has(t.key));
  left.sort((a, b) => a.x - b.x || a.key.localeCompare(b.key));
  return left[0] ?? null;
}

interface Trial {
  readonly ok: boolean;
  readonly cans: number;
}

/** Plays "the policy for `delay` steps, then a full hop" on a copy, until past `target`. */
function trial(
  s: CartRunState,
  delay: number,
  target: Target,
  skill: BotSkill,
  n: Noise,
  busyUntil: number,
): Trial {
  const copy = copyState(s);
  const wobbles = copy.wobbles;
  const cans = copy.cans.filter(Boolean).length;
  let splashed = false;
  for (let k = 0; k < PLAN_LIMIT; k++) {
    const { dir, down } = basePolicy(copy, skill, n, busyUntil);
    const hopNow = k === delay;
    if (hopNow && (down || !copy.trolley.body.grounded || copy.cat.crouched)) {
      return { ok: false, cans: 0 };
    }
    const up = k >= delay && k < delay + HOLD_STEPS;
    const events = stepCartRun(copy, inputOf(dir, down && !up, up, hopNow));
    if (copy.wobbles > wobbles || copy.phase === 'tipped') return { ok: false, cans: 0 };
    if (target.kind === 'puddle' && events.some((e) => e.type === 'splashed')) splashed = true;
    if (splashed) return { ok: false, cans: 0 };
    if (copy.phase === 'cleared') break;
    const body = copy.trolley.body;
    if (k > delay && body.grounded && body.x > target.end) break;
  }
  const got = copy.cans.filter(Boolean).length - cans;
  if (target.kind === 'can' && got === 0) return { ok: false, cans: 0 };
  return { ok: true, cans: got };
}

/** The take-off delay to hop for `target` (in the middle of what works), or `null` to wait. */
function plan(
  s: CartRunState,
  target: Target,
  skill: BotSkill,
  n: Noise,
  busyUntil: number,
): number | null | 'none' {
  const trials = Array.from({ length: PLAN_STEPS + 1 }, (_, d) =>
    trial(s, d, target, skill, n, busyUntil),
  );
  const best = Math.max(0, ...trials.filter((t) => t.ok).map((t) => t.cans));
  const good = trials.flatMap((t, d) => (t.ok && t.cans === best ? [d] : []));
  const last = good.at(-1);
  if (last === undefined) return 'none';
  // Wait while the window may go on past what was tried: its middle is not known yet.
  if (last === PLAN_STEPS) return null;
  // The longest run of working take-offs, and its middle.
  let runStart = good[0] ?? 0;
  let bestStart = runStart;
  let bestLength = 0;
  for (let i = 0; i < good.length; i++) {
    const d = good[i] ?? 0;
    if (i === 0 || d !== (good[i - 1] ?? 0) + 1) runStart = d;
    if (d - runStart + 1 > bestLength) {
      bestLength = d - runStart + 1;
      bestStart = runStart;
    }
  }
  return bestStart + Math.floor((bestLength - 1) / 2);
}

function player(skill: BotSkill, seed: number): (s: CartRunState) => GameInput {
  const n = noiseFor(skill, seed);
  let current: Plan | null = null;
  /** Targets given up on (nothing works): not planned again. */
  const skipped = new Set<string>();
  let hopAt: number | null = null;
  /** The last step the trolley landed or the cat sat up: the next move waits for the reaction. */
  let lastDone = Number.NEGATIVE_INFINITY;
  let wasAirborne = false;
  let wasCrouched = false;
  return (s) => {
    const airborne = !s.trolley.body.grounded;
    if ((wasAirborne && !airborne) || (wasCrouched && !s.cat.crouched)) lastDone = s.steps;
    wasAirborne = airborne;
    wasCrouched = s.cat.crouched;
    const busyUntil = lastDone + REACTION_STEPS[skill];
    const { dir, down } = basePolicy(s, skill, n, busyUntil);
    if (s.wobbleLeft > 0) {
      current = null;
      return inputOf(dir, down, false, false);
    }
    // A hop in progress: keep jump held for a full hop.
    if (hopAt !== null && s.steps < hopAt + HOLD_STEPS) {
      return inputOf(dir, false, true, false);
    }
    hopAt = null;
    const body = s.trolley.body;
    if (!body.grounded) return inputOf(dir, down, false, false);
    const target = nextTarget(s, skill, skipped);
    if (current !== null && current.key !== target?.key) current = null;
    if (target !== null && current === null) {
      const reach = s.trolley.speed * (PLAN_STEPS - 6);
      if (target.x - trolleyFront(s) <= reach) {
        const d = plan(s, target, skill, n, busyUntil);
        if (d === 'none') {
          if (target.x - trolleyFront(s) < s.trolley.speed * 8) skipped.add(target.key);
        } else if (d !== null) {
          current = { key: target.key, at: s.steps + d + n.hop(target.key) };
        }
      }
    }
    if (current !== null && s.steps >= Math.max(current.at, busyUntil) && !down) {
      current = null;
      hopAt = s.steps;
      return inputOf(dir, false, true, true);
    }
    return inputOf(dir, down, false, false);
  };
}

export const cartRunBot: MinigameBot<CartRunState> = { id: 'cart-run', player };
