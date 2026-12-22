// Bot for Vet Escape (SPEC §8): one strategy per section, chained. Every move is first played on a
// copy of the state and made only if it ends well; what differs between the skills is the copy they
// play it on, and how exactly they carry it out.
// - Waiting room: dashes from hiding spot to hiding spot (or to the storeroom door), as the bot of
//   The Travelling Box. `perfect` plans on the true state; `reasonable` on the watchers as they were
//   12 steps ago, each frozen in what it was doing (a turn being telegraphed is taken as done), with
//   a seeded risk per dash and a seeded hesitation before it; a meter it sees rising sends it to the
//   nearest spot.
// - Storeroom: waits beside a unit's box strip and moves on by one of two moves: across a unit past
//   its strip, or a jump to the next unit. `reasonable` judges a move on the boxes as they were 12
//   steps ago (one that was not wobbling yet is taken to stay put), hesitates 0–24 steps, then makes
//   the move without looking again, taking off up to `TAKEOFF_NOISE` px early or late.
// - Corridor: rolls at the cruising speed, ducks under lamps, and plans each hop by playing every
//   take-off of the next steps on a copy, taking off in the middle of the longest run that passes.
//   `reasonable` takes off up to `HOP_NOISE` steps off the middle and ducks and sits up a little
//   early or late.
import type {
  Corridor,
  FallingBox,
  VetEscapeState,
  Watcher,
} from '../../../src/core/minigames/vet-escape';
import {
  boxColumn,
  SHELVES,
  STOREROOM_EXIT_X,
  stepVetEscape,
  trolleyFront,
  WAITING_EXIT_X,
} from '../../../src/core/minigames/vet-escape';
import type { ShelfDef } from '../../../src/core/minigames/vet-escape';
import { CAT_WIDTH } from '../../../src/core/balance/cat';
import { catFeetX } from '../../../src/core/cat/controller';
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import type { Rng } from '../../../src/core/math/rng';
import { createRng } from '../../../src/core/math/rng';
import type { Facing } from '../../../src/core/stealth/cone';
import type { HidingSpot } from '../../../src/core/stealth/hides';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };
/** The reasonable bot waits 0 … this many steps before each move. */
const HESITATE_MAX = 24;
/** A step count no attempt reaches: "keeps doing this". */
const FOREVER = 1_000_000;
/** Aim noise: the sum of two rolls, so most errors are small (at most `n` either way). */
const noise = (rng: Rng, n: number): number =>
  Math.round((rng.next() - 0.5) * n + (rng.next() - 0.5) * n);

// --- Waiting room --------------------------------------------------------------------------------

/** The bots re-plan at most every this many steps while they wait. */
const PLAN_EVERY = 3;
/** A planned dash is abandoned if it takes longer than this. */
const DASH_LIMIT = 900;
/** The perfect bot refuses a dash that would fill any meter above this level… */
const PERFECT_METER_LIMIT = 0.5;
/** …unless no such dash exists: then any dash that ends before a catch. */
const PERFECT_LAST_RESORT = 0.95;
/** The meter level the reasonable bot accepts on a dash: rolled per dash in this range. */
const REASONABLE_RISK: readonly [min: number, max: number] = [0.35, 0.8];
/** A meter the reasonable bot sees rising above this level makes it run for cover. */
const FLEE_LEVEL = 0.3;

type DashTarget = { readonly kind: 'spot'; readonly id: string } | { readonly kind: 'exit' };

const hold: GameInput = { ...NO_INPUT, down: true };
const walk = (dir: Facing): GameInput => ({ ...NO_INPUT, right: dir === 1, left: dir === -1 });

function spotsOf(s: VetEscapeState): readonly HidingSpot[] {
  return s.room.kind === 'waiting' ? s.room.spots : [];
}

const centre = (spot: HidingSpot): number => spot.cover.x + spot.cover.w / 2;

function insideSpot(s: VetEscapeState, spot: HidingSpot): boolean {
  const { x, w } = s.cat.body;
  return x >= spot.cover.x && x + w <= spot.cover.x + spot.cover.w;
}

function goTo(s: VetEscapeState, target: DashTarget): GameInput {
  if (target.kind === 'exit') return walk(1);
  const spot = spotsOf(s).find((x) => x.id === target.id);
  if (spot === undefined || insideSpot(s, spot)) return hold;
  return walk(catFeetX(s.cat) < centre(spot) ? 1 : -1);
}

function arrived(s: VetEscapeState, target: DashTarget): boolean {
  if (s.section !== 0) return target.kind === 'exit';
  if (s.room.kind !== 'waiting' || target.kind === 'exit') return false;
  const spot = s.room.spots.find((x) => x.id === target.id);
  return (
    spot !== undefined && s.room.cover === 'hidden' && insideSpot(s, spot) && s.cat.body.vx === 0
  );
}

/** The door, then the spots ahead (farthest first), then the nearest spots behind. */
function dashTargets(s: VetEscapeState): DashTarget[] {
  const x = catFeetX(s.cat);
  const others = spotsOf(s).filter((spot) => !insideSpot(s, spot));
  const ahead = others.filter((spot) => centre(spot) > x + 4).sort((a, b) => centre(b) - centre(a));
  const behind = others
    .filter((spot) => centre(spot) <= x + 4)
    .sort((a, b) => Math.abs(centre(a) - x) - Math.abs(centre(b) - x));
  return [
    { kind: 'exit' },
    ...ahead.map((spot): DashTarget => ({ kind: 'spot', id: spot.id })),
    ...behind.map((spot): DashTarget => ({ kind: 'spot', id: spot.id })),
  ];
}

const targetX = (s: VetEscapeState, t: DashTarget): number => {
  if (t.kind === 'exit') return WAITING_EXIT_X;
  const spot = spotsOf(s).find((x) => x.id === t.id);
  return spot === undefined ? catFeetX(s.cat) : centre(spot);
};

const watchersOf = (s: VetEscapeState): readonly Watcher[] =>
  s.room.kind === 'waiting' ? s.room.watchers : [];

const maxMeter = (s: VetEscapeState): number =>
  watchersOf(s).reduce((top, w) => Math.max(top, w.meter.level), 0);

/** Plays the dash on `copy`: true if it ends at the target without a catch or a meter over `limit`. */
export function dashIsSafe(copy: VetEscapeState, target: DashTarget, limit: number): boolean {
  for (let i = 0; i < DASH_LIMIT; i++) {
    if (arrived(copy, target)) return true;
    stepVetEscape(copy, goTo(copy, target));
    if (copy.phase !== 'play') return copy.phase === 'cleared';
    if (copy.section === 0 && maxMeter(copy) > limit) return false;
  }
  return false;
}

function pickDash(
  world: () => VetEscapeState,
  limit: number,
  candidates: readonly DashTarget[],
): DashTarget | null {
  return candidates.find((t) => dashIsSafe(world(), t, limit)) ?? null;
}

/**
 * The state as the reasonable bot imagines it: the cat and the meters as they are now, the
 * watchers as `seen`, each frozen in what it was doing.
 */
export function believedWaiting(s: VetEscapeState, seen: readonly Watcher[]): VetEscapeState {
  const copy = structuredClone(s);
  if (copy.room.kind !== 'waiting') return copy;
  copy.room.watchers = copy.room.watchers.map((now, i) => {
    const w = seen[i] ?? now;
    const turning = w.action === 'turn';
    const asleep = w.action === 'doze';
    const facing: Facing = turning ? (w.facing === 1 ? -1 : 1) : w.facing;
    return {
      ...now,
      facing,
      action: asleep ? 'doze' : 'look',
      phaseStep: 0,
      phaseLength: FOREVER,
    };
  });
  return copy;
}

interface WaitingMemory {
  target: DashTarget | null;
  pending: DashTarget | null;
  hesitate: number;
  waited: number;
  fleeing: boolean;
}

function waitingInput(
  s: VetEscapeState,
  m: WaitingMemory,
  skill: BotSkill,
  rng: Rng,
  seen: readonly Watcher[],
  before: readonly Watcher[],
): GameInput {
  const x = catFeetX(s.cat);
  if (m.target !== null && !arrived(s, m.target)) {
    if (skill === 'reasonable' && !m.fleeing) {
      const rising = seen.some(
        (w, i) => w.meter.level > FLEE_LEVEL && w.meter.level > (before[i]?.meter.level ?? 0),
      );
      if (rising) {
        const spots = [...spotsOf(s)].sort(
          (a, b) => Math.abs(centre(a) - x) - Math.abs(centre(b) - x),
        );
        const nearest = spots[0];
        if (
          nearest !== undefined &&
          Math.abs(centre(nearest) - x) < Math.abs(targetX(s, m.target) - x)
        ) {
          m.target = { kind: 'spot', id: nearest.id };
        }
        m.fleeing = true;
      }
    }
    return goTo(s, m.target);
  }
  m.target = null;
  m.fleeing = false;
  if (skill === 'perfect') {
    if (m.waited++ % PLAN_EVERY !== 0) return hold;
    const world = (): VetEscapeState => structuredClone(s);
    // Hidden, it can always wait for a dash ahead that stays unseen; in the open it takes any dash
    // that is not caught.
    const hidden = s.room.kind === 'waiting' && s.room.cover === 'hidden';
    const candidates = dashTargets(s).filter((t) => !hidden || targetX(s, t) > x + 4);
    m.target =
      pickDash(world, PERFECT_METER_LIMIT, candidates) ??
      (hidden ? null : pickDash(world, PERFECT_LAST_RESORT, candidates));
    if (m.target === null) return hold;
    m.waited = 0;
    return goTo(s, m.target);
  }
  if (m.pending === null) {
    if (m.waited++ % PLAN_EVERY !== 0) return hold;
    const risk = REASONABLE_RISK[0] + rng.next() * (REASONABLE_RISK[1] - REASONABLE_RISK[0]);
    const ahead = dashTargets(s).filter((t) => targetX(s, t) > x + 4);
    m.pending = pickDash(() => believedWaiting(s, seen), risk, ahead);
    if (m.pending === null) return hold;
    m.hesitate = rng.int(0, HESITATE_MAX);
  }
  if (m.hesitate-- > 0) return hold;
  m.target = m.pending;
  m.pending = null;
  m.waited = 0;
  return goTo(s, m.target);
}

// --- Storeroom -----------------------------------------------------------------------------------

/** The reasonable bot takes off up to this many px early or late (its aim noise). */
export const TAKEOFF_NOISE = 6;
/** Where the cat stops after crossing a unit: its feet this far past the box strip's right edge. */
const PAST_STRIP = CAT_WIDTH / 2 + 1;
/** Released in the air at these distances from the next unit's left edge (feet x), tried in order. */
const RELEASES: readonly (number | null)[] = [null, 8, 4, 0, -4, -8, -12];
/** A move is given up if it takes longer than this. */
const MOVE_LIMIT = 240;

/**
 * A move from where the cat waits: `cross` its unit past the box strip, or `jump` to the next unit
 * (holding right until the feet pass `release`, or all the way), or walk out of the `door`.
 */
interface Move {
  readonly kind: 'cross' | 'jump' | 'door';
  /** Feet x where the cat stops (`cross`) or takes off (`jump`). */
  readonly at: number;
  readonly release: number | null;
  /** The unit the move ends on. */
  readonly to: ShelfDef;
  stage: 'go' | 'air' | 'settle' | 'done';
}

/** The unit under the cat's feet, if it stands on one. */
function shelfUnder(s: VetEscapeState): ShelfDef | null {
  if (!s.cat.body.grounded) return null;
  const { x, w, y, h } = s.cat.body;
  return (
    SHELVES.find((sh) => Math.abs(sh.top - (y + h)) < 1e-6 && x + w > sh.x && x < sh.x + sh.w) ??
    null
  );
}

const nextShelf = (shelf: ShelfDef): ShelfDef | null => SHELVES[SHELVES.indexOf(shelf) + 1] ?? null;

/** Whether `shelf` drops boxes on this level. */
const hasBox = (s: VetEscapeState, shelf: ShelfDef): boolean =>
  s.room.kind === 'storeroom' && s.room.boxes.some((b) => b.shelf === shelf.id);

/** The cat stands clear of the unit's box strip on its left side. */
function leftOfStrip(s: VetEscapeState, shelf: ShelfDef): boolean {
  return !hasBox(s, shelf) || s.cat.body.x + s.cat.body.w <= boxColumn(shelf).left;
}

function storeroomMoves(s: VetEscapeState): Move[] {
  const shelf = shelfUnder(s);
  if (shelf === null) return [];
  if (shelf.id === 'landing') {
    return [{ kind: 'door', at: STOREROOM_EXIT_X, release: null, to: shelf, stage: 'go' }];
  }
  if (shelf.id !== 'doorstep' && leftOfStrip(s, shelf) && hasBox(s, shelf)) {
    const at = boxColumn(shelf).right + PAST_STRIP;
    return [{ kind: 'cross', at, release: null, to: shelf, stage: 'go' }];
  }
  const next = nextShelf(shelf);
  if (next === null) return [];
  const at = shelf.x + shelf.w - CAT_WIDTH / 2 - 1;
  return RELEASES.map((r): Move => ({
    kind: 'jump',
    at,
    release: r === null ? null : next.x + r,
    to: next,
    stage: 'go',
  }));
}

function moveInput(s: VetEscapeState, m: Move): GameInput {
  const x = catFeetX(s.cat);
  const body = s.cat.body;
  switch (m.stage) {
    case 'go':
      if (m.kind === 'door') return walk(1);
      if (x < m.at) return walk(1);
      if (m.kind === 'cross') {
        m.stage = 'settle';
        return NO_INPUT;
      }
      m.stage = 'air';
      return { ...NO_INPUT, up: true, jumpPressed: true, right: true };
    case 'air':
      if (body.grounded && body.vy >= 0) {
        m.stage = 'settle';
        return NO_INPUT;
      }
      return { ...NO_INPUT, up: true, right: m.release === null || x < m.release };
    case 'settle':
      if (body.vx === 0) m.stage = 'done';
      return NO_INPUT;
    case 'done':
      return NO_INPUT;
  }
}

/** Where a move must leave the cat: standing on its unit, clear of that unit's box strip. */
function moveLandedWell(s: VetEscapeState, m: Move): boolean {
  if (m.kind === 'door') return s.section > 1 || s.phase === 'cleared';
  const shelf = shelfUnder(s);
  if (shelf?.id !== m.to.id || s.cat.body.vx !== 0) return false;
  if (!hasBox(s, shelf)) return true;
  const strip = boxColumn(shelf);
  return s.cat.body.x + s.cat.body.w <= strip.left || s.cat.body.x >= strip.right;
}

/** Plays `m` on `copy` and then waits there for `after` steps: true if it ends well. */
function moveIsSafe(copy: VetEscapeState, move: Move, after: number): boolean {
  const m = { ...move };
  const section = copy.section;
  for (let i = 0; i < MOVE_LIMIT && m.stage !== 'done'; i++) {
    stepVetEscape(copy, moveInput(copy, m));
    if (copy.phase === 'caught') return false;
    if (copy.section !== section || copy.phase === 'cleared') return m.kind === 'door';
  }
  if (!moveLandedWell(copy, m)) return false;
  for (let i = 0; i < after; i++) {
    stepVetEscape(copy, NO_INPUT);
    if (copy.phase === 'caught') return false;
  }
  return true;
}

/** The boxes as the reasonable bot imagines them: as `seen`, those not wobbling yet staying put. */
export function believedStoreroom(s: VetEscapeState, seen: readonly FallingBox[]): VetEscapeState {
  const copy = structuredClone(s);
  if (copy.room.kind !== 'storeroom') return copy;
  copy.room.boxes = copy.room.boxes.map((now, i) => {
    const b = structuredClone(seen[i] ?? now);
    if (b.phase === 'idle') b.phaseLength = FOREVER;
    return b;
  });
  return copy;
}

interface StoreMemory {
  move: Move | null;
  pending: Move | null;
  hesitate: number;
}

function storeroomInput(
  s: VetEscapeState,
  m: StoreMemory,
  skill: BotSkill,
  rng: Rng,
  seenBoxes: readonly FallingBox[],
): GameInput {
  if (m.move !== null && m.move.stage !== 'done') return moveInput(s, m.move);
  m.move = null;
  if (m.pending === null) {
    const world = (): VetEscapeState =>
      skill === 'perfect' ? structuredClone(s) : believedStoreroom(s, seenBoxes);
    const found = storeroomMoves(s).find((mv) => moveIsSafe(world(), mv, 1));
    if (found === undefined) return NO_INPUT;
    if (skill === 'perfect') {
      m.move = { ...found };
      return moveInput(s, m.move);
    }
    const off = found.kind === 'jump' ? noise(rng, TAKEOFF_NOISE) : 0;
    m.pending = { ...found, at: found.at + off };
    m.hesitate = rng.int(0, HESITATE_MAX);
  }
  if (m.hesitate-- > 0) return NO_INPUT;
  const move = m.pending;
  m.move = move;
  m.pending = null;
  return moveInput(s, move);
}

// --- Corridor ------------------------------------------------------------------------------------

/** Steps ahead over which a hop's take-off is searched. */
const HOP_SEARCH = 64;
/** A hop is planned once the next hop obstacle is this close to the trolley's front. */
const HOP_LOOK = 120;
/** The reasonable bot takes off up to this many steps off the middle of the window. */
export const HOP_NOISE = 5;
/** The bots duck when a lamp is this close to the trolley's front (px)… */
const DUCK_LEAD = 18;
/** …the reasonable bot up to this many px early or late, and sits up up to this many steps late. */
export const DUCK_NOISE = 12;
const SIT_LATE = 14;

interface CorridorMemory {
  /** Step (of the section) to take off on, and the obstacle it is for. */
  hopAt: number | null;
  hopFor: number | null;
  hopping: boolean;
  /** Per lamp: the reasonable bot's duck lead and how late it sits up. */
  duck: Map<number, { lead: number; late: number }>;
}

const corridorOf = (s: VetEscapeState): Corridor | null =>
  s.room.kind === 'corridor' ? s.room : null;

/** Hold down while a lamp is close ahead or over the cat (exact: no noise). */
function shouldDuck(s: VetEscapeState, lead: number): boolean {
  const room = corridorOf(s);
  if (room === null) return false;
  const front = trolleyFront(room);
  const back = s.cat.body.x;
  return room.course.obstacles.some(
    (o) => o.kind === 'lamp' && o.rect.x - front <= lead && o.rect.x + o.rect.w >= back - 1,
  );
}

/** The next bucket or sign whose far edge the trolley has not passed. */
function nextHopObstacle(s: VetEscapeState): { id: number; x: number; right: number } | null {
  const room = corridorOf(s);
  if (room === null) return null;
  const back = room.trolley.body.x;
  const o = room.course.obstacles.find((ob) => ob.kind !== 'lamp' && ob.rect.x + ob.rect.w > back);
  return o === undefined ? null : { id: o.id, x: o.rect.x, right: o.rect.x + o.rect.w };
}

/** Plays a hop taken off after `delay` steps on `copy`; true if it passes `right` without a crash. */
function hopPasses(copy: VetEscapeState, delay: number, right: number): boolean {
  let hopping = false;
  for (let i = 0; i < 200; i++) {
    const room = corridorOf(copy);
    if (room === null) return copy.phase === 'cleared' || copy.section > 2;
    if (room.trolley.body.x > right && room.trolley.body.grounded) return true;
    const press = i === delay;
    if (press) hopping = true;
    const airborne = !room.trolley.body.grounded;
    const input: GameInput = {
      ...NO_INPUT,
      down: !hopping && shouldDuck(copy, DUCK_LEAD),
      up: press || (hopping && airborne),
      jumpPressed: press,
    };
    if (hopping && i > delay && room.trolley.body.grounded) hopping = false;
    stepVetEscape(copy, input);
    if (copy.phase === 'caught') return false;
  }
  return false;
}

/** The longest run of take-off delays (first, last) that pass, or `null` when none does. */
export function hopWindow(s: VetEscapeState, right: number): readonly [number, number] | null {
  let best: [number, number] | null = null;
  let start = -1;
  for (let d = 0; d <= HOP_SEARCH; d++) {
    const ok = hopPasses(structuredClone(s), d, right);
    if (ok && start < 0) start = d;
    if ((!ok || d === HOP_SEARCH) && start >= 0) {
      const end = ok ? d : d - 1;
      if (best === null || end - start > best[1] - best[0]) best = [start, end];
      start = -1;
    }
  }
  return best;
}

function corridorInput(s: VetEscapeState, m: CorridorMemory, skill: BotSkill, rng: Rng): GameInput {
  const room = corridorOf(s);
  if (room === null) return NO_INPUT;
  const body = room.trolley.body;
  if (m.hopping) {
    if (body.grounded && body.vy >= 0) m.hopping = false;
    else return { ...NO_INPUT, up: true };
  }
  // Ducking, with the reasonable bot's own lead and lateness per lamp.
  let down = false;
  const front = trolleyFront(room);
  for (const o of room.course.obstacles) {
    if (o.kind !== 'lamp') continue;
    let duck = m.duck.get(o.id);
    if (duck === undefined) {
      duck =
        skill === 'perfect'
          ? { lead: DUCK_LEAD, late: 0 }
          : { lead: DUCK_LEAD + noise(rng, DUCK_NOISE), late: rng.int(0, SIT_LATE) };
      m.duck.set(o.id, duck);
    }
    const passedBy = s.cat.body.x - (o.rect.x + o.rect.w);
    if (o.rect.x - front <= duck.lead && passedBy < 1 + duck.late * room.trolley.speed) down = true;
  }
  const next = nextHopObstacle(s);
  if (next === null || next.x - front > HOP_LOOK) return { ...NO_INPUT, down };
  if (m.hopFor !== next.id) {
    const window = hopWindow(s, next.right);
    if (window === null) return { ...NO_INPUT, down };
    const mid = Math.floor((window[0] + window[1]) / 2);
    const off = skill === 'perfect' ? 0 : noise(rng, HOP_NOISE);
    m.hopFor = next.id;
    m.hopAt = s.sectionStep + Math.max(0, mid + off);
  }
  if (m.hopAt !== null && s.sectionStep >= m.hopAt && body.grounded && !s.cat.crouched) {
    m.hopAt = null;
    m.hopping = true;
    return { ...NO_INPUT, up: true, jumpPressed: true };
  }
  return { ...NO_INPUT, down };
}

// --- The player ----------------------------------------------------------------------------------

function createPlayer(skill: BotSkill, seed: number): (s: VetEscapeState) => GameInput {
  const rng = createRng(seed).fork('vet-escape-bot');
  let key = '';
  let waiting: WaitingMemory = {
    target: null,
    pending: null,
    hesitate: 0,
    waited: 0,
    fleeing: false,
  };
  let store: StoreMemory = { move: null, pending: null, hesitate: 0 };
  let corridor: CorridorMemory = { hopAt: null, hopFor: null, hopping: false, duck: new Map() };
  /** What the bot saw on each step of this section (watchers or boxes), newest last. */
  let memory: (readonly Watcher[] | readonly FallingBox[])[] = [];
  return (s) => {
    if (s.phase !== 'play') return NO_INPUT;
    const k = `${s.section}:${s.tries[s.section] ?? 0}`;
    if (k !== key) {
      key = k;
      waiting = { target: null, pending: null, hesitate: 0, waited: 0, fleeing: false };
      store = { move: null, pending: null, hesitate: 0 };
      corridor = { hopAt: null, hopFor: null, hopping: false, duck: new Map() };
      memory = [];
    }
    const delay = REACTION_STEPS[skill];
    if (s.room.kind === 'waiting') memory.push(structuredClone(s.room.watchers));
    if (s.room.kind === 'storeroom') memory.push(structuredClone(s.room.boxes));
    if (memory.length > delay + 2) memory.shift();
    const seen = memory[Math.max(0, memory.length - 1 - delay)] ?? [];
    const before = memory[Math.max(0, memory.length - 2 - delay)] ?? seen;
    switch (s.room.kind) {
      case 'waiting':
        return waitingInput(s, waiting, skill, rng, seen as Watcher[], before as Watcher[]);
      case 'storeroom':
        return storeroomInput(s, store, skill, rng, seen as FallingBox[]);
      case 'corridor':
        return corridorInput(s, corridor, skill, rng);
    }
  };
}

export const vetEscapeBot: MinigameBot<VetEscapeState> = {
  id: 'vet-escape',
  player: createPlayer,
};
