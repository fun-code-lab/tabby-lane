// Plays a rig (SPEC §7.2) on a container of sprites. `sampleRig` is pure: given a rig animation
// and a time it returns the pose of every part with whole-pixel offsets, so it is tested in Node.
// `RigPlayer` only copies a pose onto sprites; it only imports Phaser's types.

import type Phaser from 'phaser';
import type { Rig, RigAnimation, RigKey, RigPart, RigTrack } from '../art/format';
import { frameName } from './textures';

/** Where one part is and how it looks at one moment. All offsets are whole pixels. */
export interface PartPose {
  readonly part: string;
  /** Pivot position relative to the rig origin: rest offset plus the animated offset. */
  readonly x: number;
  readonly y: number;
  readonly flipX: boolean;
  /** Frame index in the part's animation. */
  readonly frame: number;
  /** Squash/stretch factors, 1 = none. */
  readonly sx: number;
  readonly sy: number;
}

interface KeyState {
  readonly t: number;
  readonly dx: number;
  readonly dy: number;
  readonly flipX: boolean;
  readonly frame: number;
  readonly sx: number;
  readonly sy: number;
}

const resolved = new WeakMap<RigTrack, readonly KeyState[]>();

/** Fills in the fields a key leaves out with the previous key's values (the part's rest at first). */
function resolveKeys(track: RigTrack, part: RigPart): readonly KeyState[] {
  const cached = resolved.get(track);
  if (cached) return cached;
  let state: KeyState = { t: 0, dx: 0, dy: 0, flipX: false, frame: part.frame, sx: 1, sy: 1 };
  const out = track.keys.map((key: RigKey) => {
    state = {
      t: key.t,
      dx: key.dx ?? state.dx,
      dy: key.dy ?? state.dy,
      flipX: key.flipX ?? state.flipX,
      frame: key.frame ?? state.frame,
      sx: key.sx ?? state.sx,
      sy: key.sy ?? state.sy,
    };
    return state;
  });
  resolved.set(track, out);
  return out;
}

function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f;
}

/** Time within the animation: wrapped when it loops, held at the end when it does not. */
export function rigTime(animation: RigAnimation, ms: number): number {
  const { duration } = animation;
  if (duration <= 0) return 0;
  if (animation.loop) return ((ms % duration) + duration) % duration;
  return Math.min(Math.max(ms, 0), duration);
}

function poseOf(part: RigPart, track: RigTrack | undefined, t: number): PartPose {
  const keys = track ? resolveKeys(track, part) : [];
  let dx = 0;
  let dy = 0;
  let flipX = false;
  let frame = part.frame;
  let sx = 1;
  let sy = 1;

  // Before the first key the part is at rest; after the last key it keeps the last key's state.
  let next = keys.findIndex((key) => key.t > t);
  if (next === -1) next = keys.length;
  const before = keys[next - 1];
  const after = keys[next];
  if (before) {
    ({ dx, dy, flipX, frame, sx, sy } = before);
    if (after) {
      const f = (t - before.t) / (after.t - before.t);
      // Offsets are interpolated and rounded to whole pixels; flips and frames are steps.
      dx = Math.round(lerp(before.dx, after.dx, f));
      dy = Math.round(lerp(before.dy, after.dy, f));
      sx = lerp(before.sx, after.sx, f);
      sy = lerp(before.sy, after.sy, f);
    }
  }
  return {
    part: part.id,
    x: part.offset.x + dx,
    y: part.offset.y + dy,
    flipX,
    frame,
    sx,
    sy,
  };
}

/**
 * The pose of every part of `rig` playing `animation` at `ms` milliseconds, in draw order
 * (`z` low first; equal `z` keeps the order of `rig.parts`). Pure and deterministic.
 */
export function sampleRig(rig: Rig, animation: string, ms: number): PartPose[] {
  const anim = rig.animations[animation];
  if (!anim) throw new Error(`Rig ${rig.id} has no animation "${animation}"`);
  const t = rigTime(anim, ms);
  return rig.parts
    .map((part, index) => ({ part, index }))
    .sort((a, b) => a.part.z - b.part.z || a.index - b.index)
    .map(({ part }) =>
      poseOf(
        part,
        anim.tracks.find((track) => track.part === part.id),
        t,
      ),
    );
}

/**
 * A rig on screen: a container with one sprite per part. Call `update(deltaMs)` every frame.
 * Squash/stretch is applied as a display size rounded to whole pixels.
 */
export class RigPlayer {
  readonly container: Phaser.GameObjects.Container;
  private readonly sprites = new Map<string, Phaser.GameObjects.Sprite>();
  private readonly parts = new Map<string, RigPart>();
  private current: string;
  private elapsed = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly rig: Rig,
    x: number,
    y: number,
    initial: string,
  ) {
    if (!rig.animations[initial]) throw new Error(`Rig ${rig.id} has no animation "${initial}"`);
    this.current = initial;
    this.container = scene.add.container(Math.round(x), Math.round(y));
    const ordered = rig.parts
      .map((part, index) => ({ part, index }))
      .sort((a, b) => a.part.z - b.part.z || a.index - b.index);
    for (const { part } of ordered) {
      const frame = scene.textures.getFrame(part.sheet, frameName(part.animation, part.frame));
      const sprite = scene.add.sprite(0, 0, part.sheet, frameName(part.animation, part.frame));
      sprite.setOrigin(part.pivot.x / frame.width, part.pivot.y / frame.height);
      this.container.add(sprite);
      this.sprites.set(part.id, sprite);
      this.parts.set(part.id, part);
    }
    this.apply();
  }

  /** Name of the animation being played. */
  get animation(): string {
    return this.current;
  }

  /** Switches animation; the same animation again keeps playing unless `restart` is true. */
  play(animation: string, restart = false): void {
    if (!this.rig.animations[animation]) {
      throw new Error(`Rig ${this.rig.id} has no animation "${animation}"`);
    }
    if (animation === this.current && !restart) return;
    this.current = animation;
    this.elapsed = 0;
    this.apply();
  }

  /** Moves time forward by `deltaMs` and redraws. A non-looping animation stops at its end. */
  update(deltaMs: number): void {
    this.elapsed += deltaMs;
    this.apply();
  }

  /** Jumps to `ms` from the start of the current animation. */
  setTime(ms: number): void {
    this.elapsed = ms;
    this.apply();
  }

  destroy(): void {
    this.container.destroy();
    this.sprites.clear();
    this.parts.clear();
  }

  private apply(): void {
    for (const pose of sampleRig(this.rig, this.current, this.elapsed)) {
      const sprite = this.sprites.get(pose.part);
      const part = this.parts.get(pose.part);
      if (!sprite || !part) continue;
      sprite.setFrame(frameName(part.animation, pose.frame));
      sprite.setPosition(pose.x, pose.y);
      sprite.setFlipX(pose.flipX);
      const frame = sprite.frame;
      sprite.setDisplaySize(
        Math.max(1, Math.round(frame.width * pose.sx)),
        Math.max(1, Math.round(frame.height * pose.sy)),
      );
    }
  }
}
