import { describe, expect, it } from 'vitest';
import {
  burst,
  createMotionLimiter,
  defaultMotion,
  FLASH_MAX_PER_SECOND,
  SHAKE_MAX_MS,
  SHAKE_MAX_PX,
  shakeOffset,
  stepParticles,
  type BurstKind,
} from './effects';

describe('effects', () => {
  it('respects the shake and flash limits and reduced motion', () => {
    const normal = createMotionLimiter(defaultMotion(false));

    // Shake is capped to 4 px and 200 ms whatever is asked (NFR-7).
    expect(normal.shake(50, 5000)).toEqual({ amplitude: SHAKE_MAX_PX, durationMs: SHAKE_MAX_MS });
    expect(normal.shake(2, 120)).toEqual({ amplitude: 2, durationMs: 120 });
    expect(normal.shake(0, 100)).toBeNull();

    // No offset of a full-size shake ever goes past the cap, and it ends at its duration.
    const shake = { amplitude: SHAKE_MAX_PX, durationMs: SHAKE_MAX_MS };
    for (let t = 0; t < SHAKE_MAX_MS; t += 5) {
      const { x, y } = shakeOffset(shake, t);
      expect(Math.abs(x)).toBeLessThanOrEqual(SHAKE_MAX_PX);
      expect(Math.abs(y)).toBeLessThanOrEqual(SHAKE_MAX_PX);
      expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
    }
    expect(shakeOffset(shake, SHAKE_MAX_MS)).toEqual({ x: 0, y: 0 });
    expect(shakeOffset(shake, -1)).toEqual({ x: 0, y: 0 });

    // At most 3 flashes in any second; the window slides.
    const starts = [0, 100, 200, 300, 900, 1050, 1100, 1250];
    const allowed = starts.filter((t) => normal.flash(t));
    expect(allowed).toEqual([0, 100, 200, 1050, 1100, 1250]);
    for (const t of allowed) {
      expect(allowed.filter((u) => u >= t && u < t + 1000).length).toBeLessThanOrEqual(
        FLASH_MAX_PER_SECOND,
      );
    }

    // Reduced motion: no shake and no flash at all, by default.
    const reduced = createMotionLimiter(defaultMotion(true));
    expect(defaultMotion(true).shake).toBe(false);
    expect(reduced.shake(4, 200)).toBeNull();
    expect([0, 2000, 4000].some((t) => reduced.flash(t))).toBe(false);

    // The shake setting alone also turns shake off, and reduced motion wins over it.
    expect(createMotionLimiter({ reducedMotion: false, shake: false }).shake(4, 200)).toBeNull();
    expect(createMotionLimiter({ reducedMotion: true, shake: true }).shake(4, 200)).toBeNull();
  });

  it('bursts are fixed patterns whose particles move, fall and die', () => {
    const kinds: BurstKind[] = ['dust', 'puff', 'sparkle', 'exclaim'];
    for (const kind of kinds) {
      const a = burst(kind, 100, 200);
      expect(a.length).toBeGreaterThan(2);
      expect(burst(kind, 100, 200)).toEqual(a); // nothing random
      for (const p of a) expect(Number.isInteger(p.size) && p.size >= 1).toBe(true);
      const list = [...a];
      const startX = list.map((p) => p.x);
      stepParticles(list, 100);
      expect(list.some((p, i) => p.x !== startX[i])).toBe(true);
      stepParticles(list, 5000);
      expect(list).toHaveLength(0);
    }
  });
});
