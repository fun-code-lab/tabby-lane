// Comic effects of the renderer (FR-5, NFR-7, SPEC §6.6): dust, puffs, sparkles, shake and flash.
// What the rules allow is plain code (`createMotionLimiter`, `shakeOffset`, `burst`,
// `stepParticles`) and is tested in Node; `EffectsLayer` only draws the particles on a Phaser
// graphics object. Everything here is cosmetic: no effect ever changes the simulation, and nothing
// is random, so a screenshot of the same step looks the same.

import type Phaser from 'phaser';
import { hexToRgb, paletteEntry } from '../art/format';

/** Shake never moves the picture by more than this many pixels, nor lasts longer (NFR-7). */
export const SHAKE_MAX_PX = 4;
export const SHAKE_MAX_MS = 200;
/** No more flashes than this in any second (NFR-7). */
export const FLASH_MAX_PER_SECOND = 3;
/** How long one flash lasts. */
export const FLASH_MS = 90;

/** The player's motion settings (FR-25): shake on/off, and `prefers-reduced-motion`. */
export interface MotionSettings {
  readonly reducedMotion: boolean;
  /** The "screen shake" setting. Its default is off under reduced motion (NFR-7). */
  readonly shake: boolean;
}

/** The defaults for a given `prefers-reduced-motion`: shake follows it. */
export const defaultMotion = (reducedMotion: boolean): MotionSettings => ({
  reducedMotion,
  shake: !reducedMotion,
});

export interface Shake {
  /** Largest offset in whole pixels, at most `SHAKE_MAX_PX`. */
  readonly amplitude: number;
  /** Length in ms, at most `SHAKE_MAX_MS`. */
  readonly durationMs: number;
}

export interface MotionLimiter {
  /** The shake that may be played for a request, or `null` when shake is off. */
  shake(amplitude: number, durationMs: number): Shake | null;
  /** Whether a flash may start at `nowMs`; counts it when it may. Never under reduced motion. */
  flash(nowMs: number): boolean;
  readonly settings: MotionSettings;
}

/** Applies the rules of NFR-7 to requests: caps shake and counts flashes per second. */
export function createMotionLimiter(settings: MotionSettings): MotionLimiter {
  let flashes: number[] = [];
  return {
    settings,
    shake(amplitude, durationMs) {
      if (!settings.shake || settings.reducedMotion) return null;
      const a = Math.min(SHAKE_MAX_PX, Math.floor(amplitude));
      const d = Math.min(SHAKE_MAX_MS, Math.floor(durationMs));
      return a >= 1 && d >= 1 ? { amplitude: a, durationMs: d } : null;
    },
    flash(nowMs) {
      if (settings.reducedMotion) return false;
      flashes = flashes.filter((at) => nowMs - at < 1000);
      if (flashes.length >= FLASH_MAX_PER_SECOND) return false;
      flashes.push(nowMs);
      return true;
    },
  };
}

/**
 * The camera offset of a shake `elapsedMs` after it started, in whole pixels: it swings from side
 * to side every 25 ms and dies away in a straight line. `{0, 0}` once it is over.
 */
export function shakeOffset(shake: Shake, elapsedMs: number): { x: number; y: number } {
  if (elapsedMs < 0 || elapsedMs >= shake.durationMs) return { x: 0, y: 0 };
  const left = 1 - elapsedMs / shake.durationMs;
  const size = Math.round(shake.amplitude * left);
  const phase = Math.floor(elapsedMs / 25) % 4;
  // A fixed square-ish pattern: right, down-left, left, up-right.
  const x = [size, -size, -size, size][phase] ?? 0;
  const y = [0, size > 1 ? 1 : 0, 0, size > 1 ? -1 : 0][phase] ?? 0;
  return { x, y };
}

// ---------------------------------------------------------------------------------------------
// Particles

export type BurstKind = 'dust' | 'puff' | 'sparkle' | 'exclaim';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Pixels per second². */
  gravity: number;
  ageMs: number;
  lifeMs: number;
  /** Side of the square in whole pixels. */
  size: number;
  /** Palette character of its colour. */
  colour: string;
}

interface Seed {
  readonly vx: number;
  readonly vy: number;
  readonly size: number;
  readonly lifeMs: number;
  readonly colour: string;
}

// Fixed patterns, no random numbers. Speeds in px/s.
const PATTERNS: Readonly<Record<BurstKind, { gravity: number; seeds: readonly Seed[] }>> = {
  // Dust on landing: grey-beige puffs fly out along the floor.
  dust: {
    gravity: 0,
    seeds: [
      { vx: -48, vy: -6, size: 3, lifeMs: 380, colour: 'c' },
      { vx: -30, vy: -14, size: 2, lifeMs: 320, colour: 'b' },
      { vx: -16, vy: -22, size: 2, lifeMs: 280, colour: 'c' },
      { vx: 48, vy: -6, size: 3, lifeMs: 380, colour: 'c' },
      { vx: 30, vy: -14, size: 2, lifeMs: 320, colour: 'b' },
      { vx: 16, vy: -22, size: 2, lifeMs: 280, colour: 'c' },
    ],
  },
  // The comic puff of a failure: a ring of cream and white tufts.
  puff: {
    gravity: 20,
    seeds: [
      { vx: 0, vy: -70, size: 4, lifeMs: 520, colour: 'u' },
      { vx: 50, vy: -50, size: 4, lifeMs: 520, colour: '6' },
      { vx: 70, vy: -10, size: 3, lifeMs: 480, colour: 'u' },
      { vx: 50, vy: 24, size: 3, lifeMs: 440, colour: '6' },
      { vx: -50, vy: 24, size: 3, lifeMs: 440, colour: '6' },
      { vx: -70, vy: -10, size: 3, lifeMs: 480, colour: 'u' },
      { vx: -50, vy: -50, size: 4, lifeMs: 520, colour: '6' },
      { vx: 0, vy: -36, size: 3, lifeMs: 400, colour: 'c' },
    ],
  },
  // A can: four glints that rise and fade.
  sparkle: {
    gravity: -30,
    seeds: [
      { vx: -26, vy: -40, size: 2, lifeMs: 520, colour: 'v' },
      { vx: 26, vy: -40, size: 2, lifeMs: 520, colour: 'u' },
      { vx: -12, vy: -64, size: 1, lifeMs: 620, colour: 'u' },
      { vx: 12, vy: -64, size: 1, lifeMs: 620, colour: 'v' },
      { vx: 0, vy: -50, size: 2, lifeMs: 560, colour: 'f' },
    ],
  },
  // Small lines flying up from a watcher that has just noticed something.
  exclaim: {
    gravity: 0,
    seeds: [
      { vx: -30, vy: -30, size: 2, lifeMs: 300, colour: 'v' },
      { vx: 0, vy: -44, size: 2, lifeMs: 300, colour: 'v' },
      { vx: 30, vy: -30, size: 2, lifeMs: 300, colour: 'v' },
    ],
  },
};

/** The particles of one burst at (x, y), always the same ones. */
export function burst(kind: BurstKind, x: number, y: number): Particle[] {
  const pattern = PATTERNS[kind];
  return pattern.seeds.map((seed) => ({
    x,
    y,
    vx: seed.vx,
    vy: seed.vy,
    gravity: pattern.gravity,
    ageMs: 0,
    lifeMs: seed.lifeMs,
    size: seed.size,
    colour: seed.colour,
  }));
}

/** Moves every particle by `dtMs` and returns the ones still alive (the list is changed in place). */
export function stepParticles(list: Particle[], dtMs: number): Particle[] {
  const dt = dtMs / 1000;
  let keep = 0;
  for (const p of list) {
    p.ageMs += dtMs;
    if (p.ageMs >= p.lifeMs) continue;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    list[keep++] = p;
  }
  list.length = keep;
  return list;
}

/** The palette colour of a character as a Phaser colour number (SPEC §7.1: no other colour is drawn). */
export const paletteColour = (char: string): number => {
  const entry = paletteEntry(char);
  if (entry === undefined) throw new Error(`effects: "${char}" is not a palette character`);
  const [r, g, b] = hexToRgb(entry.hex);
  return (r << 16) | (g << 8) | b;
};

/** Particles and the screen flash of one scene. Call `update` every frame. */
export class EffectsLayer {
  private readonly particles: Particle[] = [];
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly flashRect: Phaser.GameObjects.Rectangle;
  private flashLeftMs = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly limiter: MotionLimiter,
    depth: number,
    width: number,
    height: number,
  ) {
    this.graphics = scene.add.graphics().setDepth(depth);
    this.flashRect = scene.add
      .rectangle(0, 0, width, height, paletteColour('u'), 0.55)
      .setOrigin(0, 0)
      .setDepth(depth + 1)
      .setScrollFactor(0)
      .setVisible(false);
  }

  /** Number of particles alive (for tests and the debug state). */
  get count(): number {
    return this.particles.length;
  }

  burst(kind: BurstKind, x: number, y: number): void {
    this.particles.push(...burst(kind, x, y));
  }

  /** A short white flash over the picture, if the limits allow one at `nowMs`. */
  flash(nowMs: number): void {
    if (this.limiter.flash(nowMs)) this.flashLeftMs = FLASH_MS;
  }

  update(deltaMs: number): void {
    stepParticles(this.particles, deltaMs);
    const g = this.graphics.clear();
    for (const p of this.particles) {
      // Fade out by shrinking: no half-transparent pixels, the size stays whole.
      const left = 1 - p.ageMs / p.lifeMs;
      const size = left > 0.35 ? p.size : Math.max(1, p.size - 1);
      g.fillStyle(paletteColour(p.colour), 1);
      g.fillRect(Math.round(p.x - size / 2), Math.round(p.y - size / 2), size, size);
    }
    this.flashLeftMs = Math.max(0, this.flashLeftMs - deltaMs);
    this.flashRect.setVisible(this.flashLeftMs > 0);
  }

  destroy(): void {
    this.graphics.destroy();
    this.flashRect.destroy();
    this.particles.length = 0;
  }
}
