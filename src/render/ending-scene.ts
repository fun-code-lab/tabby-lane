// The ending (FR-22, P5.S4): the alley at sunset. The cat has come home to its box (with whatever
// it has bought for it, as in the den) and curls up to sleep; the people of the street have come to
// the end of the alley and wave goodbye to the day. It is a still picture with a little life in
// it: it only reads what is shown (`shown`, from the save) and draws it. Under reduced motion the
// cat is asleep from the first frame and the people stand with an arm up.
//
// The sunset is three translucent bands of the palette over the alley (warm at the top, dusk at the
// foot), a beam of lamp-yellow light across the pavement and a glow round the box: the alley's
// own colours are not touched, so everything stays as readable as in the den.

import { artRegistry } from '../art';
import { catCurlRig, CURL_MS } from '../art/rigs/cat-curl';
import {
  DEN_BOX_AT,
  DEN_CAT_AT,
  DEN_FLOOR_Y,
  DEN_MAP_ID,
  DEN_SPOTS,
  DEN_WIDTH,
  LAYER_BACK,
} from '../art/tiles/den';
import { denItemSheetId } from '../art/sprites/den';
import { paletteColour, type MotionSettings } from './effects';
import { DEPTH } from './layers';
import { RigPlayer } from './rig-player';
import { BASE_HEIGHT, BASE_WIDTH } from './scaling';
import { SceneBase, type Actor } from './scene-base';
import { buildTextures } from './textures';

export const ENDING_SCENE_KEY = 'ending';

export interface EndingSceneData {
  /** The ids of the den items to draw (owned and not hidden). */
  readonly shown: () => readonly string[];
  readonly motion?: MotionSettings;
}

/** The people who wave, left to right: the sheet, where they stand (feet) and which way they face. */
export interface Waver {
  readonly sheet: string;
  readonly x: number;
  readonly y: number;
}

export const WAVERS: readonly Waver[] = [
  { sheet: 'wave-concierge', x: 276, y: 214 },
  { sheet: 'wave-neighbour', x: 326, y: 222 },
  { sheet: 'wave-courier', x: 376, y: 214 },
  { sheet: 'wave-cook', x: 426, y: 222 },
];

const DEPTH_BOX = 0;
const DEPTH_INSIDE = 10;
const DEPTH_CAT = 12;
const DEPTH_LIP = 20;
const DEPTH_FRONT = 30;
const DEPTH_PEOPLE = 40;
const DEPTH_LIGHT = 500;
const BLANKET_RISE = DEN_FLOOR_Y - DEN_CAT_AT.y;

export class EndingScene extends SceneBase {
  private config: EndingSceneData | null = null;
  private items = new Map<string, Actor>();
  private people: Actor[] = [];
  private cat: RigPlayer | null = null;
  private asleep = false;
  private elapsedMs = 0;
  /** The den items drawn now (for tests and the debug state). */
  drawn: readonly string[] = [];
  /** Whether the cat is asleep (for tests and the debug state). */
  get sleeping(): boolean {
    return this.asleep;
  }

  constructor() {
    super(ENDING_SCENE_KEY);
  }

  init(data: EndingSceneData): void {
    this.config = data;
  }

  create(): void {
    const data = this.config;
    if (data === null) throw new Error('EndingScene: started without data');
    buildTextures(this.textures, this.anims, artRegistry);
    this.initBase(data.motion);
    this.items = new Map();
    this.people = [];
    this.elapsedMs = 0;
    this.drawn = [];

    this.addMapLayer(DEN_MAP_ID, LAYER_BACK, DEPTH.far);
    this.addActor('den-box', 'still').place(DEN_BOX_AT.x, DEN_BOX_AT.y, DEPTH_BOX);
    this.addActor('den-box-lip', 'still').place(DEN_BOX_AT.x, DEN_BOX_AT.y, DEPTH_LIP);
    for (const [id, spot] of Object.entries(DEN_SPOTS)) {
      const sheet = denItemSheetId(id);
      const animation = artRegistry.sheets.find((c) => c.id === sheet)?.animations.swing
        ? 'swing'
        : 'still';
      this.items.set(
        id,
        this.addActor(sheet, animation)
          .place(spot.x, spot.y, spot.inside ? DEPTH_INSIDE : DEPTH_FRONT)
          .setVisible(false),
      );
    }

    const reduced = this.motion.settings.reducedMotion;
    for (const [i, waver] of WAVERS.entries()) {
      const actor = this.addActor(waver.sheet, 'wave')
        .face(-1)
        .place(waver.x, waver.y, DEPTH_PEOPLE + i);
      // Reduced motion: an arm up, held still.
      if (reduced) actor.show('wave', 0);
      this.people.push(actor);
    }

    this.cat = new RigPlayer(
      this,
      catCurlRig,
      DEN_CAT_AT.x,
      DEN_CAT_AT.y,
      reduced ? 'sleep' : 'curlUp',
    );
    this.cat.container.setDepth(DEPTH_CAT);
    this.asleep = reduced;
    if (reduced) this.cat.setTime(1700);

    this.drawSunset();
    this.cameras.main.setBackgroundColor('#000000').setRoundPixels(true);
    this.events.once('shutdown', () => {
      this.cat?.destroy();
      this.cat = null;
    });
    this.sync();
  }

  /** Warm at the top, dusk at the foot, a beam of light along the pavement and a glow at the box. */
  private drawSunset(): void {
    const g = this.add.graphics().setDepth(DEPTH_LIGHT);
    g.fillStyle(paletteColour('e'), 0.16).fillRect(0, 0, BASE_WIDTH, 90);
    g.fillStyle(paletteColour('f'), 0.14).fillRect(0, 90, BASE_WIDTH, 100);
    g.fillStyle(paletteColour('i'), 0.12).fillRect(0, 190, BASE_WIDTH, BASE_HEIGHT - 190);
    // The beam: the low sun shines down the alley from the right.
    g.fillStyle(paletteColour('v'), 0.12)
      .fillTriangle(DEN_WIDTH, 120, DEN_WIDTH, 190, 120, 262)
      .fillTriangle(DEN_WIDTH, 120, 120, 262, 60, 226);
    g.fillStyle(paletteColour('v'), 0.1).fillEllipse(DEN_CAT_AT.x, DEN_CAT_AT.y - 6, 150, 40);
  }

  override update(_time: number, deltaMs: number): void {
    if (this.config === null) return;
    this.elapsedMs += deltaMs;
    this.sync();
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

  private sync(): void {
    const shown = new Set(this.config?.shown() ?? []);
    const drawn: string[] = [];
    for (const [id, actor] of this.items) {
      const on = shown.has(id);
      actor.setVisible(on);
      if (on) drawn.push(id);
    }
    this.drawn = drawn;
    this.cat?.container.setY(shown.has('blanket') ? DEN_CAT_AT.y : DEN_CAT_AT.y + BLANKET_RISE);
  }
}
