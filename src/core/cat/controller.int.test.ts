import { describe, expect, it } from 'vitest';
import type { CatStep } from '../../../tests/support/cat';
import { runCat, stepsWith } from '../../../tests/support/cat';
import { gameInputs } from '../../../tests/support/game-input';
import type { Script } from '../../../tests/support/script';
import { script } from '../../../tests/support/script';
import { world } from '../../../tests/support/world';
import { CAT_WIDTH } from '../balance/cat';
import { hashData } from '../math/hash';
import type { Solids } from '../physics/solids';
import { createCat } from './controller';

const FLOOR = 200;
const PIT = 266;
const GOAL_X = 760;

/**
 * Left to right: a 24 px gap, a 24 px ledge up, a 24 px drop, a 28 px gap, a 30 px step up and a
 * 30 px drop to the goal floor. Under the gaps lies the pit floor (stone).
 */
function course(): Solids {
  return world()
    .solid(-16, 0, 16, PIT)
    .floor(FLOOR, -16, 160)
    .floor(FLOOR, 184, 300)
    .solid(300, FLOOR - 24, 100, 40)
    .floor(FLOOR, 400, 520)
    .floor(FLOOR, 548, 640)
    .solid(640, FLOOR - 30, 80, 46)
    .floor(FLOOR, 720, 820)
    .solid(820, 0, 16, PIT)
    .floor(PIT, -16, 836, 'stone')
    .build();
}

const jump = (run: number): Script => script().hold(['right', 'jump'], 20).hold('right', run);

/** Walk right, jumping at four points (each press tolerates several steps of error). */
const RUN = script()
  .hold('right', 83)
  .then(jump(54)) // the first gap
  .then(jump(134)) // up the ledge, then walk off its far side
  .then(jump(38)) // the second gap
  .then(jump(200)); // up the step, then drop to the goal

function play(steps: Script): { run: CatStep[]; hash: string } {
  const solids = course();
  const cat = createCat(20, FLOOR, solids);
  const run = runCat(cat, solids, gameInputs(steps));
  return { run, hash: hashData(run) };
}

describe('cat controller course', () => {
  it('a scripted run crosses a test course of gaps and ledges', () => {
    const { run, hash } = play(RUN);
    const last = run.at(-1);
    expect(last).toBeDefined();
    expect(last?.grounded).toBe(true);
    expect((last?.x ?? 0) + CAT_WIDTH / 2).toBeGreaterThan(GOAL_X);
    expect((last?.y ?? 0) + (last?.h ?? 0)).toBe(FLOOR);

    const landings = run.flatMap((s) => s.events.filter((e) => e.type === 'landed'));
    expect(landings.map((l) => l.y)).toEqual([
      FLOOR, // across the first gap
      FLOOR - 24, // onto the ledge
      FLOOR, // off the ledge
      FLOOR, // across the second gap
      FLOOR - 30, // onto the step
      FLOOR, // down to the goal
    ]);
    expect(stepsWith(run, 'jumped')).toHaveLength(4);
    // Never below the floor line: the cat never fell into the pit.
    expect(Math.max(...run.map((s) => s.y + s.h))).toBe(FLOOR);

    // The same inputs give the same run.
    expect(play(RUN).hash).toBe(hash);

    // Without the jumps the cat falls into the first gap and ends in the pit.
    const walk = play(script().hold('right', RUN.length)).run;
    const [first] = walk.flatMap((s) => s.events.filter((e) => e.type === 'landed'));
    expect(first).toMatchObject({ y: PIT, surface: 'stone' });
    expect(first?.x).toBeGreaterThan(160);
    expect(first?.x).toBeLessThan(184);
    const end = walk.at(-1);
    expect((end?.y ?? 0) + (end?.h ?? 0)).toBe(PIT);
  });
});
