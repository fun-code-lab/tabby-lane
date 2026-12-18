import Phaser from 'phaser';
import { BootScene } from './boot-scene';
import { BASE_HEIGHT, BASE_WIDTH, computeFieldLayout } from './scaling';

function viewportLayout() {
  const root = document.documentElement;
  return computeFieldLayout(root.clientWidth, root.clientHeight);
}

/**
 * Creates the Phaser game: drawing only (DECISIONS #4, #5). Physics, Phaser input and Phaser
 * audio are off. The canvas is 480×270 and is zoomed by a whole number to fit the window.
 * `scenes` is the boot scene unless the art preview page passes its own.
 */
export function createGame(
  parent: HTMLElement,
  scenes: Phaser.Types.Scenes.SceneType[] = [BootScene],
): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: BASE_WIDTH,
    height: BASE_HEIGHT,
    backgroundColor: '#000000',
    pixelArt: true,
    roundPixels: true,
    banner: false,
    input: false,
    audio: { noAudio: true },
    scale: {
      mode: Phaser.Scale.NONE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width: BASE_WIDTH,
      height: BASE_HEIGHT,
      zoom: viewportLayout().scale,
    },
    scene: scenes,
  });

  window.addEventListener('resize', () => {
    const { scale } = viewportLayout();
    if (game.scale.zoom !== scale) game.scale.setZoom(scale);
  });

  return game;
}
