// The clerk of Strike a Pose (FR-17). She hums with her back to the window for a time rolled from
// the seed, stops humming (the warning), then turns round and looks at the window for a while,
// then turns back and hums again. Her timer never depends on the cat. Plain data only, so a state
// can be cloned and hashed.
import type { PlushShopBalance } from '../../balance/plush-shop';
import { createRng } from '../../math/rng';
import type { Pose } from './world';

export type ClerkPhase = 'humming' | 'warning' | 'looking';

export interface Clerk {
  phase: ClerkPhase;
  /** Steps since the phase began (0 on its first step). */
  phaseStep: number;
  /** How many steps the phase lasts. */
  length: number;
  /** Looks finished so far; the look under way or coming next has this index. */
  looks: number;
  /** While looking: the pose of the plushies by the cat when she turned (the cue). */
  cue: Pose | null;
  /** While looking: whether she has already grown suspicious in this look (at most +1 per look). */
  suspicious: boolean;
}

export type ClerkEvent =
  /** The humming stops: look `look` comes in exactly `warningSteps` steps. */
  | { readonly type: 'humStop'; readonly look: number }
  /** She turns round and looks; the cue shows `pose`, the pose of section `section`. */
  | { readonly type: 'look'; readonly look: number; readonly pose: Pose; readonly section: number }
  /** She turns back and hums again; `fooled` when the cat raised no suspicion in that look. */
  | { readonly type: 'lookEnd'; readonly look: number; readonly fooled: boolean };

/** How long the humming before look `look` lasts, rolled from the seed for that look alone. */
export function humLength(seed: number, look: number, tuning: PlushShopBalance): number {
  const [min, max] = tuning.humSteps;
  return createRng(seed).fork(`plush-shop:hum:${look}`).int(min, max);
}

export function createClerk(seed: number, tuning: PlushShopBalance): Clerk {
  return {
    phase: 'humming',
    phaseStep: 0,
    length: humLength(seed, 0, tuning),
    looks: 0,
    cue: null,
    suspicious: false,
  };
}

/**
 * Advances the clerk one step. `cueAt()` gives the pose by the cat, read when she turns round.
 * A phase of length `n` covers exactly `n` steps: the step it begins (phase step 0) and the next
 * `n - 1`.
 */
export function stepClerk(
  clerk: Clerk,
  seed: number,
  tuning: PlushShopBalance,
  cueAt: () => { readonly pose: Pose; readonly section: number },
): ClerkEvent[] {
  clerk.phaseStep++;
  if (clerk.phaseStep < clerk.length) return [];
  clerk.phaseStep = 0;
  switch (clerk.phase) {
    case 'humming':
      clerk.phase = 'warning';
      clerk.length = tuning.warningSteps;
      return [{ type: 'humStop', look: clerk.looks }];
    case 'warning': {
      const { pose, section } = cueAt();
      clerk.phase = 'looking';
      clerk.length = tuning.lookSteps;
      clerk.cue = pose;
      clerk.suspicious = false;
      return [{ type: 'look', look: clerk.looks, pose, section }];
    }
    case 'looking': {
      const look = clerk.looks;
      const fooled = !clerk.suspicious;
      clerk.looks++;
      clerk.phase = 'humming';
      clerk.length = humLength(seed, clerk.looks, tuning);
      clerk.cue = null;
      clerk.suspicious = false;
      return [{ type: 'lookEnd', look, fooled }];
    }
  }
}

/**
 * One look of the clerk, in steps of the attempt (`state.steps`, the value the step that emits the
 * event ends with): she hums from `humStart` until `humStop` (the `humStop` event), looks from
 * `lookStart` (the `look` event) and turns back at `lookEnd` (the `lookEnd` event), when the next
 * humming begins.
 */
export interface LookSlot {
  readonly look: number;
  readonly humStart: number;
  readonly humStop: number;
  readonly lookStart: number;
  readonly lookEnd: number;
}

/**
 * The clerk's looks until step `untilStep`, from the seed alone: her timer never depends on the cat,
 * so the music can be written before the attempt is played (`audio/songs/shop.ts`). The last slot is the
 * one whose humming begins before `untilStep`.
 */
export function clerkSchedule(
  seed: number,
  tuning: PlushShopBalance,
  untilStep: number,
): LookSlot[] {
  const slots: LookSlot[] = [];
  let humStart = 0;
  for (let look = 0; humStart < untilStep; look++) {
    const humStop = humStart + humLength(seed, look, tuning);
    const lookStart = humStop + tuning.warningSteps;
    const lookEnd = lookStart + tuning.lookSteps;
    slots.push({ look, humStart, humStop, lookStart, lookEnd });
    humStart = lookEnd;
  }
  return slots;
}
