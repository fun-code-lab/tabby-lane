// Bot for Strike a Pose (SPEC §8): walks along the shop window to the stockroom and freezes in the
// plushies' pose whenever the clerk looks.
// - `perfect` reads the clerk's timer: it walks through the humming and the warning, takes the pose
//   of the plushies around it on the very step she turns round, holds it to the end of the look,
//   and stops to paw down every can on the way. It is never seen.
// - `reasonable` sees the clerk as she was 12 steps ago (SPEC §8 reaction delay). It walks while it
//   hears humming; when it hears the humming stop it hesitates 0–24 steps (seeded) and lets go of
//   the direction, sliding to a stop; when it sees her look it hesitates 0–24 steps more and takes
//   the pose of the cue. Too slow to stop, and she sees it walk; too slow to pose, and she sees the
//   wrong pose. It skips the cans.
import type { GameInput } from '../../../src/core/game-input';
import { NO_INPUT } from '../../../src/core/game-input';
import { createRng } from '../../../src/core/math/rng';
import type { ClerkPhase, Pose, PlushShopState } from '../../../src/core/minigames/plush-shop';
import { CANS, inputFor, poseAt } from '../../../src/core/minigames/plush-shop';
import { CAN_REACH } from '../../../src/core/balance/plush-shop';
import type { BotSkill, MinigameBot } from './types';

/** Reaction delay of each skill, in steps (SPEC §8). */
export const REACTION_STEPS: Readonly<Record<BotSkill, number>> = { perfect: 0, reasonable: 12 };

/** The reasonable bot hesitates 0 … this many steps more before each reaction. */
export const HESITATE_MAX = 24;

const WALK_RIGHT: GameInput = { ...NO_INPUT, right: true };

/** Whether the clerk will be looking during the next step (she moves before the cat does). */
export function looksNext(s: PlushShopState): boolean {
  const { clerk } = s;
  const ends = clerk.phaseStep + 1 >= clerk.length;
  return clerk.phase === 'looking' ? !ends : clerk.phase === 'warning' && ends;
}

/** The index of a can still on its stand within reach of the cat, or -1. */
const canHere = (s: PlushShopState): number =>
  CANS.findIndex((can, i) => s.cans[i] !== true && Math.abs(can.x - s.cat.x) <= CAN_REACH);

function perfectPlayer(): (s: PlushShopState) => GameInput {
  return (s) => {
    if (s.phase !== 'play') return NO_INPUT;
    if (looksNext(s)) {
      // On the step she turns the cue is the pose around the cat, which a pose stops at once.
      const cue = s.clerk.phase === 'looking' ? s.clerk.cue : poseAt(s, s.cat.x);
      return inputFor(cue ?? poseAt(s, s.cat.x));
    }
    if (canHere(s) >= 0) return inputFor('paw');
    return WALK_RIGHT;
  };
}

/** What the reasonable bot remembers seeing of the clerk. */
interface Seen {
  readonly phase: ClerkPhase;
  readonly look: number;
  readonly cue: Pose | null;
}

function reasonablePlayer(seed: number): (s: PlushShopState) => GameInput {
  const rng = createRng(seed).fork('plush-shop-bot');
  const seen: Seen[] = [];
  /** The last look whose warning and whose cue it has reacted to (or is reacting to). */
  let stopFor = -1;
  let poseFor = -1;
  let stopIn = 0;
  let poseIn = 0;
  let stopped = false;
  let pose: Pose | null = null;
  return (s) => {
    const { clerk } = s;
    seen.push({ phase: clerk.phase, look: clerk.looks, cue: clerk.cue });
    if (seen.length > REACTION_STEPS.reasonable + 1) seen.shift();
    if (s.phase !== 'play') return NO_INPUT;
    const view = seen[0];
    if (view === undefined) return NO_INPUT;
    if (view.phase === 'humming') {
      // Humming: on its way again.
      stopped = false;
      pose = null;
      return WALK_RIGHT;
    }
    if (stopFor !== view.look) {
      stopFor = view.look;
      stopIn = rng.int(0, HESITATE_MAX);
    }
    if (view.phase === 'looking') {
      if (poseFor !== view.look) {
        poseFor = view.look;
        poseIn = rng.int(0, HESITATE_MAX);
      }
      if (pose === null && poseIn-- <= 0 && view.cue !== null) pose = view.cue;
      if (pose !== null) return inputFor(pose);
      // Seeing her look stops it at once, if the warning did not.
      stopped = true;
      return NO_INPUT;
    }
    // The humming has stopped: it stops after hesitating.
    if (!stopped && stopIn-- <= 0) stopped = true;
    return stopped ? NO_INPUT : WALK_RIGHT;
  };
}

export const plushShopBot: MinigameBot<PlushShopState> = {
  id: 'plush-shop',
  player: (skill, seed) => (skill === 'perfect' ? perfectPlayer() : reasonablePlayer(seed)),
};
