// The scene of the den (FR-23, P5.S2): the cardboard box in the alley, the things the cat has
// bought in their fixed places, and the cat curled up asleep on its blanket. It only reads what is
// shown (`shown`, from the save) and draws it; buying and hiding are the den screen's business.
// The cat curls up when the den opens (`cat-curl` rig), then sleeps; under reduced motion it is
// asleep from the first frame and nothing moves.

import { artRegistry } from '../art';
import { catCurlRig, CURL_MS } from '../art/rigs/cat-curl';
import {
  DEN_BOX_AT,
  DEN_CAT_AT,
  DEN_FLOOR_Y,
  DEN_MAP_ID,
  DEN_SPOTS,
  LAYER_BACK,
} from '../art/tiles/den';
import { denItemSheetId } from '../art/sprites/den';
import type { MotionSettings } from './effects';
import { DEPTH } from './layers';
import { RigPlayer } from './rig-player';
import { SceneBase, type Actor } from './scene-base';
import { buildTextures } from './textures';

export const DEN_SCENE_KEY = 'den';

export interface DenSceneData {
  /** The ids of the items to draw (owned and not hidden), read every frame. */
  readonly shown: () => readonly string[];
  readonly motion?: MotionSettings;
}

/** Draw depths, back to front: the box, what is inside it, the cat, the lip, what is in front. */
const DEPTH_BOX = 0;
const DEPTH_INSIDE = 10;
const DEPTH_CAT = 12;
const DEPTH_LIP = 20;
const DEPTH_FRONT = 30;

/** The blanket's top is this far above the floor: the cat lies on it when it is there. */
const BLANKET_RISE = DEN_FLOOR_Y - DEN_CAT_AT.y;

export class DenScene extends SceneBase {
  private config: DenSceneData | null = null;
  private items = new Map<string, Actor>();
  private cat: RigPlayer | null = null;
  private asleep = false;
  private elapsedMs = 0;
  private known = new Set<string>();
  /** The items drawn now, in catalogue order (for tests and the debug state). */
  drawn: readonly string[] = [];

  constructor() {
    super(DEN_SCENE_KEY);
  }

  init(data: DenSceneData): void {
    this.config = data;
  }

  create(): void {
    const data = this.config;
    if (data === null) throw new Error('DenScene: started without data');
    buildTextures(this.textures, this.anims, artRegistry);
    this.initBase(data.motion);
    this.items = new Map();
    this.known = new Set();
    this.elapsedMs = 0;
    this.drawn = [];

    this.addMapLayer(DEN_MAP_ID, LAYER_BACK, DEPTH.far);
    this.addActor('den-box', 'still').place(DEN_BOX_AT.x, DEN_BOX_AT.y, DEPTH_BOX);
    this.addActor('den-box-lip', 'still').place(DEN_BOX_AT.x, DEN_BOX_AT.y, DEPTH_LIP);
    for (const [id, spot] of Object.entries(DEN_SPOTS)) {
      const sheet = denItemSheetId(id);
      const animation = artRegistry.sheets.find((candidate) => candidate.id === sheet)?.animations
        .swing
        ? 'swing'
        : 'still';
      const actor = this.addActor(sheet, animation)
        .place(spot.x, spot.y, spot.inside ? DEPTH_INSIDE : DEPTH_FRONT)
        .setVisible(false);
      this.items.set(id, actor);
    }

    const reduced = this.motion.settings.reducedMotion;
    this.cat = new RigPlayer(
      this,
      catCurlRig,
      DEN_CAT_AT.x,
      DEN_CAT_AT.y,
      reduced ? 'sleep' : 'curlUp',
    );
    this.cat.container.setDepth(DEPTH_CAT);
    this.asleep = reduced;
    // Reduced motion: asleep from the start, the z's at their highest mark, nothing moves.
    if (reduced) this.cat.setTime(1700);
    this.cameras.main.setBackgroundColor('#000000').setRoundPixels(true);
    this.events.once('shutdown', () => {
      this.cat?.destroy();
      this.cat = null;
    });
    this.sync(false);
  }

  override update(_time: number, deltaMs: number): void {
    if (this.config === null) return;
    this.elapsedMs += deltaMs;
    this.sync(true);
    const cat = this.cat;
    if (cat !== null && !this.motion.settings.reducedMotion) {
      if (!this.asleep && this.elapsedMs >= CURL_MS) {
        this.asleep = true;
        cat.play('sleep', true);
      }
      cat.update(deltaMs);
    }
    this.effects.update(deltaMs);
  }

  /** Shows what is bought and not hidden; an item that has just appeared sparkles. */
  private sync(announce: boolean): void {
    const shown = new Set(this.config?.shown() ?? []);
    const drawn: string[] = [];
    for (const [id, actor] of this.items) {
      const on = shown.has(id);
      actor.setVisible(on);
      if (!on) continue;
      drawn.push(id);
      if (announce && !this.known.has(id)) {
        const spot = DEN_SPOTS[id];
        if (spot !== undefined)
          this.effects.burst('sparkle', spot.x, spot.inside ? spot.y - 12 : spot.y - 8);
      }
    }
    this.known = shown;
    this.drawn = drawn;
    // The cat lies on the blanket when there is one, else on the floor of the box.
    this.cat?.container.setY(shown.has('blanket') ? DEN_CAT_AT.y : DEN_CAT_AT.y + BLANKET_RISE);
  }
}
