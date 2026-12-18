// The lobby demo scene of the art preview (`art.html?scene=lobby`, P1.S6): the background with
// parallax, the cat walking across in a loop, the neighbour crossing, the concierge turning behind
// the desk and the courier going to the lift. Only tweens move things: this is a look at the art,
// not a simulation, and nothing here is game logic.

import type Phaser from 'phaser';
import { artRegistry, type SpriteSheet } from '../art';
import {
  FLOOR_TOP,
  LAYER_BACK,
  LAYER_FOREGROUND,
  LAYER_MIDDLE,
  LOBBY_HEIGHT,
  LOBBY_PROPS,
  LOBBY_WIDTH,
  WALK_Y,
} from '../art/tiles/lobby';
import { BASE_WIDTH } from '../render/scaling';
import { animationKey, frameName, tilemapLayerKey } from '../render/textures';

/** What the E2E test reads while the demo runs. */
export interface LobbyDemoState {
  /** Update ticks since the demo started ("steps"). */
  steps: number;
  catX: number;
  neighbourX: number;
  courierX: number;
  /** True while the concierge faces left. */
  conciergeLeft: boolean;
  /** Camera scroll in lobby pixels. */
  scrollX: number;
}

/** How much slower than the world the back wall scrolls. */
const BACK_PARALLAX = 0.85;
/** Depth of things that sort by their feet: their `y`. The map layers and the foreground are outside. */
const DEPTH_BACK = -3;
const DEPTH_MIDDLE = -2;
const DEPTH_FOREGROUND = 1000;

function sheetOf(id: string): SpriteSheet {
  const sheet = artRegistry.sheets.find((candidate) => candidate.id === id);
  if (!sheet) throw new Error(`Unknown sheet "${id}"`);
  return sheet;
}

/** A sprite of a sheet standing at (x, y): the sheet's anchor pixel is placed there. */
function actor(
  scene: Phaser.Scene,
  sheetId: string,
  animation: string,
  x: number,
  y: number,
): Phaser.GameObjects.Sprite {
  const sheet = sheetOf(sheetId);
  const sprite = scene.add
    .sprite(x, y, sheetId, frameName(animation, 0))
    .setOrigin(sheet.anchor.x / sheet.frameW, sheet.anchor.y / sheet.frameH)
    .setDepth(y);
  if ((sheet.animations[animation]?.frames.length ?? 0) > 1) {
    sprite.play(animationKey(sheetId, animation));
  }
  return sprite;
}

/** A character that walks to `to` and back again, resting at both ends. */
function walker(
  scene: Phaser.Scene,
  sheetId: string,
  from: number,
  to: number,
  y: number,
  ms: number,
  rest: number,
): Phaser.GameObjects.Sprite {
  const sprite = actor(scene, sheetId, 'idle', from, y);
  const go = (target: number, left: boolean): Phaser.Types.Tweens.TweenBuilderConfig => ({
    targets: sprite,
    x: target,
    duration: ms,
    delay: rest,
    onStart: () => {
      sprite.setFlipX(left);
      sprite.play(animationKey(sheetId, 'walk'));
    },
    onComplete: () => {
      sprite.play(animationKey(sheetId, 'idle'));
    },
  });
  scene.tweens.chain({
    targets: sprite,
    tweens: [go(to, to < from), go(from, to >= from)],
    loop: -1,
  });
  return sprite;
}

/** The demo's moving state and a way to hold it still for a screenshot. */
export interface LobbyDemo {
  readonly state: LobbyDemoState;
  /** Freeze every tween and animation (the scene keeps drawing). */
  pause: () => void;
  resume: () => void;
}

export function startLobbyDemo(scene: Phaser.Scene): LobbyDemo {
  const map = artRegistry.tilemaps.find((candidate) => candidate.id === 'lobby');
  if (!map) throw new Error('The lobby tilemap is not registered');

  // The three layers, back to front. The back wall moves slower than the camera (parallax).
  const layers: [number, number, number][] = [
    [LAYER_BACK, DEPTH_BACK, BACK_PARALLAX],
    [LAYER_MIDDLE, DEPTH_MIDDLE, 1],
    [LAYER_FOREGROUND, DEPTH_FOREGROUND, 1],
  ];
  for (const [layer, depth, factor] of layers) {
    scene.add
      .image(0, 0, tilemapLayerKey(map.id, layer))
      .setOrigin(0, 0)
      .setDepth(depth)
      .setScrollFactor(factor);
  }

  for (const prop of LOBBY_PROPS) actor(scene, prop.sheet, prop.animation, prop.x, prop.y);

  // The concierge stands behind the desk and turns on a timer: square on, then the other way.
  const desk = LOBBY_PROPS.find((prop) => prop.sheet === 'desk');
  const conciergeX = (desk?.x ?? 480) - 6;
  const concierge = actor(scene, 'concierge', 'idle', conciergeX, (desk?.y ?? 226) - 2);
  const state: LobbyDemoState = {
    steps: 0,
    catX: 0,
    neighbourX: 0,
    courierX: 0,
    conciergeLeft: false,
    scrollX: 0,
  };
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: 2400,
    loop: -1,
    onLoop: () => {
      state.conciergeLeft = !state.conciergeLeft;
      concierge.play(animationKey('concierge', 'turn'));
      concierge.once('animationcomplete', () => {
        concierge.setFlipX(state.conciergeLeft);
        concierge.play(animationKey('concierge', 'idle'));
      });
    },
  });

  const neighbour = walker(scene, 'neighbour', LOBBY_WIDTH - 60, 80, WALK_Y - 10, 9000, 600);
  const courier = walker(scene, 'courier', 100, 780, WALK_Y + 6, 7000, 800);
  const cat = walker(scene, 'cat', 24, LOBBY_WIDTH - 60, WALK_Y, 8000, 500);

  // The camera follows the cat in whole pixels, clamped to the lobby.
  const camera = scene.cameras.main;
  camera.setBounds(0, 0, LOBBY_WIDTH, LOBBY_HEIGHT);
  scene.events.on('update', () => {
    const scroll = Math.max(
      0,
      Math.min(LOBBY_WIDTH - BASE_WIDTH, Math.round(cat.x - BASE_WIDTH / 2)),
    );
    camera.setScroll(scroll, 0);
    state.steps += 1;
    state.catX = Math.round(cat.x);
    state.neighbourX = Math.round(neighbour.x);
    state.courierX = Math.round(courier.x);
    state.scrollX = scroll;
  });

  // Keep the floor line honest for the reader of the source: characters walk below it.
  if (WALK_Y <= FLOOR_TOP) throw new Error('Characters must walk on the floor');
  return {
    state,
    pause: () => {
      scene.tweens.pauseAll();
      scene.anims.pauseAll();
    },
    resume: () => {
      scene.tweens.resumeAll();
      scene.anims.resumeAll();
    },
  };
}
