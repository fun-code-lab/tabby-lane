// The base of every minigame scene (SPEC §6.6): the draw layers, the whole-pixel helpers, actor
// sprites made from sheets, tilemap layers with parallax, and the effects. It reads the state and
// its events and never changes them.

import Phaser from 'phaser';
import { artRegistry, type SpriteSheet } from '../art';
import { createMotionLimiter, defaultMotion, EffectsLayer, shakeOffset } from './effects';
import type { MotionLimiter, MotionSettings, Shake } from './effects';
import { BASE_HEIGHT, BASE_WIDTH } from './scaling';
import { DEPTH } from './layers';
import {
  addImageTexture,
  animationKey,
  frameName,
  packTilemapLayer,
  tilemapLayerKey,
} from './textures';

export { DEPTH } from './layers';

/** Whether the player's system asks for less motion (NFR-7). Safe where `matchMedia` is missing. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function sheetById(id: string): SpriteSheet {
  const sheet = artRegistry.sheets.find((candidate) => candidate.id === id);
  if (sheet === undefined) throw new Error(`Unknown sprite sheet "${id}"`);
  return sheet;
}

/** A sprite of a sheet placed by its anchor: what the view moves and animates each frame. */
export class Actor {
  readonly sprite: Phaser.GameObjects.Sprite;
  private animation: string;

  constructor(
    scene: Phaser.Scene,
    readonly sheetId: string,
    animation: string,
  ) {
    const sheet = sheetById(sheetId);
    this.animation = animation;
    this.sprite = scene.add
      .sprite(0, 0, sheetId, frameName(animation, 0))
      .setOrigin(sheet.anchor.x / sheet.frameW, sheet.anchor.y / sheet.frameH);
    this.play(animation, true);
  }

  /** Plays `animation`; the one already playing is left alone unless `restart` is set. */
  play(animation: string, restart = false): void {
    if (animation === this.animation && !restart && this.sprite.anims.isPlaying) return;
    this.animation = animation;
    const key = animationKey(this.sheetId, animation);
    const frames = sheetById(this.sheetId).animations[animation]?.frames.length ?? 0;
    if (frames > 1) this.sprite.play(key);
    else {
      // A single frame: whatever was playing must stop, or it would draw over this one.
      this.sprite.anims.stop();
      this.sprite.setFrame(frameName(animation, 0));
    }
  }

  /** Holds one frame of an animation still (a pose the view picks from the state). */
  show(animation: string, index: number): this {
    this.animation = animation;
    this.sprite.anims.stop();
    this.sprite.setFrame(frameName(animation, index));
    return this;
  }

  /** Puts the anchor at (x, y) in whole pixels; the depth is the feet line unless given. */
  place(x: number, y: number, depth?: number): this {
    const px = Math.round(x);
    const py = Math.round(y);
    this.sprite.setPosition(px, py).setDepth(depth ?? py);
    return this;
  }

  face(facing: 1 | -1): this {
    this.sprite.setFlipX(facing === -1);
    return this;
  }

  setVisible(visible: boolean): this {
    this.sprite.setVisible(visible);
    return this;
  }

  destroy(): void {
    this.sprite.destroy();
  }
}

export abstract class SceneBase extends Phaser.Scene {
  motion: MotionLimiter = createMotionLimiter(defaultMotion(false));
  /** Particles and flashes; created by `initBase`. */
  effects!: EffectsLayer;
  private shakeStart: number | null = null;
  private shakeNow: Shake | null = null;

  /** Applies the motion settings and creates the effects layer; call from `create`. */
  protected initBase(settings: MotionSettings = defaultMotion(prefersReducedMotion())): void {
    this.motion = createMotionLimiter(settings);
    this.effects = new EffectsLayer(this, this.motion, DEPTH.effects, BASE_WIDTH, BASE_HEIGHT);
    this.shakeStart = null;
    this.shakeNow = null;
  }

  addActor(sheetId: string, animation: string): Actor {
    return new Actor(this, sheetId, animation);
  }

  /**
   * One image of a tilemap layer, its corner at the world origin. A `parallax` below 1 makes it
   * scroll slower than the camera. The layer's texture is built the first time it is asked for
   * (unless a `key` of a texture the view made itself is given), so a scene pays only for the
   * layers it draws (NFR-3).
   */
  addMapLayer(
    mapId: string,
    layer: number,
    depth: number,
    parallax = 1,
    key = tilemapLayerKey(mapId, layer),
  ): Phaser.GameObjects.Image {
    if (!this.textures.exists(key)) {
      const map = artRegistry.tilemaps.find((candidate) => candidate.id === mapId);
      const tileset = artRegistry.tilesets.find((candidate) => candidate.id === map?.tileset);
      if (map === undefined || tileset === undefined) throw new Error(`Unknown tilemap "${mapId}"`);
      addImageTexture(this.textures, key, packTilemapLayer(map, tileset, layer));
    }
    return this.add.image(0, 0, key).setOrigin(0, 0).setDepth(depth).setScrollFactor(parallax);
  }

  /** Starts a shake, within the limits of NFR-7 (`motion` decides whether there is one at all). */
  startShake(amplitude: number, durationMs: number, nowMs: number): void {
    const shake = this.motion.shake(amplitude, durationMs);
    if (shake === null) return;
    this.shakeNow = shake;
    this.shakeStart = nowMs;
  }

  /** The current shake as a whole-pixel offset; `{0, 0}` when none is playing. */
  currentShake(nowMs: number): { x: number; y: number } {
    if (this.shakeNow === null || this.shakeStart === null) return { x: 0, y: 0 };
    const elapsed = nowMs - this.shakeStart;
    if (elapsed >= this.shakeNow.durationMs) {
      this.shakeNow = null;
      this.shakeStart = null;
      return { x: 0, y: 0 };
    }
    return shakeOffset(this.shakeNow, elapsed);
  }
}
