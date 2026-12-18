// Draw order of a minigame scene, with no Phaser import so views and tests can read it in Node.

/**
 * Draw order, back to front (SPEC §6.6): far background, middle, actors (sorted by their feet:
 * their depth is their `y`, which is below `FOREGROUND`), foreground (passes in front of the cat),
 * effects, then the cones' overlay.
 */
export const DEPTH = {
  far: -300,
  middle: -200,
  /** Things on the floor that never move and lie behind the actors. */
  floor: -100,
  /** Overlays drawn over the actors: cones and meters. */
  overlay: 900,
  foreground: 1000,
  effects: 2000,
} as const;
