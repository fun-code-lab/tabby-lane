import './ui/styles.css';
import { startApp } from './app/app';
import { PRODUCT_NAME } from './app/config';
import { BootScene } from './render/boot-scene';
import { createGame } from './render/game';
import { MinigameScene } from './render/minigame-scene';
import { DenScene } from './render/den-scene';
import { EndingScene } from './render/ending-scene';
import { StreetScene } from './render/street-scene';

document.title = PRODUCT_NAME;

const app = document.getElementById('app');
const ui = document.getElementById('ui');
if (!app || !ui) throw new Error('Missing #app or #ui element');

const game = createGame(app, [BootScene, StreetScene, MinigameScene, DenScene, EndingScene]);
const session = startApp(game, ui);

// The test hook and the no-menus play pages: e2e builds and the dev server only, never `dist/`.
if (import.meta.env.MODE === 'e2e' || import.meta.env.DEV) {
  void import('./app/e2e-hook').then(({ installE2eHook }) => {
    installE2eHook(game, session);
  });
}
