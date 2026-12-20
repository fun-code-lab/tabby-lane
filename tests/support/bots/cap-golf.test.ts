// The Bottle-Cap Golf bot searches lay-up spots only as far as its choice needs (`canHoleFrom`,
// `runAbove`, `widestRun`). These must give what playing every swat from the spot gives, or the bot
// would play differently from what DECISIONS #52 measured.
import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../../../src/core/balance/difficulty';
import type { CapGolfState } from '../../../src/core/minigames/cap-golf';
import {
  COURSES,
  createCapGolf,
  heightOn,
  pieceAt,
  slopeOf,
} from '../../../src/core/minigames/cap-golf';
import { canHoleFrom, holingRuns, runAbove, shotTable, widestRun } from './cap-golf';

/** Resting spots on flat floor, clear of risers and the furniture, off the bots' own spots. */
function restingSpots(s: CapGolfState): { x: number; y: number }[] {
  const course = COURSES[s.difficulty][s.hole];
  if (course === undefined) throw new Error('no course');
  const f = course.layout.furniture;
  const spots: { x: number; y: number }[] = [];
  for (const base of [30, 90, 150, 210, 270, 330, 390, 450]) {
    const x = base + 0.25;
    const piece = pieceAt(course.floor, x);
    const clear =
      slopeOf(piece) === 0 &&
      piece.x0 < x - 4 &&
      piece.x1 > x + 4 &&
      (x + 4 < f.x || x - 4 > f.x + f.w);
    if (clear) spots.push({ x, y: heightOn(piece, x) });
  }
  return spots.slice(0, 3);
}

describe('cap-golf bot search', () => {
  it('pruned searches of a spot agree with playing every swat from it', () => {
    let checked = 0;
    for (const d of DIFFICULTIES) {
      for (let hole = 0; hole < 3; hole++) {
        const s = createCapGolf(1, d);
        s.hole = hole;
        for (const { x, y } of restingSpots(s)) {
          // Pruned first, on a spot nothing has searched yet, then the whole table.
          const floors = [8, 5, 3, 2, 1];
          const above = floors.map((floor) => runAbove(s, x, y, floor));
          const can = canHoleFrom(s, x, y);
          const widest = widestRun(s, x, y);
          const runs = holingRuns(shotTable(s, x, y));
          const best = Math.max(0, ...runs.map((r) => r.shots.length));
          floors.forEach((floor, i) => {
            if (best > floor) expect(above[i], `${d} ${String(hole)} ${String(x)}`).toBe(best);
            else expect(above[i]).toBeLessThanOrEqual(floor);
          });
          expect(can).toBe(best > 0);
          const first = runs.find((r) => r.shots.length === best);
          if (first === undefined) {
            expect(widest).toBeUndefined();
          } else {
            expect(widest).toEqual({ first: first.shots[0], length: best });
          }
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(DIFFICULTIES.length * 3);
  }, 30_000); // simulates beside the rest of the suite (DECISIONS #53)
});
