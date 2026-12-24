import { artRegistry, hexToRgb, paletteEntry } from '../art';
import { laundryRig } from '../art/rigs/laundry';
import {
  LAUNDRY_ORIGIN,
  LAYER_FOREGROUND,
  LAYER_SKYLINE,
  LAYER_SKY_DAY,
  LAYER_SKY_NIGHT,
  LAYER_WORLD,
  PARALLAX,
  STREET_LAMPS,
  STREET_PROPS,
  STREET_WINDOWS,
} from '../art/tiles/street';
import { LAMP_GLOW, NIGHT_DARKNESS } from '../core/balance/street';
import { BACKDROPS, type Backdrop, type BackdropKind } from './menu-backdrop';
import { RigPlayer } from './rig-player';
import { BASE_HEIGHT, BASE_WIDTH } from './scaling';
import { Actor, SceneBase } from './scene-base';
import { nightTint } from './street-cues';
import { buildTextures } from './textures';

/** The edge of the field: a one-pixel frame around a strip of night blue. */
const SKY = 0x2b3a67;
const FRAME = 0xf2d49b;
const MAT = 4;

/** Draw depths, back to front. */
const DEPTH_SKY = 0;
const DEPTH_SKY_NIGHT = 1;
const DEPTH_SKYLINE = 2;
const DEPTH_WORLD = 3;
const DEPTH_DIM = 4;
const DEPTH_LIGHT = 5;
const DEPTH_PROPS = 6;
const DEPTH_CAT = 7;
const DEPTH_EDGE = 8;

export interface BootSceneData {
  /** The picture to show; the title's when the scene starts by itself with the game. */
  readonly kind?: BackdropKind;
}

/** First scene, and the backdrop of the menus at the title (FR-24). Nothing in it moves. */
export class BootScene extends SceneBase {
  private kind: BackdropKind = 'title';
  private laundry: RigPlayer | null = null;

  constructor() {
    super('boot');
  }

  init(data: BootSceneData): void {
    this.kind = data.kind ?? 'title';
  }

  create(): void {
    // Every sheet and tileset becomes a texture once, at boot (FR-29, NFR-3).
    const report = buildTextures(this.textures, this.anims, artRegistry);
    if (import.meta.env.MODE !== 'production') {
      console.info(
        `textures: ${String(report.textures)} built, ${String(report.frames)} frames, ${report.ms.toFixed(1)} ms`,
      );
    }

    this.drawStreet(BACKDROPS[this.kind]);
    this.drawEdge();
    this.events.once('shutdown', () => {
      this.laundry?.destroy();
      this.laundry = null;
    });
  }

  private drawStreet({ scroll, night, cat, pigeons }: Backdrop): void {
    const layer = (index: number, depth: number, parallax: number) =>
      this.addMapLayer('street', index, depth).setX(-Math.round(scroll * parallax));
    layer(LAYER_SKY_DAY, DEPTH_SKY, PARALLAX.sky);
    layer(LAYER_SKYLINE, DEPTH_SKYLINE, PARALLAX.skyline);
    layer(LAYER_WORLD, DEPTH_WORLD, PARALLAX.world);
    layer(LAYER_FOREGROUND, DEPTH_PROPS, PARALLAX.foreground);

    this.laundry = new RigPlayer(
      this,
      laundryRig,
      LAUNDRY_ORIGIN.x - scroll,
      LAUNDRY_ORIGIN.y,
      'sway',
    );
    this.laundry.container.setDepth(DEPTH_LIGHT);

    const tint = nightTint(night);
    const still = (sheet: string, animation: string, x: number, y: number, depth: number) => {
      const actor = new Actor(this, sheet, animation).show(animation, 0).place(x, y, depth);
      return actor.sprite;
    };
    // The street furniture stands where the game has it.
    for (const prop of STREET_PROPS) {
      still(prop.sheet, 'still', prop.x - scroll, prop.y, DEPTH_PROPS).setTint(tint);
    }
    for (const at of pigeons) still('pigeon', 'peck', at.x, at.y, DEPTH_PROPS).setTint(tint);

    if (night > 0) {
      layer(LAYER_SKY_NIGHT, DEPTH_SKY_NIGHT, PARALLAX.sky).setAlpha(night);
      const [r, g, b] = hexToRgb(paletteEntry('1')?.hex ?? '#000000');
      this.add
        .rectangle(0, 0, BASE_WIDTH, BASE_HEIGHT, (r << 16) | (g << 8) | b, NIGHT_DARKNESS * night)
        .setOrigin(0, 0)
        .setDepth(DEPTH_DIM);
      for (const lamp of STREET_LAMPS) {
        still('lampCone', 'still', lamp.x - scroll, lamp.y, DEPTH_LIGHT).setAlpha(
          LAMP_GLOW * night,
        );
      }
      STREET_WINDOWS.forEach((window, index) => {
        if (index % 3 === 0) return;
        still('windowLit', 'lit', window.x + 16 - scroll, window.y + 31, DEPTH_LIGHT);
      });
    }

    still('cat', 'idle', cat.at.x, cat.at.y, DEPTH_CAT).setScale(cat.scale);
  }

  private drawEdge(): void {
    const g = this.add.graphics().setDepth(DEPTH_EDGE);
    g.fillStyle(SKY, 1);
    g.fillRect(0, 0, BASE_WIDTH, MAT);
    g.fillRect(0, BASE_HEIGHT - MAT, BASE_WIDTH, MAT);
    g.fillRect(0, 0, MAT, BASE_HEIGHT);
    g.fillRect(BASE_WIDTH - MAT, 0, MAT, BASE_HEIGHT);
    g.fillStyle(FRAME, 1);
    g.fillRect(0, 0, BASE_WIDTH, 1);
    g.fillRect(0, BASE_HEIGHT - 1, BASE_WIDTH, 1);
    g.fillRect(0, 0, 1, BASE_HEIGHT);
    g.fillRect(BASE_WIDTH - 1, 0, 1, BASE_HEIGHT);
  }
}
